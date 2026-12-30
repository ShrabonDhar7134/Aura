# Progress

Last updated 30 December 2026.

## Done

- [x] Data layer, decision engine, demo days
- [x] Living 3D sky and city, draggable sun, living type, fallbacks
- [x] Five profiles, first visit, customisable homepage
- [x] Seven screens, command menu, dock
- [x] Thirteen extras: Play My Day, Touch the Sky, What If Lab, City Duel, Sky Postcard, Sky Journal, Pack for It, Plan It, Light Chaser, Soundscape, living details, installable offline app, guided tour
- [x] Two critique passes over the site at phone and laptop size
- [x] Unit, browser, accessibility, contrast, offline and loading tests
- [x] Documentation

## Next, in this order

1. Run it online and confirm live weather arrives. **Untested.**
2. Try it on your own phone. **Untested.**
3. Run the usability test in `docs/TESTING.md` and fix what it finds.
4. Replace the assumed personas with interview findings.
5. Check Safari, Firefox and a screen reader.

## Known problems

- The 3D code is large. The city appears about 4.8 s in on a slow connection, after the answer.
- The city is generic. It does not look like Chennai or any other real place.
- Pollen for India is sample data, because no open source was found for it.
- Profile weights are judgement, not research.
- On a very small phone, the dock covers a noticeable part of the screen while time is being moved.
- `package.json` overrides versions of `glob`, `minimatch` and `playwright-core`, to clear security notices and a type clash. Remove them when the packages update.
