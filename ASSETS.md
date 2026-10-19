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
| `public/3d/models/plant.glb` | [Potted Plant 02](https://polyhaven.com/a/potted_plant_02) | Rico Cilliers | simplified to 11k triangles, 234 KB |
| `public/3d/models/succulent.glb` | [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock | ground node hidden at runtime, 256 px textures, 98 KB |
| `public/3d/models/stationery.glb` | [Stationery Supplies](https://polyhaven.com/a/stationery_supplies) | Mateusz Sadek | pens become physics props, 119 KB |

Reproduce: download the 1k glTF from each page, then
`npx gltf-transform optimize <in>.gltf <out>.glb --texture-compress webp --texture-size 512`
(add `--simplify-ratio 0.3 --simplify-error 0.004` for the plant,
`--join false --flatten false --instance false` for the stationery). The
plant was then simplified once more
(`gltf-transform simplify plant.glb out.glb --ratio 0.5 --error 0.01`, then
`gltf-transform meshopt`), and the succulent, never seen larger than the shelf
close-up, resized (`gltf-transform resize --width 256 --height 256`, then
`gltf-transform webp` and `gltf-transform meshopt`); neither change shows at
2x pixel density in the views they appear in.

## Built in code

Room, window, rain, moonlight, desk, monitor, mechanical
keyboard (legend atlas drawn on a canvas), laptop and its Lingua dashboard,
phone, radio dev board and compute module, articulated lamp with volumetric
cone and dust, shelf, SubjuGator miniature, trophy, film reel, corkboard and
index cards, book stack, notebook, legal pad, sticky note, Rolodex, headphones
and hook, mug and steam, cans (invented, unbranded labels), mouse, bin and
paper, PC tower, wall clock, digital desk clock and the poster's frame.
Materials (wood, planks, plaster, brushed metal, plastic, fabric, cork, paper)
are procedural shaders.

Apart from the F1 poster (below), no logos or trademarks are used as textures.
Names that appear on screen (Lingua, project names) come from the portfolio
content.

## Stand-ins you could replace

The headphones are procedural. If you want a photoreal version, look for
CC0 or CC-BY models and drop them in `public/3d/models/`:

- **Headphones** (over-ear): procedural in `src/three/scene/Props.jsx`.

Keep each under ~500 KB after `gltf-transform optimize`, and add a row above.

## The view from the window

`public/3d/city-san-diego.webp` (4096x2731, 2MB) is
[San Diego Skyline at Night](https://unsplash.com/photos/a-view-of-a-city-at-night-from-across-the-water-bp99vhUlPAA)
by [Stephen Crane](https://unsplash.com/@cranesp), used under the
[Unsplash License](https://unsplash.com/license) (free to use; credit not
required, given anyway). Downtown seen across the bay from Coronado's
Centennial Park. The emblem panel near the top of the tallest tower is painted
out, and the photo is darkened slightly and sharpened
after scaling. The window shader projects each view ray onto the photo's image
plane and sways the bay's reflections; the photo loads after the desk opens,
so it never delays entry. `city-san-diego-2k.webp` (2048x1366, 440KB) is the
same image scaled down (Lanczos, WebP q88). It's the one every visit loads
first; the 4096px photo replaces it only on the High tier on a desktop, once
the window is hovered or in focus.

## The poster

`public/3d/poster-verstappen.webp` (535x800, 83KB) is a black-and-white photo
of Max Verstappen standing on his Red Bull car, from an
[eBay poster listing](https://i.ebayimg.com/images/g/ZD8AAeSwtnlosh1W/s-l1200.webp).
The photographer isn't named there. It's re-encoded as WebP (q90, metadata
stripped) at its original size. The car's sponsor logos are part of the
photo. Like the city photo, it loads after the desk opens.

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
