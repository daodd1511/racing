/** @vitest-environment happy-dom */

import { act, cleanup, render, waitFor } from "@testing-library/react";
import { Quaternion, Vector3 } from "three";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { sampleMarble } from "./interpolation";
import type { RaceFrameRef, RaceSnapshot } from "./liveTypes";
import { CoursePhysics, type CoursePhysicsProps } from "./CoursePhysics";

const runtime = vi.hoisted(() => {
  const initialSnapshot = Object.freeze({
    elapsedSeconds: 0,
    marbleTransforms: Object.freeze([]),
    ranking: Object.freeze([0]),
    decisiveMarbleIndex: 0,
    passedCheckpoints: Object.freeze([0]),
    splitTimes: Object.freeze([Object.freeze([null])]),
  });
  const terminalSnapshot = Object.freeze({
    ...initialSnapshot,
    elapsedSeconds: 4,
    splitTimes: Object.freeze([Object.freeze([4])]),
  });
  const outcome = Object.freeze({
    kind: "completed" as const,
    seed: 7,
    selectedMarbleIndex: 0,
    finishOrder: Object.freeze([0]),
    finalRanking: Object.freeze([0]),
    elapsedSeconds: 4,
  });

  return {
    frame: undefined as undefined | ((state: unknown, deltaSeconds: number) => void),
    priority: undefined as number | undefined,
    initialSnapshot,
    terminalSnapshot,
    outcome,
  };
});

const backlogRuntime = vi.hoisted(() => ({
  advance: vi.fn(() => ({
    backlog: { pendingSeconds: 0 },
    stepTimes: [4],
  })),
}));

const rapierRuntime = vi.hoisted(() => ({ init: vi.fn(async () => undefined) }));

vi.mock("@dimforge/rapier3d-compat", () => ({ default: { init: rapierRuntime.init } }));

vi.mock("@react-three/fiber", () => ({
  useFrame(callback: (state: unknown, deltaSeconds: number) => void, priority?: number) {
    runtime.priority = priority;
    runtime.frame = callback;
  },
}));

vi.mock("./fixedStepBacklog", () => ({
  INITIAL_FIXED_STEP_BACKLOG: Object.freeze({ pendingSeconds: 0 }),
  advanceFixedStepBacklog: backlogRuntime.advance,
}));

vi.mock("./CourseRaceRuntime", () => ({
  CourseRaceRuntime: class {
    #completed = false;

    get currentSnapshot() {
      return runtime.initialSnapshot;
    }

    get outcome() {
      return this.#completed ? runtime.outcome : null;
    }

    step(time: number) {
      this.#completed = time === 4;
      return Object.freeze({
        snapshot: this.#completed
          ? runtime.terminalSnapshot
          : {
              ...runtime.initialSnapshot,
              elapsedSeconds: time,
              marbleTransforms: [
                {
                  marbleIndex: 0,
                  position: [time, 0, 0],
                  rotation: time === 1 ? [0, 0, 0, 1] : [0, 1, 0, 0],
                },
              ],
            },
        contactEvents: Object.freeze([]),
        recoveredMarbleIndices: Object.freeze([]),
        outcome: this.#completed ? runtime.outcome : null,
      });
    }

    dispose() {}
  },
}));

afterEach(() => {
  cleanup();
  runtime.frame = undefined;
});

describe("CoursePhysics", () => {
  it("emits the terminal snapshot before its completed outcome", async () => {
    const events: readonly string[] = [];
    const onSnapshot = vi.fn((snapshot: { readonly elapsedSeconds: number }) => {
      (events as string[]).push(`snapshot:${snapshot.elapsedSeconds}`);
    });
    const onOutcome = vi.fn(() => {
      (events as string[]).push("outcome");
    });

    render(
      <StrictMode>
        <CoursePhysics
          course={{} as never}
          onContact={vi.fn()}
          onOutcome={onOutcome}
          onSnapshot={onSnapshot}
          request={{ seed: 7, roster: ["Avery"], selectionMode: "first" }}
        />
      </StrictMode>,
    );

    await waitFor(() => expect(onSnapshot).toHaveBeenCalledWith(runtime.initialSnapshot));
    expect(rapierRuntime.init).toHaveBeenCalledOnce();
    if (runtime.frame === undefined) throw new Error("Expected a registered frame callback");

    act(() => {
      runtime.frame?.({}, 1 / 60);
    });

    expect(backlogRuntime.advance).toHaveBeenCalledWith(expect.anything(), 1 / 60, 3);
    expect(events).toEqual(["snapshot:0", "snapshot:4", "outcome"]);
  });
});

it("publishes physics before default-priority visual frame callbacks", () => {
  const props = {
    course: {} as CoursePhysicsProps["course"],
    request: { seed: 7, roster: ["A"], selectionMode: "last" as const },
    onSnapshot: vi.fn(),
    onOutcome: vi.fn(),
  };
  render(<CoursePhysics {...props} />);
  expect(runtime.priority).toBe(-2);
});

it("samples the last two ticks together for the camera and mesh between physics updates", async () => {
  const frameRef: RaceFrameRef = { current: null };
  const publish = (snapshot: RaceSnapshot) => {
    frameRef.current = snapshot;
  };
  render(
    <CoursePhysics
      course={{} as never}
      frameRef={frameRef}
      onSnapshot={publish}
      onOutcome={vi.fn()}
      request={{ seed: 7, roster: ["A"], selectionMode: "first" }}
    />,
  );
  await waitFor(() => expect(frameRef.current).toBe(runtime.initialSnapshot));
  backlogRuntime.advance
    .mockReturnValueOnce({ backlog: { pendingSeconds: 0 }, stepTimes: [1, 2] })
    .mockReturnValueOnce({ backlog: { pendingSeconds: 1 / 120 }, stepTimes: [] });
  runtime.frame!({}, 1 / 30);
  const current = frameRef.current!.marbleTransforms[0];
  const mesh = new Vector3();
  const camera = new Vector3();
  const rotation = new Quaternion();
  sampleMarble(frameRef, current, mesh, rotation);
  expect(mesh.x).toBe(1);
  runtime.frame!({}, 1 / 120);
  sampleMarble(frameRef, current, mesh, rotation);
  sampleMarble(frameRef, current, camera);
  expect(camera).toEqual(mesh);
  expect(mesh.x).toBeCloseTo(1.5);
  expect(rotation.y).toBeCloseTo(Math.SQRT1_2);
  expect(rotation.w).toBeCloseTo(Math.SQRT1_2);
  frameRef.interpolation!.recovered = [0];
  sampleMarble(frameRef, current, mesh, rotation);
  expect(mesh.x).toBe(2);
  expect(rotation.y).toBe(1);
  runtime.frame!({}, 1 / 60);
  expect(frameRef.interpolation?.alpha).toBe(1);
});
