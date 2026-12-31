import * as THREE from 'three';
import { BaseVehicleSpec, BrandDesignId } from './VehicleConfig';

/**
 * Modular, brand-authentic 3D car interior system.
 * Built ONLY for hero vehicles (player car & garage showcase car) so traffic/AI stay zero-overhead.
 * Coordinate convention: +Z = forward, +Y = up, +X = driver left (LHD).
 */
export class VehicleInterior {
  public readonly group = new THREE.Group();
  public readonly steeringPivot = new THREE.Group();
  public readonly driverEyeLocal: THREE.Vector3;
  public readonly dashCamLocal: THREE.Vector3;
  public readonly interiorLookTarget: THREE.Vector3;

  private upholsteryMat: THREE.MeshStandardMaterial;
  private dashMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private metalMat: THREE.MeshStandardMaterial;
  private carbonMat: THREE.MeshStandardMaterial;
  private screenMat: THREE.MeshBasicMaterial;
  private shiftLeds: THREE.MeshBasicMaterial[] = [];

  private clusterCanvas: HTMLCanvasElement;
  private clusterCtx: CanvasRenderingContext2D;
  private clusterTex: THREE.CanvasTexture;
  private designId: BrandDesignId;
  private accentHex = '#f59e0b';
  private lastDrawTime = -1;
  private elapsed = 0;

