#!/usr/bin/env node
/**
 * Reusable Project Apex GLB LOD & Meshopt compression pipeline.
 * Usage (requires @gltf-transform/core, @gltf-transform/extensions, meshoptimizer):
 *   node scripts/build-car-lods.mjs public/assets/models/my-car.glb
 *
 * Outputs:
 *   my-car.glb       (LOD0: ~38% ratio, player race target 60k-100k tris)
 *   my-car-lod1.glb  (LOD1: ~10% ratio, nearby rival ~20k-28k tris)
 *   my-car-lod2.glb  (LOD2: ~3-4% ratio, distant LOD ~6k-12k tris)
 */
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const srcPath = process.argv[2];
if (!srcPath || !fs.existsSync(srcPath)) {
  console.error('Usage: node scripts/build-car-lods.mjs <path/to/car.glb>');
  process.exit(1);
}

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

const io = new NodeIO()
  .registerExtensions([...KHRONOS_EXTENSIONS, EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function compactPrimitive(doc, p, newIdxArr) {
  const remap = new Map();
  let nextVert = 0;
  const remapped = new Uint32Array(newIdxArr.length);
  for (let i = 0; i < newIdxArr.length; i++) {
    const oldV = newIdxArr[i];
    let nv = remap.get(oldV);
    if (nv === undefined) {
      nv = nextVert++;
      remap.set(oldV, nv);
    }
    remapped[i] = nv;
  }
  for (const sem of p.listSemantics()) {
    const attr = p.getAttribute(sem);
    if (!attr) continue;
    const srcArr = attr.getArray();
    const elemSize = attr.getElementSize();
    const dstArr = new srcArr.constructor(nextVert * elemSize);
    for (const [oldV, newV] of remap.entries()) {
      for (let k = 0; k < elemSize; k++) dstArr[newV * elemSize + k] = srcArr[oldV * elemSize + k];
    }
    p.setAttribute(
      sem,
      doc.createAccessor(attr.getName()).setType(attr.getType()).setArray(dstArr).setNormalized(attr.getNormalized()).setBuffer(attr.getBuffer())
    );
  }
  p.getIndices().setArray(nextVert <= 65535 ? new Uint16Array(remapped) : remapped);
}

const base = srcPath.replace(/\.glb$/i, '');
const srcSize = fs.statSync(srcPath).size;
const targets = [
  { label: 'LOD0', ratio: 0.38, err: 0.008, out: `${base}.glb` },
  { label: 'LOD1', ratio: 0.09, err: 0.06, out: `${base}-lod1.glb` },
  { label: 'LOD2', ratio: 0.03, err: 0.25, out: `${base}-lod2.glb` },
];

for (const t of targets) {
  const doc = await io.read(srcPath);
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      if (p.getMode() !== 4) continue;
      const pos = p.getAttribute('POSITION');
      const idx = p.getIndices();
      if (!pos || !idx) continue;
      const srcIdx = new Uint32Array(idx.getArray());
      const srcPos = new Float32Array(pos.getArray());
      const targetCount = Math.max(3, Math.floor((srcIdx.length / 3) * t.ratio) * 3);
      if (targetCount < srcIdx.length) {
        const [dstIdx] = MeshoptSimplifier.simplify(srcIdx, srcPos, 3, targetCount, t.err);
        if (dstIdx.length >= 3 && dstIdx.length < srcIdx.length) compactPrimitive(doc, p, dstIdx);
      }
    }
  }
  const used = new Set();
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      if (p.getIndices()) used.add(p.getIndices());
      for (const sem of p.listSemantics()) {
        const a = p.getAttribute(sem);
        if (a) used.add(a);
      }
    }
  }
  for (const a of doc.getRoot().listAccessors()) {
    if (!used.has(a)) a.dispose();
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(t.out, doc);
  const sz = fs.statSync(t.out).size;
  console.log(`${t.label} -> ${path.basename(t.out)} (${(sz / 1048576).toFixed(2)} MB, ${((1 - sz / srcSize) * 100).toFixed(1)}% smaller)`);
}
