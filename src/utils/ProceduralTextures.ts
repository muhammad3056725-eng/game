import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  roadSurfaceMap: THREE.CanvasTexture;
  dirtRoadMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  rockCliffMap: THREE.CanvasTexture;
  terrainDetailBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  terracottaTileMap: THREE.CanvasTexture;
  timberPlankMap: THREE.CanvasTexture;
  buildingGlassMap: THREE.CanvasTexture;
  buildingGlassEmissive: THREE.CanvasTexture;
  buildingConcreteMap: THREE.CanvasTexture;
  buildingConcreteEmissive: THREE.CanvasTexture;
  warehouseMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  garageFloorMap: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  carbonFiberMap: THREE.CanvasTexture;
  carbonFiberBump: THREE.CanvasTexture;
  brakeRotorMap: THREE.CanvasTexture;
  lightGlowSprite: THREE.CanvasTexture;
  metallicFlakeBump: THREE.CanvasTexture;
  hexGrilleMap: THREE.CanvasTexture;
  hexGrilleBump: THREE.CanvasTexture;
  headlightLensMap: THREE.CanvasTexture;
  taillightLensMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configure(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // High-detail fine weathered asphalt aggregate
  const [ac, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#2d3138';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 30 + Math.floor(Math.random() * 38);
    actx.fillStyle = `rgb(${s},${s + 1},${s + 3})`;
    actx.fillRect(x, y, 2, 2);
  }
  const asphaltMap = track(configure(ac, true, maxAnisotropy, 1, 1));

  // Asphalt micro-bump for sunlit grazing sparkle
  const [abc, abctx] = makeCanvas(256, 256);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 90 + Math.floor(Math.random() * 85);
    abctx.fillStyle = `rgb(${v},${v},${v})`;
    abctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltBump = track(configure(abc, false, maxAnisotropy, 2, 2));

  // Asphalt roughness (realistic matte aggregate with subtle damp sheen — no blinding mirror glare)
  const [arc, arctx] = makeCanvas(256, 256);
  arctx.fillStyle = '#e8e8e8';
  arctx.fillRect(0, 0, 256, 256);
  // Subtle wheel track polish
  arctx.fillStyle = '#d0d0d0';
  arctx.fillRect(42, 0, 32, 256);
  arctx.fillRect(182, 0, 32, 256);
  for (let i = 0; i < 3800; i++) {
    const v = 195 + Math.floor(Math.random() * 55);
    arctx.fillStyle = `rgb(${v},${v},${v})`;
    arctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 16 + Math.random() * 28;
    const g = arctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(130,130,130,0.4)');
    g.addColorStop(1, 'rgba(130,130,130,0)');
    arctx.fillStyle = g;
    arctx.beginPath();
    arctx.arc(x, y, r, 0, Math.PI * 2);
    arctx.fill();
  }
  const asphaltRoughness = track(configure(arc, false, maxAnisotropy, 1, 1));

  // Photorealistic European/Alpine highway tarmac surface
  const [rc, rctx] = makeCanvas(512, 512);
  rctx.fillStyle = '#30343b';
  rctx.fillRect(0, 0, 512, 512);
  // Slight crown shading toward road edges
  const crown = rctx.createLinearGradient(0, 0, 512, 0);
  crown.addColorStop(0, 'rgba(0,0,0,0.28)');
  crown.addColorStop(0.12, 'rgba(255,255,255,0.03)');
  crown.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  crown.addColorStop(0.88, 'rgba(255,255,255,0.03)');
  crown.addColorStop(1, 'rgba(0,0,0,0.28)');
  rctx.fillStyle = crown;
  rctx.fillRect(0, 0, 512, 512);
  // Fine stone aggregate noise
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 34 + Math.floor(Math.random() * 36);
    rctx.fillStyle = `rgba(${s},${s + 2},${s + 5},0.55)`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Subtle gravel shoulder edges
  rctx.fillStyle = 'rgba(130, 122, 108, 0.35)';
  rctx.fillRect(0, 0, 20, 512);
  rctx.fillRect(492, 0, 20, 512);
  // Tire wear lanes
  rctx.fillStyle = 'rgba(14,16,20,0.28)';
  rctx.fillRect(88, 0, 44, 512);
  rctx.fillRect(156, 0, 44, 512);
  rctx.fillRect(312, 0, 44, 512);
  rctx.fillRect(380, 0, 44, 512);
  // Crisp white edge lines
  rctx.fillStyle = 'rgba(240,242,245,0.92)';
  rctx.fillRect(26, 0, 9, 512);
  rctx.fillRect(477, 0, 9, 512);
  // Double amber center line
  rctx.fillStyle = 'rgba(240,185,78,0.88)';
  rctx.fillRect(247, 0, 6, 512);
  rctx.fillRect(259, 0, 6, 512);
  // Clean dashed inner lane lines
  rctx.fillStyle = 'rgba(235,238,242,0.72)';
  for (let y = 0; y < 512; y += 64) {
    rctx.fillRect(138, y + 10, 5, 34);
    rctx.fillRect(369, y + 10, 5, 34);
  }
  // Subtle tar crack lines for authenticity
  rctx.strokeStyle = 'rgba(16,18,22,0.35)';
  rctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    let cx = 60 + Math.random() * 390;
    let cy = Math.random() * 512;
    rctx.beginPath();
    rctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 18;
      cy += 10 + Math.random() * 20;
      rctx.lineTo(cx, cy);
    }
    rctx.stroke();
  }
  const roadSurfaceMap = track(configure(rc, true, maxAnisotropy, 1, 1));

  // Textured rally gravel/dirt road with wheel ruts & stone speckles
  const [dc, dctx] = makeCanvas(512, 512);
  dctx.fillStyle = '#8b6e50';
  dctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const r = 104 + Math.floor(Math.random() * 56);
    dctx.fillStyle = `rgba(${r},${Math.floor(r * 0.8)},${Math.floor(r * 0.58)},0.65)`;
    dctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  dctx.fillStyle = 'rgba(84,62,42,0.42)';
  dctx.fillRect(92, 0, 68, 512);
  dctx.fillRect(352, 0, 68, 512);
  dctx.fillStyle = 'rgba(98,112,68,0.45)';
  dctx.fillRect(0, 0, 34, 512);
  dctx.fillRect(478, 0, 34, 512);
  const dirtRoadMap = track(configure(dc, true, maxAnisotropy, 1, 1));

  // Detailed natural terrain grass/soil/pebble texture (tinted smoothly by biome vertex colors!)
  const [gc, gctx] = makeCanvas(512, 512);
  gctx.fillStyle = '#d4d6c8';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 12 + Math.random() * 34;
    const shade = Math.random() > 0.5 ? 'rgba(255,255,248,0.11)' : 'rgba(65,72,58,0.14)';
    gctx.fillStyle = shade;
    gctx.beginPath();
    gctx.arc(x, y, r, 0, Math.PI * 2);
    gctx.fill();
  }
  for (let i = 0; i < 18000; i++) {
    const v = 165 + Math.floor(Math.random() * 82);
    gctx.fillStyle = `rgba(${v},${v + 2},${Math.max(0, v - 10)},0.48)`;
    gctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.floor(Math.random() * 2), 2);
  }
  // Fine botanical grass blades & earth micro-tufts
  gctx.strokeStyle = 'rgba(78, 86, 62, 0.25)';
  gctx.lineWidth = 1;
  for (let i = 0; i < 1400; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    gctx.beginPath();
    gctx.moveTo(gx, gy);
    gctx.lineTo(gx + (Math.random() - 0.5) * 4, gy - 3 - Math.random() * 4);
    gctx.stroke();
  }
  const grassMap = track(configure(gc, true, maxAnisotropy, 5, 5));

  // Stratified alpine granite & Mediterranean limestone cliff texture
  const [rcf, rcfctx] = makeCanvas(512, 512);
  rcfctx.fillStyle = '#73767a';
  rcfctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 6) {
    const band = 96 + Math.floor(Math.sin(y * 0.045) * 18 + Math.random() * 26);
    rcfctx.fillStyle = `rgba(${band},${band - 2},${band - 5},0.55)`;
    rcfctx.fillRect(0, y, 512, 4 + Math.random() * 4);
  }
  for (let i = 0; i < 12000; i++) {
    const v = 70 + Math.floor(Math.random() * 110);
    rcfctx.fillStyle = `rgba(${v},${v},${v - 2},0.35)`;
    rcfctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  // Natural fracture fissures
  rcfctx.strokeStyle = 'rgba(28,30,34,0.42)';
  rcfctx.lineWidth = 1.6;
  for (let i = 0; i < 24; i++) {
    let fx = Math.random() * 512;
    let fy = Math.random() * 512;
    rcfctx.beginPath();
    rcfctx.moveTo(fx, fy);
    for (let s = 0; s < 5; s++) {
      fx += 14 + Math.random() * 24;
      fy += (Math.random() - 0.5) * 16;
      rcfctx.lineTo(fx, fy);
    }
    rcfctx.stroke();
  }
  const rockCliffMap = track(configure(rcf, true, maxAnisotropy, 3, 3));

  // Terrain micro-relief bump map
  const [tbc, tbctx] = makeCanvas(256, 256);
  tbctx.fillStyle = '#808080';
  tbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8500; i++) {
    const v = 64 + Math.floor(Math.random() * 128);
    tbctx.fillStyle = `rgb(${v},${v},${v})`;
    tbctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const terrainDetailBump = track(configure(tbc, false, maxAnisotropy, 6, 6));

  // Concrete / ashlar plaza paving stones
  const [cc, cctx] = makeCanvas(256, 256);
  cctx.fillStyle = '#84888f';
  cctx.fillRect(0, 0, 256, 256);
  cctx.strokeStyle = 'rgba(26,29,34,0.34)';
  cctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    cctx.beginPath();
    cctx.moveTo(0, y);
    cctx.lineTo(256, y);
    cctx.stroke();
    const rowOff = ((y / 32) & 1) * 32;
    for (let x = rowOff; x < 256; x += 64) {
      cctx.beginPath();
      cctx.moveTo(x, y);
      cctx.lineTo(x, y + 32);
      cctx.stroke();
    }
  }
  for (let i = 0; i < 2800; i++) {
    const v = 104 + Math.floor(Math.random() * 48);
    cctx.fillStyle = `rgba(${v},${v},${v + 3},0.32)`;
    cctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const concreteMap = track(configure(cc, true, maxAnisotropy, 1, 1));

  // Mediterranean scalloped terracotta villa roof tiles
  const [ttc, ttctx] = makeCanvas(256, 256);
  ttctx.fillStyle = '#9c4527';
  ttctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 256; row += 24) {
    for (let col = 0; col < 256; col += 20) {
      const shade = 140 + Math.floor(Math.random() * 34);
      ttctx.fillStyle = `rgb(${shade},${Math.floor(shade * 0.44)},${Math.floor(shade * 0.25)})`;
      ttctx.beginPath();
      ttctx.arc(col + 10, row + 12, 10, 0, Math.PI, false);
      ttctx.fill();
      ttctx.strokeStyle = 'rgba(42,14,8,0.45)';
      ttctx.lineWidth = 1.5;
      ttctx.stroke();
    }
  }
  const terracottaTileMap = track(configure(ttc, true, maxAnisotropy, 2, 2));

  // Alpine cedar chalet timber planking
  const [tpc, tpctx] = makeCanvas(256, 256);
  tpctx.fillStyle = '#5e3f27';
  tpctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 22) {
    const tone = 78 + Math.floor(Math.random() * 24);
    tpctx.fillStyle = `rgb(${tone},${Math.floor(tone * 0.66)},${Math.floor(tone * 0.42)})`;
    tpctx.fillRect(0, y, 256, 20);
    tpctx.fillStyle = 'rgba(22,12,6,0.5)';
    tpctx.fillRect(0, y + 20, 256, 2);
  }
  const timberPlankMap = track(configure(tpc, true, maxAnisotropy, 2, 2));

  // Modern architectural glass facade + night emissive
  const [bgc, bgctx] = makeCanvas(256, 512);
  const [bgec, bgectx] = makeCanvas(256, 512);
  bgctx.fillStyle = '#1b2430';
  bgctx.fillRect(0, 0, 256, 512);
  bgectx.fillStyle = '#000000';
  bgectx.fillRect(0, 0, 256, 512);
  const cols = 8;
  const rows = 20;
  const cw = 256 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random() > 0.42;
      const warm = Math.random() > 0.35;
      const x = c * cw + 3;
      const y = r * rh + 4;
      const w = cw - 6;
      const h = rh - 7;
      bgctx.fillStyle = lit ? (warm ? '#7c8ea1' : '#65809e') : '#29394d';
      bgctx.fillRect(x, y, w, h);
      if (lit && Math.random() > 0.25) {
        const alpha = 0.42 + Math.random() * 0.5;
        bgectx.fillStyle = warm
          ? `rgba(255, 214, 150, ${alpha})`
          : `rgba(160, 210, 255, ${alpha})`;
        bgectx.fillRect(x, y, w, h);
      }
    }
  }
  const buildingGlassMap = track(configure(bgc, true, maxAnisotropy, 1, 1));
  const buildingGlassEmissive = track(configure(bgec, true, maxAnisotropy, 1, 1));

  // Architectural stone/concrete mid-rise facade
  const [bcc, bcctx] = makeCanvas(256, 512);
  const [bcec, bcectx] = makeCanvas(256, 512);
  bcctx.fillStyle = '#6f6e6a';
  bcctx.fillRect(0, 0, 256, 512);
  bcectx.fillStyle = '#000000';
  bcectx.fillRect(0, 0, 256, 512);
  for (let r = 0; r < 14; r++) {
    for (let c = 0; c < 6; c++) {
      const x = c * 42 + 7;
      const y = r * 36 + 7;
      const w = 28;
      const h = 22;
      bcctx.fillStyle = '#262d36';
      bcctx.fillRect(x, y, w, h);
      if (Math.random() > 0.5) {
        const alpha = 0.4 + Math.random() * 0.5;
        bcectx.fillStyle = `rgba(255, 202, 134, ${alpha})`;
        bcectx.fillRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
  }
  const buildingConcreteMap = track(configure(bcc, true, maxAnisotropy, 1, 1));
  const buildingConcreteEmissive = track(configure(bcec, true, maxAnisotropy, 1, 1));

  // Industrial corrugated metal warehouse
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#535860';
  wctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    wctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.16)';
    wctx.fillRect(x, 0, 4, 256);
  }
  wctx.fillStyle = '#33363c';
  wctx.fillRect(0, 190, 256, 66);
  wctx.fillStyle = '#d48d28';
  wctx.fillRect(0, 184, 256, 6);
  const warehouseMap = track(configure(wc, true, maxAnisotropy, 2, 1));

  // Crisp grounded elliptical contact shadow
  const [sc, sctx] = makeCanvas(128, 128);
  const sg = sctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  sg.addColorStop(0, 'rgba(0,0,0,0.88)');
  sg.addColorStop(0.6, 'rgba(0,0,0,0.52)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configure(sc, true, 1, 1, 1));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // Smoke particle sprite
  const [smc, smctx] = makeCanvas(64, 64);
  const smg = smctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  smg.addColorStop(0, 'rgba(255,255,255,0.72)');
  smg.addColorStop(0.5, 'rgba(225,230,238,0.28)');
  smg.addColorStop(1, 'rgba(200,210,220,0)');
  smctx.fillStyle = smg;
  smctx.fillRect(0, 0, 64, 64);
  const smokeSprite = track(configure(smc, true, 1, 1, 1));
  smokeSprite.wrapS = THREE.ClampToEdgeWrapping;
  smokeSprite.wrapT = THREE.ClampToEdgeWrapping;

  // Garage polished concrete grid
  const [flc, flctx] = makeCanvas(512, 512);
  flctx.fillStyle = '#1b1f26';
  flctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    const v = 26 + Math.floor(Math.random() * 14);
    flctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    flctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  flctx.strokeStyle = 'rgba(255,255,255,0.06)';
  flctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    flctx.beginPath();
    flctx.moveTo(i, 0);
    flctx.lineTo(i, 512);
    flctx.stroke();
    flctx.beginPath();
    flctx.moveTo(0, i);
    flctx.lineTo(512, i);
    flctx.stroke();
  }
  const garageFloorMap = track(configure(flc, true, maxAnisotropy, 6, 6));

  // Ocean wave ripple bump texture
  const [wnc, wnctx] = makeCanvas(256, 256);
  wnctx.fillStyle = '#808080';
  wnctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const wave =
        Math.sin(x * 0.098 + y * 0.049) * 0.5 +
        Math.cos(x * 0.049 - y * 0.147) * 0.3 +
        Math.sin(y * 0.22) * 0.2;
      const v = Math.round(128 + wave * 64);
      wnctx.fillStyle = `rgb(${v},${v},${v})`;
      wnctx.fillRect(x, y, 2, 2);
    }
  }
  const waterNormalMap = track(configure(wnc, false, maxAnisotropy, 18, 18));

  // Procedural Performance Tire Tread (albedo + bump)
  const [trc, trctx] = makeCanvas(256, 256);
  const [trbc, trbctx] = makeCanvas(256, 256);
  trctx.fillStyle = '#181a1f';
  trctx.fillRect(0, 0, 256, 256);
  trbctx.fillStyle = '#c8c8c8';
  trbctx.fillRect(0, 0, 256, 256);
  // Circumferential rain channels
  for (const gx of [46, 98, 158, 210]) {
    trctx.fillStyle = '#090a0c';
    trctx.fillRect(gx - 5, 0, 10, 256);
    trbctx.fillStyle = '#242424';
    trbctx.fillRect(gx - 5, 0, 10, 256);
  }
  // Directional chevron shoulder sipes
  trctx.strokeStyle = '#0a0b0e';
  trctx.lineWidth = 4;
  trbctx.strokeStyle = '#303030';
  trbctx.lineWidth = 4;
  for (let y = 0; y < 256; y += 24) {
    trctx.beginPath();
    trctx.moveTo(0, y + 8);
    trctx.lineTo(44, y);
    trctx.moveTo(256, y + 8);
    trctx.lineTo(212, y);
    trctx.moveTo(104, y + 4);
    trctx.lineTo(152, y + 14);
    trctx.stroke();

    trbctx.beginPath();
    trbctx.moveTo(0, y + 8);
    trbctx.lineTo(44, y);
    trbctx.moveTo(256, y + 8);
    trbctx.lineTo(212, y);
    trbctx.moveTo(104, y + 4);
    trbctx.lineTo(152, y + 14);
    trbctx.stroke();
  }
  const tireTreadMap = track(configure(trc, true, maxAnisotropy, 1, 5));
  const tireTreadBump = track(configure(trbc, false, maxAnisotropy, 1, 5));

  // Procedural 2x2 Twill Carbon Fiber Weave (albedo + bump)
  const [cfc, cfctx] = makeCanvas(128, 128);
  const [cfbc, cfbctx] = makeCanvas(128, 128);
  cfctx.fillStyle = '#14171c';
  cfctx.fillRect(0, 0, 128, 128);
  cfbctx.fillStyle = '#606060';
  cfbctx.fillRect(0, 0, 128, 128);
  const cell = 8;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const diag = ((x / cell + y / cell) & 1) === 0;
      const g = cfctx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        g.addColorStop(0, '#2a2f38');
        g.addColorStop(0.5, '#191d24');
        g.addColorStop(1, '#101318');
      } else {
        g.addColorStop(0, '#0f1115');
        g.addColorStop(0.5, '#252a33');
        g.addColorStop(1, '#1b1f26');
      }
      cfctx.fillStyle = g;
      cfctx.fillRect(x, y, cell, cell);
      cfbctx.fillStyle = diag ? '#c4c4c4' : '#4a4a4a';
      cfbctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  const carbonFiberMap = track(configure(cfc, true, maxAnisotropy, 6, 6));
  const carbonFiberBump = track(configure(cfbc, false, maxAnisotropy, 6, 6));

  // Procedural Cross-Drilled Ventilated Steel Brake Rotor
  const [brc, brctx] = makeCanvas(256, 256);
  brctx.fillStyle = '#262b34';
  brctx.fillRect(0, 0, 256, 256);
  const rcx = 128;
  const rcy = 128;
  // Brushed concentric rings
  for (let r = 36; r < 118; r += 2) {
    const shade = 110 + Math.floor(Math.sin(r * 0.65) * 18);
    brctx.strokeStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
    brctx.lineWidth = 2;
    brctx.beginPath();
    brctx.arc(rcx, rcy, r, 0, Math.PI * 2);
    brctx.stroke();
  }
  // Center aluminum bell hat
  brctx.fillStyle = '#383f4c';
  brctx.beginPath();
  brctx.arc(rcx, rcy, 44, 0, Math.PI * 2);
  brctx.fill();
  // Cross-drilled cooling perforations
  brctx.fillStyle = '#12151a';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const rr of [62, 78, 94, 108]) {
      const ang = a + (rr - 62) * 0.008;
      brctx.beginPath();
      brctx.arc(rcx + Math.cos(ang) * rr, rcy + Math.sin(ang) * rr, 3.2, 0, Math.PI * 2);
      brctx.fill();
    }
  }
  const brakeRotorMap = track(configure(brc, true, maxAnisotropy, 1, 1));
  brakeRotorMap.wrapS = THREE.ClampToEdgeWrapping;
  brakeRotorMap.wrapT = THREE.ClampToEdgeWrapping;

  // Soft additive light bloom sprite (zero-overhead automotive lens halo!)
  const [lgc, lgctx] = makeCanvas(128, 128);
  const lg = lgctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  lg.addColorStop(0, 'rgba(255,255,255,1.0)');
  lg.addColorStop(0.2, 'rgba(255,255,255,0.68)');
  lg.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  lg.addColorStop(1, 'rgba(255,255,255,0.0)');
  lgctx.fillStyle = lg;
  lgctx.fillRect(0, 0, 128, 128);
  const lightGlowSprite = track(configure(lgc, true, 1, 1, 1));
  lightGlowSprite.wrapS = THREE.ClampToEdgeWrapping;
  lightGlowSprite.wrapT = THREE.ClampToEdgeWrapping;

  // Ultra-fine metallic paint flake micro-grain bump (for sunlit clearcoat sparkle)
  const [mfc, mfctx] = makeCanvas(256, 256);
  mfctx.fillStyle = '#808080';
  mfctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16000; i++) {
    const v = 110 + Math.floor(Math.random() * 36);
    mfctx.fillStyle = `rgb(${v},${v},${v})`;
    mfctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
  }
  const metallicFlakeBump = track(configure(mfc, false, maxAnisotropy, 10, 10));

  // Hexagonal motorsport honeycomb grille (albedo + bump)
  const [hgc, hgctx] = makeCanvas(256, 256);
  const [hgbc, hgbctx] = makeCanvas(256, 256);
  hgctx.fillStyle = '#090b0e';
  hgctx.fillRect(0, 0, 256, 256);
  hgbctx.fillStyle = '#181818';
  hgbctx.fillRect(0, 0, 256, 256);
  const hexR = 14;
  const hexDx = hexR * 1.732;
  const hexDy = hexR * 1.5;
  hgctx.strokeStyle = '#333944';
  hgctx.lineWidth = 3.2;
  hgbctx.strokeStyle = '#dcdcdc';
  hgbctx.lineWidth = 3.2;
  for (let row = -1; row < 20; row++) {
    for (let col = -1; col < 16; col++) {
      const cx = col * hexDx + (row % 2 === 0 ? 0 : hexDx * 0.5);
      const cy = row * hexDy;
      for (const ctx of [hgctx, hgbctx]) {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          const px = cx + Math.cos(a) * (hexR - 1.5);
          const py = cy + Math.sin(a) * (hexR - 1.5);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }
  const hexGrilleMap = track(configure(hgc, true, maxAnisotropy, 5, 2));
  const hexGrilleBump = track(configure(hgbc, false, maxAnisotropy, 5, 2));

  // Crisp crystal projector optics + sharp LED DRL signature blade headlight lens
  const [hlc, hlctx] = makeCanvas(256, 128);
  hlctx.fillStyle = '#141922';
  hlctx.fillRect(0, 0, 256, 128);
  // Chrome reflector inner shrouds + twin projector lenses
  for (const px of [78, 178]) {
    const ring = hlctx.createRadialGradient(px, 60, 12, px, 60, 42);
    ring.addColorStop(0, '#ffffff');
    ring.addColorStop(0.45, '#d6ecff');
    ring.addColorStop(0.72, '#6d7a8d');
    ring.addColorStop(1, '#1a202c');
    hlctx.fillStyle = ring;
    hlctx.beginPath();
    hlctx.arc(px, 60, 42, 0, Math.PI * 2);
    hlctx.fill();
    hlctx.strokeStyle = '#e2e8f0';
    hlctx.lineWidth = 2.5;
    hlctx.beginPath();
    hlctx.arc(px, 60, 34, 0, Math.PI * 2);
    hlctx.stroke();
  }
  // Sharp angular DRL LED lightguide bar along bottom & outer corner
  hlctx.strokeStyle = '#ffffff';
  hlctx.lineWidth = 8;
  hlctx.beginPath();
  hlctx.moveTo(14, 18);
  hlctx.lineTo(28, 104);
  hlctx.lineTo(238, 108);
  hlctx.stroke();
  const headlightLensMap = track(configure(hlc, true, maxAnisotropy, 1, 1));
  headlightLensMap.wrapS = THREE.ClampToEdgeWrapping;
  headlightLensMap.wrapT = THREE.ClampToEdgeWrapping;

  // Smoked automotive OLED / LED lightguide taillight lens
  const [tlc, tlctx] = makeCanvas(256, 128);
  tlctx.fillStyle = '#1a0608';
  tlctx.fillRect(0, 0, 256, 128);
  tlctx.fillStyle = '#5c0c12';
  for (let x = 18; x < 238; x += 26) {
    tlctx.fillRect(x, 22, 18, 40);
  }
  // Vivid OLED double blade signature
  tlctx.fillStyle = '#ff3838';
  tlctx.fillRect(14, 68, 228, 14);
  tlctx.fillRect(18, 92, 220, 12);
  const taillightLensMap = track(configure(tlc, true, maxAnisotropy, 1, 1));
  taillightLensMap.wrapS = THREE.ClampToEdgeWrapping;
  taillightLensMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphaltMap,
    asphaltRoughness,
    asphaltBump,
    roadSurfaceMap,
    dirtRoadMap,
    grassMap,
    rockCliffMap,
    terrainDetailBump,
    concreteMap,
    terracottaTileMap,
    timberPlankMap,
    buildingGlassMap,
    buildingGlassEmissive,
    buildingConcreteMap,
    buildingConcreteEmissive,
    warehouseMap,
    contactShadow,
    smokeSprite,
    garageFloorMap,
    waterNormalMap,
    tireTreadMap,
    tireTreadBump,
    carbonFiberMap,
    carbonFiberBump,
    brakeRotorMap,
    lightGlowSprite,
    metallicFlakeBump,
    hexGrilleMap,
    hexGrilleBump,
    headlightLensMap,
    taillightLensMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
