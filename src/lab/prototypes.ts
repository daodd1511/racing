import { solo } from "./solo";
import { floor, rig, type Ride } from "../modules/rides";
import { experiments, type Zone, type Prop } from "./experiments";
import { roadmap } from "./roadmap";
import type { Spec } from "../modules/types";
import {
  LENGTH,
  box,
  turn,
  coral,
  ink,
  paper,
  mechanism,
  whirligig,
  wreckingBells,
  undertow,
} from "../modules/mechanisms";
export { LENGTH } from "../modules/mechanisms";
export const COUNT = 12;

function track(ride?: Ride) {
  const deck = mechanism();
  const props: Prop[] = [];
  const zones: Zone[] = [];
  const { part, visuals, colliders, step } = deck;
  floor(deck, ride);
  part(box(0.54, 0.067, 0.018), ink, [0, 0.025, 0.009]);
  for (const side of [-1, 1]) {
    part(box(0.018, 0.067, LENGTH), ink, [side * 0.279, 0.025, 0.9]);
    for (let i = 0; i < 24; i++)
      part(
        box(0.019, 0.006, 0.075),
        i % 2 ? paper : coral,
        [side * 0.279, 0.061, (i + 0.5) * 0.075],
        turn(),
        undefined,
        false,
      );
    if (ride !== "Trapdoor" && ride !== "Ferryman")
      part(box(0.005, 0.001, 1.8), paper, [side * 0.247, 0, 0.9], turn(), undefined, false);
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 16; i++)
      part(
        box(0.032, 0.001, 0.032),
        (i + j) % 2 ? ink : paper,
        [(i - 7.5) * 0.032, 0, 1.705 + j * 0.032],
        turn(),
        undefined,
        false,
      );
  return {
    ...deck,
    zones,
    props,
    finish() {
      const spec: Spec = {
        visuals,
        colliders,
        footprint: {
          cells: [],
          entry: { position: [0, 0, 0], tangent: [0, 0, 1], up: [0, 1, 0] },
          exit: { position: [0, 0, LENGTH], tangent: [0, 0, 1], up: [0, 1, 0] },
          route: [
            [0, 0, 0],
            [0, 0, LENGTH],
          ],
          bounds: { min: [-0.3, -0.15, 0], max: [0.3, 0.33, LENGTH] },
        },
      };
      return { spec, step, props, zones, ride };
    },
  };
}

export function emptyTrack() {
  return track().finish();
}
export const prototypes = [
  ...solo.map((info) => ({
    ...info,
    build() {
      const deck = track(info.name);
      rig(deck, info.name);
      return deck.finish();
    },
  })),
  ...[...experiments, ...roadmap].map(({ assemble, ...info }) => ({
    ...info,
    build() {
      const deck = track();
      assemble(deck);
      return deck.finish();
    },
  })),
  {
    name: "Whirligig",
    title: "Catch the tailwind",
    description:
      "Three turnstiles spin in opposite directions. Catch a trailing blade for a push or get swept into the next lane.",
    build() {
      const deck = track();
      whirligig(deck);
      return deck.finish();
    },
  },
  {
    name: "Wrecking Bells",
    title: "Slip past the swing",
    description:
      "Four pairs of low-swinging bells sweep both sides of the track. A sideways hit can open a lane for the back row.",
    build() {
      const deck = track();
      wreckingBells(deck, 0.54);
      return deck.finish();
    },
  },
  {
    name: "The Undertow",
    title: "Surf a moving reef",
    description:
      "A diagonal wave of pistons rises through the deck. Ride over a sinking row or bounce off a crest into another lane.",
    build() {
      const deck = track();
      undertow(deck);
      return deck.finish();
    },
  },
];
export type Prototype = ReturnType<(typeof prototypes)[number]["build"]>;
