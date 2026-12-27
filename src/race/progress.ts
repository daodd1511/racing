import type { Course } from "../course/types";
import type { Vector3 } from "./types";
import { DEFAULT_RACE_CONFIG, raceTimeoutSeconds } from "./config";
import type { RaceOutcome, RaceRequest } from "./liveTypes";

const EPSILON = 1e-9;

export interface RaceProgressState {
  readonly request: RaceRequest;
  readonly course: Course;
  readonly elapsedSeconds: number;
  readonly passedCheckpoints: readonly number[];
  readonly splitTimes: readonly (readonly (number | null)[])[];
  readonly routeDistances: readonly number[];
  readonly ranking: readonly number[];
  readonly decisiveMarbleIndex: number;
  readonly finishOrder: readonly number[];
  readonly outcome: RaceOutcome | null;
}

export interface MarbleRouteProjection {
  readonly routeDistance: number;
  readonly distanceSquared: number;
  readonly point: Vector3;
}

function assertMarbleIndex(state: RaceProgressState, marbleIndex: number): void {
  if (
    !Number.isSafeInteger(marbleIndex) ||
    marbleIndex < 0 ||
    marbleIndex >= state.request.roster.length
  ) {
    throw new RangeError(`Marble index ${marbleIndex} is outside the Roster`);
  }
}

function assertElapsed(state: RaceProgressState, elapsedSeconds: number): void {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < state.elapsedSeconds) {
    throw new RangeError("Race elapsed time must be finite and monotonic");
  }
}

interface RouteSegment {
  readonly start: Vector3;
  readonly delta: Vector3;
  readonly length: number;
  readonly from: number;
  readonly to: number;
}

const routeCache = new WeakMap<readonly Vector3[], readonly RouteSegment[]>();

function routeSegments(route: readonly Vector3[]): readonly RouteSegment[] {
  const cached = routeCache.get(route);
  if (cached) return cached;
  const segments: RouteSegment[] = [];
  let cumulative = 0;
  for (let index = 1; index < route.length; index += 1) {
    const start = route[index - 1];
    const end = route[index];
    const delta: Vector3 = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
    const length = Math.hypot(...delta);
    segments.push({ start, delta, length, from: cumulative, to: cumulative + length });
    cumulative += length;
  }
  routeCache.set(route, segments);
  return segments;
}

function routeLength(route: readonly Vector3[]): number {
  return routeSegments(route).at(-1)?.to ?? 0;
}

function projectionInterval(
  state: RaceProgressState,
  marbleIndex: number,
): readonly [number, number] {
  const passed = state.passedCheckpoints[marbleIndex];
  const minimum = passed < 0 ? 0 : state.course.checkpoints[passed].routeDistance;
  const maximum =
    passed + 1 < state.course.checkpoints.length
      ? state.course.checkpoints[passed + 1].routeDistance
      : routeLength(state.course.route);
  return [minimum, maximum];
}

function projectOntoRoute(
  route: readonly Vector3[],
  position: Vector3,
  interval: readonly [number, number],
): MarbleRouteProjection {
  let closestDistanceSquared = Infinity;
  let closestRouteDistance = interval[0];
  let closestPoint: Vector3 = route[0] ?? [0, 0, 0];
  const segments = routeSegments(route);
  let low = 0;
  let high = segments.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (segments[middle].to < interval[0] - EPSILON) low = middle + 1;
    else high = middle;
  }
  for (let index = low; index < segments.length; index += 1) {
    const { start, delta, length: segmentLength, from: segmentStart } = segments[index];
    if (segmentStart > interval[1] + EPSILON) break;
    // Duplicate route points contributed no candidate in the original projection.
    if (segmentLength === 0) continue;
    const minimumT = Math.max(0, (interval[0] - segmentStart) / segmentLength);
    const maximumT = Math.min(1, (interval[1] - segmentStart) / segmentLength);
    const rawT =
      ((position[0] - start[0]) * delta[0] +
        (position[1] - start[1]) * delta[1] +
        (position[2] - start[2]) * delta[2]) /
      (segmentLength * segmentLength);
    const t = Math.min(maximumT, Math.max(minimumT, rawT));
    const dx = position[0] - (start[0] + delta[0] * t);
    const dy = position[1] - (start[1] + delta[1] * t);
    const dz = position[2] - (start[2] + delta[2] * t);
    const distanceSquared = dx * dx + dy * dy + dz * dz;
    if (distanceSquared < closestDistanceSquared) {
      closestDistanceSquared = distanceSquared;
      closestRouteDistance = segmentStart + segmentLength * t;
      closestPoint = [start[0] + delta[0] * t, start[1] + delta[1] * t, start[2] + delta[2] * t];
    }
  }
  return Object.freeze({
    routeDistance: closestRouteDistance,
    distanceSquared: closestDistanceSquared,
    point: closestPoint,
  });
}

