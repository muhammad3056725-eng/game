import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  roadSurfaceMap: THREE.CanvasTexture;
  dirtRoadMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  buildingGlassMap: THREE.CanvasTexture;
  buildingGlassEmissive: THREE.CanvasTexture;
  buildingConcreteMap: THREE.CanvasTexture;
  buildingConcreteEmissive: THREE.CanvasTexture;
  warehouseMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  garageFloorMap: THREE.CanvasTexture;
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

  // Asphalt grain
  const [ac, actx] = makeCanvas(256, 256);
  actx.fillStyle = '#25282e';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 26 + Math.floor(Math.random() * 32);
    actx.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`;
    actx.fillRect(x, y, 2, 2);
  }
  const asphaltMap = track(configure(ac, true, maxAnisotropy, 1, 1));

  // Asphalt roughness (for wet puddles & grain)
  const [arc, arctx] = makeCanvas(256, 256);
  arctx.fillStyle = '#c8c8c8';
  arctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 135 + Math.floor(Math.random() * 90);
    arctx.fillStyle = `rgb(${v},${v},${v})`;
    arctx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 14 + Math.random() * 30;
    const g = arctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(30,30,30,0.55)');
    g.addColorStop(1, 'rgba(30,30,30,0)');
    arctx.fillStyle = g;
    arctx.beginPath();
    arctx.arc(x, y, r, 0, Math.PI * 2);
    arctx.fill();
  }
  const asphaltRoughness = track(configure(arc, false, maxAnisotropy, 1, 1));

  // Road surface with lane lines & shoulders
  const [rc, rctx] = makeCanvas(512, 512);
  rctx.fillStyle = '#262930';
  rctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 26 + Math.floor(Math.random() * 30);
    rctx.fillStyle = `rgb(${s},${s + 2},${s + 5})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Subtle tire wear tracks
  rctx.fillStyle = 'rgba(15,17,20,0.34)';
  rctx.fillRect(92, 0, 42, 512);
  rctx.fillRect(156, 0, 42, 512);
  rctx.fillRect(312, 0, 42, 512);
  rctx.fillRect(376, 0, 42, 512);
  // White shoulder edges
  rctx.fillStyle = 'rgba(225,228,232,0.88)';
  rctx.fillRect(18, 0, 10, 512);
  rctx.fillRect(484, 0, 10, 512);
  // Center double amber line
  rctx.fillStyle = 'rgba(235,175,65,0.9)';
  rctx.fillRect(247, 0, 6, 512);
  rctx.fillRect(259, 0, 6, 512);
  // Dashed lane lines
  rctx.fillStyle = 'rgba(220,225,232,0.68)';
  for (let y = 0; y < 512; y += 64) {
    rctx.fillRect(136, y + 10, 5, 34);
    rctx.fillRect(370, y + 10, 5, 34);
  }
  const roadSurfaceMap = track(configure(rc, true, maxAnisotropy, 1, 1));

  // Dirt / rally road
  const [dc, dctx] = makeCanvas(256, 256);
  dctx.fillStyle = '#755b41';
  dctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 90 + Math.floor(Math.random() * 48);
    dctx.fillStyle = `rgb(${r},${Math.floor(r * 0.78)},${Math.floor(r * 0.56)})`;
    dctx.fillRect(x, y, 2, 2);
  }
  dctx.fillStyle = 'rgba(74,56,38,0.45)';
  dctx.fillRect(46, 0, 34, 256);
  dctx.fillRect(176, 0, 34, 256);
  const dirtRoadMap = track(configure(dc, true, maxAnisotropy, 1, 1));

  // Grass terrain variation
  const [gc, gctx] = makeCanvas(256, 256);
  gctx.fillStyle = '#3b4e31';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 62 + Math.floor(Math.random() * 38);
    const r = Math.floor(g * 0.76 + Math.random() * 10);
    const b = Math.floor(g * 0.52);
    gctx.fillStyle = `rgb(${r},${g},${b})`;
    gctx.fillRect(x, y, 3, 3);
  }
  const grassMap = track(configure(gc, true, maxAnisotropy, 40, 40));

  // Concrete / sidewalk
  const [cc, cctx] = makeCanvas(256, 256);
  cctx.fillStyle = '#6f7378';
  cctx.fillRect(0, 0, 256, 256);
  cctx.strokeStyle = 'rgba(30,33,38,0.35)';
  cctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    cctx.beginPath();
    cctx.moveTo(i, 0);
    cctx.lineTo(i, 256);
    cctx.stroke();
    cctx.beginPath();
    cctx.moveTo(0, i);
    cctx.lineTo(256, i);
    cctx.stroke();
  }
  for (let i = 0; i < 2000; i++) {
    const v = 90 + Math.floor(Math.random() * 45);
    cctx.fillStyle = `rgba(${v},${v},${v + 2},0.35)`;
    cctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const concreteMap = track(configure(cc, true, maxAnisotropy, 1, 1));

  // Glass skyscraper facade + night emissive
  const [bgc, bgctx] = makeCanvas(256, 512);
  const [bgec, bgectx] = makeCanvas(256, 512);
  bgctx.fillStyle = '#1f2836';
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
      bgctx.fillStyle = lit
        ? warm
          ? '#6f7e8f'
          : '#5a728c'
        : '#273445';
      bgctx.fillRect(x, y, w, h);
      if (lit && Math.random() > 0.25) {
        const alpha = 0.45 + Math.random() * 0.5;
        bgectx.fillStyle = warm
          ? `rgba(255, 210, 145, ${alpha})`
          : `rgba(155, 205, 255, ${alpha})`;
        bgectx.fillRect(x, y, w, h);
      }
    }
  }
  const buildingGlassMap = track(configure(bgc, true, maxAnisotropy, 1, 1));
  const buildingGlassEmissive = track(configure(bgec, true, maxAnisotropy, 1, 1));

  // Concrete mid-rise facade + night emissive
  const [bcc, bcctx] = makeCanvas(256, 512);
  const [bcec, bcectx] = makeCanvas(256, 512);
  bcctx.fillStyle = '#47494f';
  bcctx.fillRect(0, 0, 256, 512);
  bcectx.fillStyle = '#000000';
  bcectx.fillRect(0, 0, 256, 512);
  for (let r = 0; r < 14; r++) {
    for (let c = 0; c < 6; c++) {
      const x = c * 42 + 7;
      const y = r * 36 + 7;
      const w = 28;
      const h = 22;
      bcctx.fillStyle = '#252930';
      bcctx.fillRect(x, y, w, h);
      if (Math.random() > 0.5) {
        const alpha = 0.4 + Math.random() * 0.5;
        bcectx.fillStyle = `rgba(255, 198, 128, ${alpha})`;
        bcectx.fillRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
  }
  const buildingConcreteMap = track(configure(bcc, true, maxAnisotropy, 1, 1));
  const buildingConcreteEmissive = track(configure(bcec, true, maxAnisotropy, 1, 1));

  // Industrial corrugated metal warehouse
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#4b4f56';
  wctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    wctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
    wctx.fillRect(x, 0, 4, 256);
  }
  wctx.fillStyle = '#33363c';
  wctx.fillRect(0, 190, 256, 66);
  wctx.fillStyle = '#c4832b';
  wctx.fillRect(0, 184, 256, 6);
  const warehouseMap = track(configure(wc, true, maxAnisotropy, 2, 1));

  // Contact shadow radial
  const [sc, sctx] = makeCanvas(128, 128);
  const sg = sctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  sg.addColorStop(0, 'rgba(0,0,0,0.72)');
  sg.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configure(sc, true, 1, 1, 1));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // Smoke particle sprite
  const [smc, smctx] = makeCanvas(64, 64);
  const smg = smctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  smg.addColorStop(0, 'rgba(255,255,255,0.75)');
  smg.addColorStop(0.5, 'rgba(225,230,238,0.32)');
  smg.addColorStop(1, 'rgba(200,210,220,0)');
  smctx.fillStyle = smg;
  smctx.fillRect(0, 0, 64, 64);
  const smokeSprite = track(configure(smc, true, 1, 1, 1));
  smokeSprite.wrapS = THREE.ClampToEdgeWrapping;
  smokeSprite.wrapT = THREE.ClampToEdgeWrapping;

  // Garage polished concrete grid
  const [flc, flctx] = makeCanvas(512, 512);
  flctx.fillStyle = '#181b21';
  flctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    const v = 22 + Math.floor(Math.random() * 14);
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

  return {
    asphaltMap,
    asphaltRoughness,
    roadSurfaceMap,
    dirtRoadMap,
    grassMap,
    concreteMap,
    buildingGlassMap,
    buildingGlassEmissive,
    buildingConcreteMap,
    buildingConcreteEmissive,
    warehouseMap,
    contactShadow,
    smokeSprite,
    garageFloorMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
