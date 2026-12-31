import * as THREE from 'three';
import { VehicleCustomization } from '../game/types';
import { buildRealCarShell } from './CarBodyBuilder';
import { instantiateGltfCar, LoadedGltfCar } from './GltfCarLoader';
import { BaseVehicleSpec } from './VehicleConfig';
import { VehicleDamage } from './VehicleDamage';
import { VehicleInterior } from './VehicleInterior';
import { StaticMeshBatcher } from '../utils/StaticMeshMerger';

export interface VehicleDetailMaps {
  tireTreadMap: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  carbonFiberMap: THREE.CanvasTexture;
  carbonFiberBump: THREE.CanvasTexture;
  brakeRotorMap: THREE.CanvasTexture;
  lightGlowSprite: THREE.CanvasTexture;
  metallicFlakeBump?: THREE.CanvasTexture;
  hexGrilleMap?: THREE.CanvasTexture;
  hexGrilleBump?: THREE.CanvasTexture;
  headlightLensMap?: THREE.CanvasTexture;
  taillightLensMap?: THREE.CanvasTexture;
}

export interface WheelVisual {
  pivot: THREE.Group;
  camberGroup: THREE.Group;
  spinGroup: THREE.Group;
  mesh: THREE.Group;
  restLocalPos: THREE.Vector3;
  isFront: boolean;
  side: number; // +1 left (+X), -1 right (-X)
  suspIndex: 0 | 1 | 2 | 3;
}

/**
 * Procedural LatheGeometry tire profile with rounded sidewall shoulders & real bead lip.
 */
function buildLatheTireGeometry(radius: number, width: number, radialSegs: number): THREE.LatheGeometry {
  const hw = width * 0.5;
  const rInner = radius * 0.72;
  const rShoulder = radius * 0.96;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rInner, -hw * 0.88),
    new THREE.Vector2(rInner + (radius - rInner) * 0.35, -hw * 0.98),
    new THREE.Vector2(rShoulder, -hw),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(rShoulder, hw),
    new THREE.Vector2(rInner + (radius - rInner) * 0.35, hw * 0.98),
    new THREE.Vector2(rInner, hw * 0.88),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedural LatheGeometry concave deep-dish alloy rim barrel.
 */
function buildLatheRimBarrelGeometry(radius: number, width: number, radialSegs: number): THREE.LatheGeometry {
  const hw = width * 0.5;
  const rRim = radius * 0.73;
  const rLip = rRim * 0.92;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rLip * 0.85, -hw * 0.82),
    new THREE.Vector2(rRim, -hw * 0.9),
    new THREE.Vector2(rRim, -hw * 0.72),
    new THREE.Vector2(rLip, -hw * 0.52),
    new THREE.Vector2(rLip, hw * 0.52),
    new THREE.Vector2(rRim, hw * 0.72),
    new THREE.Vector2(rRim, hw * 0.9),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedural ExtrudeGeometry swept aerodynamic GT wing airfoil profile.
 */
