# Boat Rally

A 3D boat racing game for the browser. Race 5 to 10 boats over twelve courses, follow a twelve-race story season, and spend your winnings on hulls, parts, paint and mods.

## Play

Run it as a Streamlit app:

```
pip install -r requirements.txt
streamlit run app.py
```

Or without Streamlit, from the `game` folder:

```
python -m http.server 8000
```

then open http://localhost:8000. It needs a recent browser with WebGL 2, and an internet connection the first time to fetch Three.js and the fonts.

## Put it online with Streamlit

1. Sign in at https://share.streamlit.io with the GitHub account that owns this repository.
2. Choose **Create app**, then deploy from GitHub.
3. Pick this repository, branch `main`, main file `app.py`, and choose **Deploy**.

Every push to `main` updates the live app. The 3D work runs on the player's own graphics card, so the free Streamlit tier is enough.

## Controls

| Key | Action |
| --- | --- |
| W A D or arrows | Drive |
| X or down arrow | Brake |
| Space | Hold to drift, which refills nitro |
| Shift | Nitro |
| C | Change camera |
| B | Look back |
| R | Reset boat |
| Esc | Pause |

Gamepads work, and phones get on-screen buttons. Press the throttle just before Go for a flying start.

Cheat keys during a race: S flips the nearest rival, F flips every rival, T fills the nitro tank and J jumps.

Hitting a rock or a side wall plays a Japanese voice line such as "Yamete kudasai!" Turn it off in Settings. The lines are in `game/js/voice.js`.

**Voice credit:** VOICEVOX:九州そら. Keep this credit if you share the game; the [voice terms](https://zunko.jp/con_ongen_kiyaku.html) require it.

## Courses

Mountain Range, Colorado River, Beach Side, City Escape, Grand Canyon, Amazon, Frostbite Strait, Emberfall Caldera, Sunken Temple, Lantern Lake, Firefly Bayou and Tempest Harbor.

## Change the game

| File | What it holds |
| --- | --- |
| `game/js/story.js` | Dialogue, rivals, race order, prizes and bonuses |
| `game/js/parts.js` | Boats, upgrade parts, paint, mods and prices |
| `game/js/maps.js` | Course shapes, light, water, scenery and color grading |
| `game/js/boat.js` | Boat models and handling |
| `game/js/race.js` | Rival driving, difficulty, positions and cameras |
| `game/js/engine.js` | Graphics quality levels |
| `game/js/nature.js` | Glaciers, waterfalls and the baked tree shade |
| `game/js/water.js`, `sky.js`, `terrain.js`, `props.js`, `post.js` | The look: water, sky and light, land, trees and buildings, screen effects |

There is no build step and there are no image, model or sound files. Everything is generated in code when a course loads.

## Good to know

- Progress is saved in the player's browser. Clearing site data clears the career.
- If the game runs slowly, choose Low or Medium under Settings and controls. The game also lowers its resolution by itself to hold a smooth frame rate.
- The sky light is a high dynamic range sky generated for each course, not a photographed HDRI file.

## Performance

- The race runs at a steady 60 steps a second and the picture is drawn in between those steps, so motion stays even on any screen.
- The first graphics level is picked from the graphics card's name. If frames still come late, the game lowers its own drawing load one step at a time.
- Fast screens are held to an even 60 to 90 frames a second. Turn off "Steady frame rate" in Settings to remove the limit.
- Levels are in `QUALITY` in `game/js/engine.js`. "Show frame rate" in Settings shows speed, size, level and graphics card.
