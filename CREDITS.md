# Credits & Asset Licences — Project Apex

Record every third-party model, texture, sound, music track, and font used in Project Apex along with its exact source URL and licence terms. Never commit assets ripped from other games or models whose licence does not permit redistribution.

## 3D Models

| File | Current Spec | Source / Author | Licence | Status |
| :--- | :--- | :--- | :--- | :--- |
| `public/assets/models/apex-valkyrie.glb` (LOD0) | 4.6 MB, 82,307 tris, Meshopt-compressed | KhronosGroup/glTF-Sample-Assets `CarConcept.glb` (© 2024 Darmstadt Graphics Group GmbH / Eric Chadwick; derived from CC0 concept car by Unity Fan) | **CC BY 4.0** (modified: decimated & compressed; emblem/plate hidden) | Optimized in M2 |
| `public/assets/models/apex-valkyrie-lod1.glb` (LOD1) | 2.5 MB, 28,607 tris, max 512px textures, Meshopt | Derived from `CarConcept.glb` (above) | **CC BY 4.0** | Rival LOD generated in M2 |
| `public/assets/models/apex-valkyrie-lod2.glb` (LOD2) | 1.7 MB, 22,242 tris, max 256px textures, Meshopt | Derived from `CarConcept.glb` (above) | **CC BY 4.0** | Distant LOD generated in M2 |
| `public/assets/models/veyra-tempest.glb` | 1.37 MB, 4.62m normalized, 5 wheel/body nodes, 7 PBR mats | User-uploaded `82-koenigsegg-agera.zip` (`uploads_files_2792345_Koenigsegg.obj`) | **TO VERIFY** (no license file included in zip) | Converted OBJ→GLB & wired in M8 |
| `public/assets/models/solar-concept.glb` | 0.81 MB, 35,567 tris, Meshopt-compressed | `Yellow sports car concept.zip` by **zenox3d** (Blend Swap #74332) | **CC BY-SA 3.0** (attribution + share-alike required) | Wired to `akuma-apex` (M9) |
| `public/assets/models/veloce-stradale.glb` | 0.82 MB, 49,301 tris, Meshopt-compressed | `La ferrari 2013 concept restyled.zip` by **zenox3d** (Blend Swap #74782) | **CC BY-SA 3.0** (attribution + share-alike required) | Wired to `veloce-stradale` (M9) |
| `public/assets/models/blitzkrieg-m4.glb` | Meshopt-compressed from Porsche Mission E `.blend` | `Porsche Mission E - Legacy Edition.zip` by **Lee Rosario** (Blend Swap #86736) | **CC BY 3.0** (attribution required) | Wired to `blitzkrieg-m4` (M9) |
| `public/assets/models/vespera-wedge.glb` | 1.65 MB, 71,171 tris, Meshopt-compressed | User-uploaded `25-mclaren-senna.zip` | **TO VERIFY** (no license file included) | Wired to `vespera-wedge` (M9) |
| `public/assets/models/map-*.glb` (18 environment props) | 80–1,860 tris each (~8,048 tris total, 0 embedded images) | **TO VERIFY** (bundled in repo prior to Milestone 1) | **TO VERIFY** | Lightweight placeholder/environment set |

## Images

| File | Usage | Source / Author | Licence |
| :--- | :--- | :--- | :--- |
| `public/assets/aistudio/image_1019e5b3.png` | Bundled UI/menu artwork | **TO VERIFY** (originated in AI Studio build) | **TO VERIFY** |
| `public/assets/aistudio/image_e67e3109.png` | Bundled UI/menu artwork | **TO VERIFY** (originated in AI Studio build) | **TO VERIFY** |

## Vehicle Naming Compliance

Real-world trademarked model/brand names flagged in the Master Build Prompt have been renamed with safe save-migration aliases in `src/vehicles/VehicleRegistry.ts`:
- `Diablo Countach` (`diablo-countach`) → **Vespera Wedge** (`vespera-wedge`)
- `Chiron Veyra` (`chiron-veyra`) → **Veyra Tempest** (`veyra-tempest`)

## Audio & Fonts

- **Audio**: Procedural Web Audio synthesis (`src/audio/VehicleAudio.ts`, `src/audio/EnvironmentAudio.ts`, `src/audio/AudioManager.ts`). Original code in repo.
- **Fonts** (loaded in `index.html`):
  - `JetBrains Mono` — Google Fonts (SIL Open Font License 1.1)
  - `Oxanium` — Google Fonts (SIL Open Font License 1.1)
  - `Plus Jakarta Sans` — Google Fonts (SIL Open Font License 1.1)

## Core Libraries

- `three` (MIT License)
- `react`, `react-dom` (MIT License)
- `zustand` (MIT License)
- `lucide-react` (ISC License)
- `vite` (MIT License)
- `tailwindcss` (MIT License)

## Generated Textures & Key Art (Added in Milestone 4)

| File | Usage | Source / Author | Licence |
| :--- | :--- | :--- | :--- |
| `public/assets/menu/apex-key-art.jpg` | 16:9 flagship hero key art (Strada-inspired wet alpine bridge & hypercar) | Original AI-generated art created for Project Apex | Original project asset |
| `public/assets/textures/wet-asphalt-albedo.jpg` | Seamless 1024×1024 micro-aggregate asphalt bump map on roads & bridges | Original AI-generated seamless texture for Project Apex | Original project asset |
| `public/assets/textures/alpine-rock-albedo.jpg` | Seamless 1024×1024 mossy alpine granite albedo & bump map on cliffs/tunnels | Original AI-generated seamless texture for Project Apex | Original project asset |
| `public/assets/textures/desert-sand-albedo.jpg` | Seamless 1024×1024 wind-rippled golden terracotta desert sand (M5) | Original AI-generated seamless texture for Project Apex | Original project asset |
| `public/assets/textures/alpine-grass-albedo.jpg` | Seamless 1024×1024 alpine grass & moss detail map for terrain (M5) | Original AI-generated seamless texture for Project Apex | Original project asset |
| `public/assets/textures/alpine-snow-albedo.jpg` | Seamless 1024×1024 windswept alpine snow texture for summit ridges (M5) | Original AI-generated seamless texture for Project Apex | Original project asset |
