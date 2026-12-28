import { box, coral, teal, ink, paper, gold, turn, type mechanism } from "../modules/mechanisms";
import type { Vector3 } from "../race/types";

export interface Prop {
  kind: "brick" | "bead" | "drum";
  position: Vector3;
  size: Vector3;
  color: string;
}
export interface Zone {
  kind: "wind" | "belt" | "magnet" | "honey" | "vent";
  x: number;
  z: number;
  width: number;
  length: number;
  power: number;
}
type Deck = ReturnType<typeof mechanism> & { props: Prop[]; zones: Zone[] };
function paint(deck: Deck, x: number, z: number, w: number, l: number, color: string) {
  deck.part(box(w, 0.0005, l), color, [x, 0.0004, z], turn(), undefined, false);
}
function zone(
  deck: Deck,
  kind: Zone["kind"],
  x: number,
  z: number,
  width: number,
  length: number,
  power: number,
  color: string,
) {
  deck.zones.push({ kind, x, z, width, length, power });
  paint(deck, x, z, width, length, color);
}
export const experiments = [
  {
    name: "Breakaway",
    title: "Who breaks through?",
    description: "The first wave knocks bricks loose. Watch the second wave race through the gaps.",
    assemble(deck: Deck) {
      for (const z of [0.61, 1.17]) {
        paint(deck, 0, z, 0.52, 0.085, ink);
        for (let row = 0; row < 2; row++)
          for (let i = 0; i < 7; i++) {
            deck.props.push({
              kind: "brick",
              position: [(i - 3) * 0.073, 0.019 + row * 0.037, z],
              size: [0.071, 0.036, 0.028],
              color: (i + row) % 2 ? coral : gold,
            });
          }
      }
    },
  },
  {
    name: "Snapback",
    title: "Stretch it to the limit",
    description:
      "The pack bows the cord until it snaps. Marbles still rolling can pass the ones under tension.",
    assemble(deck: Deck) {
      for (const side of [-1, 1]) paint(deck, side * 0.245, 0.82, 0.04, 0.31, coral);
      for (let i = -8; i <= 8; i++)
        deck.props.push({
          kind: "bead",
          position: [i * 0.031, 0.02, 0.72],
          size: [0.03, 0.03, 0.03],
          color: i % 2 ? gold : ink,
        });
    },
  },
  {
    name: "Convoy",
    title: "Move the freight",
    description:
      "Each drum rolls only when pushed. A group can move a heavy load faster than a lone leader.",
    assemble(deck: Deck) {
      for (const [x, z, width, color] of [
        [-0.15, 0.5, 0.22, teal],
        [0.119, 0.86, 0.28, coral],
      ] as const) {
        paint(deck, x, 1, width, 0.99, ink);
        deck.props.push({
          kind: "drum",
          position: [x, 0.049, z],
          size: [width, 0.096, 0.096],
          color,
        });
      }
    },
  },
  {
    name: "Popcorn",
    title: "Catch the updraft",
    description:
      "Each vent fires once, tossing the first marble up and back. A close follower can roll underneath.",
    assemble(deck: Deck) {
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 5; j++)
          zone(
            deck,
            "vent",
            (j - 2) * 0.104,
            0.5 + 0.38 * i + 0.085 * ((i + j) % 2),
            0.096,
            0.102,
            1.08,
            ink,
          );
    },
  },
  {
    name: "Crosswind",
    midRace: true,
    title: "Ride the gust",
    description:
      "Two opposing gusts sweep the pack sideways. Slide into the red shoulder and lose speed.",
    assemble(deck: Deck) {
      for (const side of [-1, 1]) {
        const z = 0.9 + 0.31 * side;
        zone(deck, "wind", 0, z, 0.53, 0.44, side * 9, "#287caf");
        paint(deck, side * 0.226, z, 0.078, 0.438, coral);
        for (let i = -3; i <= 3; i++) paint(deck, -side * 0.235, z + i * 0.058, 0.05, 0.021, ink);
      }
    },
  },
  {
    name: "Treadmill",
    midRace: true,
    title: "Race the floor",
    description:
      "Belts pull in opposite directions. The fast lanes become the slow lanes halfway down.",
    assemble(deck: Deck) {
      for (let i = -1; i <= 1; i++)
        for (const side of [-1, 1]) {
          const forward = (i === 0 ? 1 : -1) * side > 0;
          zone(
            deck,
            "belt",
            i * 0.176,
            0.91 + side * 0.297,
            0.169,
            0.53,
            forward ? 2.3 : -0.45,
            forward ? teal : coral,
          );
        }
    },
  },
  {
    name: "Static Cling",
    midRace: true,
    title: "Clump, then scatter",
    description:
      "Nearby marbles attract on purple and repel on pink. A tight pack bursts apart at the seam.",
    assemble(deck: Deck) {
      for (const side of [-1, 1]) {
        const z = 0.89 + side * 0.27;
        zone(deck, "magnet", 0, z, 0.53, 0.53, -side * 10, side < 0 ? "#5937ab" : "#bd3267");
        for (let i = -2; i <= 2; i++) {
          paint(deck, i * 0.1, z, 0.052, 0.009, paper);
          if (side < 0) paint(deck, i * 0.1, z, 0.009, 0.052, paper);
        }
      }
    },
  },
  {
    name: "Honeycomb",
    title: "Leave a clean line",
    description:
      "Each amber cell sticks to the first marble that touches it. The next marble gets a clear run.",
    assemble(deck: Deck) {
      for (let row = 0; row < 6; row++)
        for (let j = 0; j < 5 - (row % 2); j++) {
          zone(
            deck,
            "honey",
            (j - 2 + 0.5 * (row % 2)) * 0.1,
            0.49 + row * 0.171,
            0.089,
            0.14,
            0.48,
            ink,
          );
        }
    },
  },
];
