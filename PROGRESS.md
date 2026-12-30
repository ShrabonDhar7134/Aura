# Progress

Last updated 30 December 2026.

## Done

- [x] Version 1: data, advice engine, 3D sky, seven screens, thirteen extras, offline app, tour
- [x] Version 2, planned in `docs/PLAN_V2.md`
  - [x] City with a daily routine, and tap anything for a reaction and a fact
  - [x] Explore: free camera, play weather, fireworks, lanterns, photo, film, field guide of 24
  - [x] Live picture for each of eight profiles
  - [x] Playable posters in place of the plain layers
  - [x] "Can I...?" with twelve questions
  - [x] City paint and street life options
- [x] Version 3, planned in `docs/PLAN_V3.md`: live data with a backup, Go, animated cast, 3D sets, satellite Earth
- [x] Unit, browser, accessibility, contrast, offline and loading tests
- [x] Documentation

## Next, in this order

1. Check Open-Meteo's extra fields and Wikipedia photos from your own connection. This server's shared address was refused for most of the work.
2. Try it on your own phone, including Film my day. **Untested.**
3. Run the usability test in `docs/TESTING.md` and fix what it finds.
4. Replace the assumed personas with interview findings.
5. Check Safari, Firefox and a screen reader.

## Known problems

- The 3D code is large. The city appears about 6.5 s in on a slow connection, after the answer.
- Timeline, Move and Alerts kept their version 1 look.
- The answer takes 1.82 s in the slow-phone test, against a target of 1.8 s.
- The toy city on Now is generic. Go shows the real one.
- Crowding is an estimate. No free live source was found.
- Small towns may have few places on the map. Go says so and offers a search.
- The map engine is about 270 KB compressed, and loads only when Go is opened.
- Pollen for India is sample data, because no open source was found for it.
- Profile weights and the "Can I...?" rules are judgement, not research.
- On a very small phone, the dock covers a noticeable part of the screen while time is being moved.
- `package.json` overrides versions of `glob`, `minimatch` and `playwright-core`, to clear security notices and a type clash. Remove them when the packages update.