  constructor(spec: BaseVehicleSpec, interiorColor: string, accentColor: string) {
    this.designId = spec.designId;
    this.accentHex = accentColor;

    const L = spec.length;
    const W = spec.width;
    const H = spec.height;
    const arch = spec.bodyArchetype;
    const isMid = spec.silhouette === 'supercar' || spec.silhouette === 'hypercar';
    const isTallTruck =
      arch === 'semitruck' ||
      arch === 'bus' ||
      arch === 'cargovan' ||
      arch === 'ambulance' ||
      arch === 'swat' ||
      arch === 'bulldozer';

    let yBase = spec.wheelRadius * 0.72;
    let floorY = yBase + 0.16;
    let beltY = yBase + H * 0.44;
    let roofY = yBase + H * 0.76;
    let cabW = W * 0.76;
    let dashZ = isMid ? 0.56 : 0.44;
    let cabFloorLen = L * 0.48;
    let bulkheadZ = isMid ? -0.42 : -0.64;

    if (arch === 'bus') {
      floorY = 0.65;
      beltY = H * 0.48;
      roofY = H * 0.92;
      cabW = W * 0.86;
      dashZ = L * 0.45;
      cabFloorLen = 1.6;
      bulkheadZ = L * 0.45 - 1.3;
    } else if (arch === 'semitruck') {
      floorY = spec.wheelRadius + 0.45;
      beltY = H * 0.64;
      roofY = H * 0.94;
      cabW = W * 0.82;
      dashZ = 0.14 * L;
      cabFloorLen = 1.4;
      bulkheadZ = -0.05 * L;
    } else if (arch === 'cargovan' || arch === 'ambulance' || arch === 'swat') {
      floorY = spec.wheelRadius + 0.25;
      beltY = H * 0.54;
      roofY = H * (arch === 'ambulance' ? 0.8 : 0.92);
      cabW = W * 0.82;
      dashZ = 0.26 * L;
      cabFloorLen = 1.35;
      bulkheadZ = 0.08 * L;
    } else if (arch === 'bulldozer') {
      floorY = 0.88;
      beltY = 1.52;
      roofY = H - 0.14;
      cabW = W * 0.5;
      dashZ = -0.42;
      cabFloorLen = 1.1;
      bulkheadZ = -1.42;
    } else if (arch === 'wrangler' || arch === 'baja' || arch === 'dually' || arch === 'truck6x6' || arch === 'luxsuv') {
      floorY = spec.wheelRadius * 0.8 + 0.24;
      beltY = H * 0.56;
      roofY = H * 0.9;
      cabW = W * 0.78;
      dashZ = 0.12 * L;
      cabFloorLen = 1.4;
      bulkheadZ = -0.22 * L;
    } else if (isTallTruck) {
      floorY = spec.wheelRadius + 0.25;
    }

    const steerZ = dashZ - 0.28;
    const steerX = cabW * 0.24;
    const steerY = beltY + 0.08;

    // Driver eye & dash cam positions tailored to each brand's cabin dimensions
    this.driverEyeLocal = new THREE.Vector3(steerX, roofY - 0.15, steerZ - 0.42);
    this.dashCamLocal = new THREE.Vector3(steerX, beltY + 0.24, steerZ + 0.08);
    this.interiorLookTarget = new THREE.Vector3(steerX * 0.45, beltY + 0.07, dashZ + 0.1);

    this.upholsteryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(interiorColor),
      roughness: 0.76,
      metalness: 0.05,
    });
    this.dashMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(interiorColor).multiplyScalar(0.58),
      roughness: 0.68,
      metalness: 0.12,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentColor),
      emissive: new THREE.Color(accentColor),
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.4,
    });
    this.metalMat = new THREE.MeshStandardMaterial({
      color: 0xbac3cf,
      metalness: 0.88,
      roughness: 0.26,
    });
    this.carbonMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      metalness: 0.35,
      roughness: 0.32,
    });

    // Live procedural digital/analog instrument cluster texture
    this.clusterCanvas = document.createElement('canvas');
    this.clusterCanvas.width = 512;
    this.clusterCanvas.height = 192;
    this.clusterCtx = this.clusterCanvas.getContext('2d')!;
    this.clusterTex = new THREE.CanvasTexture(this.clusterCanvas);
    this.clusterTex.colorSpace = THREE.SRGBColorSpace;
    this.screenMat = new THREE.MeshBasicMaterial({ map: this.clusterTex });

    // 1. Tub floor & dark rear bulkhead
    const tubFloor = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.05, cabFloorLen), this.dashMat);
    tubFloor.position.set(0, floorY, (dashZ + bulkheadZ) * 0.5);
    this.group.add(tubFloor);

    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(cabW, Math.max(0.4, roofY - floorY - 0.04), 0.08), this.dashMat);
    bulkhead.position.set(0, (floorY + roofY) * 0.5, bulkheadZ);
    this.group.add(bulkhead);

    // 2. Sculpted Door Cards + Armrests + Contrast Trim
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, beltY - floorY + 0.04, 1.18), this.upholsteryMat);
      door.position.set(side * (cabW * 0.5 - 0.03), (floorY + beltY) * 0.5, 0.0);
      this.group.add(door);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.92), this.accentMat);
      trim.position.set(side * (cabW * 0.5 - 0.035), beltY - 0.06, 0.05);
      this.group.add(trim);
    }

    // 3. Sculpted Dual Bucket Seats (driver + passenger) with side bolsters & headrests
    this.buildSeats(cabW, floorY, beltY, steerX, isMid ? -0.18 : -0.32);

    // 4. Brand-Specific Dashboard, Gauge Cluster & Center Console
    this.buildDashboard(cabW, floorY, beltY, dashZ, steerX, steerY, spec.designId);

    // 5. Brand-Specific Steering Wheel & Paddle Shifters
    this.steeringPivot.position.set(steerX, steerY, steerZ);
    this.steeringPivot.rotation.x = -0.32;
    this.buildSteeringWheel(spec.designId);
    this.group.add(this.steeringPivot);

    // 6. Subtle Roll Cage for Rally, Hyper, and GT4 RS
    if (spec.designId === 'rally' || spec.designId === 'hyper' || spec.designId === 'porsche') {
      const cageMat = spec.designId === 'rally' ? this.metalMat : this.accentMat;
      const barGeo = new THREE.CylinderGeometry(0.022, 0.022, roofY - floorY, 6);
      const backZ = isMid ? -0.34 : -0.56;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(barGeo, cageMat);
        post.position.set(side * (cabW * 0.42), (floorY + roofY) * 0.5, backZ);
        this.group.add(post);
      }
      const cross = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, cabW * 0.84, 6),
        cageMat
      );
      cross.rotation.z = Math.PI / 2;
      cross.position.set(0, roofY - 0.14, backZ);
      this.group.add(cross);
    }

    // 7. A-Pillars, Windshield Header & Rearview Mirror (framing real cockpit view)
    const pillarLen = Math.hypot(roofY - beltY + 0.04, 0.36);
    const pillarGeo = new THREE.BoxGeometry(0.055, pillarLen, 0.06);
    for (const side of [-1, 1]) {
      const ap = new THREE.Mesh(pillarGeo, this.dashMat);
      ap.position.set(side * (cabW * 0.46), (beltY + roofY) * 0.5, dashZ - 0.06);
      ap.rotation.x = -0.78;
      ap.rotation.z = side * 0.14;
      this.group.add(ap);
    }

    // Rearview mirror stem + glass
    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.08, 0.03), this.carbonMat);
    mirrorStem.position.set(0, roofY - 0.07, dashZ - 0.24);
    const mirrorBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.058, 0.028), this.carbonMat);
    mirrorBody.position.set(0, roofY - 0.11, dashZ - 0.25);
    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.046),
      new THREE.MeshStandardMaterial({ color: 0x3b4d63, metalness: 0.95, roughness: 0.08 })
    );
    mirrorGlass.rotation.y = Math.PI;
    mirrorGlass.position.set(0, roofY - 0.11, dashZ - 0.266);
    this.group.add(mirrorStem, mirrorBody, mirrorGlass);

    // 8. Footwell Aluminum Pedals
    for (const [px, ph] of [
      [steerX - 0.12, 0.12], // throttle
      [steerX, 0.09], // brake
    ]) {
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.065, ph, 0.02), this.metalMat);
      pedal.position.set(px, floorY + 0.12, dashZ + 0.1);
      pedal.rotation.x = -0.45;
      this.group.add(pedal);
    }

    // Initial render of instrument cluster canvas
    this.drawCluster(900, 8000, 0, 1);
  }

  private buildSeats(cabW: number, floorY: number, beltY: number, steerX: number, seatZ: number): void {
    const baseGeo = new THREE.BoxGeometry(0.46, 0.1, 0.48);
    const backGeo = new THREE.BoxGeometry(0.44, 0.54, 0.09);
    const bolsterGeo = new THREE.BoxGeometry(0.08, 0.44, 0.16);
    const headGeo = new THREE.BoxGeometry(0.22, 0.16, 0.1);
    const stripeGeo = new THREE.BoxGeometry(0.08, 0.42, 0.095);

    for (const sx of [steerX, -steerX]) {
      const seat = new THREE.Group();
      seat.position.set(sx, floorY + 0.07, seatZ);

      const base = new THREE.Mesh(baseGeo, this.upholsteryMat);
      const back = new THREE.Mesh(backGeo, this.upholsteryMat);
      back.position.set(0, 0.28, -0.2);
      back.rotation.x = -0.18;

      const accent = new THREE.Mesh(stripeGeo, this.accentMat);
      accent.position.set(0, 0.27, -0.19);
      accent.rotation.x = -0.18;

      const head = new THREE.Mesh(headGeo, this.upholsteryMat);
      head.position.set(0, Math.min(0.62, beltY - floorY + 0.28), -0.26);

      seat.add(base, back, accent, head);
      for (const s of [-1, 1]) {
        const bol = new THREE.Mesh(bolsterGeo, this.upholsteryMat);
        bol.position.set(s * 0.22, 0.22, -0.16);
        bol.rotation.x = -0.18;
        seat.add(bol);
      }
      this.group.add(seat);
    }
  }

  private buildDashboard(
    cabW: number,
    floorY: number,
    beltY: number,
    dashZ: number,
    steerX: number,
    steerY: number,
    design: BrandDesignId
  ): void {
    // Upper cowl pad
    const dashDeck = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.06, 0.22, 0.44), this.dashMat);
    dashDeck.position.set(0, beltY + 0.02, dashZ);
    this.group.add(dashDeck);

    // Contrasting leather/stitch fascia strip across passenger dash
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.14, 0.032, 0.06), this.accentMat);
    fascia.position.set(0, beltY + 0.025, dashZ - 0.22);
    this.group.add(fascia);

    // Carbon/upholstery center console tunnel
    const consoleW = design === 'lambo' || design === 'hyper' ? 0.24 : 0.28;
    const consoleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(consoleW, beltY - floorY - 0.05, 0.96),
      design === 'hyper' || design === 'ferrari' || design === 'lambo' ? this.carbonMat : this.dashMat
    );
    consoleMesh.position.set(0, (floorY + beltY) * 0.5 - 0.02, dashZ - 0.46);
    this.group.add(consoleMesh);

    // Brand-signature instrument cluster binnacle + screen!
    if (design === 'bmw') {
      // Wide floating curved dual-screen BMW iDrive panel
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.15, 0.035), this.carbonMat);
      frame.position.set(steerX - 0.12, steerY + 0.13, dashZ - 0.15);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.125), this.screenMat);
      scr.rotation.y = Math.PI;
      scr.position.set(steerX - 0.12, steerY + 0.13, dashZ - 0.17);
      this.group.add(frame, scr);
    } else if (design === 'lambo') {
      // Fighter-jet sharp angular binnacle + red flip start button!
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.14), this.carbonMat);
      hood.position.set(steerX, steerY + 0.13, dashZ - 0.14);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.115), this.screenMat);
      scr.rotation.y = Math.PI;
      scr.position.set(steerX, steerY + 0.12, dashZ - 0.215);
      const flipCover = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.028, 0.065),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.45, roughness: 0.25 })
      );
      flipCover.position.set(0, beltY - 0.02, dashZ - 0.28);
      this.group.add(hood, scr, flipCover);
    } else if (design === 'gtr') {
      // Classic GT-R gauge pod + angled center Multi-Function Display
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.15, 0.13), this.dashMat);
      hood.position.set(steerX, steerY + 0.12, dashZ - 0.14);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.11), this.screenMat);
      scr.rotation.y = Math.PI;
      scr.position.set(steerX, steerY + 0.12, dashZ - 0.21);
      const mfdFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.04), this.carbonMat);
      mfdFrame.position.set(0, beltY + 0.08, dashZ - 0.2);
      const mfdScr = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.095), this.screenMat);
      mfdScr.rotation.y = Math.PI;
      mfdScr.position.set(0, beltY + 0.08, dashZ - 0.222);
      this.group.add(hood, scr, mfdFrame, mfdScr);
    } else if (design === 'rally') {
      // Rally boost pod mounted high on center dash + wide analog gauge binnacle
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.12), this.dashMat);
      hood.position.set(steerX, steerY + 0.12, dashZ - 0.14);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.11), this.screenMat);
      scr.rotation.y = Math.PI;
      scr.position.set(steerX, steerY + 0.12, dashZ - 0.205);
      // Center triple gauge pod
      for (const ox of [-0.085, 0, 0.085]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.07, 12), this.carbonMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(ox, beltY + 0.155, dashZ - 0.14);
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.029, 12), this.accentMat);
        face.rotation.y = Math.PI;
        face.position.set(ox, beltY + 0.155, dashZ - 0.177);
        this.group.add(pod, face);
      }
      this.group.add(hood, scr);
    } else if (design === 'mustang') {
      // Twin-eyebrow retro muscle dash hood
      for (const ex of [steerX, -steerX]) {
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.28), this.dashMat);
        brow.position.set(ex, beltY + 0.14, dashZ - 0.04);
        this.group.add(brow);
      }
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), this.screenMat);
      scr.rotation.y = Math.PI;
      scr.position.set(steerX, steerY + 0.11, dashZ - 0.18);
      this.group.add(scr);
    } else {
      // Sculpted Porsche / Ferrari / Hyper binnacle hood
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.155, 0.14), this.dashMat);
      hood.position.set(steerX, steerY + 0.125, dashZ - 0.13);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.118), this.screenMat);
      scr.rotation.y = Math.PI;
      scr.position.set(steerX, steerY + 0.12, dashZ - 0.205);
      this.group.add(hood, scr);
    }

    // Center shifter stalk (rally sequential / classic knob / paddle selector)
    const stalkH = design === 'rally' ? 0.28 : design === 'porsche' || design === 'mustang' ? 0.14 : 0.07;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, stalkH, 8), this.metalMat);
    stalk.position.set(0, beltY - 0.08 + stalkH * 0.5, dashZ - 0.36);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), this.accentMat);
    knob.position.set(0, beltY - 0.08 + stalkH, dashZ - 0.36);
    this.group.add(stalk, knob);
  }

  private buildSteeringWheel(design: BrandDesignId): void {
    const isYoke = design === 'lambo' || design === 'hyper' || design === 'ferrari';
    const rimRadius = isYoke ? 0.135 : 0.148;
    const rimTube = design === 'bmw' || design === 'gtr' ? 0.022 : 0.017;

    if (isYoke) {
      // Squared carbon racing wheel / F1-style yoke
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.026, 0.026), this.carbonMat);
      top.position.y = 0.105;
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.026, 0.026), this.carbonMat);
      bot.position.y = -0.105;
      for (const s of [-1, 1]) {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.21, 0.032), this.upholsteryMat);
        grip.position.x = s * 0.125;
        this.steeringPivot.add(grip);
      }
      this.steeringPivot.add(top, bot);

      // Ferrari/Hyper upper LED RPM shift bar embedded on wheel rim!
      for (let i = 0; i < 5; i++) {
        const ledMat = new THREE.MeshBasicMaterial({ color: 0x222730 });
        this.shiftLeds.push(ledMat);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.011, 0.012), ledMat);
        led.position.set(-0.056 + i * 0.028, 0.112, -0.016);
        this.steeringPivot.add(led);
      }
    } else {
      // Classic sculpted round wheel (Porsche, GT-R, Mustang, BMW, Rally)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, rimTube, 10, 24), this.upholsteryMat);
      this.steeringPivot.add(rim);

      // 12 o'clock centering stripe (rally/GT-R/BMW)
      if (design === 'rally' || design === 'gtr' || design === 'bmw' || design === 'porsche') {
        const mark = new THREE.Mesh(new THREE.BoxGeometry(0.024, rimTube * 2.2, rimTube * 2.2), this.accentMat);
        mark.position.set(0, rimRadius, 0);
        this.steeringPivot.add(mark);
      }
    }

    // Center horn boss + brand accent badge
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.04, 14), this.carbonMat);
    boss.rotation.x = Math.PI / 2;
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.046, 12), this.accentMat);
    badge.rotation.x = Math.PI / 2;
    this.steeringPivot.add(boss, badge);

    // 3 sculpted spokes
    for (const s of [-1, 1]) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.026, 0.018), this.metalMat);
      spoke.position.set(s * 0.072, -0.008, 0.002);
      spoke.rotation.z = s * 0.08;
      this.steeringPivot.add(spoke);
    }
    const lowSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.018), this.metalMat);
    lowSpoke.position.set(0, -0.072, 0.002);
    this.steeringPivot.add(lowSpoke);

    // Ferrari signature red Manettino switch dial on wheel lower right
    if (design === 'ferrari') {
      const man = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.026, 10),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      man.rotation.x = Math.PI / 2;
      man.position.set(-0.058, -0.042, -0.015);
      this.steeringPivot.add(man);
    }

    // Oversized paddle shifters behind wheel
    if (design !== 'mustang' && design !== 'porsche') {
      for (const s of [-1, 1]) {
        const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.088, 0.008), this.metalMat);
        paddle.position.set(s * 0.092, 0.01, 0.032);
        this.steeringPivot.add(paddle);
      }
    }
  }

  public applyColors(interiorColor: string, accentColor: string): void {
    this.accentHex = accentColor;
    this.upholsteryMat.color.set(interiorColor);
    this.dashMat.color.set(interiorColor).multiplyScalar(0.58);
    this.accentMat.color.set(accentColor);
    this.accentMat.emissive.set(accentColor);
    this.lastDrawTime = -1; // force redraw
  }

  public update(dt: number, steerAngle: number, rpm: number, maxRpm: number, speedKmh: number, gear: number): void {
    this.elapsed += dt;
    this.steeringPivot.rotation.z = -steerAngle * 2.4;

    const ratio = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
    // Update embedded steering wheel LED shift bar
    for (let i = 0; i < this.shiftLeds.length; i++) {
      const thresh = 0.56 + i * 0.085;
      if (ratio >= thresh) {
        this.shiftLeds[i].color.setHex(i >= 3 ? 0xef4444 : i >= 2 ? 0xf59e0b : 0x22c55e);
      } else {
        this.shiftLeds[i].color.setHex(0x1f242c);
      }
    }

    // Redraw cockpit gauge canvas at ~12Hz for smooth live gauges with minimal GPU upload
    if (this.lastDrawTime < 0 || this.elapsed - this.lastDrawTime > 0.085) {
      this.lastDrawTime = this.elapsed;
      this.drawCluster(rpm, maxRpm, speedKmh, gear);
    }
  }

  private drawCluster(rpm: number, maxRpm: number, speedKmh: number, gear: number): void {
    const ctx = this.clusterCtx;
    const W = 512;
    const H = 192;
    const rpmRatio = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
    const gearStr = gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear);

    ctx.fillStyle = '#090c11';
    ctx.fillRect(0, 0, W, H);

    // Subtle glowing accent hairline
    ctx.fillStyle = this.accentHex;
    ctx.fillRect(0, 0, W, 3);

    if (this.designId === 'bmw') {
      // Curved M-sport dual digital telemetry ribbon
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(24, 18, 12, 10);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(38, 18, 12, 10);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(52, 18, 12, 10);

      // Sweeping RPM bar
      const segs = 22;
      for (let i = 0; i < segs; i++) {
        const active = i / segs <= rpmRatio;
        ctx.fillStyle = active ? (i > 17 ? '#ef4444' : this.accentHex) : '#1e2430';
        ctx.fillRect(24 + i * 21, 134, 16, 26);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 62px monospace';
      ctx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 28, 102);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('KM/H', 150, 98);

      ctx.fillStyle = this.accentHex;
      ctx.font = 'bold 68px monospace';
      ctx.fillText(gearStr, 398, 106);
      ctx.font = '18px monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`${Math.round(rpm / 100) * 100} RPM`, 250, 96);
    } else if (this.designId === 'ferrari' || this.designId === 'porsche') {
      // Iconic oversized central analog tachometer (yellow for Ferrari, crisp accent for Porsche)
      const cx = W * 0.5;
      const cy = H * 0.56;
      const r = 74;

      if (this.designId === 'ferrari') {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#eab308';
        ctx.fill();
      } else {
        // Flanking classic Porsche mini dials
        for (const dx of [-135, 135]) {
          ctx.beginPath();
          ctx.arc(cx + dx, cy + 6, 48, 0, Math.PI * 2);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#11151d';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // Tick marks
      for (let i = 0; i <= 9; i++) {
        const a = Math.PI * 0.78 + (i / 9) * Math.PI * 1.44;
        const x1 = cx + Math.cos(a) * (r - 12);
        const y1 = cy + Math.sin(a) * (r - 12);
        const x2 = cx + Math.cos(a) * (r - 4);
        const y2 = cy + Math.sin(a) * (r - 4);
        ctx.strokeStyle = i >= 8 ? '#dc2626' : this.designId === 'ferrari' ? '#0f172a' : '#e2e8f0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Live rotating needle
      const na = Math.PI * 0.78 + rpmRatio * Math.PI * 1.44;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
      ctx.stroke();

      ctx.fillStyle = this.designId === 'ferrari' ? '#0f172a' : '#f8fafc';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(gearStr, cx, cy + 44);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(`${Math.round(speedKmh)}`, 36, 108);
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('KM/H', 36, 130);
      ctx.textAlign = 'right';
      ctx.fillStyle = this.accentHex;
      ctx.font = 'bold 22px monospace';
      ctx.fillText(`${(rpm / 1000).toFixed(1)}K`, W - 36, 114);
      ctx.textAlign = 'left';
    } else if (this.designId === 'gtr') {
      // GT-R left tach dial + right glowing multi-function telemetry graphs
      ctx.beginPath();
      ctx.arc(118, 104, 68, 0, Math.PI * 2);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.stroke();
      const na = Math.PI * 0.75 + rpmRatio * Math.PI * 1.5;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(118, 104);
      ctx.lineTo(118 + Math.cos(na) * 56, 104 + Math.sin(na) * 56);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(`${Math.round(speedKmh)}`, 84, 152);

      // Right-hand telemetry readout bars
      const bars: Array<[string, number, string]> = [
        ['BOOST', Math.min(1, rpmRatio * 1.1), '#ef4444'],
        ['OIL T', 0.62, '#f59e0b'],
        ['LOAD', rpmRatio, '#38bdf8'],
      ];
      bars.forEach(([label, val, col], idx) => {
        const by = 42 + idx * 42;
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(label, 232, by + 16);
        ctx.fillStyle = '#1e2430';
        ctx.fillRect(298, by, 180, 20);
        ctx.fillStyle = col;
        ctx.fillRect(298, by, 180 * val, 20);
      });
      ctx.fillStyle = this.accentHex;
      ctx.font = 'bold 42px monospace';
      ctx.fillText(`G${gearStr}`, 192, 62);
    } else {
      // Angular fighter-jet / motorsport digital TFT (Lambo, Hyper, Rally, Mustang)
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(32, 148);
      ctx.lineTo(148, 36);
      ctx.lineTo(480, 36);
      ctx.stroke();

      ctx.strokeStyle = rpmRatio > 0.85 ? '#ef4444' : this.accentHex;
      ctx.lineWidth = 10;
      ctx.beginPath();
      if (rpmRatio < 0.35) {
        const t = rpmRatio / 0.35;
        ctx.moveTo(32, 148);
        ctx.lineTo(32 + 116 * t, 148 - 112 * t);
      } else {
        const t = (rpmRatio - 0.35) / 0.65;
        ctx.moveTo(32, 148);
        ctx.lineTo(148, 36);
        ctx.lineTo(148 + 332 * t, 36);
      }
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 74px monospace';
      ctx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 138, 128);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('KM/H', 292, 124);

      ctx.fillStyle = this.accentHex;
      ctx.font = 'bold 80px monospace';
      ctx.fillText(gearStr, 398, 134);
    }

    this.clusterTex.needsUpdate = true;
  }

  public dispose(): void {
    this.clusterTex.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
