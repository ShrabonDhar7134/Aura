# Design

## The problem

The brief (PS Vault 5.016) asks for a personalised homepage for the Mausam app covering air quality, pollen, UV, sunrise and sunset, wind and heat.

The obvious response is a page of cards that can be rearranged. It does not solve the problem. A card reading "UV 8, AQI 62, feels like 33°" still leaves the person to combine three scales and decide whether to go running. Personalising the order of the numbers does not personalise the answer.

**AURA's position: personalise the conclusion first, and the layout second.** The page opens with a sentence, and everything below it is evidence.

## Who it is for

**These personas are assumptions. No interviews have been done.** They live in one file, `src/engine/profiles.config.ts`, so that findings can replace them.

| Profile | Question | What leads their page |
|---|---|---|
| Runner | When should I go out? | Heat, air, what to carry |
| Asthma | How is the air today? | Air, pollen, wind |
| Parent | When is outdoor play comfortable? | UV, what to carry, heat |
| Commuter | What will my trip feel like? | The trip, rain, visibility |
| Rider | How is the road on two wheels? | Rain, wind, heat |
| Site worker | When is outdoor work hardest? | Heat, UV, wind |
| Gardener | When should I tend the garden? | Rain, UV, heat |
| Photographer | When is the light good? | Light, visibility, wind |

Questions for real interviews: do people think in activities or in conditions? Do they trust a sentence without numbers? Would someone with asthma use this alongside their care plan, or distrust it?

## Structure

```
Now ─ answer → reasons → controls → live picture → layers in your order → Can I...?
├── Go ─ real place, the way there, timed plan, what to take, sights, nearby
├── Explore ─ free camera, play weather, film, photo, field guide
├── Timeline ─ ribbon, hourly table, Light Chaser
├── Breathe ─ this hour against the cleanest hour
└── More
    ├── Move ─ sentence builder, best times, What If Lab
    ├── Globe ─ satellite Earth, live weather for 30 places, search, saved cities, City Duel
    ├── Alerts ─ now, later today, tomorrow
    └── My Aura ─ layout, sensitivities, postcard, journal, settings
```

Explore opens from Now, More and search, so the dock did not grow. Five dock items on a phone and eight on a laptop. Extras sit inside the screen they belong to instead of adding destinations, and all of them can be found in the command menu.

## Main flows

1. **First visit.** Opens straight into a real answer for a runner in Chennai. "Change" asks two questions: who is asking, and where. Nobody has to complete a form to see value.
2. **Should I go now?** Read the headline, tap a reason to see why.
3. **When is better?** Drag the sun or open Timeline.
4. **Commit.** Move, choose activity, length and effort, then Plan it saves a calendar file.
5. **Same sky, other person.** Tap the profile button. The headline is rewritten and the layers move.

## How advice is made

1. Each hour gets a penalty from 0 to 100 for heat, air, UV, rain, wind, light and visibility. Penalties follow published bands where they exist.
2. The profile's weights decide how much each penalty counts.
3. Severe conditions cap the score, so a pleasant temperature cannot hide very unhealthy air.
4. Hours are averaged over the chosen length and ranked. Past hours are never recommended.
5. A template turns the result into at most two short sentences.

It judges two things separately: whether an hour is **good**, and whether it is the **best available**. That is why AURA can say an hour is the best of the day and still tell you to take it easy.

**Sources.** Heat bands follow the US National Weather Service heat index categories (80, 90, 103 and 125 °F). AURA applies them to apparent temperature, which is close to heat index but not identical. Air uses US EPA AQI categories at 50, 100, 150, 200 and 300. UV protection starts at 3, following World Health Organization guidance. **The weights are design assumptions, not science.**

**Limits it respects.** Forecasts are hourly, so advice names hours, never minutes. Air data comes from a coarse model, so AURA never claims one hour beats the next on air alone.

## Visual language

| Token | Rule |
|---|---|
| Colour | No fixed theme. Every colour is computed from sun height, cloud, haze and rain, chosen in OKLCH and blended in OKLab |
| Text colour | Switches in one step between dark and light, never through grey, so it stays readable at dusk |
| Accent | One accent per sky, used for selection and data |
| Display type | Anybody. Weight 420 to 780 and width 78 to 104. Letters get heavier as it feels hotter and wider as the wind rises |
| Body type | Instrument Sans, 13 px minimum, tabular numbers |
| Motion | 150 ms for feedback, 300 ms for panels, one easing curve |
| Shape | Hand-cut edges between layers. Few boxes |
| Touch targets | 44 px |

**The core sample.** The homepage is a slice through the ground below the city. Each layer is one concern, and the most important lies on top. When the profile changes, the ground is relaid. The Sky Postcard and My Aura editor reuse the same picture, so the idea is learned once.

**Posters, not cards.** Each layer is one flat colour and one object you can play with, driven by the number beside it: the lolly melts faster in heat, the jar holds more specks in worse air, the washing blows harder in wind. Every object is decoration for assistive technology. The number and sentence beside it carry the meaning.

**The city answers.** Tapping something makes it react and gives one fact. Nothing essential is hidden there, and the field guide lists every find with a button that takes you to it.

## Nielsen's ten heuristics

| Heuristic | Where to see it |
|---|---|
| 1. Visibility of system status | "Updated 4 min ago", "Offline copy, updated 2 h ago" and the demo label sit under the city name on every screen. The dragged sun carries its hour |
| 2. Match with the real world | The sun is the time control. "Will the laundry dry?" is asked in those words. Move reads "I want to run for 40 min, steadily". Hours are "noon", not 12:00 |
| 3. User control and freedom | "Now" returns from any moved time. Play weather ends when you leave Explore. What If has Reset and clears when you leave. The tour gives back your settings |
| 4. Consistency and standards | One selected time is shared by Now, Timeline, Breathe and Move. Standard dialogs, sliders, selects, links and Back |
| 5. Error prevention | Past hours are never suggested. Location is asked for only after a tap. The last homepage layer cannot be removed |
| 6. Recognition over recall | Dock icons always have words. Demo days, cities and features are listed in the command menu before you type |
| 7. Flexibility and efficiency | Ctrl/Cmd+K, arrow keys on the sun, sensitivities, saved cities. None is needed to get the first answer |
| 8. Aesthetic and minimalist design | One sentence, three reasons, then depth on demand |
| 9. Recover from errors | "AURA could not reach the forecast for Chennai, and there is no saved copy" comes with Try again and a demo day |
| 10. Help and documentation | Every reason explains itself in one tap. The tour teaches the whole product in three minutes |

## Accessibility

The target is WCAG 2.2 AA. The 3D canvas is hidden from assistive technology and everything it shows also exists in HTML. The sun is a real slider with a spoken value. Every drag has a button alternative. Calm mode follows the system setting or can be chosen. Ambient motion settles by itself and has a pause button. Results and limits are in [TESTING.md](TESTING.md).
