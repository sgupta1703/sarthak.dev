# 3D desk: assets and credits

Almost everything in the 3D desk is built in code (geometry and procedural
shaders), so it carries no license beyond this repository's. The few
downloaded models are CC0. The terminal's `credits` command prints this list.

## Downloaded models

All from [Poly Haven](https://polyhaven.com), licensed **CC0 1.0**
(public domain, no attribution required; credited anyway). Downloaded at 1k
texture resolution, then compressed with `@gltf-transform/cli optimize`
(meshopt geometry, WebP textures capped at 512 px).

| File | Source | Author | Notes |
|---|---|---|---|
| `public/3d/models/duck.glb` | [Rubber Duck Toy](https://polyhaven.com/a/rubber_duck_toy) | Plat251 | 4.3k triangles, 57 KB |
| `public/3d/models/plant.glb` | [Potted Plant 02](https://polyhaven.com/a/potted_plant_02) | Rico Cilliers | simplified to 22k triangles, 313 KB |
| `public/3d/models/succulent.glb` | [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock | ground node hidden at runtime, 178 KB |
| `public/3d/models/stationery.glb` | [Stationery Supplies](https://polyhaven.com/a/stationery_supplies) | Mateusz Sadek | pens become physics props, 119 KB |

Reproduce: download the 1k glTF from each page, then
`npx gltf-transform optimize <in>.gltf <out>.glb --texture-compress webp --texture-size 512`
(add `--simplify-ratio 0.3 --simplify-error 0.004` for the plant,
`--join false --flatten false --instance false` for the stationery).

## Built in code

Room, window, rain and city bokeh, moonlight, desk, monitor, mechanical
keyboard (legend atlas drawn on a canvas), laptop and its Lingua dashboard,
phone, radio dev board and compute module, articulated lamp with volumetric
cone and dust, shelf, SubjuGator miniature, trophy, film reel, corkboard and
index cards, book stack, notebook, legal pad, sticky note, Rolodex, headphones
and stand, mug and steam, cans (invented, unbranded labels), mouse, bin and
paper, task chair, PC tower, wall clock, cables. Materials (wood, planks,
plaster, brushed metal, plastic, fabric, cork, paper) are procedural shaders.

No logos or trademarks are used as textures. Names that appear on screen
(Lingua, project names) come from the portfolio content.

## Stand-ins you could replace

Poly Haven has no office chair or headphones, and Sketchfab downloads need an
account, so these are procedural. If you want photoreal versions, look for
CC0 or CC-BY models and drop them in `public/3d/models/`:

- **Desk chair** (task chair with a five-star base): procedural in `src/three/scene/Furniture.jsx`.
- **Headphones** (over-ear): procedural in `src/three/scene/Props.jsx`.

Keep each under ~500 KB after `gltf-transform optimize`, and add a row above.

## Fonts

Geist and Geist Mono (SIL Open Font License 1.1), already loaded by the site
from Google Fonts. The sticky note and labels use the system's handwriting
font (Segoe Print, Bradley Hand or similar).

## Sound

Every sound is synthesized at runtime with the Web Audio API
(`src/three/systems/sound.js`). There are no audio files, so the download cost
is 0 bytes and there is nothing to credit or license.

- Ambient loops (rain on the window, the PC's hum and fan, the city far off)
  are baked into short buffers once, then looped and placed in 3D with
  HRTF panners at the window, under the desk and all around.
- One-shots (key clacks with ±5% pitch and a deeper space/enter/backspace,
  lamp click, mug clink, duck squeak, paper crumple, can clatter, terminal
  blip, camera whoosh, phone notification, sonar ping, glitch, swish into the
  bin, achievement chime) are built from oscillators and filtered noise.
  Physics impacts scale with collision speed.
- Audio starts on the first gesture (the View in 3D click counts) and is
  suspended when the desk closes or the tab is hidden.