export function projectMarbleOntoCourse(
  state: RaceProgressState,
  marbleIndex: number,
  position: Vector3,
): MarbleRouteProjection {
  assertMarbleIndex(state, marbleIndex);
  return projectOntoRoute(state.course.route, position, projectionInterval(state, marbleIndex));
}

export function projectBeforeCheckpoint(
  course: Course,
  checkpoint: number,
  position: Vector3,
): MarbleRouteProjection {
  return projectOntoRoute(course.route, position, [
    course.checkpoints[checkpoint - 1]?.routeDistance ?? 0,
    course.checkpoints[checkpoint].routeDistance,
  ]);
}

function rankedIndices(
  routeDistances: readonly number[],
  finishOrder: readonly number[],
): readonly number[] {
  const finishRank = new Map(finishOrder.map((marbleIndex, index) => [marbleIndex, index]));
  return Object.freeze(
    routeDistances
      .map((_, marbleIndex) => marbleIndex)
      .sort((left, right) => {
        const leftFinish = finishRank.get(left);
        const rightFinish = finishRank.get(right);
        if (leftFinish !== undefined || rightFinish !== undefined) {
          if (leftFinish === undefined) return 1;
          if (rightFinish === undefined) return -1;
          return leftFinish - rightFinish;
        }
        return routeDistances[right] - routeDistances[left] || left - right;
      }),
  );
}

function decisiveIndex(
  selectionMode: RaceRequest["selectionMode"],
  ranking: readonly number[],
  finishOrder: readonly number[],
): number {
  if (selectionMode === "first") {
    return ranking[0];
  }
  const finished = new Set(finishOrder);
  return (
    [...ranking].reverse().find((marbleIndex) => !finished.has(marbleIndex)) ?? finishOrder.at(-1)!
  );
}

function progressData(
  state: RaceProgressState,
): Omit<RaceProgressState, "ranking" | "decisiveMarbleIndex"> {
  return {
    request: state.request,
    course: state.course,
    elapsedSeconds: state.elapsedSeconds,
    passedCheckpoints: state.passedCheckpoints,
    splitTimes: state.splitTimes,
    routeDistances: state.routeDistances,
    finishOrder: state.finishOrder,
    outcome: state.outcome,
  };
}

function immutableState(
  state: Omit<RaceProgressState, "ranking" | "decisiveMarbleIndex">,
): RaceProgressState {
  let ranking: readonly number[] | undefined;
  const readRanking = (): readonly number[] =>
    (ranking ??= rankedIndices(state.routeDistances, state.finishOrder));
  return Object.freeze({
    ...state,
    get ranking() {
      return readRanking();
    },
    get decisiveMarbleIndex() {
      return decisiveIndex(state.request.selectionMode, readRanking(), state.finishOrder);
    },
  });
}

export function createRaceProgress(request: RaceRequest, course: Course): RaceProgressState {
  if (
    !Number.isSafeInteger(request.seed) ||
    request.roster.length < 1 ||
    request.roster.length > DEFAULT_RACE_CONFIG.maximumRosterSize ||
    request.roster.some((name) => name.trim().length === 0) ||
    (request.selectionMode !== "first" && request.selectionMode !== "last")
  ) {
    throw new Error("Race request is invalid");
  }
  const roster = Object.freeze([...request.roster]);
  const immutableRequest = Object.freeze({ ...request, roster });
  return immutableState({
    request: immutableRequest,
    course,
    elapsedSeconds: 0,
    passedCheckpoints: Object.freeze(roster.map(() => -1)),
    splitTimes: Object.freeze(roster.map(() => Object.freeze(course.checkpoints.map(() => null)))),
    routeDistances: Object.freeze(roster.map(() => 0)),
    finishOrder: Object.freeze([]),
    outcome: null,
  });
}

export function recordMarbleProgress(
  state: RaceProgressState,
  marbleIndex: number,
  position: Vector3,
  elapsedSeconds: number,
): RaceProgressState {
  return recordProjectedMarbleProgress(
    state,
    marbleIndex,
    projectMarbleOntoCourse(state, marbleIndex, position),
    elapsedSeconds,
  );
}

