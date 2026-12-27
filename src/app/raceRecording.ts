import { KINEMATIC_FIXED_STEP_SECONDS } from "../modules/kinematics";
import type { RaceFrameRef, RaceSnapshot } from "../race/liveTypes";

const CLIP_SECONDS = 3;
const CAPACITY = Math.ceil(CLIP_SECONDS / KINEMATIC_FIXED_STEP_SECONDS) + 1;

export function createRecorder() {
  const frames: RaceSnapshot[] = [];
  let write = 0;
  return {
    record(snapshot: RaceSnapshot) {
      const last = (write + CAPACITY - 1) % CAPACITY;
      if (frames[last]?.elapsedSeconds === snapshot.elapsedSeconds) {
        frames[last] = snapshot;
        return;
      }
      frames[write] = snapshot;
      write = (write + 1) % CAPACITY;
    },
    finish(selected: number) {
      const sorted = frames.slice(write).concat(frames.slice(0, write));
      const end = sorted.at(-1)?.elapsedSeconds ?? 0;
      return sorted
        .filter((frame) => frame.elapsedSeconds >= end - CLIP_SECONDS)
        .map((frame) => ({ ...frame, decisiveMarbleIndex: selected }));
    },
  };
}

export function createPlayback(frames: readonly RaceSnapshot[]) {
  if (frames.length < 2) throw new RangeError("Replay requires two frames");
  const frame: RaceFrameRef = { current: frames[0] };
  let index = 1;
  const start = frames[0].elapsedSeconds;
  const duration = frames[frames.length - 1].elapsedSeconds - start;
  return {
    frame,
    duration,
    seek(seconds: number) {
      const time = start + Math.max(0, Math.min(seconds, duration));
      while (index > 1 && frames[index - 1].elapsedSeconds > time) index--;
      while (index < frames.length - 1 && frames[index].elapsedSeconds < time) index++;
      const previous = frames[index - 1];
      const current = frames[index];
      frame.current = current;
      const interval = current.elapsedSeconds - previous.elapsedSeconds;
      frame.interpolation = {
        previous,
        alpha: interval > 0 ? (time - previous.elapsedSeconds) / interval : 1,
        recovered: [],
      };
    },
  };
}

export function raceHighlight(
  snapshot: RaceSnapshot,
  roster: readonly string[],
): string | undefined {
  let best = 0;
  let line: string | undefined;
  const times = snapshot.splitTimes;
  const previous = new Map<number, number>();
  for (let cp = 0; cp < (times[0]?.length ?? 0); cp++) {
    const arrivals = times
      .flatMap((splits, id) => {
        const time = splits[cp];
        return time == null ? [] : [{ id, time }];
      })
      .sort((a, b) => a.time - b.time);
    let rank = 1;
    for (const [i, { id, time }] of arrivals.entries()) {
      if (i > 0 && time !== arrivals[i - 1].time) rank = i + 1;
      const gain = (previous.get(id) ?? rank) - rank;
      if (gain > best) {
        best = gain;
        line = `${roster[id]} gained ${gain} ${gain === 1 ? "place" : "places"} between checkpoints ${cp} and ${cp + 1}.`;
      }
      previous.set(id, rank);
    }
    if (arrivals.length < roster.length) break;
  }
  if (line) return line;
  const first = snapshot.finishOrder?.[0];
  const finish = first === undefined ? null : times[first]?.at(-1);
  return first !== undefined && finish != null
    ? `${roster[first]} crossed first in ${finish.toFixed(2)} seconds.`
    : undefined;
}
