# AURA: the sky, tuned to you

Weather apps show measurements and leave you to work out what to do. AURA answers one question, **"what does today mean for me?"**, in one sentence inside a living 3D sky, and rebuilds its homepage around who is asking.

![Four phone screens: the answer, a runner following a real route in Chennai, the 3D runner, and a timed plan](docs/images/phone.png)

![Go on a laptop: a real map of Chennai with a route to People's Park](docs/images/desktop.png)

A student concept for a university User Interface Design capstone, based on PS Vault problem 5.016, a personalised homepage for the Mausam app. It is independent: not affiliated with or endorsed by the India Meteorological Department or any government body.

## Run it

Needs Node 22.12 or newer. There are no keys, accounts or servers.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints. It uses live weather straight away. With no internet, press **Explore a demo day**, or press Ctrl/Cmd+K and type "demo".

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type check, then production build into `dist/` |
| `npm run preview` | Serves the production build on port 4173, with offline mode |
| `npm test` | Unit tests for the engine, data and palette |
| `npm run e2e` | Browser tests. Build first, and run `npx playwright install chromium` once |
| `node scripts/tape.mjs` | Records a real session into `showcase/tape/`. Run `npm run preview` first |
| `npm run build:showcase` | An offline version that replays that recording, in `dist-showcase/` |

## Try this first

0. **Open Go.** Fall from orbit to a real park, then press Follow the way.
1. **Drag the sun.** Light, city, numbers, type and advice all follow.
2. **Tap the round button at the top right** and change Runner to Asthma. The page reorders itself.
3. **Press Play my day.** Twenty-four hours in twenty seconds.
4. **Tap a tower.** Then open Explore, light some fireworks and press Film my day.
5. **Press Ctrl/Cmd+K** and type "tour" for the three-minute guided version.

## What is in it

| Screen | Purpose |
|---|---|
| Now | The answer, its reasons, a live picture of your day, playable layers in your order, and twelve everyday questions |
| Go | A real place that suits you, the way there, a timed plan, what to take and what is nearby |
| Explore | Walk around the city, play with its weather, find 24 hidden things, save a photo or a 12-second film |
| Timeline | The day as one ribbon, plus Light Chaser |
| Breathe | Fly through the air, compare hours, and see the air in eight directions |
| Move | Find a time for an activity, plus the What If Lab |
| Globe | Satellite Earth, live weather for 30 places, saved cities and City Duel |
| Alerts | Notices worked out from the forecast. Not official warnings |
| My Aura | Rearrange everything, plus Sky Postcard and Sky Journal |

## How it is built

React, TypeScript, Vite, Three.js through React Three Fiber, Motion and Zustand. Frontend only.

```
src/data/        Weather and air sources, validation, cache, demo days
src/engine/      Scoring, windows, headlines, alerts. Pure functions, no interface code
src/design/      Sky palette and global styles
src/places/      Real places, routes, sights, plans and the map
src/cast/        Animated people and their eight 3D sets
src/world/       The 3D scene. Decorative: everything it shows is also in HTML
src/store/       Shared state and the clock
src/components/  Dock, headline, sun arc, command menu, homepage modules
src/toys/        Playable posters and the live field scenes, drawn on canvas
src/features/    Tour, everyday questions, film, duel, lab, postcard, journal, calendar, sound
src/screens/     One file per route
tests/ e2e/      Unit tests and browser tests
```

## Documents

- [DESIGN.md](docs/DESIGN.md): problem, personas, flows, tokens and Nielsen's heuristics
- [PLAN_V2.md](docs/PLAN_V2.md): why version 2 exists, its references and what was turned down
- [PLAN_V3.md](docs/PLAN_V3.md): real data, places and characters, and what is still an estimate
- [DECISIONS.md](docs/DECISIONS.md): what was chosen, what was rejected and why
- [TESTING.md](docs/TESTING.md): results, limits and a usability test script to run
- [DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md): a three-minute presentation
- [PROGRESS.md](PROGRESS.md): what is done, what is next and known problems

## Data and privacy

People, cars and trams in the city are imagined from the clock and the weather. They are not measurements. Photos and films are made on your device and sent nowhere.

| Data | Source | Licence |
|---|---|---|
| Forecast, air, city search | [Open-Meteo](https://open-meteo.com/) | CC BY 4.0, free for non-commercial use |
| Backup forecast and cross-check | [MET Norway](https://api.met.no/) | CC BY 4.0 |
| Places, shops, roads, buildings | [OpenStreetMap](https://www.openstreetmap.org/copyright) through [OpenFreeMap](https://openfreemap.org/) | ODbL |
| Routes | [routing.openstreetmap.de](https://routing.openstreetmap.de/) | ODbL |
| Sights and photos | Wikipedia and Wikimedia Commons | CC BY-SA, credited beside each one |
| Earth, city lights, daily clouds | [NASA GIBS](https://earthdata.nasa.gov/gibs) | Free to use with credit |
| Satellite ground | [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX | CC BY 4.0 |
| Hills | Terrain Tiles on AWS | Credits on the map |

These are shared public services. They suit a student project, not a launch with many users.
 Air values are modelled estimates from [CAMS](https://atmosphere.copernicus.eu/), not local station readings, and are shown as **US AQI**, which is not India's national AQI. Pollen for Indian cities is sample data, tagged as such, and never affects advice.

Settings, journal and saved forecasts stay in your browser. Coordinates go to the weather services. On Go, your start and destination go to the route service, and the map area to the map services. "Start from where I am" uses your exact position for the route, keeps it only while the page is open and never saves it. Elsewhere your location is rounded to about 1 km.

AURA gives general information, not medical or safety advice.

## Deploying

The site publishes itself to GitHub Pages: every push to `aura-build` runs `.github/workflows/pages.yml`, which tests, builds and uploads it. The address is <https://shrabondhar7134.github.io/Aura/>. Pages has no rewrite rules, so the workflow also saves the app as `404.html`, which makes deep links open.

To host it elsewhere, run `npm run build` and upload `dist/`. `vercel.json` and `public/_redirects` handle deep links on Vercel and Netlify. For a sub-folder, set `BASE_PATH`, for example `BASE_PATH=/Aura/ npm run build`.

## Credits

Movements: KayKit Character Animations by Kay Lousberg (CC0). Ground photographs: Poly Haven (CC0). Map drawing: MapLibre GL.

Typefaces: Anybody and Instrument Sans, both under the SIL Open Font License. Coastlines: Natural Earth through world-atlas. Sun positions: SunCalc.

No licence has been chosen for this code yet, so all rights stay with the author.
