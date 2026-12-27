import RAPIER from "@dimforge/rapier3d-compat";
import * as physics from "../validator/buildCourseWorld";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { assembleCourse } from "../course/assembleCourse";
import type { Course } from "../course/types";
import type { Spec } from "../modules/types";
import { CourseRaceRuntime, type CourseRaceStep } from "./CourseRaceRuntime";

function courseWithoutTrack(course: Course): Course {
  const withoutColliders = (spec: Spec): Spec => ({ ...spec, colliders: [] });
  return {
    ...course,
    start: {
      ...course.start,
      colliders: course.start.colliders.filter(({ kinematic }) => kinematic === true),
    },
    finish: {
      ...course.finish,
      colliders: course.finish.colliders.filter(({ sensor }) => sensor === true),
    },
    modules: course.modules.map((module) => ({
      ...module,
      spec: withoutColliders(module.spec),
    })),
    connectors: course.connectors.map((connector) => ({
      ...connector,
      spec: withoutColliders(connector.spec),
    })),
  };
}

beforeAll(async () => {
  await RAPIER.init();
});

describe("CourseRaceRuntime", () => {
  it("advances a materialized Course and emits immutable live snapshots", () => {
    const runtime = new CourseRaceRuntime(assembleCourse(7), {
      seed: 7,
      roster: ["Avery", "Blake", "Casey"],
      selectionMode: "last",
    });

    const initial = runtime.currentSnapshot;
    const step = runtime.step(1 / 60);

    expect(initial.marbleTransforms).toHaveLength(3);
    expect(initial.pendulums).toHaveLength(9);
    expect(Object.isFrozen(initial.pendulums)).toBe(true);
    expect(step.snapshot.elapsedSeconds).toBeCloseTo(1 / 60, 10);
    expect(step.snapshot.marbleTransforms).toHaveLength(3);
    expect(Object.isFrozen(step.snapshot)).toBe(true);
    expect(Object.isFrozen(step.snapshot.marbleTransforms)).toBe(true);
    expect(step.outcome).toBeNull();

    runtime.dispose();
  });

  it("respawns an off-track marble at its last safe transform with its fall stopped", () => {
    const runtime = new CourseRaceRuntime(courseWithoutTrack(assembleCourse(11)), {
      seed: 11,
      roster: ["Avery"],
      selectionMode: "last",
    });
    let recoveredStep: CourseRaceStep | undefined;

    for (let stepIndex = 1; stepIndex <= 120; stepIndex += 1) {
      const step = runtime.step(stepIndex / 60);
      if (step.recoveredMarbleIndices.includes(0)) {
        recoveredStep = step;
        break;
      }
    }

    if (recoveredStep === undefined) throw new Error("Expected the marble to be recovered");
    expect(recoveredStep.recoveredMarbleIndices).toEqual([0]);
    const recoveredPosition = recoveredStep.snapshot.marbleTransforms[0].position;
    const next = runtime.step(recoveredStep.snapshot.elapsedSeconds + 1 / 60);
    expect(next.snapshot.marbleTransforms[0].position[1]).toBeGreaterThan(
      recoveredPosition[1] - 0.01,
    );

    runtime.dispose();
  });
});

it("retains unread step snapshots after later steps and world disposal", () => {
  const runtime = new CourseRaceRuntime(assembleCourse(7), {
    seed: 7,
    roster: ["A", "B"],
    selectionMode: "last",
  });
  const retained = runtime.step(1 / 60);
  const expected = runtime.currentSnapshot;
  runtime.step(2 / 60);
  runtime.dispose();
  expect(retained.snapshot).toEqual(expected);
  expect(retained.snapshot).toBe(retained.snapshot);
});

