# Testing

Measured on 30 December 2026, in a cloud Linux container with Chromium and software graphics. **No real phone, no screen reader and no real people have been used yet.**

## Automated results

| Check | Result |
|---|---|
| Unit tests: engine, data, palette, questions, toy city, field guide | 43 of 43 pass |
| Browser tests on the production build | 58 of 58 pass |
| `npm audit` | 0 known vulnerabilities |

The browser tests fail on any page error or console error, except failed network requests.

### Accessibility

| Check | How | Result |
|---|---|---|
| axe, WCAG 2.2 A and AA rules | 9 screens in a light and a dark sky, plus dialogs | No violations |
| Sideways scrolling | 9 screens at 320 px | None |
| Touch targets | 9 screens. Fails below 40 px wide or 43.5 px tall | Pass |
| Headline contrast | Real pixels behind it, 4 demo skies, every third hour, phone size, 3D on | At least 4.5 to 1 against the 5th and 95th percentile of brightness |
| Coloured layers | axe contrast rule, 4 profiles, 1 PM and 10 PM | No violations |
| Keyboard | Command menu, profile menu, sun, divider | Pass |
| Calm mode | Two screenshots 0.9 s apart | Identical |
| 200% zoom | Viewed at half-size viewport, by eye | Readable after a fix |

Automated tools find only some accessibility problems. The contrast test covers the Now headline, and ignores the most extreme 5% of pixels, such as single haze particles.

### Loading

`scripts/perf.mjs`: 390 px phone, CPU slowed 4 times, 1.6 Mbps, 150 ms delay, median of 5.

| Measure | Target | Result |
|---|---|---|
| Answer readable | under 1.8 s | 1.6 s |
| Largest Contentful Paint | under 2.5 s | 1.7 s |
| Layout shift | under 0.1 | 0.007 |
| 3D city visible | no target | 5.4 s |
| Total transferred | no target | 581 KB |
| Memory after 1 and 6 laps of every screen | no steady climb | 15.4 MB, then 16.0 MB |

These are lab numbers from one machine, using a demo day, so they leave out the weather request.

Version 1 measured 1.5 s, 1.7 s and 4.8 s. The livelier city costs about half a second, after the answer is already on screen.

### Problems the tests found

- In version 2, the new toys moved for a moment in calm mode. They now arrive already settled.
- Quick taps could end between two frames and be missed.
- On slow graphics the city's clock ran slower than the film being recorded.
- A slow screen could steal keyboard focus from an open menu.
- Two buttons on one page were both called "Next".
- The accessible names of some buttons did not match their visible words.
- A first version of the speed test let the offline worker download outside the slow connection, giving a flattering 3.5 s for the city. The table has the corrected figure.

## Not tested

| What | Why it matters | How to check |
|---|---|---|
| **Live Open-Meteo data** | The build machine could not reach it. The client was tested against labelled fixtures in the documented format | Run `npm run dev` online. Expect "Updated just now" under the city |
| **Your phone** | Smoothness cannot be judged on software graphics | Open the site, drag the sun for ten seconds, note any stutter or heat |
| Safari and Firefox | Only Chromium was used | Open Now, Timeline and My Aura in each |
| Screen readers | Automated checks do not replace them | VoiceOver or TalkBack: hear the headline, move the sun, change profile |
| **Film on a real phone** | Checked in one browser: it saves an 11.8-second clip that plays back. iPhone and Android recording are unknown | Explore, Film my day, then open the file |
| Tilt, vibration and sound | Need a real device | My Aura, then turn on tilt and sound |

## Usability test script

Five people, about 15 minutes each. Ideally include a regular runner, someone with asthma or an allergy, and a parent. **All tables are blank until you run it.**

**Before you start.** Load the Clear dawn demo as Runner so everyone sees the same day. Say: "I am testing the design, not you. Please think aloud. You can stop at any time." Ask permission before recording. Do not collect health details.

| # | Task to read aloud | Success looks like |
|---|---|---|
| 1 | Look at this screen for five seconds. (Hide it.) What should you do today? | Says to go early, or before 9 |
| 2 | Why does it say that? | Opens a reason or names heat |
| 3 | What would 3 in the afternoon be like? | Moves the time to 3 PM without help |
| 4 | Your friend has asthma. Show the page for them, and tell me what changed. | Changes the profile, and mentions new order or advice, not only colour |
| 5 | Find a time for a 90-minute ride and put it in your calendar. | Uses Move and saves the file |
| 6 | Is this real weather? How do you know? | Points to the demo label |
| 7 | Move air to the top of your homepage. | Does it in My Aura |

### Results per task

Write **Y** (alone), **H** (with a hint) or **N**, and the seconds taken.

| Person | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| P1 | | | | | | | |
| P2 | | | | | | | |
| P3 | | | | | | | |
| P4 | | | | | | | |
| P5 | | | | | | | |

### After the tasks

Score 1 (disagree) to 5 (agree).

| Statement | P1 | P2 | P3 | P4 | P5 |
|---|---|---|---|---|---|
| I knew what to do today straight away | | | | | |
| I trusted the advice | | | | | |
| The page felt made for me | | | | | |
| The movement helped rather than distracted | | | | | |
| I would use this instead of my weather app | | | | | |

### What to change

| Problem seen | How many people | How serious (1 to 4) | Change made |
|---|---|---|---|
| | | | |
| | | | |
| | | | |

Aim for four of five passing tasks 1 and 4, since those are the product's two claims. If task 1 fails, change the headline before anything else.
