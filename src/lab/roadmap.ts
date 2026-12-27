import { rail, sides, crossing, gambit, newton, whirlpool } from "../modules/raceObstacles";
import { box, coral, gold, ink, teal, turn, type mechanism } from "../modules/mechanisms";

type Deck = ReturnType<typeof mechanism>;
function drawbridge(deck: Deck) {
  const { part } = deck;
  rail(deck, ink, 0, 0.31, 0, 0.77);
  rail(deck, ink, 0, 1.04, 0, 1.48);
  rail(deck, teal, -0.26, 0.8, -0.115, 0.972);
  rail(deck, coral, 0.26, 0.8, 0.115, 0.972);
  for (let row = 0; row < 2; row++) {
    const pivot = 0.79 + 0.61 * row;
    for (const side of sides) {
      const x = side * 0.135;
      const color = side === 1 ? coral : teal;
      const length = 0.295;
      part(box(0.245, 0.114, length), color, [x, -0.057, pivot - length / 2], turn(), (t) => {
        const angle = 0.25 * Math.max(0, side * Math.sin(5 * t + row * 1.6));
        return {
          position: [
            x,
            (length / 2) * Math.sin(angle) - 0.057,
            pivot - (length / 2) * Math.cos(angle),
          ],
          rotation: turn(0, angle),
        };
      });
      part(
        { kind: "cylinder", radius: 0.025, halfHeight: 0.013 },
        gold,
        [side * 0.273, 0.05, pivot],
        turn(0, 0, Math.PI / 2),
        undefined,
        false,
      );
      for (let i = 0; i < 6; i++)
        part(
          box(0.021, 0.001, 0.025),
          i % 2 ? ink : gold,
          [x + (i - 2.5) * 0.036, 0, pivot - length - 0.033],
          turn(),
          undefined,
          false,
        );
    }
  }
}

export const roadmap = [
  {
    name: "The Gambit",
    title: "Thread the gold lane",
    description:
      "The narrow center is a straight shot. Miss the entrance and the zigzags cost you time.",
    assemble: gambit,
  },
  {
    name: "The Final Crossing",
    title: "Race through the X",
    description:
      "Two streams meet at a narrow crossing. A glancing hit can swap the lead before the final merge.",
    assemble: crossing,
  },
  {
    name: "The Drawbridge",
    title: "Time the lift",
    description:
      "Two pairs of bridges lift in turn. A raised lip holds a lane until the deck drops.",
    assemble: drawbridge,
  },
  {
    name: "The Newton",
    title: "Pass the impact",
    description:
      "Strike a hanging ball and watch the far end swing into a neighboring lane. The marbles power every swing.",
    assemble: newton,
  },
  {
    name: "The Whirlpool",
    title: "Escape the spiral",
    description:
      "Three curved arms sweep a spinning disc. Slip between the tips or take another turn around the hub.",
    assemble: whirlpool,
  },
];
