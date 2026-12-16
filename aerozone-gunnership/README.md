# AeroZone GunnerShip

A single-player, desktop WebGL 2 game from PhotoZone Graphy. Protect three districts from incoming waves and switch between the aircraft and the squad at any time.

[Play on PhotoZone](https://photozonegraphy.com/games/aerozone-gunnership/) · [Standalone version](https://opensource.photozonegraphy.com/aerozone-gunnership/) · [Source](https://github.com/photozonegraphy-org/open-source/tree/main/aerozone-gunnership)

## Run locally

Serve the repository root over HTTP with any static file server. For example, with Python 3 installed, run `python -m http.server 8000 --bind 127.0.0.1` from the repository root and open [the local game](http://127.0.0.1:8000/aerozone-gunnership/). Loading ES modules requires a web server. No build or package installation is needed.

Use a current desktop browser with keyboard and mouse. WebGL 2 and hardware acceleration are recommended. When WebGL 2 cannot start, the game uses simplified Canvas 2D graphics with the same controls and simulation. The homepage works on smaller screens. Gameplay requires desktop controls.

## How to play

Choose a map, aircraft, difficulty and resource rules in the hangar. Use Loadout for paint, weapons and squad support. Settings controls the initial seat, graphics, display filter, volume and sensitivity. Medals shows unlocked achievements and the best score.

- **Extraction** ends with a helicopter pickup after five waves. **Survival** continues until a loss.
- **Realistic** limits fuel, ammunition, magazines and flares. **Unlimited** removes these supply limits. Damage, shot intervals and mission objectives still apply.
- Keep contacts away from all three posts, marked A, B and C on the map. Orange squares mark the convoy entrances. Teal marks allies, red marks opponents and gold marks the current selection. Protect the squad, trooper and aircraft. The crew flies an automatic orbit outside cockpit view.
- Ship and tanker service take the aircraft away for 16 game seconds. Switch to Ground during the trip. Supply transfer happens halfway through. The ship also repairs the hull.
- Each player elimination adds 100 points. Nova is a fictional screen-wide pulse that costs 12 eliminations under limited rules. All equipment, movement, capacities, guidance and travel times use arcade game values.

| Input | Action |
| --- | --- |
| G / J / U | Gunner / Cockpit / Ground |
| V | Cycle seats |
| 1–4 | Select an available aircraft station. On foot use 1–3 |
| H / Z | Toggle markers / cycle districts in Gunner or switch squad members on foot |
| Mouse or arrows | Aim or look around |
| Left click / right click / wheel | Fire / temporary zoom / adjust zoom |
| C in Gunner | Cycle camera focus through contacts |
| Q or E | Cycle equipment |
| W / S, A / D in Cockpit | Adjust speed and turn. The helicopter can hover or reverse |
| Space / Left Shift in Cockpit | Climb / descend |
| WASD / Left Shift on foot | Move / sprint |
| R | Tanker in flight, reload on foot |
| B / X / N | Supply ship / flares / Nova |
| T / M | Cycle display filter / toggle audio |
| F / P | Fullscreen / pause, controls and restart |

## Maps and rendering

Saffron Bay, Frostline, Red Mesa, Neon Port, Pine Vale, Salt Flats, Black Ridge, Jade Delta and Lunar Pass use seeded layouts with different roads, landmarks, lighting and terrain. The cities have 468–930 buildings, three posts apiece and ten marked entrances. Vehicles follow a connected road graph. Aircraft arrive from the perimeter. Streets and structures are fictional. The street plan in the hangar and on the HUD comes from the navigation graph.

Atlas has four stations. Kite, Tundra and Merlin have three. Swift and Spectra have two. Unlimited mode keeps those configurations. Aircraft have distinct fields of view, orbit parameters and reticles. Direct troop and squad rifle hits cannot damage a Tank, Carrier or SAM vehicle. A secondary explosion can still deal damage.

The WebGL renderer uses skinned animation for nearby characters and simpler instanced figures farther away. Buildings and huts block movement and projectiles. Some scenery is decorative.

Optimized adapts render resolution to measured frame rate. Low reduces resolution and particles. Mid uses a larger fixed render buffer. Mid and Optimized cache the scenery shadows. High adds dynamic shadows and higher resolution. The renderer batches repeated geometry, caps active effects and enemies, and suspends play on focus loss. Performance depends on device, drivers and viewport.

## Development

- `data.js` defines maps, road clearance, inventory and progression.
- `sim.js` owns the mission state and advances in steps of at most 1/60 second.
- `world.js` builds terrain, buildings and landmarks. `models.js` loads the local GLBs, normalizes scale, groups materials and batches instances. `effects.js` renders smoke and flashes.
- `game.js` manages controls, the hangar and rendering. `sound.js` mixes the field recordings and effects after the first launch gesture. `hud.js` draws the instruments.
- Run `node aerozone-gunnership/tests/simulation.mjs` from the repository root with Node.js 24. Tests cover all gate-to-post paths, road clearance, ground damage rules, aircraft stations, spawning, flight, both service trips, supply limits, flare reuse, extraction and survival.

The public homepage includes a normal play link. `launch.js` opens the game in a fullscreen-capable iframe on demand. The main PhotoZone site uses a single copy of the homepage HTML with absolute references to this folder. Publish the open-source folder before the main-site HTML. Check that the host permits framing from PhotoZone and serves JavaScript modules with a JavaScript content type.

## Startup and updates

When publishing a new game build, change the release key in `play.html` and both homepage play links together. The import map applies it to every JavaScript module, including the nested Three.js modules. A failed startup retries once with fresh URLs. The hangar then shows the error and a manual retry option. A failed individual model download retries once before using a substitute. Saved progress stays in local storage.

## Privacy and license

The game loads its code, artwork and bundled Three.js modules from this static folder. There is no analytics service, account, server-side gameplay, remote font or runtime package CDN. Settings, best score, visited maps and medals use local storage under `aerozone.v1` when available. Browser or embedding policies may isolate or disable saved progress.

Original game code uses the repository [MIT license](../LICENSE). Three.js r180 is bundled with its [MIT notice](./vendor/LICENSE). The generated cover illustration is promotional artwork. The runtime loads third-party models and textures. Keep the [asset credits and licenses](./CREDITS.md) with this folder when redistributing it.

## Design references

The flight model uses [NASA's explanation of banking turns](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/aircraft-motion-turns/) as a visual reference. Rendering and interaction follow [WebGL performance guidance](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices), [Three.js instancing](https://threejs.org/docs/pages/InstancedMesh.html) and [MDN's pointer lock guide](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API).

