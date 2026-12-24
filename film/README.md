# The home page's film

The home page plays a film as you scroll. It's rendered here, ahead of time, in
Blender's Cycles, and packed into `public/film/`; `src/site/film/` plays it.
Nothing in this folder ships with the site.

| File | What it is |
|---|---|
| `kit.py` | set-up, materials, soft-edged slabs, and the easing every scene shares |
| `opening.py` | the name in plaster, the quetzal on its *a*, the take-off; the painted walls |
| `lingua.py` | the wordmark, the product's cards, the flight, the card that turns into a chip |
| `qualcomm.py`, `board.py` | the chip, its silicon, the voice message and its waveform; the circuit board |
| `verg.py`, `jets.py` | two hundred screens and the sky they show; `jets.py` renders that sky first |
| `mil.py` | the submarine, its sonar, and water worked out per ray |
| `edgeai.py` | the radio, from drawing to hardware, and its rings |
| `fci.py` | the paper storm, the drawer, the card that turns over and becomes the page |
| `quetzal.py` | the bird: sculpted body, down, feathers, wings that beat, a tail that lags |
| `pictures.py` | textures drawn in code: the chip's marking, the silicon |
| `name.py` | the name's outline as the camera sees it, for the loading screen |
| `veil.py` | which of VERG's screens takes over from the chip when |
| `cards.mjs` | photographs the cards on linguaclassroom.com's hero, flat and sharp |
| `render.py` | renders a scene to `cache/frames`; with `--rough`, the moments in between, for `flow.py` |
| `flow.py` | works out how things move from each frame to the next, for the moments in between |
| `cuts.py`, `cuts.json` | which gaps between frames are too big to fill that way, and get extra frames |
| `pack.py` | compresses the frames into `public/film/` and writes `src/site/film/manifest.json` |
| `concepts/` | the first mock-ups of the last four scenes |

## Render it again

Needs Python 3.13, an NVIDIA GPU (OptiX for rendering, RTX 40 or later for AV1)
and about 6 GB of disk. From the
repository's root:

```
python -m venv film/cache/venv
film/cache/venv/Scripts/python -m pip install bpy==5.3.1 pillow numpy fonttools brotli imageio-ffmpeg opencv-python-headless skia-pathops OpenEXR
node film/setup.mjs                  # the electronics models
node film/cards.mjs                  # Lingua's cards
curl -Lo film/cache/tex/sky.hdr https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloofendal_48d_partly_cloudy_puresky_4k.hdr
film/cache/venv/Scripts/python film/pictures.py
film/cache/venv/Scripts/python film/jets.py
film/cache/venv/Scripts/python film/render.py lights wide     # then opening, lingua, qualcomm, verg, mil, edgeai, fci
film/cache/venv/Scripts/python film/render.py lights tall     # and the same seven again for phones, which get every other frame
film/cache/venv/Scripts/python film/name.py                    # if the name or the opening's camera moved
film/cache/venv/Scripts/python film/veil.py                    # if VERG's first frame did
film/cache/venv/Scripts/python film/render.py opening wide --rough   # and so on: every scene, both shapes
film/cache/venv/Scripts/python film/flow.py                    # after any change to the frames, before packing
film/cache/venv/Scripts/python film/cuts.py                    # says where more frames are needed; then render.py, render.py --rough
                                                               # and flow.py once more, for those, and cuts.py --check
film/cache/venv/Scripts/python film/pack.py
```

`verg.py` also shows a strip of six stills from the training footage,
`cache/flow/strip.jpg` (3072x288); any six pictures side by side will do.

## The moments in between

Almost everything on screen while scrolling is between two frames, so that's
where the film has to be good, and standing still won't show whether it is.

- Frames have no motion blur. It looks right when a film plays at its own speed,
  but here the visitor sets the speed, and a slow scroll shows the smear.
- `render.py --rough` draws the moment halfway through every gap, small and quick,
  with Blender's record of how far everything in it moves. `flow.py` goes by that.
  Guessing the motion from the two frames alone tears up whatever looks alike: the
  bars of the waveform, the sonar rings, the grid of screens.
- `cuts.py` compares what the page would draw with that rough picture. Where it's
  wrong the gap is cut into 2 or 4, with real frames in it. The page loads those
  after everything else and does without them on a slow machine.

## While working

A frame takes about three seconds on an RTX 4060 laptop, the whole film about two
hours. Run one render at a time. Frames already in `cache/frames` are skipped, so
delete the ones you changed. For a quick look, `--samples 40 --scale 40 --from 60 --to 60 --out
film/cache/drafts` renders one rough frame in under a second.

Each scene is a module with `FRAMES`, `build(shape)` and `pose(world, t, …)`,
where t runs 0 to 1. `shape` is `wide` or `tall` (phones), which only changes
the camera and where things stand. Scenes hand over on a matching picture, so
some of them share numbers: `NEAR` and `end_pose` in `lingua.py` follow `CAM` and
`fall` in `qualcomm.py`; `GAP` and `THIN`, the rings, are `mil.py`'s and
`edgeai.py` imports them; `cover` in `fci.py` is the sheet of paper in both.

To add a scene, write its module, render it, add it to `pack.py`, to `ORDER`,
`WALLS` in `src/site/film/player.js`, to `FRAMING` and `JOINS` in `framing.js`,
to `TIMING` and `STOPS` in `timing.js`, and its words to `SCENES` in `src/content/portfolio.js`.
