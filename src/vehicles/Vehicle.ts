import * as THREE from 'three';
import { VehicleCustomization } from '../game/types';
import { BaseVehicleSpec } from './VehicleConfig';
import { VehicleDamage } from './VehicleDamage';

export interface WheelVisual {
  pivot: THREE.Group; // steers on Y
  spinGroup: THREE.Group; // rotates on X
  mesh: THREE.Group;
  restLocalPos: THREE.Vector3;
  isFront: boolean;
}

export class VehicleMesh {
  public readonly root: THREE.Group;
  public readonly bodyGroup: THREE.Group;
  public readonly wheels: WheelVisual[] = [];
  public readonly damage = new VehicleDamage();
  public steeringWheel: THREE.Mesh | null = null;
  public headlightMats: THREE.MeshStandardMaterial[] = [];
  public taillightMats: THREE.MeshStandardMaterial[] = [];
  public policeBarLeft: THREE.MeshStandardMaterial | null = null;
  public policeBarRight: THREE.MeshStandardMaterial | null = null;
  public headlightSpot: THREE.SpotLight | null = null;

  private bodyPaintMat: THREE.MeshPhysicalMaterial;
  private glassMat: THREE.MeshPhysicalMaterial;
  private trimMat: THREE.MeshStandardMaterial;
  private rimMat: THREE.MeshStandardMaterial;
  private caliperMat: THREE.MeshStandardMaterial;
  private frontBumper: THREE.Mesh;
  private rearBumper: THREE.Mesh;
  private hoodMesh: THREE.Mesh;
  private spoilerGroup: THREE.Group;
  private bodyKitGroup: THREE.Group;
  private shadowPlane: THREE.Mesh;
  private spec: BaseVehicleSpec;
  private customization: VehicleCustomization;
  private hasSpotLight: boolean;
  private flashTimer = 0;

