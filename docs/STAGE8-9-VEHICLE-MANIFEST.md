# STAGE 8.9 — Vehicle Asset Manifest

Recursive inventory of `vechicle-models/` (all 64 items are `.glb`; no textures,
materials, or sidecar files exist — every file is self-contained). Stats parsed
directly from each GLB JSON chunk: mesh/primitive/material/texture/image/animation
counts, POSITION-accessor bounding-box dimensions (model units ≈ metres, Y-up), and
node names matching wheel/turret patterns. `public/models/` name is the runtime file.

Total files: **64** — military: 4, civilian: 32, two-wheel: 28.

## Military (4 files)

| Source file | public/models | KB | Meshes | Prims | Mats | Tex/Img | Anim | Dims (X×Y×Z) | Wheel nodes | Turret/gun nodes | External URIs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `apc-8x8.glb` | `apc.glb` | 629 | 4 | 20 | 11 | 11/11 | 0 | 2.88×4.22×8.01 | 8: Wheel_1R, Wheel_1L, Wheel_2R, Wheel_2L, Wheel_3R, Wheel_3L… | 2: Turret, Gun | 0 |
| `battle-tank.glb` | `tank.glb` | 1914 | 3 | 16 | 10 | 13/13 | 0 | 4.10×4.65×10.43 | — | 2: Turret, Gun | 0 |
| `cargo-truck-6x6.glb` | `cargo-truck-6x6.glb` | 1009 | 2 | 13 | 10 | 9/9 | 0 | 3.02×3.24×8.70 | 6: Wheel_FR, Wheel_FL, Wheel_MR, Wheel_ML, Wheel_BR, Wheel_BL | — | 0 |
| `mrap-4x4.glb` | `mrap-4x4.glb` | 739 | 4 | 16 | 9 | 9/9 | 0 | 3.12×4.62×7.50 | 4: Wheel_FR, Wheel_FL, Wheel_BR, Wheel_BL | 2: Turret, Gun | 0 |

## Civilian (32 files)

