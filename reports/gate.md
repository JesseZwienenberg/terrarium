# Is the world interesting?

204 worlds of 1,000 generations, seeds 0 to 203, with no player touching them. **Every requirement is met.**

| Requirement | Needed | Measured |  |
|---|---|---|---|
| Three or more species after 1,000 generations, without dormant eggs or strangers drifting ashore | at least 80% of worlds | 87% | met |
| No species above 70% of the population for longer than 200 generations | at least 80% of worlds | 100% | met |
| Events worth reporting in the median night | at least 3 | 23 | met |
| Species both appear and disappear | the typical world | 100% of worlds | met |
| Different seeds, different ecosystems: share of the population that lives by something else, two seeds of the same island | at least 1.5 times what one world drifts in 40 generations | 20% against 9%, 50 kinds of ecosystem | met |
| Evolved animals against the settlers they descend from, forty of each on a fresh island (405 contests) | win clearly more often than half | 81% won | met |
| Every card has a measurable effect against controls (8 treated against 16 untouched copies on each of five islands, 40 generations, threshold corrected for 16 measures) | all 36 | 36 of 36 | met |
| No card is always best, and none is always harmless: every one costs at least one resident species dearly somewhere | none | 0 always best, 0 always harmless | met |

![Species alive after 1,000 generations](species.svg)

![Longest reign of one species above 70% of the population](dominance.svg)

![Events worth reporting per night](news.svg)

## By island

| Island | Worlds | Three or more species | No long reign | Species, average | Events in the median night | Animals at the end |
|---|---|---|---|---|---|---|
| Firstholm | 41 | 98% | 100% | 4.3 | 27 | 622 |
| Emberreach | 41 | 100% | 100% | 3.4 | 20 | 501 |
| Palefold | 41 | 66% | 100% | 3.5 | 22 | 373 |
| The Strands | 41 | 73% | 98% | 3.4 | 19 | 476 |
| Twinmere | 40 | 100% | 100% | 5.7 | 27 | 563 |

## Cards

Each card was played on a settled world (generation 300) of every island. The chart shows, for each card, the measure it moved most clearly. Sixteen measures were fixed beforehand: animals, species, grass, trees, water, meat-eaters, illness, hunger, heat and cold, drowning, meadow, wood, marsh and shore, night activity, calls, body size.

![What each card changes most, in standard deviations](cards.svg)

| Card | Clearest effect | Size (sd) | Chance of this by luck | Other clear effects | Resident species helped / hurt / all |
|---|---|---|---|---|---|
| A warm spell | heat and cold up | 1.61 | under 0.001 | wood down, drowning down, meadow down, night activity down | 5 / 5 / 18 |
| A cold snap | animals down | -1.89 | under 0.001 | marsh and shore up, heat and cold down, meat-eaters down, night activity up | 0 / 13 / 18 |
| Hard winters | animals down | -1.71 | under 0.001 | heat and cold up, drowning down, hunger up, meat-eaters down | 0 / 11 / 18 |
| The even years | illness up | 1.78 | under 0.001 | grass up, hunger down, heat and cold down, meadow up | 4 / 7 / 18 |
| A veil of ash | animals down | -2.09 | under 0.001 | night activity up, heat and cold down, species down, body size down | 2 / 10 / 18 |
| Drought | animals down | -2.12 | under 0.001 | trees down, water down, marsh and shore down, species down | 5 / 11 / 18 |
| The long rains | water up | 2.12 | under 0.001 | marsh and shore up, trees up, grass up, meadow up | 7 / 11 / 18 |
| The sea comes in | water up | 2.12 | under 0.001 | animals down, drowning down, wood down, trees up | 4 / 6 / 18 |
| The sea draws back | water down | -2.11 | under 0.001 | marsh and shore up, grass up, animals up, wood down | 6 / 3 / 18 |
| A new spring | water up | 1.76 | under 0.001 | marsh and shore up, grass up, trees up, wood down | 3 / 6 / 18 |
| A causeway | water down | -1.60 | under 0.001 | body size up, meat-eaters up, marsh and shore up, grass down | 5 / 4 / 18 |
| A ravine opens | water up | 2.08 | under 0.001 | marsh and shore up, drowning up, grass up, animals down | 4 / 9 / 18 |
| A wall of rock | animals down | -1.05 | under 0.001 | grass up, wood down, hunger up, species down | 1 / 7 / 18 |
| Landslide | hunger down | -0.72 | under 0.001 |  | 2 / 3 / 18 |
| The hills wear down | meadow up | 1.85 | under 0.001 | hunger down, animals up, wood up, trees up | 9 / 1 / 18 |
| Wildfire | meat-eaters up | 1.41 | under 0.001 | grass up, trees up, animals up, body size up | 5 / 1 / 18 |
| Grass blight | animals down | -2.11 | under 0.001 | meadow down, wood up, body size down, heat and cold down | 2 / 9 / 18 |
| A pocketful of tree seeds | wood up | 1.63 | under 0.001 | meadow down, animals up, trees up | 7 / 2 / 18 |
| Leaf canker | wood down | -2.07 | under 0.001 | animals down, meadow up, species down, meat-eaters down | 5 / 9 / 18 |
| A bloom in the shallows | grass up | 1.41 | under 0.001 | meadow down, drowning up, wood down, night activity up | 7 / 6 / 18 |
| Fat roots | grass up | 2.11 | under 0.001 | marsh and shore down, hunger down, animals up, trees up | 5 / 10 / 18 |
| A dressing of bone meal | meat-eaters up | 1.10 | under 0.001 | animals up, body size up | 6 / 3 / 18 |
| A fever | illness up | 0.90 | under 0.001 |  | 2 / 3 / 18 |
| A stray pox | grass up | 0.67 | 0.002 |  | 1 / 1 / 18 |
| Clean, dry air | animals down | -2.09 | under 0.001 | trees down, water down, marsh and shore down, wood down | 7 / 10 / 18 |
| Strangers on a raft | illness up | 0.92 | under 0.001 | hunger down | 1 / 1 / 18 |
| Teeth on a raft | hunger down | -0.86 | under 0.001 |  | 2 / 1 / 18 |
| Distant cousins | illness up | 1.28 | under 0.001 | trees up, grass up | 2 / 1 / 18 |
| Long nights | night activity up | 2.12 | under 0.001 | animals down, grass down, body size down, wood up | 3 / 9 / 18 |
| White nights | night activity down | -2.12 | under 0.001 | heat and cold up, wood down, drowning down, calls up | 4 / 2 / 18 |
| A smoked glass | night activity up | 2.12 | under 0.001 | animals down, calls down, heat and cold down, body size down | 1 / 12 / 18 |
| A humming in the glass | animals down | -1.90 | under 0.001 | grass up, body size up, trees up, hunger down | 1 / 11 / 18 |
| Heavy days | animals up | 1.91 | under 0.001 | grass up, hunger down, marsh and shore down, water up | 14 / 3 / 18 |
| The hush | animals down | -1.75 | under 0.001 | hunger down, trees up, grass up, meat-eaters down | 1 / 9 / 18 |
| A wind without smells | grass up | 1.59 | under 0.001 | drowning down, wood up, calls down | 2 / 3 / 18 |
| Thick water | drowning down | -1.61 | under 0.001 | hunger up, heat and cold down, animals down, wood up | 4 / 3 / 18 |

## Speed

The median world took 204 ms per generation on the machine that ran this, one core: 41 seconds for a night. The page `?bench` measures the same on a phone.

Made by `tools/gate.ts`, `tools/cards.ts` and `tools/report.ts`.
