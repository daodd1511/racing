import { expect, it } from "vitest";
import { Vector3 } from "three";
import { checkpointLight, advanceTail } from "./RaceEffects";

it("shows each crossing briefly, preserves a steady light with reduced motion and resets on rewind", () => {
  const splits = [
    [1, null],
    [2, 3],
  ];
  expect(checkpointLight(splits, 0, 0.9, false)).toBe("#425472");
  expect(checkpointLight(splits, 0, 1.1, false)).toBe("#fff4a4");
  expect(checkpointLight(splits, 0, 1.1, true)).toBe("#33efbf");
  expect(checkpointLight(splits, 0, 1.9, false)).toBe("#33efbf");
  expect(checkpointLight(splits, 0, 2.1, false)).toBe("#fff4a4");
  expect(checkpointLight(splits, 1, 2.1, false)).toBe("#425472");
});

it("keeps a short position history and clears it on recovery or a discontinuity", () => {
  const tail = [new Vector3(), new Vector3(), new Vector3()];
  advanceTail(tail, new Vector3(0.1, 0, 0), false);
  advanceTail(tail, new Vector3(0.2, 0, 0), false);
  expect(tail.map((p) => p.x)).toEqual([0.2, 0.1, 0]);
  advanceTail(tail, new Vector3(0.21, 0, 0), true);
  expect(tail.map((p) => p.x)).toEqual([0.21, 0.21, 0.21]);
  advanceTail(tail, new Vector3(1, 0, 0), false);
  expect(tail.map((p) => p.x)).toEqual([1, 1, 1]);
});
