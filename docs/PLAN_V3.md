# Version 3: real data, real places, moving people

The feedback on version 2 was that it felt like invented data in an invented place. That was fair. The preview showed demo days, and the city was generic.

| Phase | Question it answers | What was built |
|---|---|---|
| 1. Live data | Is this real? | Open-Meteo, with MET Norway as backup and second opinion. The source is named on screen |
| 2. Places | Where exactly? | Parks, stops, shops, water and toilets from OpenStreetMap, and a map that flies from orbit to the street |
| 3. The outing | How do I get there, and then what? | Two real routes, a timed plan, a packing list with nearby shops, sights and crowding, for all eight people |
| 4. Characters | Does it feel alive? | Nine original animated people, on the map and in eight 3D sets lit by the hour's real sun and weather |
| 5. The planet | What about everywhere else? | Satellite Earth with the previous day's clouds, live weather for 30 places, and air in eight directions |

## References

- **Google Earth**: the fall from space, tilted ground and satellite view. AURA builds these from open data, because Google's 3D tiles need a billed key.
- **Animated films**: large eyes, blinking, warm light through skin, weight in the walk.

## What stays an estimate

- **Crowding.** No free, legitimate live source was found. AURA estimates it from the hour, the day and the place, says so every time, and links to Google Maps, which has live crowds for some places.
- **The match score and the plan steps.** They are design judgement in `src/places/places.config.ts`.
- **Air at one park.** The model's squares are about 40 km wide. AURA never says one park's air is cleaner than another's. It can say which park is further from a main road.
- **Stock and opening hours.** AURA names the right kind of shop, not what is on its shelves.