  constructor(
    spec: BaseVehicleSpec,
    customization: VehicleCustomization,
    contactShadowTex: THREE.CanvasTexture,
    options?: { isPlayer?: boolean; castShadow?: boolean }
  ) {
    this.spec = spec;
    this.customization = { ...customization, upgrades: { ...customization.upgrades } };
    this.hasSpotLight = Boolean(options?.isPlayer);
    const castShadow = options?.castShadow !== false;

    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    // Materials with calibrated PBR roughness/metalness contrast
    this.bodyPaintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(customization.paintColor),
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25,
    });

    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1118,
      metalness: 0.1,
      roughness: 0.06,
      transparent: true,
      opacity: 0.55 + customization.windowTint * 0.4,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    });

    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x15181e,
      metalness: 0.25,
      roughness: 0.72,
    });

    this.rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(customization.rimColor),
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 1.3,
    });

    this.caliperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentColor),
      metalness: 0.4,
      roughness: 0.32,
    });

    const L = spec.length;
    const W = spec.width;
    const H = spec.height;
    const yBase = spec.wheelRadius + 0.08;

    // Contact shadow plane grounded under chassis
    const shadowGeo = new THREE.PlaneGeometry(W * 1.48, L * 1.22);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowPlane.position.y = 0.04;
    this.root.add(this.shadowPlane);

    // 1. Primary sculpted chassis hull (extruded side profile for sleek silhouette!)
    const chassisShape = this.buildSideProfile(spec);
    const chassisWidth = W - 0.12;
    const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
      depth: chassisWidth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    // Center on X and align forward to +Z
    chassisGeo.translate(0, 0, -chassisWidth / 2);
    chassisGeo.rotateY(-Math.PI / 2);
    const chassisMesh = new THREE.Mesh(chassisGeo, this.bodyPaintMat);
    chassisMesh.position.y = yBase - 0.12;
    chassisMesh.castShadow = castShadow;
    chassisMesh.receiveShadow = true;
    this.bodyGroup.add(chassisMesh);

    // 2. Dark underbody sill / skirt plate
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(W - 0.08, 0.12, L - 0.3),
      this.trimMat
    );
    floorMesh.position.set(0, yBase - 0.06, 0);
    floorMesh.castShadow = castShadow;
    this.bodyGroup.add(floorMesh);

    // 3. Sculpted hood panel (visual damage target)
    const hoodLen = L * (spec.silhouette === 'hypercar' || spec.silhouette === 'supercar' ? 0.3 : 0.34);
    this.hoodMesh = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.78, 0.06, hoodLen),
      this.bodyPaintMat
    );
    this.hoodMesh.position.set(0, yBase + H * 0.37, L * 0.25);
    this.hoodMesh.rotation.x = 0.11;
    this.hoodMesh.castShadow = castShadow;
    this.bodyGroup.add(this.hoodMesh);

    // 4. Greenhouse canopy / cabin glass
    const cabinLen = L * (spec.silhouette === 'hypercar' ? 0.42 : spec.silhouette === 'supercar' ? 0.44 : spec.silhouette === 'muscle' ? 0.42 : 0.48);
    const cabinGeo = new THREE.BoxGeometry(W * 0.79, H * 0.36, cabinLen);
    const cabinMesh = new THREE.Mesh(cabinGeo, this.glassMat);
    const cabinZ = spec.silhouette === 'supercar' || spec.silhouette === 'hypercar' ? 0.06 : -0.18;
    cabinMesh.position.set(0, yBase + H * 0.56, cabinZ);
    cabinMesh.castShadow = castShadow;
    this.bodyGroup.add(cabinMesh);

    // Roof cap painted
    const roofMesh = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.72, 0.065, cabinLen * 0.62),
      spec.silhouette === 'police' ? new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28, metalness: 0.4 }) : this.bodyPaintMat
    );
    roofMesh.position.set(0, yBase + H * 0.75, cabinZ - 0.04);
    roofMesh.castShadow = castShadow;
    this.bodyGroup.add(roofMesh);

    // Windshield visor slope
    const frontGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 0.76, H * 0.42),
      this.glassMat
    );
    frontGlass.position.set(0, yBase + H * 0.58, cabinZ + cabinLen * 0.5 + 0.06);
    frontGlass.rotation.x = -0.92;
    this.bodyGroup.add(frontGlass);

    // Interior cockpit steering wheel & dash (visible in cockpit camera)
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.66, 0.16, 0.34),
      this.trimMat
    );
    dash.position.set(0, yBase + H * 0.42, cabinZ + cabinLen * 0.32);
    this.bodyGroup.add(dash);

    const steerGeo = new THREE.TorusGeometry(0.15, 0.022, 8, 18);
    this.steeringWheel = new THREE.Mesh(steerGeo, new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.6, metalness: 0.2 }));
    this.steeringWheel.position.set(0.32, yBase + H * 0.48, cabinZ + cabinLen * 0.18);
    this.steeringWheel.rotation.x = -0.35;
    this.bodyGroup.add(this.steeringWheel);

    // 5. Front & Rear bumpers (visual damage targets)
    this.frontBumper = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.96, 0.26, 0.26),
      this.trimMat
    );
    this.frontBumper.position.set(0, yBase + 0.07, L * 0.47);
    this.bodyGroup.add(this.frontBumper);

    this.rearBumper = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.96, 0.28, 0.26),
      this.trimMat
    );
    this.rearBumper.position.set(0, yBase + 0.09, -L * 0.47);
    this.bodyGroup.add(this.rearBumper);

    // Front grille
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.56, 0.18, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.8, metalness: 0.35 })
    );
    grille.position.set(0, yBase + 0.13, L * 0.505);
    this.bodyGroup.add(grille);

    // 6. Side mirrors
    const mirrorGeo = new THREE.BoxGeometry(0.18, 0.09, 0.12);
    const leftMirror = new THREE.Mesh(mirrorGeo, this.bodyPaintMat);
    leftMirror.position.set(W * 0.52, yBase + H * 0.45, cabinZ + cabinLen * 0.32);
    const rightMirror = leftMirror.clone();
    rightMirror.position.x = -leftMirror.position.x;
    this.bodyGroup.add(leftMirror, rightMirror);

    // 7. Headlights & Taillights
    const headGeo = new THREE.BoxGeometry(0.36, 0.09, 0.08);
    for (const side of [-1, 1]) {
      const hm = new THREE.MeshStandardMaterial({
        color: 0xeaf4ff,
        emissive: 0xfff3dc,
        emissiveIntensity: 0.4,
        roughness: 0.15,
        metalness: 0.2,
      });
      this.headlightMats.push(hm);
      const hMesh = new THREE.Mesh(headGeo, hm);
      hMesh.position.set(side * (W * 0.34), yBase + 0.24, L * 0.49);
      this.bodyGroup.add(hMesh);
    }

    // Taillight bar / lamps
    const tailGeo = new THREE.BoxGeometry(spec.silhouette === 'hypercar' ? W * 0.78 : 0.42, 0.09, 0.08);
    const tailSides = spec.silhouette === 'hypercar' ? [0] : [-1, 1];
    for (const side of tailSides) {
      const tm = new THREE.MeshStandardMaterial({
        color: 0x7f1d1d,
        emissive: 0xef4444,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      });
      this.taillightMats.push(tm);
      const tMesh = new THREE.Mesh(tailGeo, tm);
      tMesh.position.set(side * (W * 0.31), yBase + 0.28, -L * 0.49);
      this.bodyGroup.add(tMesh);
    }

    // Exhaust twin/quad tips
    const exGeo = new THREE.CylinderGeometry(0.048, 0.055, 0.18, 10);
    exGeo.rotateX(Math.PI / 2);
    const exMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.92, roughness: 0.2 });
    const exPositions = spec.silhouette === 'hypercar' ? [-0.22, -0.08, 0.08, 0.22] : [-0.46, 0.46];
    for (const ex of exPositions) {
      const pipe = new THREE.Mesh(exGeo, exMat);
      pipe.position.set(ex, yBase + 0.03, -L * 0.51);
      this.bodyGroup.add(pipe);
    }

    // Optional Police Lightbar + livery stripe
    if (spec.silhouette === 'police') {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(W + 0.02, 0.22, L * 0.42),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.35 })
      );
      stripe.position.set(0, yBase + 0.26, -0.08);
      this.bodyGroup.add(stripe);

      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.22), this.trimMat);
      barBase.position.set(0, yBase + H * 0.81, cabinZ);
      this.bodyGroup.add(barBase);

      this.policeBarLeft = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 2.2,
      });
      this.policeBarRight = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.2,
      });
      const leftPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.18), this.policeBarLeft);
      leftPod.position.set(-0.3, yBase + H * 0.86, cabinZ);
      const rightPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.18), this.policeBarRight);
      rightPod.position.set(0.3, yBase + H * 0.86, cabinZ);
      this.bodyGroup.add(leftPod, rightPod);
    }

    // Headlight beam for player vehicle (illuminates road at night!)
    if (this.hasSpotLight) {
      this.headlightSpot = new THREE.SpotLight(0xfff4dd, 0, 58, Math.PI / 5, 0.55, 1.35);
      this.headlightSpot.position.set(0, yBase + 0.38, L * 0.45);
      this.headlightSpot.target.position.set(0, 0, L * 0.45 + 24);
      this.bodyGroup.add(this.headlightSpot);
      this.bodyGroup.add(this.headlightSpot.target);
    }

    // 8. Spoiler & BodyKit upgrade containers
    this.spoilerGroup = new THREE.Group();
    this.bodyGroup.add(this.spoilerGroup);
    this.bodyKitGroup = new THREE.Group();
    this.bodyGroup.add(this.bodyKitGroup);

    // 9. Four Wheels (FL, FR, RL, RR)
    const halfWB = spec.wheelbase / 2;
    const halfTW = spec.trackWidth / 2;
    const wheelOffsets: Array<{ x: number; z: number; front: boolean }> = [
      { x: halfTW, z: halfWB, front: true },
      { x: -halfTW, z: halfWB, front: true },
      { x: halfTW, z: -halfWB, front: false },
      { x: -halfTW, z: -halfWB, front: false },
    ];
    for (const w of wheelOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(w.x, spec.wheelRadius, w.z);
      const spinGroup = new THREE.Group();
      pivot.add(spinGroup);
      const mesh = this.createWheelMesh(spec, customization.rimStyle);
      spinGroup.add(mesh);
      this.root.add(pivot);
      this.wheels.push({
        pivot,
        spinGroup,
        mesh,
        restLocalPos: new THREE.Vector3(w.x, spec.wheelRadius, w.z),
        isFront: w.front,
      });
    }

    this.applyCustomization(customization);
  }

  private buildSideProfile(spec: BaseVehicleSpec): THREE.Shape {
    const hL = spec.length * 0.49;
    const s = new THREE.Shape();
    if (spec.silhouette === 'supercar' || spec.silhouette === 'hypercar') {
      s.moveTo(-hL, 0.08);
      s.lineTo(hL, 0.08);
      s.lineTo(hL - 0.08, 0.34);
      s.lineTo(hL * 0.56, 0.52);
      s.lineTo(hL * 0.14, 0.64);
      s.lineTo(-hL * 0.42, 0.66);
      s.lineTo(-hL * 0.88, 0.56);
      s.lineTo(-hL, 0.34);
      s.closePath();
    } else if (spec.silhouette === 'muscle') {
      s.moveTo(-hL, 0.08);
      s.lineTo(hL, 0.1);
      s.lineTo(hL - 0.06, 0.5);
      s.lineTo(hL * 0.25, 0.62);
      s.lineTo(-hL * 0.62, 0.64);
      s.lineTo(-hL, 0.56);
      s.closePath();
    } else if (spec.silhouette === 'rally') {
      s.moveTo(-hL, 0.1);
      s.lineTo(hL, 0.1);
      s.lineTo(hL - 0.08, 0.48);
      s.lineTo(hL * 0.34, 0.62);
      s.lineTo(-hL * 0.72, 0.65);
      s.lineTo(-hL, 0.5);
      s.closePath();
    } else {
      s.moveTo(-hL, 0.08);
      s.lineTo(hL, 0.09);
      s.lineTo(hL - 0.08, 0.42);
      s.lineTo(hL * 0.35, 0.58);
      s.lineTo(-hL * 0.58, 0.62);
      s.lineTo(-hL, 0.48);
      s.closePath();
    }
    return s;
  }

  private createWheelMesh(spec: BaseVehicleSpec, rimStyle: number): THREE.Group {
    const g = new THREE.Group();
    const r = spec.wheelRadius;
    const w = spec.wheelWidth;

    const tireGeo = new THREE.CylinderGeometry(r, r, w, 20);
    tireGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.88,
      metalness: 0.05,
    });
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    g.add(tire);

    const rimGeo = new THREE.CylinderGeometry(r * 0.68, r * 0.68, w + 0.02, 16);
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, this.rimMat);
    g.add(rim);

    // Inner rotor dark hub
    const rotorGeo = new THREE.CylinderGeometry(r * 0.52, r * 0.52, w + 0.026, 12);
    rotorGeo.rotateZ(Math.PI / 2);
    const rotor = new THREE.Mesh(
      rotorGeo,
      new THREE.MeshStandardMaterial({ color: 0x2a2f38, metalness: 0.8, roughness: 0.45 })
    );
    g.add(rotor);

    // Spokes varying by rimStyle
    const spokeCounts = [5, 7, 10, 6];
    const spokes = spokeCounts[rimStyle % spokeCounts.length];
    const spokeW = rimStyle === 2 ? 0.022 : rimStyle === 3 ? 0.048 : 0.032;
    const spokeGeo = new THREE.BoxGeometry(w + 0.04, r * 1.24, spokeW);
    for (let i = 0; i < spokes; i++) {
      const sp = new THREE.Mesh(spokeGeo, this.rimMat);
      sp.rotation.x = (i / spokes) * Math.PI;
      g.add(sp);
    }

    // Brake caliper accent
    const caliper = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.5, r * 0.36, r * 0.24),
      this.caliperMat
    );
    caliper.position.set(0, 0, r * 0.35);
    g.add(caliper);

    return g;
  }

  public applyCustomization(custom: VehicleCustomization): void {
    this.customization = { ...custom, upgrades: { ...custom.upgrades } };
    this.bodyPaintMat.color.set(custom.paintColor);
    if (custom.paintFinish === 'matte') {
      this.bodyPaintMat.metalness = 0.15;
      this.bodyPaintMat.roughness = 0.72;
      this.bodyPaintMat.clearcoat = 0.05;
    } else if (custom.paintFinish === 'satin') {
      this.bodyPaintMat.metalness = 0.48;
      this.bodyPaintMat.roughness = 0.42;
      this.bodyPaintMat.clearcoat = 0.45;
    } else if (custom.paintFinish === 'gloss') {
      this.bodyPaintMat.metalness = 0.22;
      this.bodyPaintMat.roughness = 0.12;
      this.bodyPaintMat.clearcoat = 1.0;
      this.bodyPaintMat.clearcoatRoughness = 0.04;
    } else {
      // metallic
      this.bodyPaintMat.metalness = 0.78;
      this.bodyPaintMat.roughness = 0.22;
      this.bodyPaintMat.clearcoat = 1.0;
      this.bodyPaintMat.clearcoatRoughness = 0.07;
    }

    this.rimMat.color.set(custom.rimColor);
    this.glassMat.opacity = 0.48 + custom.windowTint * 0.48;

    // Rebuild wheel spoke visuals
    for (const w of this.wheels) {
      w.spinGroup.remove(w.mesh);
      w.mesh = this.createWheelMesh(this.spec, custom.rimStyle);
      w.spinGroup.add(w.mesh);
    }

    // Rebuild Spoiler
    this.clearGroup(this.spoilerGroup);
    const L = this.spec.length;
    const W = this.spec.width;
    const yBase = this.spec.wheelRadius + 0.08;
    const deckY = yBase + (this.spec.silhouette === 'muscle' ? 0.56 : 0.48);

    if (custom.spoilerStyle === 1) {
      // Ducktail lip
      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.88, 0.09, 0.22),
        this.bodyPaintMat
      );
      lip.position.set(0, deckY + 0.05, -L * 0.46);
      lip.rotation.x = 0.38;
      this.spoilerGroup.add(lip);
    } else if (custom.spoilerStyle === 2) {
      // GT Wing
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.96, 0.05, 0.28),
        this.trimMat
      );
      blade.position.set(0, deckY + 0.32, -L * 0.46);
      blade.rotation.x = 0.14;
      this.spoilerGroup.add(blade);
      for (const s of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.16), this.trimMat);
        strut.position.set(s * W * 0.32, deckY + 0.15, -L * 0.44);
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.34), this.bodyPaintMat);
        endplate.position.set(s * W * 0.48, deckY + 0.32, -L * 0.46);
        this.spoilerGroup.add(strut, endplate);
      }
    } else if (custom.spoilerStyle === 3) {
      // Carbon twin-blade aero wing
      const main = new THREE.Mesh(new THREE.BoxGeometry(W * 1.04, 0.045, 0.32), this.trimMat);
      main.position.set(0, deckY + 0.42, -L * 0.49);
      main.rotation.x = 0.16;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(W * 1.0, 0.035, 0.16), this.caliperMat);
      upper.position.set(0, deckY + 0.5, -L * 0.54);
      upper.rotation.x = 0.28;
      this.spoilerGroup.add(main, upper);
      for (const s of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.18), this.trimMat);
        strut.position.set(s * W * 0.3, deckY + 0.21, -L * 0.46);
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.4), this.trimMat);
        endplate.position.set(s * W * 0.52, deckY + 0.44, -L * 0.5);
        this.spoilerGroup.add(strut, endplate);
      }
    }

    // Rebuild Body Kit
    this.clearGroup(this.bodyKitGroup);
    if (custom.bodyKit >= 1) {
      // Front splitter & side skirts
      const splitter = new THREE.Mesh(
        new THREE.BoxGeometry(W * 1.02, 0.045, 0.34),
        this.trimMat
      );
      splitter.position.set(0, yBase - 0.06, L * 0.51);
      this.bodyKitGroup.add(splitter);
      for (const s of [-1, 1]) {
        const skirt = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.07, L * 0.56),
          this.trimMat
        );
        skirt.position.set(s * (W * 0.51), yBase - 0.04, 0);
        this.bodyKitGroup.add(skirt);
      }
    }
    if (custom.bodyKit >= 2) {
      // Widebody flares + rear diffuser fins + canards
      const diffuser = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.72, 0.12, 0.24),
        this.trimMat
      );
      diffuser.position.set(0, yBase - 0.03, -L * 0.51);
      this.bodyKitGroup.add(diffuser);
      for (let i = -2; i <= 2; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.26), this.caliperMat);
        fin.position.set(i * 0.24, yBase - 0.03, -L * 0.51);
        this.bodyKitGroup.add(fin);
      }
      for (const s of [-1, 1]) {
        const canard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.22), this.caliperMat);
        canard.position.set(s * (W * 0.49), yBase + 0.08, L * 0.46);
        canard.rotation.z = s * 0.35;
        this.bodyKitGroup.add(canard);
      }
    }
  }

  public updateVisuals(
    dt: number,
    steerAngle: number,
    wheelSpinRad: number,
    isBraking: boolean,
    nightFactor: number,
    pitchRad: number,
    rollRad: number,
    suspCompressions: [number, number, number, number],
    policePursuing = false
  ): void {
    // Body weight transfer pitch & roll
    this.bodyGroup.rotation.x = pitchRad;
    this.bodyGroup.rotation.z = rollRad;

    // Wheels steering, spinning, suspension compression
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      if (w.isFront) {
        w.pivot.rotation.y = steerAngle;
      }
      w.spinGroup.rotation.x = wheelSpinRad;
      w.pivot.position.y = w.restLocalPos.y + suspCompressions[i];
    }

    // Steering wheel rotation inside cockpit
    if (this.steeringWheel) {
      this.steeringWheel.rotation.z = -steerAngle * 2.4;
    }

    // Headlights at night
    const headIntensity = 0.25 + nightFactor * 2.8 * (1 - this.damage.state.headlights * 0.55);
    for (const hm of this.headlightMats) {
      hm.emissiveIntensity = headIntensity;
    }
    if (this.headlightSpot) {
      this.headlightSpot.intensity = nightFactor > 0.25 ? nightFactor * 68 : 0;
    }

    // Taillights & brake glow
    const tailIntensity = isBraking ? 3.2 : 0.45 + nightFactor * 1.1;
    for (const tm of this.taillightMats) {
      tm.emissiveIntensity = tailIntensity;
    }

    // Damage visual deformation approximation
    const d = this.damage.state;
    this.frontBumper.position.z = this.spec.length * 0.47 - d.frontBumper * 0.14;
    this.frontBumper.rotation.z = d.frontBumper * 0.11;
    this.rearBumper.position.z = -this.spec.length * 0.47 + d.rearBumper * 0.12;
    this.rearBumper.rotation.z = -d.rearBumper * 0.08;
    this.hoodMesh.rotation.x = 0.11 - d.hood * 0.16;

    // Police lightbar flashing
    if (this.policeBarLeft && this.policeBarRight) {
      this.flashTimer += dt * (policePursuing ? 12 : 3);
      const on = Math.sin(this.flashTimer) > 0;
      this.policeBarLeft.emissiveIntensity = policePursuing ? (on ? 4.0 : 0.15) : on ? 1.4 : 0.15;
      this.policeBarRight.emissiveIntensity = policePursuing ? (on ? 0.15 : 4.0) : on ? 0.15 : 1.4;
    }
  }

  public getCustomization(): VehicleCustomization {
    return this.customization;
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0];
      g.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
  }

  public dispose(): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}