it("uses only the active Module recovery area and resumes recovery after leaving it", () => {
  const base = courseWithoutTrack(assembleCourse(11));
  const request = { seed: 11, roster: ["A"], selectionMode: "last" as const };
  const probe = new CourseRaceRuntime(base, request);
  const initial = probe.currentSnapshot.marbleTransforms[0].position;
  probe.dispose();
  const withArea = (slotIndex: number, halfHeight: number): Course => ({
    ...base,
    modules: [
      {
        ...base.modules[0],
        slotIndex,
        spec: {
          ...base.modules[0].spec,
          recoveryBoxes: [
            {
              position: initial,
              rotation: [0, 0, 0, 1],
              halfExtents: [2, halfHeight, 2],
            },
          ],
        },
      },
    ],
  });
  const active = new CourseRaceRuntime(withArea(base.checkpoints[0].slotIndex, 2), request);
  const unrelated = new CourseRaceRuntime(withArea(base.checkpoints[3].slotIndex, 2), request);
  const limited = new CourseRaceRuntime(withArea(base.checkpoints[0].slotIndex, 0.5), request);
  let activeRecoveries = 0;
  let unrelatedRecoveries = 0;
  let limitedRecovery: CourseRaceStep | undefined;
  try {
    for (let index = 1; index <= 30; index++) {
      activeRecoveries += active.step(index / 60).recoveredMarbleIndices.length;
      unrelatedRecoveries += unrelated.step(index / 60).recoveredMarbleIndices.length;
      const step = limited.step(index / 60);
      if (step.recoveredMarbleIndices.length && !limitedRecovery) limitedRecovery = step;
    }
    expect(activeRecoveries).toBe(0);
    expect(active.currentSnapshot.marbleTransforms[0].position[1]).toBeLessThan(initial[1] - 0.5);
    expect(unrelatedRecoveries).toBeGreaterThan(0);
    expect(limitedRecovery).toBeDefined();
    expect(limitedRecovery!.snapshot.marbleTransforms[0].position[1]).toBeGreaterThan(
      initial[1] - 0.1,
    );
  } finally {
    active.dispose();
    unrelated.dispose();
    limited.dispose();
  }
});

it("allows a marble to hop along the inside of a rail", () => {
  const base = courseWithoutTrack(assembleCourse(0));
  const request = { seed: 0, roster: ["A"], selectionMode: "last" as const };
  const probe = new CourseRaceRuntime(base, request);
  const [x, y, z] = probe.currentSnapshot.marbleTransforms[0].position;
  probe.dispose();
  const course: Course = {
    ...base,
    route: [
      [x - 0.1, y - 0.2, z - 0.22],
      [x + 0.1, y - 0.2, z - 0.22],
    ],
  };
  const runtime = new CourseRaceRuntime(course, request);
  try {
    expect(runtime.step(1 / 60).recoveredMarbleIndices).toEqual([]);
  } finally {
    runtime.dispose();
  }
});

it.each([
  { section: "start ramp", seed: 9, marble: 10, checkpoint: 0, rollback: 0.5, seconds: 15 },
  { section: "Spillway bowl chute", seed: 7, marble: 4, checkpoint: 17, rollback: 1, seconds: 120 },
])(
  "lets a rebound roll back up the $section without a reset or second split",
  ({ seed, marble, checkpoint, rollback, seconds }) => {
    const course = assembleCourse(seed);
    const build = vi.spyOn(physics, "buildCourseWorld");
    const runtime = new CourseRaceRuntime(course, {
      seed,
      roster: Array.from({ length: 15 }, (_, i) => String(i)),
      selectionMode: "last",
    });
    const body = build.mock.results[0].value.marbleBodies.get(marble)!;
    build.mockRestore();
    const exit = course.checkpoints[checkpoint].anchor;
    let split: number | null = null;
    let furthestBack = 0;
    try {
      for (let tick = 1; tick <= seconds * 60; tick++) {
        const step = runtime.step(tick / 60);
        if (step.recoveredMarbleIndices.includes(marble)) {
          throw new Error(`Unexpected recovery at ${tick / 60}s`);
        }
        const snapshot = step.snapshot;
        const passed = snapshot.passedCheckpoints[marble];
        if (passed < checkpoint) continue;
        if (split === null && checkpoint > 0) {
          // Reproduce a strong rebound independently of the blade phase at arrival.
          const [x, y, z] = exit.tangent;
          body.setLinvel({ x: -2.25 * x, y: -2.25 * y, z: -2.25 * z }, true);
          body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
        split ??= snapshot.splitTimes[marble][checkpoint];
        if (passed > checkpoint) break;
        const position = snapshot.marbleTransforms[marble].position;
        const distance = exit.tangent.reduce(
          (sum, component, axis) => sum + component * (exit.position[axis] - position[axis]),
          0,
        );
        furthestBack = Math.max(furthestBack, distance);
      }
      const final = runtime.currentSnapshot;
      expect(furthestBack).toBeGreaterThan(rollback);
      expect(final.passedCheckpoints[marble]).toBeGreaterThan(checkpoint);
      expect(split).not.toBeNull();
      expect(final.splitTimes[marble][checkpoint]).toBe(split);
    } finally {
      runtime.dispose();
    }
  },
  120_000,
);
