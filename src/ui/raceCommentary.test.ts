import { expect, it } from "vitest";
import { checkpointChange, raceCallout } from "./raceCommentary";

const request = { seed: 1, roster: ["Avery", "Blake"], selectionMode: "first" as const };
const snapshot = {
  elapsedSeconds: 4,
  ranking: [1, 0],
  decisiveMarbleIndex: 1,
  passedCheckpoints: [1, 1],
  splitTimes: [
    [1, 3.9],
    [2, 3.5],
  ],
  marbleTransforms: [],
};
const course = {
  checkpoints: [{ slotIndex: 0 }, { slotIndex: 1 }, { slotIndex: 2 }],
  modules: [{ slotIndex: 2, moduleId: "chute" }],
};

it("reports checkpoint gains and losses from arrival times", () => {
  expect(checkpointChange(snapshot, 1)).toBe(1);
  expect(checkpointChange(snapshot, 0)).toBe(-1);
  expect(raceCallout(course, request, snapshot)).toBe("Blake takes the lead at CP 2");
  expect(raceCallout(course, request, { ...snapshot, elapsedSeconds: 7 })).toBeNull();
});

it("introduces the bowl once per approach and ignores rank churn during the orbit", () => {
  const bowl = { ...course, modules: [{ ...course.modules[0], moduleId: "spillway-bowl" }] };
  expect(raceCallout(bowl, request, snapshot)).toContain("Spillway bowl");
  expect(
    raceCallout(bowl, request, { ...snapshot, elapsedSeconds: 8, decisiveMarbleIndex: 0 }),
  ).toBeNull();
});

it("does not infer a pass from tied checkpoint times", () => {
  const tie = {
    ...snapshot,
    splitTimes: [
      [1, 3.9],
      [1, 3.5],
    ],
  };
  expect(checkpointChange(tie, 1)).toBe(0);
  expect(raceCallout(course, request, tie)).toBeNull();
});
