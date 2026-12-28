# Marble Mayhem roadmap

Help a group choose who does a task in one entertaining race. A host should be
able to paste a Roster, start the race, and share a clear result.

## Validation results

Each length completed three 15-marble races in **Last** mode with seeds 7, 42, and 193.
All 225 marbles finished without recovery or watchdog intervention.

| Rows | Median first finish | Median last finish |
| ---: | ------------------: | -----------------: |
|    1 |             17.57 s |            33.92 s |
|    2 |             60.20 s |            85.42 s |
|    3 |            105.08 s |           136.97 s |
|    4 |            139.53 s |           177.97 s |
|    5 |            198.13 s |           225.03 s |

Times use simulation seconds. The watchdog allows 100 seconds per row.
The grid shuffles names. Three seeds per length cannot establish equal selection probabilities.

The three-row course includes Avalanche and Earthquake in the opening row.
Escapement and Ferryman regroup the field in the middle.
Trapdoor, Tornado, and Black Ice precede Wrecking Bells and Final Crossing in the last row.
Catapult remains in the lab.
The Gambit, The Newton, The Whirlpool, and The Final Crossing appear on the three-row course.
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

## 5. Explore eight obstacle concepts

All eight prototypes are playable in the obstacle lab at `/showcase.html?lab`. The main race includes 17 obstacle types.
Each prototype passed 12 seeded starts at each pack size of 1, 2, 6, 12, and 15 marbles in isolation.
Shortlist Crosswind and Treadmill for later rows. Try Static Cling immediately after a merge, where several marbles can interact.
Reserve Breakaway, Snapback, Convoy, Popcorn, and Honeycomb for the opening pack.

The lab simulates a lone leader, small groups, and gaps with varied entry positions, speeds, and angles.
Across 24 simulated starts, Crosswind and Treadmill each changed the winner six times compared with an empty track.
Static Cling changed the order 18 times and kept the same winner in all 24 runs.
Verify these results with real course arrivals before integration.

The gain indicator compares a marble’s finish position with the number of marbles that entered ahead of it.
Marbles that enter on the same physics step share a rank.

| Trial | Concept      | Race impact                                                                                 |
| ----- | ------------ | ------------------------------------------------------------------------------------------- |
| 1     | Breakaway    | Leaders spend momentum breaking two brick walls. Followers can use the openings.            |
| 2     | Snapback     | The pack stretches a cord. When it snaps, marbles that kept their speed can pass.           |
| 3     | Convoy       | Marbles push two independent drums. A group can move its drum faster than a lone leader.    |
| 4     | Popcorn      | A vent pops the first marble into the air. A follower can pass underneath.                  |
| 5     | Crosswind    | Opposing gusts push marbles onto rough shoulders. The middle offers better traction.        |
| 6     | Treadmill    | Adjacent belts carry marbles in opposite directions. The fast lanes switch at the midpoint. |
| 7     | Static Cling | Magnetic attraction bunches nearby marbles together. Repulsion splits the group.            |
| 8     | Honeycomb    | Each sticky cell slows one marble. The next marble can cross freely.                        |

Compare 15-marble runs across seeds and check for stalls, recoveries, starting-position bias, camera visibility, and frame times.
Check that a single marble can clear each mechanism without help from another marble.

## Scope

Physics decides the result. Camera choices, highlights, and cosmetics must leave the outcome unchanged.
Keep the quick, single-race workflow. Leave tournaments, elimination rounds, points, predictions, daily challenges, achievements, and rematch incentives out of scope.
