# Marble Mayhem roadmap

Help a group choose who does a task in one entertaining race. A host should be
able to paste a Roster, start the race, and share a clear result.

## Validation results

Each length completed three 15-marble races in **Last** mode with seeds 7, 42, and 193.
All 225 marbles finished without recovery or watchdog intervention.

| Rows | Median first finish | Median last finish |
| ---: | ------------------: | -----------------: |
|    1 |             18.25 s |            35.93 s |
|    2 |             52.27 s |            76.63 s |
|    3 |            106.50 s |           137.25 s |
|    4 |            145.68 s |           180.20 s |
|    5 |            192.00 s |           233.03 s |

Times use simulation seconds. The watchdog allows 100 seconds per row.
The grid shuffles names. Three seeds per length cannot establish equal selection probabilities.

The five prototypes passed 240 lab trials across 12 seeds and packs of 1, 2, 6, and 12 marbles.
The Gambit, The Newton, The Whirlpool, and The Final Crossing appear on the three-row course.
The Drawbridge stays in the lab. The wave obstacle is out of the race.
Only final-row Spillway bowls have an Express Lane. The single-row course also qualifies.

Browser checks cover desktop and phone layouts. Physical phone frame times remain unverified.

## 1. Make the selection clear

- Choose **First finisher** or **Last finisher** before release.
- Select one to five rows. The default is three.
- Keep setup focused on the roster and race controls. The obstacle lab has a separate page.

**Success check** — Someone watching a muted screen share can explain the rule before release and name the selected person at the finish.

## 2. Help everyone follow the race

- Highlight a marble when the host selects its name in the standings. Allow a switch back to automatic camera tracking at any time.
- Show position changes at checkpoints and progress to the finish. Keep the selected marble readable in crowded sections.
- Use short callouts for meaningful events, such as a lead change, a comeback, or a close contest. Suppress repeated changes inside the Spillway bowl.
- In **Last** mode, follow the trailing contenders and show how many marbles still need to finish.

**Success check** — With 15 marbles, viewers can find their marble and tell who is closest to getting the task in either Selection Mode.

## 3. Build anticipation from release to finish

- Synchronize starting lights with the existing countdown. Briefly introduce signature Modules as the pack approaches.
- Give the decisive contenders room in the camera frame during a close finish. Keep the result visible as soon as the race ends.
- Offer an optional replay of the decisive moment from recorded frames. Keep the original result and avoid running the simulation again.
- Show one memorable highlight below the result, such as the biggest climb between checkpoints. Use only events the race recorded.

**Success check** — The finish feels exciting without delaying the answer. In **First** mode, distinguish positions at the cutoff from actual finishes.

## 4. Give the Course more character

**Arcade Factory** is the default. The course includes moving gears, spectator stands, checkpoint lights, and flashes near Wrecking Bells impacts.
The renderer estimates bell contact from visible positions. Brief contacts between frames can escape detection.
Use subtle trails and distinct marble finishes to help viewers recognize names by color and pattern.
Keep audio optional and make each important cue visible with sound off.

The other themes are **Neon Rush**, **Toybox**, **Sky Circuit**, and **Midnight Carnival**. Reduced motion disables decorative animation and trails.

**Success check** — Viewers can follow the marbles through the busiest section without background motion, effects, or camera transitions obscuring them.

## 5. Prototype new Obstacle Modules

Try the first two in the Showcase first. They give viewers a clear choice of routes to watch and a chance for a late pass.

| Priority | Concept            | What to watch for                                                                                                   |
| -------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 1        | The Gambit         | A narrow shortcut competes with a longer, more forgiving route.                                                     |
| 2        | The Final Crossing | Two winding lanes cross and merge before the finish.                                                                |
| 3        | The Drawbridge     | Tilting bridges alternate which route opens.                                                                        |
| 4        | The Newton         | Suspended balls transfer an impact from one lane to another.                                                        |
| 5        | The Whirlpool      | A rotating surface offers multiple exits. Compare it with the Spillway bowl before adding another circular section. |

**Success check** — Compare each prototype with the current Course across seeds, Roster sizes, and both Selection Modes.
Check starting-position bias, stalls, recoveries, camera visibility, and frame times before including it in live races.

## Scope

Physics decides the result. Camera choices, highlights, and cosmetics must leave the outcome unchanged.
Keep the quick, single-race workflow. Leave tournaments, elimination rounds, points, predictions, daily challenges, achievements, and rematch incentives out of scope.