| Source file | public/models | KB | Meshes | Prims | Mats | Tex/Img | Anim | Dims (X×Y×Z) | Wheel nodes | Turret/gun nodes | External URIs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `car-kit-firetruck.glb` | `car-firetruck.glb` | 65 | 4 | 4 | 1 | 1/1 | 0 | 49143.25×49143.25×106492.75 | 4: wheel-front-right, wheel-front-left, wheel-back-right, wheel-back-left | — | 0 |
| `car-kit-police.glb` | `car-police.glb` | 59 | 4 | 4 | 1 | 1/1 | 0 | 49155.00×36044.10×95024.30 | 4: wheel-back-left, wheel-front-left, wheel-back-right, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (1).glb` | `car-kit-race-future-custom-1.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (2).glb` | `car-kit-race-future-custom-2.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (3).glb` | `car-kit-race-future-custom-3.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (4).glb` | `car-kit-race-future-custom-4.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (5).glb` | `car-kit-race-future-custom-5.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (6).glb` | `car-kit-race-future-custom-6.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (7).glb` | `car-kit-race-future-custom-7.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (8).glb` | `car-kit-race-future-custom-8.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom (9).glb` | `car-kit-race-future-custom-9.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future-custom.glb` | `car-kit-race-future-custom.glb` | 93 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-race-future.glb` | `car-race.glb` | 53 | 3 | 3 | 1 | 1/1 | 0 | 39324.74×20724.95×87152.76 | 4: wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (1).glb` | `car-kit-sedan-sports-custom-1.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (2).glb` | `car-kit-sedan-sports-custom-2.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (3).glb` | `car-kit-sedan-sports-custom-3.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (4).glb` | `car-kit-sedan-sports-custom-4.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (5).glb` | `car-kit-sedan-sports-custom-5.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (6).glb` | `car-kit-sedan-sports-custom-6.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (7).glb` | `car-kit-sedan-sports-custom-7.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom (8).glb` | `car-kit-sedan-sports-custom-8.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports-custom.glb` | `car-kit-sedan-sports-custom.glb` | 96 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-sedan-sports.glb` | `car-sport.glb` | 57 | 4 | 4 | 1 | 1/1 | 0 | 42600.30×31132.95×83555.85 | 4: wheel-back-right, wheel-back-left, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom (1).glb` | `car-kit-suv-custom-1.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom (2).glb` | `car-kit-suv-custom-2.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom (3).glb` | `car-kit-suv-custom-3.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom (4).glb` | `car-kit-suv-custom-4.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom (5).glb` | `car-kit-suv-custom-5.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom (6).glb` | `car-kit-suv-custom-6.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom (7).glb` | `car-kit-suv-custom-7.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv-custom.glb` | `car-kit-suv-custom.glb` | 101 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |
| `car-kit-suv.glb` | `car-suv.glb` | 61 | 4 | 4 | 1 | 1/1 | 0 | 49148.69×36039.15×83555.84 | 5: wheel-back, wheel-back-left, wheel-back-right, wheel-front-left, wheel-front-right | — | 0 |

## Two-wheel (28 files)

| Source file | public/models | KB | Meshes | Prims | Mats | Tex/Img | Anim | Dims (X×Y×Z) | Wheel nodes | Turret/gun nodes | External URIs |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `bikes-carbon-racing-bike-custom (1).glb` | `bikes-carbon-racing-bike-custom-1.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike-custom (2).glb` | `bikes-carbon-racing-bike-custom-2.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike-custom (3).glb` | `bikes-carbon-racing-bike-custom-3.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike-custom (4).glb` | `bikes-carbon-racing-bike-custom-4.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike-custom (5).glb` | `bikes-carbon-racing-bike-custom-5.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike-custom (6).glb` | `bikes-carbon-racing-bike-custom-6.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike-custom (7).glb` | `bikes-carbon-racing-bike-custom-7.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike-custom.glb` | `bikes-carbon-racing-bike-custom.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-carbon-racing-bike.glb` | `bikes-carbon-racing-bike.glb` | 3764 | 286 | 288 | 31 | 11/11 | 1 | 7403674.54×6553399.91×6555347.87 | 4: Reifen_507x100_Vee-Tire, Reifen_507x100_Vee-Tire_7571, FrontWheelShadow, BackWheelShadow | — | 0 |
| `bikes-cyberpunk-motorbike-custom (1).glb` | `bike-motor.glb` | 501 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (10).glb` | `bikes-cyberpunk-motorbike-custom-10.glb` | 559 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (2).glb` | `bikes-cyberpunk-motorbike-custom-2.glb` | 501 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (3).glb` | `bikes-cyberpunk-motorbike-custom-3.glb` | 501 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (4).glb` | `bikes-cyberpunk-motorbike-custom-4.glb` | 559 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (5).glb` | `bikes-cyberpunk-motorbike-custom-5.glb` | 560 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (6).glb` | `bikes-cyberpunk-motorbike-custom-6.glb` | 560 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (7).glb` | `bikes-cyberpunk-motorbike-custom-7.glb` | 559 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (8).glb` | `bikes-cyberpunk-motorbike-custom-8.glb` | 559 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom (9).glb` | `bikes-cyberpunk-motorbike-custom-9.glb` | 560 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-cyberpunk-motorbike-custom.glb` | `bikes-cyberpunk-motorbike-custom.glb` | 501 | 3 | 3 | 2 | 2/2 | 0 | 36259.87×40756.90×95657.58 | — | — | 0 |
| `bikes-urban-bicycle-custom (1).glb` | `bikes-urban-bicycle-custom-1.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |
| `bikes-urban-bicycle-custom (2).glb` | `bikes-urban-bicycle-custom-2.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |
| `bikes-urban-bicycle-custom (3).glb` | `bikes-urban-bicycle-custom-3.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |
| `bikes-urban-bicycle-custom (4).glb` | `bikes-urban-bicycle-custom-4.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |
| `bikes-urban-bicycle-custom (5).glb` | `bikes-urban-bicycle-custom-5.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |
| `bikes-urban-bicycle-custom (6).glb` | `bikes-urban-bicycle-custom-6.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |
| `bikes-urban-bicycle-custom.glb` | `bikes-urban-bicycle-custom.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |
| `bikes-urban-bicycle.glb` | `bike-city.glb` | 1264 | 175 | 175 | 23 | 6/6 | 0 | 33626.38×24649.19×23421.20 | — | — | 0 |

## Duplicate & variant relationships

