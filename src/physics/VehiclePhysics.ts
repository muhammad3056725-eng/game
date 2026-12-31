import { HANDLING_PRESETS } from '../game/GameConfig';
import { HandlingMode } from '../game/types';
import { clamp, damp, lerp } from '../utils/MathUtils';
import { EffectiveVehicleSpec } from '../vehicles/VehicleConfig';
import { VehicleControlInput } from '../vehicles/VehicleController';
import { RoadSurface } from '../world/RoadNetwork';

export interface VehiclePoseSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export class VehiclePhysicsBody {
  public spec: EffectiveVehicleSpec;
  public x = 0;
  public y = 0;
  public z = 0;
  public vx = 0;
  public vz = 0;
  public yaw = 0; // +Z forward when yaw=0; +yaw rotates toward +X (left in right-handed? Wait: sin(yaw), cos(yaw))
  public angularVelY = 0;

  // Render interpolation snapshots
  public prev: VehiclePoseSnapshot = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };

  // Dynamic mechanical state
  public forwardSpeed = 0; // m/s
  public lateralSpeed = 0; // m/s
  public speedKmh = 0;
  public rpm = 900;
  public gear = 1; // -1 = R, 0 = N, 1..6
  public steerAngle = 0;
  public wheelSpinRad = 0;
  public throttleApplied = 0;
  public brakeApplied = 0;
  public driftAngleDeg = 0;
  public isDrifting = false;
  public shiftCooldown = 0;
  public justShifted = false;
  public lastImpactIntensity = 0;
  public lastImpactLocalX = 0;
  public lastImpactLocalZ = 0;
  public tireSlip = 0;
  public nitro = 1.0; // 0..1 reserve
  public nitroActive = false;
  private nitroDepleted = false; // latch: empty tank must refill before boost resumes (no micro-pulsing)
  public vy = 0;
  public airborne = false;
  public justLanded = false;
  public boostPadCooldown = 0;
  public takedownCooldown = 0;
  public slipstreamActive = false;
  public launchBoostTimer = 0;

  // Weight transfer & suspension corners
  public pitchRad = 0;
  public rollRad = 0;
  public groundPitchRad = 0;
  public groundRollRad = 0;
  public suspCompressions: [number, number, number, number] = [0, 0, 0, 0];
  private suspVel: [number, number, number, number] = [0, 0, 0, 0];

  private lastForwardSpeed = 0;
  private lastLateralSpeed = 0;
  private brakingFromForward = false;
  private reverseHoldTimer = 0;

  constructor(spec: EffectiveVehicleSpec, startX = 0, startY = 0, startZ = 0, startYaw = 0) {
    this.spec = spec;
    this.reset(startX, startY, startZ, startYaw);
  }

  public setSpec(spec: EffectiveVehicleSpec): void {
    this.spec = spec;
    this.rpm = Number.isFinite(this.rpm) ? clamp(this.rpm, spec.idleRpm, spec.maxRpm) : spec.idleRpm;
  }

  public reset(x: number, y: number, z: number, yaw: number): void {
    x = Number.isFinite(x) ? x : 0;
    y = Number.isFinite(y) ? y : 0;
    z = Number.isFinite(z) ? z : 0;
    yaw = Number.isFinite(yaw) ? yaw : 0;
    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;
    this.vx = 0;
    this.vz = 0;
    this.angularVelY = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.speedKmh = 0;
    this.rpm = this.spec.idleRpm;
    this.gear = 1;
    this.steerAngle = 0;
    this.wheelSpinRad = 0;
    this.throttleApplied = 0;
    this.brakeApplied = 0;
    this.driftAngleDeg = 0;
    this.isDrifting = false;
    this.shiftCooldown = 0;
    this.justShifted = false;
    this.pitchRad = 0;
    this.rollRad = 0;
    this.groundPitchRad = 0;
    this.groundRollRad = 0;
    this.suspCompressions = [0, 0, 0, 0];
    this.suspVel = [0, 0, 0, 0];
    this.lastForwardSpeed = 0;
    this.lastLateralSpeed = 0;
    this.tireSlip = 0;
    this.nitro = 1.0;
    this.nitroActive = false;
    this.nitroDepleted = false;
    this.vy = 0;
    this.airborne = false;
    this.justLanded = false;
    this.boostPadCooldown = 0;
    this.takedownCooldown = 0;
    this.slipstreamActive = false;
    this.launchBoostTimer = 0;
    this.brakingFromForward = false;
    this.reverseHoldTimer = 0;
    this.prev = { x, y, z, yaw, pitch: 0, roll: 0 };
  }

  public getBoundingRadius(): number {
    return this.spec.width * 0.62;
  }

  private torqueCurve(rpmRatio: number): number {
    // Realistic bell-shaped automotive torque curve with punchy mid-range
    const r = clamp(rpmRatio, 0.08, 1.0);
    if (r < 0.35) return 0.68 + (r / 0.35) * 0.28;
    if (r < 0.72) return 0.96 + ((r - 0.35) / 0.37) * 0.04;
    return Math.max(0.55, 1.0 - ((r - 0.72) / 0.28) * 0.38);
  }

  public step(
    dt: number,
    input: VehicleControlInput,
    handlingMode: HandlingMode,
    weatherGripMul: number,
    surface: RoadSurface,
    offRoad: boolean,
    manualTransmission: boolean,
    groundHeight: number,
    groundNormalX: number,
    groundNormalZ: number,
    wheelGroundHeights?: [number, number, number, number],
    holdStill = false
  ): void {
    // dt/input/state sanitization: one NaN or a huge hitch must never poison
    // the body permanently (clamp(NaN) is NaN, damp() then spreads it forever).
    // PhysicsWorld substeps large dt; here we only bound a single integration.
    if (!Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, 0.05);
    input = {
      throttle: Number.isFinite(input?.throttle) ? clamp(input.throttle, 0, 1) : 0,
      brake: Number.isFinite(input?.brake) ? clamp(input.brake, 0, 1) : 0,
      steer: Number.isFinite(input?.steer) ? clamp(input.steer, -1, 1) : 0,
      handbrake: Boolean(input?.handbrake),
      nitro: Boolean(input?.nitro),
      shiftUp: Boolean(input?.shiftUp),
      shiftDown: Boolean(input?.shiftDown),
    };
    weatherGripMul = Number.isFinite(weatherGripMul) ? clamp(weatherGripMul, 0.2, 2) : 1;
    groundHeight = Number.isFinite(groundHeight) ? groundHeight : this.y;
    groundNormalX = Number.isFinite(groundNormalX) ? groundNormalX : 0;
    groundNormalZ = Number.isFinite(groundNormalZ) ? groundNormalZ : 0;
    if (!Number.isFinite(this.x) || !Number.isFinite(this.z) || !Number.isFinite(this.yaw)) {
      this.x = Number.isFinite(this.x) ? this.x : 0;
      this.z = Number.isFinite(this.z) ? this.z : 0;
      this.yaw = Number.isFinite(this.yaw) ? this.yaw : 0;
      this.vx = 0; this.vz = 0; this.vy = 0; this.angularVelY = 0;
    }
    if (!Number.isFinite(this.vx)) this.vx = 0;
    if (!Number.isFinite(this.vz)) this.vz = 0;
    if (!Number.isFinite(this.vy)) this.vy = 0;
    if (!Number.isFinite(this.y)) this.y = groundHeight;
    if (!Number.isFinite(this.rpm)) this.rpm = this.spec.idleRpm;
    if (!Number.isFinite(this.nitro)) this.nitro = 0;
    this.nitro = clamp(this.nitro, 0, 1);

    this.prev.x = this.x;
    this.prev.y = this.y;
    this.prev.z = this.z;
    this.prev.yaw = this.yaw;
    this.prev.pitch = this.pitchRad + this.groundPitchRad;
    this.prev.roll = this.rollRad + this.groundRollRad;

    this.justShifted = false;
    this.justLanded = false;
    this.lastImpactIntensity = 0;
    if (this.shiftCooldown > 0) this.shiftCooldown -= dt;
    if (this.boostPadCooldown > 0) this.boostPadCooldown -= dt;
    if (this.takedownCooldown > 0) this.takedownCooldown -= dt;
    if (this.launchBoostTimer > 0) this.launchBoostTimer = Math.max(0, this.launchBoostTimer - dt);

    if (holdStill) {
      this.vx = 0;
      this.vz = 0;
      this.vy = 0;
      this.angularVelY = 0;
      this.forwardSpeed = 0;
      this.lateralSpeed = 0;
      this.speedKmh = 0;
      this.gear = 1;
      this.nitroActive = false;
      this.airborne = false;
      this.isDrifting = false;
      this.driftAngleDeg = 0;
      this.tireSlip = 0;
      this.brakeApplied = clamp(input.brake, 0, 1);
      this.throttleApplied = damp(this.throttleApplied, clamp(input.throttle, 0, 1), 10, dt);
      const revTarget = this.spec.idleRpm + this.throttleApplied * (this.spec.maxRpm - this.spec.idleRpm) * 0.72;
      this.rpm = damp(this.rpm, clamp(revTarget, this.spec.idleRpm, this.spec.maxRpm), 10, dt);
      this.pitchRad = damp(this.pitchRad, 0, 10, dt);
      this.rollRad = damp(this.rollRad, 0, 10, dt);
      this.y = groundHeight;
      this.lastForwardSpeed = 0;
      this.lastLateralSpeed = 0;
      return;
    }

    const assist = HANDLING_PRESETS[handlingMode];
    const spec = this.spec;

    // Smooth throttle / brake ramp
    this.throttleApplied = damp(this.throttleApplied, clamp(input.throttle, 0, 1), assist.throttleRamp, dt);
    this.brakeApplied = damp(this.brakeApplied, clamp(input.brake, 0, 1), 8.5, dt);

    // Forward & right unit vectors
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fwdX = sinY;
    const fwdZ = cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    // Project velocity into local car frame
    this.forwardSpeed = this.vx * fwdX + this.vz * fwdZ;
    this.lateralSpeed = this.vx * rightX + this.vz * rightZ;
    const absFwd = Math.abs(this.forwardSpeed);

    // Smooth progressive speed-sensitive steering angle (responsive low-speed, composed highway stability)
    const speedFactor = clamp(1 / (1 + Math.pow(absFwd / 16, 1.5)), 0.14, 1.0);
    const effMaxSteer = Math.min(spec.maxSteerAngle, 0.44);
    const targetSteer = clamp(input.steer, -1, 1) * effMaxSteer * speedFactor;
    const turningOut = Math.abs(targetSteer) > Math.abs(this.steerAngle);
    const steerRate = turningOut ? assist.steeringSpeed * 0.85 : assist.steeringSpeed * 1.9;
    this.steerAngle = damp(this.steerAngle, targetSteer, steerRate, dt);

    // Effective surface & weather tire grip
    let surfaceGrip = 1.0;
    let rollingDrag = 0.015;
    if (offRoad) {
      surfaceGrip = spec.category === 'Rally' ? 0.92 : 0.72;
      rollingDrag = spec.category === 'Rally' ? 0.025 : 0.048;
    } else if (surface === 'dirt') {
      surfaceGrip = spec.category === 'Rally' ? 0.98 : 0.8;
      rollingDrag = 0.024;
    }

    const totalGrip = spec.tireGrip * assist.gripMultiplier * weatherGripMul * surfaceGrip;

    // Transmission: braking from forward speed stops cleanly & holds still until brake is released & pressed again
    const gears = spec.gearRatios;
    const topGear = gears.length;

    if (manualTransmission) {
      if (input.shiftUp && this.gear < topGear && this.shiftCooldown <= 0) {
        this.gear = this.gear === -1 ? 1 : this.gear + 1;
        this.shiftCooldown = 0.22;
        this.justShifted = true;
      } else if (input.shiftDown && this.gear > -1 && this.shiftCooldown <= 0) {
        this.gear = this.gear === 1 ? -1 : this.gear - 1;
        this.shiftCooldown = 0.22;
        this.justShifted = true;
      }
    } else {
      // Latch when user starts braking while moving forward so stopping NEVER immediately triggers reverse
      if (this.forwardSpeed > 0.15 && input.brake > 0.1) {
        this.brakingFromForward = true;
      }
      if (input.brake < 0.08) {
        this.brakingFromForward = false;
        this.reverseHoldTimer = 0;
      }

      if (
        !this.brakingFromForward &&
        this.forwardSpeed <= 0.15 &&
        this.forwardSpeed >= -0.2 &&
        input.brake > 0.35 &&
        input.throttle < 0.1
      ) {
        this.reverseHoldTimer += dt;
        if (this.reverseHoldTimer >= 0.18 && this.gear !== -1) {
          this.gear = -1;
          this.shiftCooldown = 0.18;
        }
      } else if (this.gear === -1 && this.throttleApplied > 0.2 && this.forwardSpeed > -0.6) {
        this.gear = 1;
        this.shiftCooldown = 0.18;
      } else if (this.gear === -1 && Math.abs(this.forwardSpeed) < 0.25 && input.brake < 0.08) {
        // Return cleanly to 1st gear once stopped in reverse and brake released
        this.gear = 1;
      }

      if (this.gear >= 1 && this.shiftCooldown <= 0) {
        const predictedRpm = (Math.abs(this.forwardSpeed) / (2*Math.PI*spec.wheelRadius)) * gears[clamp(this.gear-1,0,topGear-1)] * spec.finalDrive * 60;
        if (Math.max(this.rpm, predictedRpm) > spec.maxRpm * 0.84 && this.gear < topGear && this.throttleApplied > 0.2) {
          this.gear++;
          this.shiftCooldown = 0.26;
          this.justShifted = true;
        } else if (this.rpm < spec.maxRpm * 0.44 && this.gear > 1) {
          this.gear--;
          this.shiftCooldown = 0.24;
        }
      }
    }

    // Engine RPM computed from wheel speed + gear ratio
    const wheelCircumference = 2 * Math.PI * spec.wheelRadius;
    const gearRatio =
      this.gear === -1
        ? gears[0] * 1.1
        : this.gear === 0
        ? 0
        : gears[clamp(this.gear - 1, 0, topGear - 1)];

    const wheelRps = absFwd / wheelCircumference;
    const engineRpmFromWheels = wheelRps * gearRatio * spec.finalDrive * 60;
    const freeRevTarget = spec.idleRpm + this.throttleApplied * (spec.maxRpm - spec.idleRpm) * 0.6;
    const targetRpm = clamp(
      Math.max(spec.idleRpm, engineRpmFromWheels, this.forwardSpeed < 3 ? freeRevTarget * 0.65 : 0),
      spec.idleRpm,
      spec.maxRpm * 1.02
    );
    this.rpm = damp(this.rpm, targetRpm, 9.5, dt);

    // Longitudinal drive & braking force
    let longForce = 0;
    const rpmRatio = (this.rpm - spec.idleRpm) / (spec.maxRpm - spec.idleRpm);
    const torque = spec.peakTorqueNm * this.torqueCurve(rpmRatio);

    if (this.gear === -1) {
      // In auto mode, pressing brake/reverse reverses; pressing throttle brakes cleanly out of reverse
      if (manualTransmission) {
        if (this.forwardSpeed > -22) {
          longForce = -((torque * gearRatio * spec.finalDrive * 0.48) / spec.wheelRadius) * this.throttleApplied;
        }
      } else if (this.throttleApplied > 0.2 && this.forwardSpeed < -0.5) {
        longForce = spec.brakeForce * this.throttleApplied * 1.1;
      } else if (this.brakeApplied > 0.1 && this.forwardSpeed > -22) {
        longForce = -((torque * gearRatio * spec.finalDrive * 0.48) / spec.wheelRadius) * this.brakeApplied;
      }
      this.nitroActive = false;
    } else if (this.gear >= 1) {
      // Forward drive torque
      // Brake-throttle override: full brake must hold/ stop the car even with
      // the gas floored (previously brake force was gated to >0.4 m/s, so
      // W+S from standstill launched the car). Light trail-braking keeps
      // partial drive.
      const driveScale = clamp(1 - this.brakeApplied * 1.4, 0, 1);
      const driveMul = (this.shiftCooldown > 0.14 ? 0.35 : 1.0) * driveScale;
      const wheelDriveForce = ((torque * gearRatio * spec.finalDrive * 0.88) / spec.wheelRadius) * driveMul;
      // Drivetrain traction bonus
      const maxTractionForce = spec.mass * 9.81 * totalGrip * (spec.drivetrain === 'AWD' ? 1.15 : 0.96);
      const driveForce = Math.min(wheelDriveForce * this.throttleApplied, maxTractionForce);
      longForce += driveForce;

      // Extra low-speed arcade punch so acceleration feels thrilling
      if (absFwd < 12 && this.throttleApplied > 0.2) {
        longForce += this.throttleApplied * driveScale * spec.mass * (handlingMode === 'arcade' ? 3.2 : 1.6);
      }

      // Nitro boost & launch surge
      const wantsNitro = Boolean(input.nitro) && !this.nitroDepleted && this.nitro > 0.02 && this.throttleApplied > 0.1 && this.brakeApplied < 0.35;
      const launchSurging = this.launchBoostTimer > 0 && this.throttleApplied > 0.2;
      this.nitroActive = wantsNitro || launchSurging;
      if (wantsNitro) {
        longForce += spec.mass * 9.2;
        this.nitro = Math.max(0, this.nitro - dt * 0.28);
        if (this.nitro <= 0.02) this.nitroDepleted = true;
      } else if (launchSurging) {
        longForce += spec.mass * 7.4;
      } else {
        const recharge = this.isDrifting ? 0.16 : 0.045;
        this.nitro = Math.min(1, this.nitro + dt * recharge);
        if (this.nitroDepleted && this.nitro >= 0.25) this.nitroDepleted = false;
      }

      if (this.slipstreamActive && this.forwardSpeed > 20) {
        longForce += spec.mass * 2.25 * driveScale;
      }

      // Braking
      if (this.brakeApplied > 0.01 && this.forwardSpeed !== 0) {
        // Oppose motion in either direction; the nextFwd clamps below stop
        // the brake from pushing the car through zero into the other gear.
        longForce -=
          Math.sign(this.forwardSpeed) * spec.brakeForce * this.brakeApplied * (0.85 + 0.25 * assist.brakeAssist);
      }
    } else {
      this.nitroActive = false;
    }

    // Handbrake drag (never push a stopped car backwards!)
    if (input.handbrake && absFwd > 0.05) {
      longForce -= Math.sign(this.forwardSpeed) * spec.brakeForce * 0.58;
    }

    // Aerodynamic drag + rolling resistance (slipstream cuts aero drag cleanly)
    const downforce = spec.downforce * 0.65 * this.forwardSpeed * this.forwardSpeed;
    const slipDragMul = this.slipstreamActive ? 0.62 : 1.0;
    const aeroDrag = 0.5 * 1.225 * spec.dragCoefficient * 2.1 * this.forwardSpeed * absFwd * slipDragMul;
    const rollRes =
      absFwd > 0.08
        ? rollingDrag * (spec.mass * 9.81 + downforce) * Math.sign(this.forwardSpeed)
        : 0;
    longForce -= aeroDrag + rollRes;

    // Gentle engine braking when coasting
    if (this.throttleApplied < 0.05 && this.brakeApplied < 0.05 && absFwd > 1) {
      longForce -= Math.sign(this.forwardSpeed) * spec.mass * 1.35;
    }

    // Phase 2: gravity along slope (unit ground normal points downhill
    // horizontally). Uphill bleeds speed, downhill gains it; parked cars
    // on a grade roll unless braking. No slope force while airborne.
    const slopeAccelFwd = this.airborne ? 0 : 9.81 * clamp(groundNormalX * fwdX + groundNormalZ * fwdZ, -0.6, 0.6);
    if (this.brakeApplied < 0.25 && !input.handbrake) longForce += spec.mass * slopeAccelFwd;

    // Cornering yaw rate & lateral tire friction
    const effLateralGrip = input.handbrake ? totalGrip * 0.36 : totalGrip * (1 + assist.lateralAssist * 0.25);
    // Bicycle model already scales yaw with speed; the old extra /6.5 factor
    // made it ~v^2, so parking-speed turns barely rotated the car.
    const turnRadiusFactor = clamp(absFwd / 2.2, 0, 1);

    // Signed speed: reversing naturally inverts yaw (no sign flip at -0.2 m/s).
    const desiredYawRate =
      (this.steerAngle * clamp(this.forwardSpeed, -34, 34) / (spec.wheelbase * 1.38)) *
      (input.handbrake ? 1.42 : 1.0) *
      (0.84 + assist.driftAssist * 0.16) *
      turnRadiusFactor * (this.airborne ? 0.22 : 1);

    const maxYawByGrip =
      ((effLateralGrip * 9.81) / Math.max(absFwd, 7.5)) * (input.handbrake ? 1.35 : 1.08);
    const clampedYawRate = clamp(desiredYawRate, -maxYawByGrip, maxYawByGrip);
    // Countersteer & center-return feels sharper so slides catch cleanly without over-rotation
    const counterSteering =
      Math.abs(this.lateralSpeed) > 2.5 &&
      Math.sign(input.steer) !== 0 &&
      Math.sign(input.steer) === Math.sign(this.lateralSpeed);
    const yawDampRate = input.handbrake ? 6.5 : counterSteering ? 11.5 : 8.5;
    this.angularVelY = damp(this.angularVelY, clampedYawRate, yawDampRate, dt);
    this.yaw += this.angularVelY * dt;

    // Update forward acceleration
    const longAccel = longForce / spec.mass;
    let nextFwd = this.forwardSpeed + longAccel * dt;

    // Prevent creeping backwards when braking or handbraking to a stop in forward gear
    if (this.gear >= 1 && (this.brakeApplied > 0.05 || input.handbrake) && this.forwardSpeed >= 0 && nextFwd < 0) {
      nextFwd = 0;
    }
    if (this.gear >= 1 && (input.handbrake || this.brakeApplied > 0.05) && this.forwardSpeed <= 0 && nextFwd > 0) {
      nextFwd = 0;
    }

    // Clamp reverse speed
    if (nextFwd < -26) nextFwd = -26;

    // Lateral friction (resists sideways slip; relaxes during handbrake/high-grip-loss drifts)
    const latFrictionRate = this.airborne
      ? 0.25
      : input.handbrake
      ? 2.2
      : (4.8 + assist.stabilityControl * 5.2) * effLateralGrip;
    let nextLat = this.lateralSpeed * Math.exp(-latFrictionRate * dt);

    // Induce playful drift slide on hard steering + throttle or handbrake
    if (input.handbrake && absFwd > 8 && Math.abs(this.steerAngle) > 0.08) {
      nextLat -= Math.sign(this.steerAngle) * Math.min(9.5, absFwd * 0.28) * dt * 2.2;
    }

    // Clean stationary park-hold: when stopped and not actively commanding movement, lock velocity to zero
    const commandingMove =
      this.throttleApplied > 0.06 ||
      (this.gear === -1 && (manualTransmission ? this.throttleApplied > 0.06 : this.brakeApplied > 0.06));
    if (!commandingMove && Math.abs(slopeAccelFwd) < 0.35 && Math.abs(nextFwd) < 0.35 && Math.abs(nextLat) < 0.35) {
      nextFwd = 0;
      nextLat = 0;
      this.angularVelY = 0;
    }

    // Convert updated local velocities back to world X/Z
    const nSin = Math.sin(this.yaw);
    const nCos = Math.cos(this.yaw);
    this.vx = nSin * nextFwd + nCos * nextLat;
    this.vz = nCos * nextFwd - nSin * nextLat;

    // Integrate position
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Soft world boundary containment
    const bound = 1520;
    if (Math.abs(this.x) > bound) {
      this.x = Math.sign(this.x) * bound;
      if (Math.sign(this.vx)===Math.sign(this.x)) this.vx *= -0.35;
    }
    if (Math.abs(this.z) > bound) {
      this.z = Math.sign(this.z) * bound;
      if (Math.sign(this.vz)===Math.sign(this.z)) this.vz *= -0.35;
    }

    // Track ground height with hard floor contact (never sink below rising terrain or road slopes!)
    if (this.y > groundHeight + 0.08 || this.vy > 0.05) {
      this.airborne = true;
      this.vy -= 18.5 * dt;
      this.y += this.vy * dt;
      if (this.y <= groundHeight) {
        if (this.vy < -3.5) {
          this.justLanded = true;
          // Hard landing scrubs speed and compresses suspension (Phase 2).
          const scrub = 1 - clamp((-this.vy - 3.5) * 0.022, 0, 0.2);
          this.vx *= scrub; this.vz *= scrub;
          this.suspCompressions = [0.1, 0.1, 0.1, 0.1];
        }
        this.y = groundHeight;
        this.vy = 0;
        this.airborne = false;
      }
    } else if (this.y <= groundHeight) {
      this.y = groundHeight;
      this.vy = 0;
      this.airborne = false;
    } else {
      this.y = Math.max(groundHeight, lerp(this.y, groundHeight, Math.min(1, dt * 20)));
      this.vy = 0;
      this.airborne = false;
    }

    const localNormX = groundNormalX * nCos - groundNormalZ * nSin;
    const localNormZ = groundNormalX * nSin + groundNormalZ * nCos;
    if (this.airborne) {
      // Subtle nose pitch proportional to vertical air velocity
      this.groundPitchRad = damp(this.groundPitchRad, clamp(-this.vy * 0.025, -0.26, 0.24), 6, dt);
      this.groundRollRad = damp(this.groundRollRad, 0, 4, dt);
    } else {
      this.groundPitchRad = damp(this.groundPitchRad, clamp(localNormZ * 0.65, -0.35, 0.35), 10, dt);
      this.groundRollRad = damp(this.groundRollRad, clamp(-localNormX * 0.65, -0.3, 0.3), 10, dt);
    }

    // Dynamic body weight transfer (pitch under accel/brake, roll under cornering)
    const safeDt = Math.max(0.001, dt);
    const fwdG = (nextFwd - this.lastForwardSpeed) / safeDt / 9.81;
    const latG = ((nextLat - this.lastLateralSpeed) / safeDt + nextFwd * this.angularVelY) / 9.81;
    this.lastForwardSpeed = nextFwd;
    this.lastLateralSpeed = nextLat;

    const suspFlex = 48 / spec.suspensionStiffness;
    this.pitchRad = damp(this.pitchRad, clamp(-fwdG * 0.035 * suspFlex, -0.065, 0.055), 8.5, dt);
    this.rollRad = damp(this.rollRad, clamp(latG * 0.042 * suspFlex, -0.075, 0.075), 8.5, dt);

    // 4-corner spring-damper wheel suspension (combines weight transfer + real terrain corner heights!)
    const frontComp = clamp(-this.pitchRad * 1.4, -0.08, 0.08);
    const rearComp = clamp(this.pitchRad * 1.4, -0.08, 0.08);
    const leftComp = clamp(this.rollRad * 1.3, -0.08, 0.08);
    const rightComp = clamp(-this.rollRad * 1.3, -0.08, 0.08);
    const targets: [number, number, number, number] = [
      frontComp + leftComp,
      frontComp + rightComp,
      rearComp + leftComp,
      rearComp + rightComp,
    ];
    const springK = Math.min(180, spec.suspensionStiffness * 2.2);
    const damperC = Math.min(26, spec.suspensionDamping * 2.1);
    for (let c = 0; c < 4; c++) {
      let wheelDelta = 0;
      if (wheelGroundHeights) {
        wheelDelta = Number.isFinite(wheelGroundHeights[c])
          ? clamp((wheelGroundHeights[c] - groundHeight) * 0.65, -0.1, 0.1)
          : 0;
      }
      const target = targets[c] + wheelDelta;
      const force = (target - this.suspCompressions[c]) * springK - this.suspVel[c] * damperC;
      this.suspVel[c] = clamp(this.suspVel[c] + force * dt, -3, 3);
      this.suspCompressions[c] = clamp(this.suspCompressions[c] + this.suspVel[c] * dt, -0.12, 0.12);
    }

    // Wheel spin & telemetry
    this.forwardSpeed = nextFwd;
    this.lateralSpeed = nextLat;
    this.speedKmh = Math.abs(nextFwd) * 3.6;
    // Wrap unbounded angles so float32 render rotation stays precise on
    // long sessions (interpolation uses lerpAngle, wrap-safe).
    this.wheelSpinRad = (this.wheelSpinRad + (nextFwd / spec.wheelRadius) * dt) % (Math.PI * 2);
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));

    const speedMag = Math.hypot(this.vx, this.vz);
    if (speedMag > 4.5) {
      this.driftAngleDeg = Math.abs((Math.atan2(this.lateralSpeed, Math.max(2, Math.abs(nextFwd))) * 180) / Math.PI);
    } else {
      this.driftAngleDeg = 0;
    }
    this.isDrifting = this.driftAngleDeg > 11 && speedMag > 6.5;
    this.tireSlip = clamp(
      (this.driftAngleDeg / 28) + (input.handbrake && absFwd > 5 ? 0.65 : 0) + (this.brakeApplied > 0.7 && absFwd > 15 ? 0.35 : 0),
      0,
      1
    );
  }

  public applyStaticCollision(nx: number, nz: number, penetration: number, localHitX: number, localHitZ: number): void {
    if (!Number.isFinite(nx) || !Number.isFinite(nz) || !Number.isFinite(penetration) || penetration <= 0) return;
    const nLen = Math.hypot(nx, nz);
    if (nLen < 0.0001) return;
    nx /= nLen;
    nz /= nLen;
    this.x += nx * penetration;
    this.z += nz * penetration;
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) {
      const restitution = 0.28;
      this.vx -= (1 + restitution) * vn * nx;
      this.vz -= (1 + restitution) * vn * nz;
      // Friction slide along wall
      this.vx *= 0.86;
      this.vz *= 0.86;
      this.lastImpactIntensity = Math.abs(vn);
      this.lastImpactLocalX = localHitX;
      this.lastImpactLocalZ = localHitZ;
    }
  }
}
