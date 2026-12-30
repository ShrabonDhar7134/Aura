# Decisions

Each entry gives the choice, what was rejected, and the price paid.

## Product

**A sentence leads, not a dashboard.** Rejected: an AQI ring as hero, and rearrangeable cards. Price: a sentence can be wrong in a way a number cannot, so every one carries reasons.

**The headline has two jobs.** At rest it plans from now onward. When you move the time it judges that hour. Rejected: one rule for both, which kept recommending 6 AM at 3 PM.

**Air is a category and never a tiebreaker between neighbouring hours.** The model covers roughly 45 km in three-hour steps. Hours are ranked by fine particles, while the badge shows the daily-averaged US AQI. Price: two related numbers appear, and need a line of explanation.

**New visitors get an answer before a question.** Rejected: an onboarding form. Price: the first answer is for a runner in Chennai, who may not be you.

**Alerts are called notices.** They are computed from a forecast, so calling them warnings would borrow authority AURA does not have. The page links to IMD for official ones.

**No accounts.** Everything stays in the browser. Price: no sync between devices.

## Three ideas for each surface

| Surface | Obvious or weaker ideas | Chosen | Why |
|---|---|---|---|
| Now | Hero with cards. Only a sentence | **Core sample** of ground layers | Order shows as depth, so a changed priority is a visible event |
| Dock | Pill tab bar. Radial menu | **Water line** that swells under the active item | Labels stay fixed and readable while the marker still flows |
| Profile | List in a sheet. Avatar carousel | **Sundial** with five names along shadow lines | Belongs to the sun idea, and is still an ordinary menu for a keyboard |
| Timeline | Line charts. Hour cards | **Ribbon**, thick when the hour suits you, coloured like the sky | Reads as good and bad before any number |
| Breathe | Big gauge. Lung picture | **Flight** through particles, compared with the cleanest hour | Density is felt. The lung picture would have looked like a diagnosis |
| Move | Filter form. Calendar grid | **Sentence builder** with real select menus | Reads like speech and keeps native accessibility |
| Globe | Flat map. Spinning Earth in a box | **The city stands on the Earth** and the camera rises | One world, not a separate widget |
| Alerts | Red cards. List of icons | **Fuse** showing how long each lasts | Duration matters as much as severity, and shape carries the level without colour |
| My Aura | Settings list. Preview beside a form | **Small working homepage** you rearrange directly | What you edit is what you get |
| City Duel | Two cards. Overlaid charts | **One sky split** by a divider | Compares feeling first, numbers second |
| Postcard | Screenshot. Stat card | **24 hourly layers** as a core sample | Every day makes a different picture that can still be read |
| Journal | Mood emoji. Calendar grid | **Patchwork tiles**, sky for colour and feeling for shape | Nothing to keep up, so no guilt for skipped days |

## Technical

**React Three Fiber without Drei.** Rejected: raw Three.js, and Drei helpers. Only a few effects were needed and they are short. Price: about 1 MB of 3D code (284 KB compressed), loaded after the answer is on screen.

**Procedural city, no model files.** Boxes and simple shapes in instanced draws. Price: a stylised city that is not recognisably Chennai.

**The selected time lives outside React during a drag.** The scene and slider update each frame, while text updates when the hour changes. Rejected: ordinary state, which re-rendered the page constantly.

**Real sun, simplified handle.** Light comes from true sun height. The handle travels on a drawn arc, because the true path is too steep to grab near noon. Price: handle and light do not match exactly.

**OKLab for blending.** Blending hue angles directly passed through green between orange and blue.

**Native `<dialog>`, `<select>` and range inputs.** Focus trapping, Escape and phone pickers come from the browser. Price: less control over how an open select looks.

**Focus never moves against you.** Opening a screen puts focus on its heading. Tests caught this stealing focus from someone who had already moved on while a slow screen loaded, so any key or tap now cancels it.

**Offline.** The app shell is stored, and the last forecast is shown with its age. Old data is never shown as current.

**What If Lab only changes inputs.** It feeds altered weather through the same engine, so the advice is computed, not scripted. It resets when you leave Move.

## Version 2

The reasons and sources are in [PLAN_V2.md](PLAN_V2.md).

**Posters replaced the quiet bands.** Rejected: adding effects to the old layout, which would have left the repetition that made it look templated. Price: the page is louder and longer, so the answer must stay alone at the top.

**"Live images" are drawn scenes, not photos.** Rejected: stock video and webcams. A drawing can follow the selected hour, light, rain and wind, works offline and weighs little. Price: it is illustration, not reality.

**Touch gives facts, play weather gives none.** Notes always quote the forecast, even while the city shows pretend rain, and say so. Price: a sentence longer than it could be.

**The film is recorded on the device.** Rejected: a server that renders it. Price: older browsers cannot record, and slow devices give a choppier clip. They get the photo instead.

**Fireworks are small sparks started by a person.** They never flash the screen and are never automatic, except at the end of a film or in the tour.

**Taste skill: read, not installed.** Its advice was useful, but it adds a hook that runs commands, which this project does not need.

## Version 3

**A second weather source.** Open-Meteo has a daily limit per network address and it was reached during development. MET Norway takes over by itself, and otherwise checks the first forecast. It has no gusts, visibility or rain chance for India, so those are left blank, never filled in.

**No score without a temperature.** An hour with no temperature used to look easy, because nothing counted against it. It now gets no score.

**Now names the best hour, not the start of a good stretch.** Now said 5 AM while Go and Move said 6 AM. One app must give one answer.

**Go takes a place in the dock, and Move goes into More.** "Where do I go and how?" is asked more often than "find me a slot". The dock has the same number of items as before.

**Places are read from map tiles, not a search service.** Tiles are cached, need no key and are built to be downloaded. The shared Overpass server asks apps not to depend on it.

**Google is a link, not a source.** Directions, live crowds, Street View and Google Earth open in Google's own apps, with no key and no copied data.

**Sentinel-2 from 2016, not newer.** Newer years of the same mosaic do not allow commercial use, and mixing licences would be a trap for later.

**The Earth shows the day before.** Today's satellite passes are still being flown. In polar night there is no photograph, so the older map shows through.

**The people are made in code.** `scripts/cast/people.py` models them, so they belong to this project. Their movements are KayKit clips (CC0).

**Safety limits apply to photographers too.** Checking real Kolkata air showed AURA sending a photographer on a 65-minute walk at US AQI 236, because light counted for more. Very unhealthy air, dangerous heat and storms now stop every outing except a commute, which gets a warning.

**The preview replays a recording.** It cannot reach the internet, so it plays back one real session from 30 December 2026 and says so. It carries maps for Chennai and Kolkata only.

**A header that is 99% opaque.** A solid bar over a 3D canvas made Chromium drop the same height from the bottom of the canvas.

## Left out on purpose

- Push notifications: need a server and permission people rarely want to give.
- India's national AQI: needs station data and must not be faked from a model.
- Lightning flashes: a seizure risk with little value.
- Points and streaks: they reward opening the app, not going outside.

## Hidden things

The field guide in Explore lists 24. One needs you awake at 3 AM. Also try a sun shower in the What If Lab with the sun low.
