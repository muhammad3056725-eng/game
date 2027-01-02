import * as THREE from 'three';
import { CHUNK_SIZE, MAP_DEFS } from '../game/GameConfig';
import { MapId, RegionId } from '../game/types';
import { ProceduralTexturePack } from '../utils/ProceduralTextures';
import { clamp, mulberry32, smoothstep } from '../utils/MathUtils';
import { CollisionSystem } from '../physics/CollisionSystem';
import { MapModelCatalog } from './GltfMapLoader';
import { RoadNetwork } from './RoadNetwork';
import { TerrainSystem } from './Terrain';

export interface WorldMaterials {
  asphalt: THREE.MeshStandardMaterial;
  dirtRoad: THREE.MeshLambertMaterial;
  bridge: THREE.MeshStandardMaterial;
  concrete: THREE.MeshLambertMaterial;
  glassTower: THREE.MeshStandardMaterial;
  concreteBuilding: THREE.MeshStandardMaterial;
  warehouse: THREE.MeshLambertMaterial;
  lampPost: THREE.MeshStandardMaterial;
  lampBulb: THREE.MeshStandardMaterial;
  trunk: THREE.MeshLambertMaterial;
  foliage: THREE.MeshLambertMaterial;
  rock: THREE.MeshStandardMaterial;
  containerRed: THREE.MeshLambertMaterial;
  containerBlue: THREE.MeshLambertMaterial;
  containerAmber: THREE.MeshLambertMaterial;
  terrain: THREE.MeshStandardMaterial;
  neonAmber: THREE.MeshStandardMaterial;
  neonCyan: THREE.MeshStandardMaterial;
  chevronRed: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshLambertMaterial;
  woodDark: THREE.MeshLambertMaterial;
  steelLight: THREE.MeshStandardMaterial;
}

export interface SharedChunkGeometries {
  unitBox: THREE.BoxGeometry;
  rock: THREE.DodecahedronGeometry;
  trunk: THREE.CylinderGeometry;
  pineLower: THREE.ConeGeometry;
  pineUpper: THREE.ConeGeometry;
  roundCanopy: THREE.DodecahedronGeometry;
  cypress: THREE.ConeGeometry;
  pitchedRoof: THREE.ConeGeometry;
  silo: THREE.CylinderGeometry;
  dispose: () => void;
}

export function createSharedChunkGeometries(): SharedChunkGeometries {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const rock = new THREE.DodecahedronGeometry(1, 1);
  const trunk = new THREE.CylinderGeometry(0.26, 0.44, 1, 6);
  const pineLower = new THREE.ConeGeometry(2.7, 5.2, 7);
  const pineUpper = new THREE.ConeGeometry(1.9, 4.4, 7);
  const roundCanopy = new THREE.DodecahedronGeometry(2.6, 0);
  const cypress = new THREE.ConeGeometry(1.1, 8.8, 7);
  const pitchedRoof = new THREE.ConeGeometry(0.82, 1, 4);
  pitchedRoof.rotateY(Math.PI / 4);
  const silo = new THREE.CylinderGeometry(2.6, 2.7, 1, 10);
  return {
    unitBox,
    rock,
    trunk,
    pineLower,
    pineUpper,
    roundCanopy,
    cypress,
    pitchedRoof,
    silo,
    dispose: () => {
      unitBox.dispose();
      rock.dispose();
      trunk.dispose();
      pineLower.dispose();
      pineUpper.dispose();
      roundCanopy.dispose();
      cypress.dispose();
      pitchedRoof.dispose();
      silo.dispose();
    },
  };
}

