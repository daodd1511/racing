import type { Course } from "../course/types";
import type { RaceRequest, RaceSnapshot } from "../race/liveTypes";

const introductions: Readonly<Record<string, string>> = {
  "wrecking-bells": "Wrecking Bells · Watch the swing",
  "spillway-bowl": "Spillway bowl · Race to the drain",
  avalanche: "Avalanche · Watch the rocks",
  "black-ice": "Black Ice · Hold the drift",
  earthquake: "Earthquake · The track tilts",
  escapement: "Escapement · Time the gears",
  ferryman: "Ferryman · Catch the shuttle",
  tornado: "Tornado · Watch the eye",
  trapdoor: "Trapdoor · The floor drops",
  gambit: "The Gambit · Two routes ahead",
  "final-crossing": "The Final Crossing · Lanes converge",
  whirlpool: "The Whirlpool · Watch the exits",
};

function splitOrder(snapshot: RaceSnapshot, checkpoint: number): number[] {
  return snapshot.splitTimes
    .flatMap((times, index) => {
      const seconds = times[checkpoint];
      return seconds == null ? [] : [{ seconds, index }];
    })
    .sort((a, b) => a.seconds - b.seconds || a.index - b.index)
    .map(({ index }) => index);
}

export function checkpointChange(snapshot: RaceSnapshot, index: number): number {
  const checkpoint = snapshot.passedCheckpoints[index];
  if (checkpoint < 1) return 0;
  function rank(cp: number) {
    const time = snapshot.splitTimes[index]?.[cp];
    if (time == null) return null;
    return snapshot.splitTimes.reduce((ahead, times) => {
      const other = times[cp];
      return other != null && other < time ? ahead + 1 : ahead;
    }, 0);
  }
  const previous = rank(checkpoint - 1);
  const current = rank(checkpoint);
  return previous === null || current === null ? 0 : previous - current;
}

export function raceCallout(
  course: {
    readonly checkpoints: readonly Pick<Course["checkpoints"][number], "slotIndex">[];
    readonly modules: readonly Pick<Course["modules"][number], "slotIndex" | "moduleId">[];
  },
  request: RaceRequest,
  snapshot: RaceSnapshot,
): string | null {
  const last = request.selectionMode === "last";
  const checkpoint = last
    ? Math.min(...snapshot.passedCheckpoints)
    : Math.max(...snapshot.passedCheckpoints);
  if (checkpoint < 0) return null;
  const order = splitOrder(snapshot, checkpoint);
  const place = last ? -1 : 0;
  const index = order.at(place);
  if (index === undefined || (last && order.length !== request.roster.length)) return null;
  const time = snapshot.splitTimes[index][checkpoint];
  if (time == null || snapshot.elapsedSeconds - time > 2.2) return null;
  const slot = course.checkpoints[checkpoint + 1]?.slotIndex;
  const next = course.modules.find((module) => module.slotIndex === slot);
  if (next && introductions[next.moduleId]) return introductions[next.moduleId];

  const previous = splitOrder(snapshot, checkpoint - 1);
  if (previous.length < 2) return null;
  const other = order.at(last ? -2 : 1);
  const split = other === undefined ? null : snapshot.splitTimes[other][checkpoint];
  if (split != null && Math.abs(time - split) <= 0.15) {
    return `${Math.abs(time - split).toFixed(2)}s apart at CP ${checkpoint + 1}`;
  }
  if (
    previous.at(place) !== index &&
    previous.includes(index) &&
    snapshot.splitTimes[previous.at(place)!][checkpoint - 1] !==
      snapshot.splitTimes[index][checkpoint - 1]
  ) {
    return `${request.roster[index]} ${last ? "drops to last" : "takes the lead"} at CP ${checkpoint + 1}`;
  }
  return null;
}