function buildExtrudeWingAirfoil(span: number, chord: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-chord * 0.5, 0);
  shape.quadraticCurveTo(-chord * 0.1, thickness * 1.15, chord * 0.5, thickness * 0.35);
  shape.quadraticCurveTo(0, -thickness * 0.25, -chord * 0.5, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.01,
    curveSegments: 10,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export class VehicleMesh {
  public readonly root: THREE.Group;
  public readonly bodyGroup: THREE.Group;
  public readonly wheels: WheelVisual[] = [];
  public readonly damage = new VehicleDamage();
  public readonly interior: VehicleInterior | null = null;
  public headlightMats: THREE.MeshStandardMaterial[] = [];
  public taillightMats: THREE.MeshStandardMaterial[] = [];
  public policeBarLeft: THREE.MeshStandardMaterial | null = null;
  public policeBarRight: THREE.MeshStandardMaterial | null = null;
  public headlightSpot: THREE.SpotLight | null = null;

  private bodyPaintMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
  private glassMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial;
  private trimMat: THREE.MeshStandardMaterial;
  private carbonMat: THREE.MeshStandardMaterial;
  private chromeMat: THREE.MeshStandardMaterial;
  private rimMat: THREE.MeshStandardMaterial;
  private caliperMat: THREE.MeshStandardMaterial;
  private headGlowSprites: THREE.Sprite[] = [];
  private tailGlowSprites: THREE.Sprite[] = [];
  private detailMaps?: VehicleDetailMaps;
  private frontBumper: THREE.Mesh | null = null;
  private rearBumper: THREE.Mesh | null = null;
  private hoodMesh: THREE.Mesh | null = null;
  private hoodRestRotX = 0;
  private spoilerGroup: THREE.Group;
  private bodyKitGroup: THREE.Group;
  private stripeGroup: THREE.Group;
  private exhaustGroup: THREE.Group;
  private shadowPlane: THREE.Mesh;
  private spec: BaseVehicleSpec;
  private customization: VehicleCustomization;
  private isHero: boolean;
  private flashTimer = 0;
  private interiorViewActive = false;
  private baseBodyY = 0;
  private gltfCar: LoadedGltfCar | null = null;
  private readonly usesGltf: boolean;
  private disposed = false;
  private nitroFlames: THREE.Mesh[] = [];
  public readonly readyPromise: Promise<void>;

  constructor(
    spec: BaseVehicleSpec,
    customization: VehicleCustomization,
    contactShadowTex: THREE.CanvasTexture,
    options?: { isPlayer?: boolean; castShadow?: boolean; detailMaps?: VehicleDetailMaps }
  ) {
    this.spec = spec;
    this.customization = { ...customization, upgrades: { ...customization.upgrades } };
    this.isHero = Boolean(options?.isPlayer);
    this.detailMaps = options?.detailMaps;
    const castShadow = options?.castShadow !== false;

    this.root = new THREE.Group();

    // Clearcoat physical shader with micro-metallic flake bump on player / garage showcase cars
    this.bodyPaintMat = this.isHero
      ? new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(customization.paintColor),
          bumpMap: this.detailMaps?.metallicFlakeBump,
          bumpScale: 0.0018,
          metalness: 0.56,
          roughness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.55,
        })
      : new THREE.MeshStandardMaterial({
          color: new THREE.Color(customization.paintColor),
          metalness: 0.52,
          roughness: 0.26,
          envMapIntensity: 1.15,
        });

    this.glassMat = this.isHero
      ? new THREE.MeshPhysicalMaterial({
          color: 0x0b1624,
          metalness: 0.12,
          roughness: 0.04,
          ior: 1.52,
          reflectivity: 1.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          envMapIntensity: 1.85,
          depthWrite: false,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x0b121c,
          metalness: 0.8,
          roughness: 0.08,
          transparent: true,
          opacity: 0.78,
          envMapIntensity: 1.5,
        });

    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x15181e,
      metalness: 0.32,
      roughness: 0.62,
    });

    this.carbonMat = this.detailMaps
      ? new THREE.MeshPhysicalMaterial({
          map: this.detailMaps.carbonFiberMap,
          bumpMap: this.detailMaps.carbonFiberBump,
          bumpScale: 0.015,
          metalness: 0.42,
          roughness: 0.28,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x171a20,
          metalness: 0.38,
          roughness: 0.4,
        });

    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.96,
      roughness: 0.12,
    });

    this.rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(customization.rimColor),
      metalness: 0.92,
      roughness: 0.16,
      envMapIntensity: 1.45,
    });

    this.caliperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(customization.caliperColor || spec.accentColor),
      metalness: 0.45,
      roughness: 0.28,
    });

    const L = spec.length;
    const W = spec.width;
    const H = spec.height;

    // Grounded elliptical contact shadow plane
    const shadowGeo = new THREE.PlaneGeometry(W * 1.44, L * 1.18);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowPlane.position.y = 0.04;
    this.root.add(this.shadowPlane);

    // 1. Use GLB model ONLY when explicitly assigned (Apex Valkyrie CC BY 4.0);
    // all other 29 vehicles use bespoke high-detail procedural 3D shells!
    this.usesGltf = Boolean(spec.modelUrl);
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    let headPos: THREE.Vector3[] = [
      new THREE.Vector3(-W * 0.36, 0.56, L * 0.45),
      new THREE.Vector3(W * 0.36, 0.56, L * 0.45),
    ];
    let tailPos: THREE.Vector3[] = [
      new THREE.Vector3(-W * 0.34, 0.62, -L * 0.47),
      new THREE.Vector3(W * 0.34, 0.62, -L * 0.47),
    ];

    if (this.usesGltf && spec.modelUrl) {
      this.readyPromise = instantiateGltfCar(
        spec.modelUrl,
        spec,
        customization.paintColor,
        customization.rimColor,
        castShadow,
        this.isHero
      )
        .then((loaded) => {
          if (this.disposed) {
            this.disposeGltfMaterials(loaded);
            return;
          }
          this.gltfCar = loaded;
          this.bodyGroup.add(loaded.root);
          this.headlightMats = loaded.headlightMaterials;
          this.taillightMats = loaded.taillightMaterials;
          this.applyCustomization(this.customization);
        })
        .catch(() => {
          if (this.disposed || this.gltfCar) return;
          const fallbackShell = buildRealCarShell(
            spec,
            this.bodyPaintMat,
            this.glassMat,
            this.trimMat,
            this.carbonMat,
            this.chromeMat,
            castShadow,
            this.isHero,
            this.detailMaps
          );
          this.bodyGroup.add(fallbackShell.bodyGroup);
          this.hoodMesh = fallbackShell.hoodMesh;
          this.hoodRestRotX = this.hoodMesh ? this.hoodMesh.rotation.x : 0;
          this.frontBumper = fallbackShell.frontBumper;
          this.rearBumper = fallbackShell.rearBumper;
          this.headlightMats = fallbackShell.headlightMats;
          this.taillightMats = fallbackShell.taillightMats;
        });
    } else {
      this.readyPromise = Promise.resolve();
      const shell = buildRealCarShell(
        spec,
        this.bodyPaintMat,
        this.glassMat,
        this.trimMat,
        this.carbonMat,
        this.chromeMat,
        castShadow,
        this.isHero,
        this.detailMaps
      );
      this.bodyGroup.add(shell.bodyGroup);
      this.hoodMesh = shell.hoodMesh;
      this.hoodRestRotX = this.hoodMesh ? this.hoodMesh.rotation.x : 0;
      this.frontBumper = shell.frontBumper;
      this.rearBumper = shell.rearBumper;
      this.headlightMats = shell.headlightMats;
      this.taillightMats = shell.taillightMats;
      if (shell.headGlowPositions.length > 0) headPos = shell.headGlowPositions;
      if (shell.tailGlowPositions.length > 0) tailPos = shell.tailGlowPositions;

      if (this.isHero) {
        this.interior = new VehicleInterior(
          spec,
          customization.interiorColor || spec.defaultInteriorColor,
          customization.interiorAccent || spec.defaultInteriorAccent
        );
        this.bodyGroup.add(this.interior.group);
      }
    }

    // Flashing Emergency / Pursuit Lightbar for Police, SWAT, and MedEvac Ambulance
    const arch = spec.bodyArchetype;
    if (arch === 'policeSedan' || arch === 'policeCoupe' || arch === 'swat' || arch === 'ambulance') {
      const barY = arch === 'ambulance' ? H * 0.87 : arch === 'swat' ? H + 0.04 : H * 1.01;
      const barZ = arch === 'ambulance' ? L * 0.16 : arch === 'swat' ? L * 0.1 : -L * 0.07;
      const barW = arch === 'swat' || arch === 'ambulance' ? 1.24 : 1.06;
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.06, 0.2), this.trimMat);
      barBase.position.set(0, barY, barZ);
      this.bodyGroup.add(barBase);

      this.policeBarLeft = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 2.2,
      });
      this.policeBarRight = new THREE.MeshStandardMaterial({
        color: arch === 'ambulance' ? 0xf8fafc : 0x3b82f6,
        emissive: arch === 'ambulance' ? 0xf8fafc : 0x3b82f6,
        emissiveIntensity: 0.2,
      });
      const podW = barW * 0.42;
      const leftPod = new THREE.Mesh(new THREE.BoxGeometry(podW, 0.09, 0.16), this.policeBarLeft);
      leftPod.position.set(-barW * 0.26, barY + 0.05, barZ);
      const rightPod = new THREE.Mesh(new THREE.BoxGeometry(podW, 0.09, 0.16), this.policeBarRight);
      rightPod.position.set(barW * 0.26, barY + 0.05, barZ);
      this.bodyGroup.add(leftPod, rightPod);
    }

    // Player road headlight SpotLight (only active at dusk/night)
    if (this.isHero) {
      this.headlightSpot = new THREE.SpotLight(0xfff4dd, 0, 58, Math.PI / 5, 0.55, 1.35);
      this.headlightSpot.visible = false;
      this.headlightSpot.position.set(0, 0.52, L * 0.45);
      this.headlightSpot.target.position.set(0, 0, L * 0.45 + 24);
      this.bodyGroup.add(this.headlightSpot);
      this.bodyGroup.add(this.headlightSpot.target);
    }

    this.spoilerGroup = new THREE.Group();
    this.bodyGroup.add(this.spoilerGroup);
    this.bodyKitGroup = new THREE.Group();
    this.bodyGroup.add(this.bodyKitGroup);
    this.stripeGroup = new THREE.Group();
    this.bodyGroup.add(this.stripeGroup);
    this.exhaustGroup = new THREE.Group();
    this.bodyGroup.add(this.exhaustGroup);

    // Emissive bloom halo sprites positioned at exact light coordinates
    if (this.isHero && this.detailMaps) {
      const headHaloMat = new THREE.SpriteMaterial({
        map: this.detailMaps.lightGlowSprite,
        color: 0xfff3d1,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const tailHaloMat = new THREE.SpriteMaterial({
        map: this.detailMaps.lightGlowSprite,
        color: 0xff2a2a,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      for (const pos of headPos) {
        const hg = new THREE.Sprite(headHaloMat.clone());
        hg.position.copy(pos);
        hg.scale.set(0.85, 0.45, 1);
        this.bodyGroup.add(hg);
        this.headGlowSprites.push(hg);
      }
      for (const pos of tailPos) {
        const tg = new THREE.Sprite(tailHaloMat.clone());
        tg.position.copy(pos);
        tg.scale.set(0.95, 0.48, 1);
        this.bodyGroup.add(tg);
        this.tailGlowSprites.push(tg);
      }
    }

    // Realistic Wheels (Supports 4x4, 6x6 Tandem, Dually Dual-Rear, and skips street wheels on Tracked Bulldozer!)
    const layout = spec.wheelLayout || '4x4';
    if (!this.usesGltf && layout !== 'tracked') {
      const halfWB = spec.wheelbase * 0.5;
      const halfTW = spec.trackWidth * 0.5;
      const wheelOffsets: Array<{
        x: number;
        z: number;
        front: boolean;
        side: number;
        suspIndex: 0 | 1 | 2 | 3;
        widthScale?: number;
      }> = [
        { x: halfTW, z: halfWB, front: true, side: 1, suspIndex: 0 },
        { x: -halfTW, z: halfWB, front: true, side: -1, suspIndex: 1 },
      ];

      if (layout === '6x6') {
        const dz = spec.wheelRadius * 1.18;
        wheelOffsets.push(
          { x: halfTW, z: -halfWB + dz, front: false, side: 1, suspIndex: 2 },
          { x: -halfTW, z: -halfWB + dz, front: false, side: -1, suspIndex: 3 },
          { x: halfTW, z: -halfWB - dz, front: false, side: 1, suspIndex: 2 },
          { x: -halfTW, z: -halfWB - dz, front: false, side: -1, suspIndex: 3 }
        );
      } else if (layout === 'dually') {
        const outerX = halfTW + spec.wheelWidth * 0.54;
        const innerX = halfTW - spec.wheelWidth * 0.48;
        wheelOffsets.push(
          { x: outerX, z: -halfWB, front: false, side: 1, suspIndex: 2 },
          { x: -outerX, z: -halfWB, front: false, side: -1, suspIndex: 3 },
          { x: innerX, z: -halfWB, front: false, side: 1, suspIndex: 2 },
          { x: -innerX, z: -halfWB, front: false, side: -1, suspIndex: 3 }
        );
      } else {
        wheelOffsets.push(
          { x: halfTW, z: -halfWB, front: false, side: 1, suspIndex: 2 },
          { x: -halfTW, z: -halfWB, front: false, side: -1, suspIndex: 3 }
        );
      }

      const tireAoGeo = this.isHero
        ? new THREE.PlaneGeometry(spec.wheelWidth * 2.3, spec.wheelRadius * 2.6)
        : null;
      tireAoGeo?.rotateX(-Math.PI / 2);
      const tireAoMat = this.isHero
        ? new THREE.MeshBasicMaterial({
            map: contactShadowTex,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          })
        : null;

      for (const w of wheelOffsets) {
        const pivot = new THREE.Group();
        pivot.position.set(w.x, spec.wheelRadius, w.z);
        const camberGroup = new THREE.Group();
        pivot.add(camberGroup);
        const spinGroup = new THREE.Group();
        camberGroup.add(spinGroup);
        const mesh = this.createWheelMesh(spec, customization.rimStyle, w.side);
        spinGroup.add(mesh);
        if (tireAoGeo && tireAoMat) {
          const ao = new THREE.Mesh(tireAoGeo, tireAoMat);
          ao.position.set(w.x, 0.05, w.z);
          this.root.add(ao);
        }
        this.root.add(pivot);
        this.wheels.push({
          pivot,
          camberGroup,
          spinGroup,
          mesh,
          restLocalPos: new THREE.Vector3(w.x, spec.wheelRadius, w.z),
          isFront: w.front,
          side: w.side,
          suspIndex: w.suspIndex,
        });
      }
    }

    // Additive dual Nitro exhaust flame cones for hero cars
    if (this.isHero) {
      const outerGeo = new THREE.ConeGeometry(0.11, 0.95, 10);
      outerGeo.rotateX(-Math.PI / 2);
      outerGeo.translate(0, 0, -0.48);
      const innerGeo = new THREE.ConeGeometry(0.055, 0.58, 8);
      innerGeo.rotateX(-Math.PI / 2);
      innerGeo.translate(0, 0, -0.3);
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      for (const side of [-1, 1]) {
        const fx = side * W * 0.24;
        const fy = spec.wheelRadius > 0.42 ? spec.wheelRadius * 0.72 : 0.26;
        const fz = -L * 0.49;
        const outer = new THREE.Mesh(outerGeo, outerMat);
        outer.position.set(fx, fy, fz);
        outer.visible = false;
        const inner = new THREE.Mesh(innerGeo, innerMat);
        inner.position.set(fx, fy, fz);
        inner.visible = false;
        this.bodyGroup.add(outer, inner);
        this.nitroFlames.push(outer, inner);
      }
    }

    this.applyCustomization(customization);
  }

  private createWheelMesh(spec: BaseVehicleSpec, rimStyle: number, side: number): THREE.Group {
    const g = new THREE.Group();
    const r = spec.wheelRadius;
    const w = spec.wheelWidth;
    const segs = this.isHero ? 26 : 12;

    const batcher = new StaticMeshBatcher();
    const tireGeo = this.isHero
      ? buildLatheTireGeometry(r, w, segs)
      : new THREE.CylinderGeometry(r, r, w, segs).rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({
      color: this.isHero && this.detailMaps ? 0xd0d4da : 0x16181d,
      map: this.isHero ? this.detailMaps?.tireTreadMap : undefined,
      bumpMap: this.isHero ? this.detailMaps?.tireTreadBump : undefined,
      bumpScale: 0.025,
      roughness: 0.88,
      metalness: 0.04,
    });
    batcher.add(tireGeo, tireMat, { x: 0, y: 0, z: 0 });
    tireGeo.dispose();

    const rimGeo = this.isHero
      ? buildLatheRimBarrelGeometry(r, w, segs)
      : new THREE.CylinderGeometry(r * 0.72, r * 0.72, w + 0.02, segs).rotateZ(Math.PI / 2);
    batcher.add(rimGeo, this.rimMat, { x: 0, y: 0, z: 0 });
    rimGeo.dispose();

    const barrelBackGeo = new THREE.CylinderGeometry(r * 0.67, r * 0.67, w * 0.6, this.isHero ? 16 : 10).rotateZ(
      Math.PI / 2
    );
    batcher.add(barrelBackGeo, this.isHero ? this.trimMat : tireMat, { x: 0, y: 0, z: 0 });
    barrelBackGeo.dispose();

    if (this.isHero) {
      // Cross-drilled steel brake rotor
      const rotorGeo = new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.035, 20).rotateZ(Math.PI / 2);
      const rotor = new THREE.Mesh(
        rotorGeo,
        new THREE.MeshStandardMaterial({
          color: this.detailMaps ? 0xd4d9e2 : 0x4b5563,
          map: this.detailMaps?.brakeRotorMap,
          metalness: 0.9,
          roughness: 0.28,
        })
      );
      rotor.position.x = side * (w * 0.14);
      g.add(rotor);
    }

    // Batched spokes into the same rimMat draw call!
    const spokeCount = this.isHero ? [5, 7, 10, 6][rimStyle % 4] : 5;
    const spokeThick = rimStyle === 2 ? 0.022 : rimStyle === 3 ? 0.05 : 0.04;
    const spokeGeo = new THREE.BoxGeometry(0.036, r * 0.68, spokeThick);
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      batcher.add(
        spokeGeo,
        this.rimMat,
        {
          x: side * (w * 0.31),
          y: Math.cos(a) * (r * 0.35),
          z: Math.sin(a) * (r * 0.35),
        },
        { x: -a, y: 0, z: 0 }
      );
    }
    spokeGeo.dispose();

    const hubGeo = new THREE.CylinderGeometry(r * 0.11, r * 0.11, 0.042, this.isHero ? 12 : 8).rotateZ(
      Math.PI / 2
    );
    batcher.add(hubGeo, this.isHero ? this.chromeMat : this.rimMat, { x: side * (w * 0.33), y: 0, z: 0 });
    hubGeo.dispose();

    if (this.isHero) {
      const caliperGeo = new THREE.BoxGeometry(0.065, r * 0.34, r * 0.2);
      batcher.add(caliperGeo, this.caliperMat, { x: side * (w * 0.18), y: r * 0.06, z: r * 0.36 });
      caliperGeo.dispose();
    }

    batcher.buildInto(g);
    return g;
  }

  public setInteriorCameraActive(active: boolean): void {
    this.interiorViewActive = active;
    if (this.isHero) {
      const op = active ? 0.12 : 0.28 + this.customization.windowTint * 0.48;
      this.glassMat.opacity = op;
      if (this.gltfCar) {
        for (const gm of this.gltfCar.glassMaterials) {
          gm.opacity = op;
        }
        for (const node of this.gltfCar.interiorNodes) {
          node.visible = active;
        }
      }
    }
  }

  private applyPaintFinish(
    mat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
    finish: VehicleCustomization['paintFinish']
  ): void {
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      if (finish === 'matte') {
        mat.metalness = 0.14;
        mat.roughness = 0.72;
        mat.clearcoat = 0.04;
        mat.iridescence = 0;
      } else if (finish === 'satin') {
        mat.metalness = 0.48;
        mat.roughness = 0.36;
        mat.clearcoat = 0.48;
        mat.iridescence = 0;
      } else if (finish === 'gloss') {
        mat.metalness = 0.18;
        mat.roughness = 0.08;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.03;
        mat.iridescence = 0;
      } else if (finish === 'pearl') {
        mat.metalness = 0.56;
        mat.roughness = 0.14;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.04;
        mat.iridescence = 0.85;
        mat.iridescenceIOR = 1.35;
      } else {
        mat.metalness = 0.58;
        mat.roughness = 0.16;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.05;
        mat.iridescence = 0;
      }
    } else {
      mat.metalness = finish === 'matte' ? 0.12 : 0.52;
      mat.roughness = finish === 'matte' ? 0.72 : finish === 'satin' ? 0.38 : 0.2;
    }
  }

  public applyCustomization(custom: VehicleCustomization): void {
    this.customization = { ...custom, upgrades: { ...custom.upgrades } };
    this.bodyPaintMat.color.set(custom.paintColor);

    if (this.bodyPaintMat instanceof THREE.MeshPhysicalMaterial) {
      this.applyPaintFinish(this.bodyPaintMat, custom.paintFinish);
    }

    if (this.gltfCar) {
      for (const pm of this.gltfCar.paintMaterials) {
        pm.color.set(custom.paintColor);
        this.applyPaintFinish(pm, custom.paintFinish);
      }
      for (const rm of this.gltfCar.rimMaterials) {
        rm.color.set(custom.rimColor);
      }
      const gOp = this.interiorViewActive ? 0.12 : 0.28 + custom.windowTint * 0.48;
      for (const gm of this.gltfCar.glassMaterials) {
        gm.opacity = gOp;
      }
    }

    this.rimMat.color.set(custom.rimColor);
    this.caliperMat.color.set(custom.caliperColor || this.spec.accentColor);
    this.glassMat.opacity = this.interiorViewActive
      ? 0.12
      : this.isHero
      ? 0.28 + custom.windowTint * 0.48
      : 0.78;

    if (this.interior) {
      this.interior.applyColors(
        custom.interiorColor || this.spec.defaultInteriorColor,
        custom.interiorAccent || this.spec.defaultInteriorAccent
      );
    }

    this.baseBodyY = custom.rideHeight || 0;
    this.bodyGroup.position.y = this.baseBodyY;
    const camberRad = ((custom.camberDeg || 0) * Math.PI) / 180;
    for (const w of this.wheels) {
      w.camberGroup.rotation.z = w.side * camberRad;
    }
    if (this.gltfCar) {
      for (const gw of this.gltfCar.wheels) {
        gw.spinPivot.rotation.z = gw.side * camberRad;
      }
    }

    if (this.usesGltf) {
      this.clearGroup(this.stripeGroup);
      this.clearGroup(this.exhaustGroup);
      this.clearGroup(this.spoilerGroup);
      this.clearGroup(this.bodyKitGroup);
      return;
    }

    if (this.isHero) {
      for (const w of this.wheels) {
        w.spinGroup.remove(w.mesh);
        w.mesh.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
        });
        w.mesh = this.createWheelMesh(this.spec, custom.rimStyle, w.side);
        w.spinGroup.add(w.mesh);
      }
    }

    const L = this.spec.length;
    const W = this.spec.width;
    const H = this.spec.height;
    const arch = this.spec.bodyArchetype;
    const isHeavyCommercial =
      arch === 'cargovan' ||
      arch === 'ambulance' ||
      arch === 'bus' ||
      arch === 'semitruck' ||
      arch === 'bulldozer' ||
      arch === 'swat';
    const isUtilityPickup =
      arch === 'wrangler' || arch === 'baja' || arch === 'dually' || arch === 'truck6x6' || arch === 'elcamino';
    const yDeck = H * 0.64;

    // Optional Dual Racing Stripes along hood & roof (cars & pickups)
    this.clearGroup(this.stripeGroup);
    if (custom.stripeColor && this.hoodMesh && !isHeavyCommercial) {
      const sMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(custom.stripeColor),
        roughness: 0.22,
        metalness: 0.18,
      });
      for (const ox of [-0.15, 0.15]) {
        const hs = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, L * 0.26), sMat);
        hs.position.set(ox, this.hoodMesh.position.y + 0.015, this.hoodMesh.position.z);
        hs.rotation.x = this.hoodRestRotX;
        this.stripeGroup.add(hs);
        if (!isUtilityPickup) {
          const rs = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, L * 0.2), sMat);
          rs.position.set(ox, H * 0.99, -L * 0.14);
          this.stripeGroup.add(rs);
        }
      }
    }

    // Customizable Titanium Exhaust Tips
    this.clearGroup(this.exhaustGroup);
    if (!isHeavyCommercial) {
      const exGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.22, 12).rotateX(Math.PI / 2);
      const exMat = this.chromeMat;
      const exPositions =
        custom.exhaustStyle === 2
          ? [-0.13, 0, 0.13]
          : custom.exhaustStyle === 1
          ? [-0.56, -0.43, 0.43, 0.56]
          : [-0.48, 0.48];
      const exY = isUtilityPickup ? this.spec.wheelRadius * 0.68 : 0.22;
      for (const ex of exPositions) {
        const pipe = new THREE.Mesh(exGeo, exMat);
        pipe.position.set(ex, exY, -L * 0.505);
        this.exhaustGroup.add(pipe);
      }
    }

    // Aerodynamic Spoilers & Wings (cars/coupes/sedans/hatchbacks/supercars + hero wedge80s wing)
    this.clearGroup(this.spoilerGroup);
    if (!isHeavyCommercial && !isUtilityPickup) {
      if (custom.spoilerStyle === 1) {
        const lip = new THREE.Mesh(buildExtrudeWingAirfoil(W * 0.88, 0.22, 0.045), this.bodyPaintMat);
        lip.position.set(0, yDeck + 0.03, -L * 0.46);
        lip.rotation.x = 0.42;
        this.spoilerGroup.add(lip);
      } else if (custom.spoilerStyle === 2) {
        const wingMat = arch === 'wedge80s' ? this.bodyPaintMat : this.carbonMat;
        const strutMat = arch === 'wedge80s' ? this.bodyPaintMat : this.chromeMat;
        const blade = new THREE.Mesh(buildExtrudeWingAirfoil(W * 0.98, 0.3, 0.046), wingMat);
        blade.position.set(0, yDeck + 0.36, -L * 0.44);
        blade.rotation.x = 0.14;
        this.spoilerGroup.add(blade);
        for (const s of [-1, 1]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.36, 0.14), strutMat);
          strut.position.set(s * W * 0.34, yDeck + 0.18, -L * 0.42);
          const endplate = new THREE.Mesh(
            new THREE.BoxGeometry(0.03, 0.18, 0.34),
            arch === 'wedge80s' ? this.bodyPaintMat : this.trimMat
          );
          endplate.position.set(s * W * 0.495, yDeck + 0.36, -L * 0.44);
          this.spoilerGroup.add(strut, endplate);
        }
      } else if (custom.spoilerStyle === 3) {
        const main = new THREE.Mesh(buildExtrudeWingAirfoil(W * 1.06, 0.34, 0.05), this.carbonMat);
        main.position.set(0, yDeck + 0.42, -L * 0.46);
        main.rotation.x = 0.16;
        const upper = new THREE.Mesh(buildExtrudeWingAirfoil(W * 0.98, 0.18, 0.032), this.caliperMat);
        upper.position.set(0, yDeck + 0.5, -L * 0.52);
        upper.rotation.x = 0.26;
        this.spoilerGroup.add(main, upper);
        for (const s of [-1, 1]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.16), this.carbonMat);
          strut.position.set(s * W * 0.3, yDeck + 0.21, -L * 0.44);
          const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.25, 0.38), this.carbonMat);
          endplate.position.set(s * W * 0.53, yDeck + 0.44, -L * 0.48);
          this.spoilerGroup.add(strut, endplate);
        }
      }
    }

    // Carbon Fiber Splitter, Side Skirts & Rear Diffuser Body Kit (cars only)
    this.clearGroup(this.bodyKitGroup);
    if (!isHeavyCommercial && !isUtilityPickup) {
      if (custom.bodyKit >= 1) {
        const splitter = new THREE.Mesh(new THREE.BoxGeometry(W * 1.01, 0.038, 0.32), this.carbonMat);
        splitter.position.set(0, 0.145, L * 0.48);
        this.bodyKitGroup.add(splitter);
      }
      if (custom.bodyKit >= 2) {
        const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, 0.11, 0.22), this.carbonMat);
        diffuser.position.set(0, 0.17, -L * 0.48);
        this.bodyKitGroup.add(diffuser);
        for (let i = -2; i <= 2; i++) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.24), this.caliperMat);
          fin.position.set(i * 0.23, 0.17, -L * 0.48);
          this.bodyKitGroup.add(fin);
        }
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
    policePursuing = false,
    rpm = 900,
    maxRpm = 8000,
    speedKmh = 0,
    gear = 1,
    nitroActive = false
  ): void {
    dt = Number.isFinite(dt) ? Math.min(0.16, Math.max(0, dt)) : 0;
    if (!Number.isFinite(steerAngle)) steerAngle = 0;
    if (!Number.isFinite(wheelSpinRad)) wheelSpinRad = 0;
    this.bodyGroup.position.y = this.baseBodyY;
    this.bodyGroup.rotation.x = pitchRad;
    this.bodyGroup.rotation.z = rollRad;

    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      if (w.isFront) w.pivot.rotation.y = steerAngle;
      w.spinGroup.rotation.x = wheelSpinRad;
      w.pivot.position.y = w.restLocalPos.y + (Number.isFinite(suspCompressions[w.suspIndex]) ? suspCompressions[w.suspIndex] : 0);
    }

    if (this.gltfCar) {
      for (let i = 0; i < this.gltfCar.wheels.length; i++) {
        const gw = this.gltfCar.wheels[i];
        if (gw.isFront) gw.steerPivot.rotation.y = steerAngle;
        gw.spinPivot.rotation.x = wheelSpinRad;
        gw.steerPivot.position.y = gw.restY + (suspCompressions[i % 4] || 0);
      }
      if (this.gltfCar.steeringWheel) {
        this.gltfCar.steeringWheel.rotation.z = -steerAngle * 2.2;
      }
    }

    if (this.nitroFlames.length > 0) {
      const flicker = 0.78 + Math.random() * 0.48;
      for (const fl of this.nitroFlames) {
        fl.visible = nitroActive;
        if (nitroActive) {
          fl.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, flicker);
        }
      }
    }

    if (this.interior) {
      this.interior.update(dt, steerAngle, rpm, maxRpm, speedKmh, gear);
    }

    const headIntensity = 0.45 + nightFactor * 2.8 * (1 - this.damage.state.headlights * 0.5);
    for (const hm of this.headlightMats) {
      hm.emissiveIntensity = headIntensity;
    }
    for (const sp of this.headGlowSprites) {
      const mat = sp.material as THREE.SpriteMaterial;
      mat.opacity = Math.min(0.92, 0.1 + nightFactor * 0.72 * (1 - this.damage.state.headlights * 0.5));
      sp.visible = nightFactor > 0.2;
    }
    if (this.headlightSpot) {
      const needSpot = nightFactor > 0.35;
      this.headlightSpot.visible = needSpot;
      this.headlightSpot.intensity = needSpot ? nightFactor * 60 : 0;
    }

    const tailIntensity = isBraking ? 3.8 : 0.65 + nightFactor * 1.1;
    for (const tm of this.taillightMats) {
      tm.emissiveIntensity = tailIntensity;
    }
    for (const sp of this.tailGlowSprites) {
      const mat = sp.material as THREE.SpriteMaterial;
      mat.opacity = isBraking ? 0.92 : Math.min(0.62, 0.12 + nightFactor * 0.45);
      sp.visible = isBraking || nightFactor > 0.2;
      const sc = isBraking ? 1.35 : 0.95;
      sp.scale.set(sc, sc * 0.48, 1);
    }

    const d = this.damage.state;
    if (this.frontBumper) this.frontBumper.position.z = this.spec.length * 0.47 - d.frontBumper * 0.12;
    if (this.rearBumper) this.rearBumper.position.z = -this.spec.length * 0.47 + d.rearBumper * 0.12;
    if (this.hoodMesh) this.hoodMesh.rotation.x = this.hoodRestRotX - d.hood * 0.14;

    if (this.policeBarLeft && this.policeBarRight) {
      this.flashTimer = (this.flashTimer + dt * (policePursuing ? 12 : 3)) % (Math.PI * 2);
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
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    }
  }

  private disposeGltfMaterials(loaded: LoadedGltfCar): void {
    for (const m of loaded.paintMaterials) m.dispose();
    for (const m of loaded.rimMaterials) m.dispose();
    for (const m of loaded.glassMaterials) m.dispose();
    for (const m of loaded.headlightMaterials) m.dispose();
    for (const m of loaded.taillightMaterials) m.dispose();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.interior) this.interior.dispose();
    if (this.gltfCar) {
      this.gltfCar.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData.ownedGeometry) {
          obj.geometry.dispose();
        }
      });
      // Do NOT dispose shared cached GLB geometries or shared template materials!
      this.disposeGltfMaterials(this.gltfCar);
      this.gltfCar = null;
    }
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      } else if (obj === this.shadowPlane) {
        this.shadowPlane.geometry.dispose();
        if (Array.isArray(this.shadowPlane.material)) {
          this.shadowPlane.material.forEach((m) => m.dispose());
        } else {
          this.shadowPlane.material.dispose();
        }
      } else if (obj instanceof THREE.Mesh && !this.usesGltf) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
