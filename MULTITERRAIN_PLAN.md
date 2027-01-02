# 100 MB Multi-Terrain Open World Blueprint (Strada Passo Sera Reference)

Based on the visual breakdown of **Strada Passo Sera** (`https://www.youtube.com/watch?v=qi7LFVIH83I`), the signature look comes from **wet specular surfaces, warm low-sun canyon mist, layered alpine architecture, illuminated tunnels, suspension bridges, and dense roadside framing** — not just huge raw file sizes.

Even on flagship Android hardware, Strada Passo Sera's own 4K showcase runs at **21–44 FPS**. Targeting **30–60 FPS** in Three.js + Capacitor within a **~100 MB APK budget** gives us room for rich PBR multi-terrain assets while keeping load times and memory fast.

## 100 MB APK Asset Budget Breakdown

| Bucket | Budget | Format / Strategy | What It Pays For |
| :--- | :--- | :--- | :--- |
| **Terrain PBR & Splat Maps** | **30 MB** | KTX2 (UASTC/ETC1S) 1024px–2048px tileable albedo + normal + roughness maps | Wet asphalt, cracked canyon rock, mossy retaining walls, gravel, desert sand, snow, alpine grass, forest floor |
| **Architecture & World GLBs** | **25 MB** | Meshopt-compressed GLBs + `InstancedMesh` | Cable-stayed bridge pylons/cables, terracotta alpine villages, tiled tunnel portals & interiors, harbor cranes/ships, lighthouses, billboards, futuristic megastructure |
| **Vehicles (Hero + LODs)** | **25 MB** | Meshopt GLBs (`LOD0` ~80k tris, `LOD1` ~20k–28k tris, `LOD2` ~6k–12k tris) | 10–15 hero cars with glass engine bays, interiors, spinning wheels, calipers & clearcoat paint (like `apex-valkyrie.glb`, now 4.59 MB LOD0) |
| **Audio & Ambience** | **12 MB** | Ogg Vorbis / Opus compressed loops | Layered engine RPM banks per class, rain/wind/tunnel reverb ambience, tire scrub/spray, UI & music stems |
| **Web Bundle & Runtime** | **8 MB** | Code-split Vite bundle + fonts + UI sprites | React shell, Three.js engine, physics, AI, save system, icons |
| **TOTAL** | **~100 MB** | **Offline-bundled in Capacitor** | **Plays 100% offline with zero streaming stall** |

## What Was Already Shipped in Milestone 3 (`milestone-3-strada-world-visuals`)
- **Wet Mirror-Like Road Reflections**: `asphalt` drops from `0.92` dry to `0.20` roughness when rain hits (`metalness` up to `0.28`, `envMapIntensity` up to `2.2`) so roads catch sharp sky/lamp/taillight reflections.
- **Illuminated 44m Alpine Tunnels**: Upgraded from 26m stubs to full gallery tunnels with recessed ceiling LED strip banks, portal safety strips, inner emergency exit panel, and amber kerb reflectors — all batched through `StaticMeshBatcher` with **zero extra draw calls**.
- **Low-Sun Mist & Wet Environment Lift**: `Lighting.ts` boosts `environmentIntensity` during rain (`+0.28`) and increases mist density (`×1.18`) when sun elevation is low for dramatic golden canyon haze.

## Next Visual Upgrades (Milestone 4 → 5)
1. **Terracotta Alpine Village Cluster**: Place `map-villa.glb` / `map-chalet.glb` / stone retaining walls right beside `mountain` switchbacks below snow-capped ridges.
2. **Cable-Stayed Bridge Detail**: Add diagonal stay cables, expansion joints, and wet road spray emitters across the 700m Golden Bay bridge.
3. **KTX2 Terrain Splat Shader**: Replace flat procedural ground colors with blended albedo + normal + roughness textures across all 7 target regions (Downtown, Futuristic Sector, Harbor & Industry, Coast, Mountains, Desert & Canyon, Countryside & Forest).
4. **Runtime Vehicle LOD Switching**: Swap `apex-valkyrie.glb` → `lod1` (>35m) → `lod2` (>90m) automatically on rival cars.
5. **HUD Polish**: Clean circular minimap + arc tachometer + gear badge (`M1`/`M2`) matching Strada's minimal layout.