export function recordProjectedMarbleProgress(
  state: RaceProgressState,
  marbleIndex: number,
  projection: MarbleRouteProjection,
  elapsedSeconds: number,
): RaceProgressState {
  assertMarbleIndex(state, marbleIndex);
  assertElapsed(state, elapsedSeconds);
  if (state.outcome || state.finishOrder.includes(marbleIndex)) {
    return state;
  }
  const routeDistances = [...state.routeDistances];
  routeDistances[marbleIndex] = Math.max(routeDistances[marbleIndex], projection.routeDistance);
  return immutableState({
    ...progressData(state),
    elapsedSeconds,
    routeDistances: Object.freeze(routeDistances),
  });
}

export function recordCheckpoint(
  state: RaceProgressState,
  marbleIndex: number,
  checkpointIndex: number,
  elapsedSeconds: number,
): RaceProgressState {
  assertMarbleIndex(state, marbleIndex);
  assertElapsed(state, elapsedSeconds);
  if (state.outcome || checkpointIndex !== state.passedCheckpoints[marbleIndex] + 1) {
    return state;
  }
  if (checkpointIndex < 0 || checkpointIndex >= state.course.checkpoints.length) {
    throw new RangeError(`Checkpoint index ${checkpointIndex} is outside the Course`);
  }
  const passedCheckpoints = [...state.passedCheckpoints];
  passedCheckpoints[marbleIndex] = checkpointIndex;
  const splitTimes = state.splitTimes.map((times, index) => {
    if (index !== marbleIndex) return times;
    const next = [...times];
    next[checkpointIndex] = elapsedSeconds;
    return Object.freeze(next);
  });
  const routeDistances = [...state.routeDistances];
  routeDistances[marbleIndex] = Math.max(
    routeDistances[marbleIndex],
    state.course.checkpoints[checkpointIndex].routeDistance,
  );
  return immutableState({
    ...progressData(state),
    elapsedSeconds,
    passedCheckpoints: Object.freeze(passedCheckpoints),
    splitTimes: Object.freeze(splitTimes),
    routeDistances: Object.freeze(routeDistances),
  });
}

export function recordFinish(
  state: RaceProgressState,
  marbleIndex: number,
  elapsedSeconds: number,
): RaceProgressState {
  assertMarbleIndex(state, marbleIndex);
  assertElapsed(state, elapsedSeconds);
  if (state.outcome || state.finishOrder.includes(marbleIndex)) {
    return state;
  }
  const finishOrder = Object.freeze([...state.finishOrder, marbleIndex]);
  const routeDistances = [...state.routeDistances];
  routeDistances[marbleIndex] = routeLength(state.course.route);
  const ranking = rankedIndices(routeDistances, finishOrder);
  const completed =
    state.request.selectionMode === "first" || finishOrder.length === state.request.roster.length;
  const outcome: RaceOutcome | null = completed
    ? Object.freeze({
        kind: "completed",
        seed: state.request.seed,
        selectedMarbleIndex:
          state.request.selectionMode === "first" ? finishOrder[0] : finishOrder.at(-1)!,
        finishOrder,
        finalRanking:
          state.request.selectionMode === "first" ? ranking : Object.freeze([...finishOrder]),
        elapsedSeconds,
      })
    : null;
  return immutableState({
    ...progressData(state),
    elapsedSeconds,
    routeDistances: Object.freeze(routeDistances),
    finishOrder,
    outcome,
  });
}

export function advanceWatchdog(
  state: RaceProgressState,
  elapsedSeconds: number,
): RaceProgressState {
  assertElapsed(state, elapsedSeconds);
  if (state.outcome) {
    return state;
  }
  if (elapsedSeconds < raceTimeoutSeconds(state.course.board.rows)) {
    return immutableState({ ...progressData(state), elapsedSeconds });
  }
  const finished = new Set(state.finishOrder);
  const unfinishedMarbleIndices = Object.freeze(
    state.request.roster.map((_, index) => index).filter((index) => !finished.has(index)),
  );
  return immutableState({
    ...progressData(state),
    elapsedSeconds,
    outcome: Object.freeze({
      kind: "watchdog",
      seed: state.request.seed,
      unfinishedMarbleIndices,
      elapsedSeconds,
    }),
  });
}
