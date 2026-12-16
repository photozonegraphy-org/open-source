# AeroZone GunnerShip asset credits

The repository MIT license covers original game code. The bundled art, type and third-party software retain the terms below. File names in the tables are relative to `assets/`. The game loads the models locally, scales and orients them, batches their geometry, adapts materials and adds motion, lighting and fictional markings. Files have local names. The district update includes conversions described below.

## Poly Pizza models

These works are licensed under [Creative Commons Attribution 3.0 Unported](https://creativecommons.org/licenses/by/3.0/). Keep the artist names, source links, license and modification notes with copies.

| Local file | Original work | Artist |
| --- | --- | --- |
| kite.glb | [Helicopter](https://poly.pizza/m/hG2Qr0A3zR) | Zsky |
| cargo.glb | [M939 Truck](https://poly.pizza/m/y8lBpvMlim) | J-Toastie |
| rover.glb | [Humvee](https://poly.pizza/m/Ebryot9iKM) | madtrollstudio |
| fuel.glb | [Truck Tank](https://poly.pizza/m/64ayx6pW3O) | KolosStudios |
| scout.glb | [Soldier](https://poly.pizza/m/XT8jgwSesV) | KolosStudios |
| drone.glb | [Drone](https://poly.pizza/m/DNbUoMtG3H) | NateGazzard |

The following Poly Pizza models use [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| Local file | Original work | Artist |
| --- | --- | --- |
| armor.glb | [Tank](https://poly.pizza/m/jWS1CLA0RO) | Quaternius |
| tank.glb | [Tank](https://poly.pizza/m/cW3zvvkMOM) | Quaternius |
| scoutgun.glb | [Assault Rifle](https://poly.pizza/m/Bgvuu4CUMV) | Quaternius |
| wood.glb | [Assault Rifle](https://poly.pizza/m/K2lXTYFSLC) | Quaternius |
| arc.glb | [Assault Rifle West](https://poly.pizza/m/ss1nz3gJnx) | Pichuliru |

## Aircraft

[Zuujis aircraft collection](https://github.com/zuujis-cc0/free-game-assets-aircraft/tree/main/models) under [CC0 1.0](https://github.com/zuujis-cc0/free-game-assets-aircraft/blob/main/LICENSE). Local names atlas, swift, viper, frost, falcon and tanker correspond to a10, f14, f22, su27, fa18 and b744. Airframe roles, names, performance and equipment are fictional.

## Surfaces

Poly Haven provides these 1K diffuse maps under [CC0](https://polyhaven.com/license). Converted from JPEG to WebP for distribution.

- [Sand 01](https://polyhaven.com/a/sand_01)
- [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007)
- [Asphalt 02](https://polyhaven.com/a/asphalt_02)
- [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock)
- [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02)

## District update

The character, helicopter, wreck, sound effects and animated textures use the prepared files in the [3d-fps asset collection](https://github.com/cktang88/3d-fps/tree/main/public/assets). See its [credits and processing notes](https://github.com/cktang88/3d-fps#readme). The game code is independent.

### Models and animation

The following models use [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). AeroZone adjusts size, orientation, lighting and materials at runtime.

- `soldier.glb` uses [FREE Military Soldier RIGGED](https://sketchfab.com/3d-models/free-military-soldier-rigged-e9c56308a67d4a3db62e914fafa4d198) by BAMEN and retargeted [Quaternius Universal Animation Library](https://quaternius.com/) clips (CC0). The source collection credits Ian Mason, Sebastian Starke and Taku Komura for [100STYLE locomotion](https://zenodo.org/records/8127870) under CC BY 4.0.
- `uh60.glb` uses [Sikorsky UH-60 Black Hawk](https://sketchfab.com/3d-models/sikorsky-uh-60-black-hawk-ee81eb66006b4d8980d0cf9ff6304b69) by helijah. The packaged textures use resized WebP images. The game draws a rotating assembly in place of the static main rotor.
- `burnt_car.glb` uses [Destroyed Ford Crown Vic](https://sketchfab.com/3d-models/destroyed-ford-crown-vic-1506140c97654d759cc4c60c20d1d2a8) by alexdelker. The source collection simplified the mesh and converted the texture to WebP.
- `relief.glb` and `quad.glb` use the unbranded B787 and drone by [amvlab](https://github.com/amvlab/aircraft-models), renamed locally.

[Bilawal Sidhu's procedural fleet](https://github.com/bilawalsidhu/gods-eye-view/tree/main/public/models/fleet) is distributed under its [MIT license](./assets/FLEET-LICENSE.txt). The files `transport.glb`, `trainer.glb`, `sedan.glb`, `van.glb` and `bus.glb` correspond to c30j, t38, car, van and city_bus. Converted meshopt-compressed models to ordinary GLB with normalized normals, floating-point vertex attributes and a heading adjustment. The game adds animated propellers and surface detail.

### Sound and effects

The following individual recordings and effects are [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Field recordings use the five-second excerpts indexed in Karol J. Piczak's [ESC-50 individual sound credits](https://github.com/karolpiczak/ESC-50/blob/master/LICENSE). Only individual CC0 recordings are included. The audio engine crossfades loops and adjusts pitch and mix during play.

| File | Recording | Creator |
| --- | --- | --- |
| rotor.wav | [helicopter1](https://freesound.org/people/dwareing/sounds/181071/) | dwareing |
| wind.wav | [winter wind 01a](https://freesound.org/people/klangfabrik/sounds/117504/) | klangfabrik |
| jet.wav | [Airplane Pass](https://freesound.org/people/zolopher/sounds/74361/) | zolopher |
| prop.wav | [VHCL S Airplane Prop 001](https://freesound.org/people/conleec/sounds/193767/) | conleec |
| steps.wav | [Walking on pavement](https://freesound.org/people/JohnsonBrandEditing/sounds/244310/) | JohnsonBrandEditing |
| motor.wav | [Car Engine Idling](https://freesound.org/people/jpkweli/sounds/154758/) | jpkweli |

- `report.ogg`, `heavy.ogg` and `distant.ogg` use [Free Firearm Sound Library](https://github.com/buddingmonkey/FreeFirearmsSFXLibrary) game-audio edits as credited in the source collection, including edits from operation-steel-tide.
- `explosionCrunch_002.ogg` and `lowFrequency_explosion_001.ogg` come from [Kenney](https://kenney.nl/assets).
- `explosion01_5x5.webp`, `flame03_16x4.webp` and `wispysmoke02_8x8.webp` use [Unity Labs free VFX image sequences and flipbooks](https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks), converted to WebP in the source collection.

## Font and software

- [Barlow Condensed Bold](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) by the Barlow Project Authors is distributed with the [SIL Open Font License 1.1](./assets/OFL.txt).
- [Three.js r180](https://github.com/mrdoob/three.js/tree/r180) under the [MIT license](./vendor/LICENSE). The local gltf.js bundle uses the examples GLTFLoader and skeleton utilities with the three import redirected to the local build.
- Cover artwork was generated for this project. No artwork, audio or code from commercial games is included.

