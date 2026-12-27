import { expect, it } from "vitest";
import type { RaceSnapshot } from "../race/liveTypes";
import { createRecorder, createPlayback, raceHighlight } from "./raceRecording";

function snapshot(elapsedSeconds: number): RaceSnapshot {
  return {
    elapsedSeconds,
    decisiveMarbleIndex: 0,
    ranking: [0, 1, 2],
    marbleTransforms: [],
    passedCheckpoints: [1, 1, 1],
    splitTimes: [
      [1, 6],
      [2, 5],
      [3, 4],
    ],
  };
}

it("keeps the final three seconds in order across ring wraps and follows the selection", () => {
  const recording = createRecorder();
  for (let i = 0; i <= 2000; i++) recording.record(snapshot(i / 60));
  const last = snapshot(2000 / 60);
  recording.record(last);
  const frames = recording.finish(2);
  expect(frames.length).toBeLessThanOrEqual(181);
  expect(frames[0].elapsedSeconds).toBeCloseTo(last.elapsedSeconds - 3, 1);
  expect(frames.at(-1)?.elapsedSeconds).toBe(last.elapsedSeconds);
  expect(
    frames.every(
      (frame, i) =>
        frame.decisiveMarbleIndex === 2 &&
        (!i || frame.elapsedSeconds > frames[i - 1].elapsedSeconds),
    ),
  ).toBe(true);
  expect(last.decisiveMarbleIndex).toBe(0);
});
it("interpolates sparse frames and clamps both ends when seeking", () => {
  const clip = createPlayback([snapshot(2), snapshot(3), snapshot(5)]);
  clip.seek(2);
  expect(clip.frame.current?.elapsedSeconds).toBe(5);
  expect(clip.frame.interpolation?.alpha).toBe(0.5);
  clip.seek(-1);
  expect(clip.frame.interpolation?.alpha).toBe(0);
  clip.seek(10);
  expect(clip.frame.interpolation?.alpha).toBe(1);
});
it("reports a climb from real splits and counts tied arrivals equally", () => {
  const roster = ["A", "B", "C"];
  expect(raceHighlight(snapshot(6), roster)).toContain("C gained 2 places");
  expect(
    raceHighlight(
      {
        ...snapshot(5),
        splitTimes: [
          [1, 4],
          [1, 4],
          [1, null],
        ],
      },
      roster,
    ),
  ).toBeUndefined();
});
