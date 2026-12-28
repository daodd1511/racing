import { crossing, gambit, newton, whirlpool } from "../modules/raceObstacles";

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