export function createWorldMaterials(textures: ProceduralTexturePack, mapId: MapId = 'apex-bay'): WorldMaterials {
  const splatCfg = MAP_DEFS[mapId].splat;
  const texLoader = new THREE.TextureLoader();

  // High-res seamless wet alpine asphalt micro-aggregate bump map (keeps painted lane stripes intact)
  const asphaltBump = texLoader.load('assets/textures/wet-asphalt-albedo.jpg', (tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 6);
    tex.needsUpdate = true;
  });

  // 4-biome seamless 1024x1024 PBR terrain textures for elevation + slope splat shader
  const loadTile = (url: string) => {
    const t = texLoader.load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    });
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const terrainDetail = loadTile('assets/textures/alpine-grass-albedo.jpg');
  const terrainRock = loadTile('assets/textures/alpine-rock-albedo.jpg');
  const terrainSand = loadTile('assets/textures/desert-sand-albedo.jpg');
  const terrainSnow = loadTile('assets/textures/alpine-snow-albedo.jpg');

  // High-res seamless fractured mossy alpine granite albedo for tunnels, cliffs, and boulders
  const rockAlbedo = texLoader.load('assets/textures/alpine-rock-albedo.jpg', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.needsUpdate = true;
  });

  return {
    asphalt: new THREE.MeshStandardMaterial({
      map: textures.roadSurfaceMap,
      roughnessMap: textures.asphaltRoughness,
      bumpMap: asphaltBump,
      bumpScale: 0.025,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    dirtRoad: new THREE.MeshLambertMaterial({
      map: textures.dirtRoadMap,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    bridge: new THREE.MeshStandardMaterial({
      map: textures.roadSurfaceMap,
      bumpMap: asphaltBump,
      bumpScale: 0.02,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    concrete: new THREE.MeshLambertMaterial({
      map: textures.concreteMap,
    }),
    glassTower: new THREE.MeshStandardMaterial({
      map: textures.buildingGlassMap,
      emissiveMap: textures.buildingGlassEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.22,
      metalness: 0.45,
      roughness: 0.36,
      envMapIntensity: 0.65,
    }),
    concreteBuilding: new THREE.MeshStandardMaterial({
      map: textures.buildingConcreteMap,
      emissiveMap: textures.buildingConcreteEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.16,
      metalness: 0.05,
      roughness: 0.85,
      envMapIntensity: 0.2,
    }),
    warehouse: new THREE.MeshLambertMaterial({
      map: textures.warehouseMap,
    }),
    lampPost: new THREE.MeshStandardMaterial({
      color: 0x353942,
      metalness: 0.65,
      roughness: 0.42,
      envMapIntensity: 0.35,
    }),
    lampBulb: new THREE.MeshStandardMaterial({
      color: 0xffe8c2,
      emissive: 0xffd08a,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    }),
    trunk: new THREE.MeshLambertMaterial({
      color: 0x4a3525,
    }),
    foliage: new THREE.MeshLambertMaterial({
      color: 0xffffff,
    }),
    rock: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rockAlbedo,
      bumpMap: rockAlbedo,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.35,
    }),
    containerRed: new THREE.MeshLambertMaterial({
      color: 0x9e322a,
    }),
    containerBlue: new THREE.MeshLambertMaterial({
      color: 0x264e70,
    }),
    containerAmber: new THREE.MeshLambertMaterial({
      color: 0xb87a24,
    }),
    terrain: (() => {
      const m = new THREE.MeshStandardMaterial({
        map: terrainDetail,
        vertexColors: true,
        roughness: 0.93,
        metalness: 0.02,
        envMapIntensity: 0.32,
      });
      m.customProgramCacheKey = () => `apex-geo-splat-v2-${mapId}`;
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uTexGrass = { value: terrainDetail };
        shader.uniforms.uTexRock = { value: terrainRock };
        shader.uniforms.uTexSand = { value: terrainSand };
        shader.uniforms.uTexSnow = { value: terrainSnow };
        shader.uniforms.uApexSnowStart = { value: splatCfg.snowStart };
        shader.uniforms.uApexSnowFull = { value: splatCfg.snowFull };
        shader.uniforms.uApexSandBias = { value: splatCfg.sandBias };
        shader.uniforms.uApexSlopeStart = { value: splatCfg.slopeRockStart };
        shader.uniforms.uApexSlopeFull = { value: splatCfg.slopeRockFull };
        shader.uniforms.uApexRockTint = { value: new THREE.Vector3(...splatCfg.rockTint) };
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vApexWorldPos;
varying vec3 vApexWorldNormal;`
          )
          .replace(
            '#include <worldpos_vertex>',
            `#include <worldpos_vertex>
vec4 apexWp = modelMatrix * vec4(transformed, 1.0);
vApexWorldPos = apexWp.xyz;
vApexWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
uniform sampler2D uTexGrass;
uniform sampler2D uTexRock;
uniform sampler2D uTexSand;
uniform sampler2D uTexSnow;
uniform float uApexSnowStart;
uniform float uApexSnowFull;
uniform float uApexSandBias;
uniform float uApexSlopeStart;
uniform float uApexSlopeFull;
uniform vec3 uApexRockTint;
varying vec3 vApexWorldPos;
varying vec3 vApexWorldNormal;`
          )
          .replace(
            '#include <map_fragment>',
            `
// World-space elevation + slope splatting (no chunk seams, no cliff stretching)
vec2 uvFlat = vApexWorldPos.xz * 0.035;
vec2 uvSideX = vApexWorldPos.zy * 0.04;
vec2 uvSideZ = vApexWorldPos.xy * 0.04;
vec3 wn = normalize(vApexWorldNormal);
vec3 triW = pow(abs(wn), vec3(4.0));
triW /= max(dot(triW, vec3(1.0)), 0.0001);

vec3 colGrass = texture2D(uTexGrass, uvFlat).rgb;
vec3 colSand  = texture2D(uTexSand,  uvFlat).rgb;
vec3 colSnow  = texture2D(uTexSnow,  uvFlat).rgb;
vec3 colRock  = texture2D(uTexRock,  uvFlat).rgb * triW.y
              + texture2D(uTexRock,  uvSideX).rgb * triW.x
              + texture2D(uTexRock,  uvSideZ).rgb * triW.z;

float elev = vApexWorldPos.y;
float slopeRock = smoothstep(uApexSlopeStart, uApexSlopeFull, wn.y);
float beachSand = 1.0 - smoothstep(0.6, 5.2, elev);
float desertMask = smoothstep(-920.0, -1240.0, vApexWorldPos.x) * smoothstep(-880.0, -1200.0, vApexWorldPos.z);
float sandW = clamp(max(max(beachSand, desertMask * 0.92), uApexSandBias), 0.0, 1.0);
float snowW = smoothstep(uApexSnowStart, uApexSnowFull, elev) * smoothstep(0.50, 0.78, wn.y);

vec3 tintedRock = colRock * uApexRockTint;
vec3 geoCol = mix(colGrass, colSand, sandW);
geoCol = mix(geoCol, tintedRock, slopeRock);
geoCol = mix(geoCol, colSnow, snowW);
// Blend subtly with existing vertex colors to preserve regional road/biome tinting
geoCol = mix(geoCol, geoCol * diffuseColor.rgb * 1.35, 0.32);
// Procedural slope/crevice ambient occlusion darkening steep concave junctions & low basins
float rockAO = mix(1.0, 0.72, slopeRock * (1.0 - smoothstep(0.0, 18.0, elev)));
float macroAO = 0.88 + 0.12 * smoothstep(-2.0, 28.0, elev);
// Subtle subsurface scatter lift on high-altitude sunlit snow
vec3 sssLift = vec3(0.09, 0.12, 0.16) * snowW * (1.0 - slopeRock * 0.5);
diffuseColor.rgb = geoCol * rockAO * macroAO + sssLift;
`
          );
      };
      return m;
    })(),
    neonAmber: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
    neonCyan: new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
    chevronRed: new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xdc2626,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    }),
    terracotta: new THREE.MeshLambertMaterial({
      map: textures.terracottaTileMap,
      color: 0xd97450,
    }),
    woodDark: new THREE.MeshLambertMaterial({
      map: textures.timberPlankMap,
      color: 0x8b6243,
    }),
    steelLight: new THREE.MeshStandardMaterial({
      color: 0xc2c8d1,
      roughness: 0.42,
      metalness: 0.72,
    }),
  };
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _cliffCol = new THREE.Color(0x6d6c67);
const _redCliffCol = new THREE.Color(0xa6583b);
const _snowCol = new THREE.Color(0xe5edf5);

/**
 * High-performance WorldChunk with single-pass terrain height grid & 100% sculpted GLB architecture/trees.
 */
export class WorldChunk {
  public readonly cx: number;
  public readonly cz: number;
  public readonly key: string;
  public readonly group = new THREE.Group();
  public readonly region: RegionId;
  private colliderIds: string[] = [];
  private localGeometries: THREE.BufferGeometry[] = [];
  private shadowCasters: THREE.Mesh[] = [];
  private shadowsActive = true;

  constructor(
    cx: number,
    cz: number,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    materials: WorldMaterials,
    sharedGeos: SharedChunkGeometries,
    collisions: CollisionSystem,
    catalog?: MapModelCatalog | null
  ) {
    this.cx = cx;
    this.cz = cz;
    this.key = `${cx},${cz}`;

    const worldX0 = cx * CHUNK_SIZE;
    const worldZ0 = cz * CHUNK_SIZE;
    this.region = roads.getRegionAt(worldX0 + CHUNK_SIZE * 0.5, worldZ0 + CHUNK_SIZE * 0.5);

    const rng = mulberry32(((cx + 500) * 73856093) ^ ((cz + 500) * 19349663));

    this.buildTerrainPatch(worldX0, worldZ0, terrain, roads, materials);
    this.populateInstancedProps(worldX0, worldZ0, roads, terrain, materials, sharedGeos, collisions, rng, catalog);
    this.group.matrixAutoUpdate = false;
    this.group.updateMatrix();
  }

  private buildTerrainPatch(
    x0: number,
    z0: number,
    terrain: TerrainSystem,
    roads: RoadNetwork,
    materials: WorldMaterials
  ): void {
    const segs = 32;
    const cols = segs + 1;
    const step = CHUNK_SIZE / segs;
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const heights = new Float32Array(cols * cols);

    for (let iz = 0; iz < cols; iz++) {
      const wz = z0 + iz * step;
      for (let ix = 0; ix < cols; ix++) {
        const wx = x0 + ix * step;
        const h = terrain.getHeightAt(wx, wz);
        const rw = roads.getRoadElevationBlend(wx, wz).weight;
        heights[iz * cols + ix] = h;
        // Under roads, sink terrain 9cm to eliminate z-fighting; off-road, match exact physics height!
        pos.setY(iz * cols + ix, h - 0.09 * rw);
      }
    }

    const colors = new Float32Array(pos.count * 3);
    const twoStep = step * 2;
    for (let iz = 0; iz < cols; iz++) {
      const wz = z0 + iz * step;
      const izPrev = iz > 0 ? iz - 1 : 0;
      const izNext = iz < segs ? iz + 1 : segs;
      for (let ix = 0; ix < cols; ix++) {
        const wx = x0 + ix * step;
        const idx = iz * cols + ix;
        const h = heights[idx];

        const ixPrev = ix > 0 ? ix - 1 : 0;
        const ixNext = ix < segs ? ix + 1 : segs;
        const dhx = heights[iz * cols + ixNext] - heights[iz * cols + ixPrev];
        const dhz = heights[izNext * cols + ix] - heights[izPrev * cols + ix];
        const ny = twoStep / Math.hypot(dhx, twoStep, dhz);
        const cliffMask = clamp((0.89 - ny) * 5.2, 0, 1);

        const reg = roads.getRegionAt(wx, wz);
        const isRedRockMesa = wx < -460 && wz < -340;
        if (h < -0.3) {
          _color.setHex(0xb8a378); // sandy ocean / riverbed
        } else if (reg === 'downtown') {
          _color.setHex(0x4b4f56); // urban plaza stone
        } else if (reg === 'industrial') {
          _color.setHex(0x5a5b58); // industrial port gravel
        } else if (reg === 'coastal') {
          _color.setHex(h < 2.2 ? 0xe0c898 : h > 11 ? 0x8d8677 : 0x567244);
        } else if (reg === 'mountain') {
          if (h > 42) _color.setHex(0xe2ebf4); // glacier snow peak
          else if (h > 30) _color.setHex(0x888b8d); // alpine granite scree
          else if (h > 17) _color.setHex(0x576b48); // alpine meadow
          else _color.setHex(0x375230); // deep conifer forest moss
        } else if (isRedRockMesa) {
          // Red-Rock Canyon & Terraced Sandstone Mesas
          if (h > 18) _color.setHex(0xb86646);
          else if (h > 9) _color.setHex(0xc87f54);
          else _color.setHex(0x9a7a52);
        } else {
          // Countryside agricultural patchwork
          const fieldNoise = Math.sin(wx * 0.012) * Math.cos(wz * 0.011);
          const furrow = fieldNoise > 0.15 ? Math.sin(wx * 0.25) * 0.045 : 0;
          _color.setHex(fieldNoise > 0.15 ? 0xa38e48 : 0x53753a);
          _color.offsetHSL(0, 0, furrow);
        }

        if (cliffMask > 0.04 && h > 0.5) {
          _color.lerp(isRedRockMesa ? _redCliffCol : _cliffCol, cliffMask * 0.85);
        }
        if (h > 38 && ny > 0.82 && reg === 'mountain') {
          _color.lerp(_snowCol, smoothstep(38, 46, h) * 0.88);
        }

        const shade = 0.89 + Math.sin(wx * 0.045) * Math.cos(wz * 0.045) * 0.11;
        colors[idx * 3] = _color.r * shade;
        colors[idx * 3 + 1] = _color.g * shade;
        colors[idx * 3 + 2] = _color.b * shade;
      }
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.localGeometries.push(geo);

    const mesh = new THREE.Mesh(geo, materials.terrain);
    mesh.position.set(x0 + CHUNK_SIZE * 0.5, 0, z0 + CHUNK_SIZE * 0.5);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private addInst(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    colors?: THREE.Color[],
    castShadow = false
  ): void {
    if (matrices.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
      if (colors) inst.setColorAt(i, colors[i]);
    }
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    if (castShadow) this.shadowCasters.push(inst);
    this.group.add(inst);
  }

  public setShadowCasting(active: boolean): void {
    if (this.shadowsActive === active) return;
    this.shadowsActive = active;
    for (let i = 0; i < this.shadowCasters.length; i++) {
      this.shadowCasters[i].castShadow = active;
    }
  }

  private populateInstancedProps(
    x0: number,
    z0: number,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    materials: WorldMaterials,
    shared: SharedChunkGeometries,
    collisions: CollisionSystem,
    rng: () => number,
    catalog?: MapModelCatalog | null
  ): void {
    const glbTowerSpireM: THREE.Matrix4[] = [];
    const glbGlassTowerM: THREE.Matrix4[] = [];
    const glbMidriseM: THREE.Matrix4[] = [];
    const glbHangarM: THREE.Matrix4[] = [];
    const glbVillaM: THREE.Matrix4[] = [];
    const glbChaletM: THREE.Matrix4[] = [];
    const glbBarnM: THREE.Matrix4[] = [];
    const contRedM: THREE.Matrix4[] = [];
    const contBlueM: THREE.Matrix4[] = [];
    const contAmberM: THREE.Matrix4[] = [];
    const stackM: THREE.Matrix4[] = [];

    const rockM: THREE.Matrix4[] = [];
    const glbPineM: THREE.Matrix4[] = [];
    const glbOakM: THREE.Matrix4[] = [];
    const glbPalmM: THREE.Matrix4[] = [];
    const glbCypressM: THREE.Matrix4[] = [];

    // Fallback arrays used ONLY briefly before GLBs finish async boot
    const trunkM: THREE.Matrix4[] = [];
    const pineLowM: THREE.Matrix4[] = [];
    const pineLowC: THREE.Color[] = [];
    const pineUpM: THREE.Matrix4[] = [];
    const pineUpC: THREE.Color[] = [];
    const roundM: THREE.Matrix4[] = [];
    const roundC: THREE.Color[] = [];

    const hasGlbPine = Boolean(catalog && catalog.pineTree.length > 0);
    const hasGlbOak = Boolean(catalog && catalog.deciduousTree.length > 0);
    const hasGlbPalm = Boolean(catalog && catalog.palmTree.length > 0);
    const hasGlbCypress = Boolean(catalog && catalog.cypressTree.length > 0);
    const hasGlbRock = Boolean(catalog && catalog.graniteCrag.length > 0);
    const hasGlbTower = Boolean(catalog && catalog.towerSpire.length > 0);
    const hasGlbGlassTower = Boolean(catalog && catalog.glassTower.length > 0);
    const hasGlbMidrise = Boolean(catalog && catalog.midrisePlaza.length > 0);
    const hasGlbHangar = Boolean(catalog && catalog.hangar.length > 0);
    const hasGlbVilla = Boolean(catalog && catalog.villa.length > 0);
    const hasGlbChalet = Boolean(catalog && catalog.chalet.length > 0);
    const hasGlbBarn = Boolean(catalog && catalog.barn.length > 0);

    const addBoxCollider = (x: number, z: number, w: number, d: number, kind: string) => {
      const id = `${this.key}_${this.colliderIds.length}`;
      this.colliderIds.push(id);
      collisions.addStaticBox({
        id,
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        kind,
      });
    };

    const pushBox = (
      arr: THREE.Matrix4[],
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      ry = 0
    ) => {
      _dummy.position.set(x, y, z);
      _dummy.rotation.set(0, ry, 0);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      arr.push(_dummy.matrix.clone());
    };

    const getMinGroundY = (wx: number, wz: number, hw: number, hd: number) =>
      Math.min(
        terrain.getHeightAt(wx, wz),
        terrain.getHeightAt(wx - hw, wz - hd),
        terrain.getHeightAt(wx + hw, wz - hd),
        terrain.getHeightAt(wx - hw, wz + hd),
        terrain.getHeightAt(wx + hw, wz + hd)
      );

    const pushTree = (x: number, y: number, z: number, scale: number, isPine: boolean) => {
      if (isPine && hasGlbPine) {
        pushBox(
          glbPineM,
          x,
          y - 0.15,
          z,
          scale * 1.08,
          scale * (0.95 + rng() * 0.35),
          scale * 1.08,
          rng() * Math.PI * 2
        );
        return;
      }
      if (!isPine && hasGlbOak) {
        pushBox(
          glbOakM,
          x,
          y - 0.15,
          z,
          scale * 1.05,
          scale * (0.92 + rng() * 0.28),
          scale * 1.05,
          rng() * Math.PI * 2
        );
        return;
      }
      pushBox(trunkM, x, y + 1.45 * scale, z, scale, 4.6 * scale, scale, rng() * Math.PI * 2);
      if (isPine) {
        const tint = rng() > 0.5 ? 0x294b2e : 0x345b36;
        _dummy.position.set(x, y + 4.8 * scale, z);
        _dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        _dummy.scale.set(scale * 0.95, scale * 1.05, scale * 0.95);
        _dummy.updateMatrix();
        pineLowM.push(_dummy.matrix.clone());
        pineLowC.push(new THREE.Color(tint));

        _dummy.position.set(x, y + 7.4 * scale, z);
        _dummy.scale.multiplyScalar(0.86);
        _dummy.updateMatrix();
        pineUpM.push(_dummy.matrix.clone());
        pineUpC.push(new THREE.Color(tint).offsetHSL(0, 0, 0.04));
      } else {
        const tint = rng() > 0.5 ? 0x4b7434 : 0x5c853f;
        _dummy.position.set(x, y + 4.7 * scale, z);
        _dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        _dummy.scale.set(scale, scale * 0.92, scale);
        _dummy.updateMatrix();
        roundM.push(_dummy.matrix.clone());
        roundC.push(new THREE.Color(tint));
      }
    };

    if (this.region === 'downtown') {
      // Sculpted architectural towers on clean block grid
      for (let lx = 24; lx < CHUNK_SIZE; lx += 44) {
        for (let lz = 24; lz < CHUNK_SIZE; lz += 44) {
          const wx = x0 + lx;
          const wz = z0 + lz;
          const w = 21 + rng() * 13;
          const d = 21 + rng() * 13;
          if (roads.isOnRoadOrShoulder(wx, wz, Math.max(w, d) * 0.5 + 4.2)) continue;
          if (Math.hypot(wx - 58, wz - 22) < 24) continue;

          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 0.5;
          if (baseH < -0.8) continue;

          const distCenter = Math.hypot(wx, wz);
          const isTall = distCenter < 220 && rng() > 0.22;
          const h = (isTall ? 46 + rng() * 76 : 18 + rng() * 28) + 0.5;
          const rot = Math.floor(rng() * 4) * (Math.PI / 2);

          const roll = rng();
          if (isTall && roll > 0.45 && hasGlbTower) {
            pushBox(glbTowerSpireM, wx, baseH, wz, w, h, d, rot);
          } else if (roll > 0.2 && hasGlbGlassTower) {
            pushBox(glbGlassTowerM, wx, baseH, wz, w, h, d, rot);
          } else if (hasGlbMidrise) {
            pushBox(glbMidriseM, wx, baseH, wz, w, Math.min(h, 36), d, rot);
          }
          addBoxCollider(wx, wz, w, d, 'building');
        }
      }
    } else if (this.region === 'industrial') {
      for (let i = 0; i < 6; i++) {
        const wx = x0 + 22 + rng() * (CHUNK_SIZE - 44);
        const wz = z0 + 22 + rng() * (CHUNK_SIZE - 44);
        if (Math.hypot(wx - 840, wz - 145) < 26) continue;
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < -0.5) continue;

        if (rng() > 0.42) {
          const w = 26 + rng() * 18;
          const d = 18 + rng() * 14;
          if (roads.isOnRoadOrShoulder(wx, wz, Math.max(w, d) * 0.5 + 4.0)) continue;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 0.6;
          if (baseH < -0.8) continue;
          const h = 11 + rng() * 8 + (centerH - baseH);
          const rot = Math.floor(rng() * 2) * (Math.PI / 2);

          if (hasGlbHangar) {
            pushBox(glbHangarM, wx, baseH, wz, w, h, d, rot);
          }
          if (rng() > 0.62) {
            pushBox(stackM, wx + w * 0.36, baseH + 15, wz, 0.9, 32, 0.9);
          }
          addBoxCollider(wx, wz, w, d, 'warehouse');
        } else {
          if (roads.isOnRoadOrShoulder(wx, wz, 13)) continue;
          const stack = 1 + Math.floor(rng() * 3);
          const baseH = getMinGroundY(wx, wz, 6, 2.2) - 0.25;
          if (baseH < -0.8) continue;
          const targetArr = [contRedM, contBlueM, contAmberM][i % 3];
          for (let s = 0; s < stack; s++) {
            pushBox(targetArr, wx, baseH + 1.6 + s * 3.2, wz, 12, 3.1, 4.2);
          }
          addBoxCollider(wx, wz, 12, 4.2, 'container');
        }
      }
    } else if (this.region === 'coastal') {
      for (let i = 0; i < 20; i++) {
        const wx = x0 + 12 + rng() * (CHUNK_SIZE - 24);
        const wz = z0 + 12 + rng() * (CHUNK_SIZE - 24);
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < 0.3 || roads.isOnRoadOrShoulder(wx, wz, 14)) continue;

        if (rng() > 0.84 && centerH > 2.4 && hasGlbVilla) {
          const w = 13 + rng() * 6;
          const d = 11 + rng() * 5;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 0.8;
          const h = 7.2 + rng() * 3.5 + (centerH - baseH);
          pushBox(glbVillaM, wx, baseH, wz, w, h, d, rng() * Math.PI * 2);
          addBoxCollider(wx, wz, w, d, 'villa');
        } else if (rng() > 0.55) {
          const r = 3.2 + rng() * 6.5;
          _dummy.position.set(wx, centerH - r * 0.14, wz);
          _dummy.rotation.set(rng() * 0.35, rng() * Math.PI, rng() * 0.35);
          _dummy.scale.set(r * 1.3, r * 0.85, r * 1.08);
          _dummy.updateMatrix();
          rockM.push(_dummy.matrix.clone());
        } else if (centerH < 6.0 && hasGlbPalm) {
          const sc = 0.95 + rng() * 0.55;
          pushBox(glbPalmM, wx, centerH - 0.2, wz, sc, sc, sc, rng() * Math.PI * 2);
        } else if (rng() > 0.45 && hasGlbCypress) {
          const sc = 0.95 + rng() * 0.55;
          pushBox(glbCypressM, wx, centerH - 0.15, wz, sc, sc * 1.1, sc, rng() * Math.PI);
        } else {
          pushTree(wx, centerH, wz, 0.92 + rng() * 0.45, false);
        }
      }
    } else if (this.region === 'mountain') {
      for (let i = 0; i < 28; i++) {
        const wx = x0 + 10 + rng() * (CHUNK_SIZE - 20);
        const wz = z0 + 10 + rng() * (CHUNK_SIZE - 20);
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < 0.2 || roads.isOnRoadOrShoulder(wx, wz, 13)) continue;

        if (i === 0 && rng() > 0.52 && centerH > 7 && centerH < 34 && hasGlbChalet) {
          const w = 12;
          const d = 11;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 1.1;
          const h = 8.4 + (centerH - baseH);
          pushBox(glbChaletM, wx, baseH, wz, w, h, d, rng() * Math.PI * 2);
          addBoxCollider(wx, wz, w, d, 'chalet');
        } else if (rng() > 0.68 || centerH > 34) {
          const r = 3.8 + rng() * 8.5;
          _dummy.position.set(wx, centerH - r * 0.18, wz);
          _dummy.rotation.set(rng() * 0.35, rng() * Math.PI, rng() * 0.35);
          _dummy.scale.set(r * 1.38, r * (centerH > 30 ? 1.4 : 0.95), r * 1.15);
          _dummy.updateMatrix();
          rockM.push(_dummy.matrix.clone());
        } else {
          pushTree(wx, centerH, wz, 0.95 + rng() * 0.72, true);
        }
      }
    } else {
      // Countryside & Red-Rock Rally Canyon
      for (let i = 0; i < 22; i++) {
        const wx = x0 + 12 + rng() * (CHUNK_SIZE - 24);
        const wz = z0 + 12 + rng() * (CHUNK_SIZE - 24);
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < 0.2 || roads.isOnRoadOrShoulder(wx, wz, 13)) continue;
        const inRedRock = wx < -500 && wz < -380;

        if (i === 0 && !inRedRock && rng() > 0.38 && hasGlbBarn) {
          const w = 16;
          const d = 13;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 0.8;
          const h = 10.5 + (centerH - baseH);
          pushBox(glbBarnM, wx, baseH, wz, w, h, d, Math.floor(rng() * 4) * (Math.PI / 2));
          addBoxCollider(wx, wz, w, d, 'barn');
        } else if (rng() > (inRedRock ? 0.35 : 0.82)) {
          const r = inRedRock ? 3.2 + rng() * 7.5 : 1.8 + rng() * 2.8;
          _dummy.position.set(wx, centerH - r * 0.14, wz);
          _dummy.rotation.set(0, rng() * Math.PI, 0);
          _dummy.scale.set(r * 1.35, r * (inRedRock ? 1.18 : 0.78), r * 1.05);
          _dummy.updateMatrix();
          rockM.push(_dummy.matrix.clone());
        } else if (rng() > 0.72 && hasGlbCypress && !inRedRock) {
          const sc = 0.95 + rng() * 0.45;
          pushBox(glbCypressM, wx, centerH - 0.15, wz, sc, sc * 1.05, sc, rng() * Math.PI);
        } else {
          pushTree(wx, centerH, wz, 0.92 + rng() * 0.5, inRedRock || rng() > 0.65);
        }
      }
    }

    // Instanced sculpted GLB architecture (castShadow false on huge blocks keeps shadow pass ultra-fast!)
    if (catalog) {
      for (const list of [
        { mats: glbTowerSpireM, parts: catalog.towerSpire },
        { mats: glbGlassTowerM, parts: catalog.glassTower },
        { mats: glbMidriseM, parts: catalog.midrisePlaza },
        { mats: glbHangarM, parts: catalog.hangar },
        { mats: glbVillaM, parts: catalog.villa },
        { mats: glbChaletM, parts: catalog.chalet },
        { mats: glbBarnM, parts: catalog.barn },
      ]) {
        if (list.mats.length > 0) {
          for (const part of list.parts) {
            this.addInst(part.geometry, part.material, list.mats, undefined, false);
          }
        }
      }
    }

    this.addInst(shared.unitBox, materials.containerRed, contRedM);
    this.addInst(shared.unitBox, materials.containerBlue, contBlueM);
    this.addInst(shared.unitBox, materials.containerAmber, contAmberM);
    this.addInst(shared.silo, materials.concrete, stackM);

    if (hasGlbRock && rockM.length > 0 && catalog) {
      for (const part of catalog.graniteCrag) {
        this.addInst(part.geometry, part.material, rockM);
      }
    } else {
      this.addInst(shared.rock, materials.rock, rockM);
    }

    if (glbPineM.length > 0 && catalog) {
      for (const part of catalog.pineTree) {
        this.addInst(part.geometry, part.material, glbPineM);
      }
    }
    if (glbOakM.length > 0 && catalog) {
      for (const part of catalog.deciduousTree) {
        this.addInst(part.geometry, part.material, glbOakM);
      }
    }
    if (glbPalmM.length > 0 && catalog) {
      for (const part of catalog.palmTree) {
        this.addInst(part.geometry, part.material, glbPalmM);
      }
    }
    if (glbCypressM.length > 0 && catalog) {
      for (const part of catalog.cypressTree) {
        this.addInst(part.geometry, part.material, glbCypressM);
      }
    }

    this.addInst(shared.trunk, materials.trunk, trunkM);
    this.addInst(shared.pineLower, materials.foliage, pineLowM, pineLowC);
    this.addInst(shared.pineUpper, materials.foliage, pineUpM, pineUpC);
    this.addInst(shared.roundCanopy, materials.foliage, roundM, roundC);
  }

  public dispose(collisions: CollisionSystem): void {
    for (const id of this.colliderIds) {
      collisions.removeStaticBox(id);
    }
    this.colliderIds = [];
    for (const g of this.localGeometries) {
      g.dispose();
    }
    this.localGeometries = [];
  }
}