- **bikes-carbon-racing-bike.glb** — 9 files: `bikes-carbon-racing-bike-custom (1).glb`, `bikes-carbon-racing-bike-custom (2).glb`, `bikes-carbon-racing-bike-custom (3).glb`, `bikes-carbon-racing-bike-custom (4).glb`, `bikes-carbon-racing-bike-custom (5).glb`, `bikes-carbon-racing-bike-custom (6).glb`, `bikes-carbon-racing-bike-custom (7).glb`, `bikes-carbon-racing-bike-custom.glb`, `bikes-carbon-racing-bike.glb`
- **bikes-cyberpunk-motorbike.glb** — 11 files: `bikes-cyberpunk-motorbike-custom (1).glb`, `bikes-cyberpunk-motorbike-custom (10).glb`, `bikes-cyberpunk-motorbike-custom (2).glb`, `bikes-cyberpunk-motorbike-custom (3).glb`, `bikes-cyberpunk-motorbike-custom (4).glb`, `bikes-cyberpunk-motorbike-custom (5).glb`, `bikes-cyberpunk-motorbike-custom (6).glb`, `bikes-cyberpunk-motorbike-custom (7).glb`, `bikes-cyberpunk-motorbike-custom (8).glb`, `bikes-cyberpunk-motorbike-custom (9).glb`, `bikes-cyberpunk-motorbike-custom.glb`
- **bikes-urban-bicycle.glb** — 8 files: `bikes-urban-bicycle-custom (1).glb`, `bikes-urban-bicycle-custom (2).glb`, `bikes-urban-bicycle-custom (3).glb`, `bikes-urban-bicycle-custom (4).glb`, `bikes-urban-bicycle-custom (5).glb`, `bikes-urban-bicycle-custom (6).glb`, `bikes-urban-bicycle-custom.glb`, `bikes-urban-bicycle.glb`
- **car-kit-race-future.glb** — 11 files: `car-kit-race-future-custom (1).glb`, `car-kit-race-future-custom (2).glb`, `car-kit-race-future-custom (3).glb`, `car-kit-race-future-custom (4).glb`, `car-kit-race-future-custom (5).glb`, `car-kit-race-future-custom (6).glb`, `car-kit-race-future-custom (7).glb`, `car-kit-race-future-custom (8).glb`, `car-kit-race-future-custom (9).glb`, `car-kit-race-future-custom.glb`, `car-kit-race-future.glb`
- **car-kit-sedan-sports.glb** — 10 files: `car-kit-sedan-sports-custom (1).glb`, `car-kit-sedan-sports-custom (2).glb`, `car-kit-sedan-sports-custom (3).glb`, `car-kit-sedan-sports-custom (4).glb`, `car-kit-sedan-sports-custom (5).glb`, `car-kit-sedan-sports-custom (6).glb`, `car-kit-sedan-sports-custom (7).glb`, `car-kit-sedan-sports-custom (8).glb`, `car-kit-sedan-sports-custom.glb`, `car-kit-sedan-sports.glb`
- **car-kit-suv.glb** — 9 files: `car-kit-suv-custom (1).glb`, `car-kit-suv-custom (2).glb`, `car-kit-suv-custom (3).glb`, `car-kit-suv-custom (4).glb`, `car-kit-suv-custom (5).glb`, `car-kit-suv-custom (6).glb`, `car-kit-suv-custom (7).glb`, `car-kit-suv-custom.glb`, `car-kit-suv.glb`

`-custom` / `-custom (N)` files are texture-recolor exports of the same geometry
(identical mesh/material/node counts; only embedded texture bytes differ). They are
wired as deterministic per-slot colorway variants, not distinct vehicles.

## Node-name census (selected)

- `apc-8x8.glb`: turret/gun nodes = Turret, Gun; animations = 0
- `battle-tank.glb`: turret/gun nodes = Turret, Gun; animations = 0
- `bikes-carbon-racing-bike-custom (1).glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike-custom (2).glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike-custom (3).glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike-custom (4).glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike-custom (5).glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike-custom (6).glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike-custom (7).glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike-custom.glb`: turret/gun nodes = none; animations = 1
- `bikes-carbon-racing-bike.glb`: turret/gun nodes = none; animations = 1
- `mrap-4x4.glb`: turret/gun nodes = Turret, Gun; animations = 0