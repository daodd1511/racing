import { ROW_COUNTS } from "../race/config";
import { describe, expect, it, vi } from "vitest";

import * as occupancy from "./occupancy";
import { defaultParamValues } from "../modules/params";
import { ALL_MODULES } from "../modules/registry";
import { createSeededRandom, deriveRaceSeed } from "../race/random";
import { enumerateRoleSelections, randomizedArc } from "./arc";
import { assembleCourse, assembleCourseFromRoleSelection } from "./assembleCourse";
import { courseParamValues, COURSE_MODULES } from "./courseModules";
import { stepCourse } from "./stepCourse";

function expectDeepFrozen(value: unknown): void {
  if (value === null || typeof value !== "object") {
    return;
  }
  expect(Object.isFrozen(value)).toBe(true);
  Object.values(value).forEach(expectDeepFrozen);
}

describe("assembleCourse", () => {
  it("is deterministic and isolated from Start-substream draws", () => {
    const seed = 0x1234abcd;
    const expected = assembleCourse(seed);
    const startRandom = createSeededRandom(deriveRaceSeed(seed, "start"));
    for (let draw = 0; draw < 100; draw += 1) {
      startRandom();
    }

    expect(assembleCourse(seed)).toEqual(expected);
    expectDeepFrozen(expected);
  });

  it.each(enumerateRoleSelections().map((selection, index) => [index, selection] as const))(
    "assembles structurally valid Role selection %i",
    (_index, selection) => {
      const course = assembleCourseFromRoleSelection(17, selection);

      expect(course.board.rows).toBe(3);
      expect(course.modules).toHaveLength(21);
      expect(course.connectors).toHaveLength(22);
      expect(course.checkpoints).toHaveLength(23);
      expect(course.route[0]).toEqual(course.entry.position);
      expect(course.route.at(-1)).toEqual(course.exit.position);
      expect(
        course.modules.filter(({ role }) => role === "accel").map(({ moduleId }) => moduleId),
      ).toEqual(["chute"]);
      expect(course.checkpoints.map(({ routeDistance }) => routeDistance)).toEqual(
        course.checkpoints
          .map(({ routeDistance }) => routeDistance)
          .sort((left, right) => left - right),
      );
      for (const spec of [
        course.start,
        ...course.modules.map(({ spec }) => spec),
        ...course.connectors.map(({ spec }) => spec),
        course.finish,
      ]) {
        expect(spec.footprint.cells.length).toBeGreaterThan(0);
      }
    },
  );

  it.each(Array.from({ length: 50 }, (_, seed) => seed))(
    "leaves room for the broadcast camera before Finish on seed %i",
    (seed) => {
      const course = assembleCourse(seed);
      const { entry, exit } = course.connectors.at(-1)!.spec.footprint;
      expect(Math.abs(exit.position[0] - entry.position[0])).toBeGreaterThanOrEqual(2);
    },
  );

  it("opens Express Lanes only on the final row", () => {
    for (const options of [{}, { source: "authored" }] as const) {
      const bowls = assembleCourse(7, options).modules.filter(
        ({ moduleId }) => moduleId === "spillway-bowl",
      );
      const hasLane = bowls.map(({ spec }) =>
        spec.visuals.some(({ id }) => id.endsWith("express-lane-collar")),
      );
      expect(hasLane).toEqual([false, false, false, true, true]);
    }
  });

  it("does not mutate source Module Specs", () => {
    const before = ALL_MODULES.map((module) =>
      module.buildSpec(defaultParamValues(module.meta.params)),
    );
    assembleCourse(4);
    const after = ALL_MODULES.map((module) =>
      module.buildSpec(defaultParamValues(module.meta.params)),
    );

    expect(after).toEqual(before);
  });

  it("rejects non-finite Course step times", () => {
    const course = assembleCourse(5);
    expect(() => stepCourse(course, Number.NaN)).toThrow(/finite/);
  });
});

it("keeps tuned Course defaults and inventory in the catalog", () => {
  expect(COURSE_MODULES.map(({ id }) => id)).toEqual([
    "chute",
    "switchback-fork",
    "spillway-bowl",
    "whirligig",
    "wrecking-bells",
    "undertow",
    "gambit",
    "newton",
    "whirlpool",
    "final-crossing",
    "escapement",
    "avalanche",
    "trapdoor",
    "tornado",
    "earthquake",
    "ferryman",
    "black-ice",
  ]);
  const defaults = (id: string) =>
    courseParamValues(ALL_MODULES.find((module) => module.id === id)!);
  expect(defaults("chute").grade).toBe(0.12);
  expect(defaults("pin-field").courseGrade).toBe(0.12);
  expect(defaults("staircase")).toMatchObject({ stepCount: 6, tread: 0.48, riseHeight: 0.048 });
  expect(defaults("whoops")).toMatchObject({
    amplitude: -0.012,
    grade: 0.065,
    length: 3.3,
    wavelength: 1.65,
  });
  const ids = assembleCourse(7).modules.map(({ moduleId }) => moduleId);
  for (const id of ["chute", "gambit", "newton", "whirlpool", "final-crossing"])
    expect(ids.filter((item) => item === id)).toHaveLength(1);
  expect(ids.filter((id) => id === "whoops")).toHaveLength(0);
  for (const id of ["staircase", "pin-field"]) expect(ids).not.toContain(id);
  for (const { id } of COURSE_MODULES)
    if (id !== "spillway-bowl") expect(ids.filter((item) => item === id)).toHaveLength(1);
  expect(ids).not.toContain("catapult");
  expect(ids.filter((id) => id === "spillway-bowl")).toHaveLength(5);
});

it("reassembles every authored instance, Board, Cells and connectors from shared settings", async () => {
  const { loadSavedModuleSettings } = await import("../assets/settings");
  const settings = loadSavedModuleSettings();
  const baseline = assembleCourse(7, { settings });
  const edited = {
    ...settings,
    chute: { ...settings.chute, length: 1.45 },
    staircase: { ...settings.staircase, stepCount: 5 },
  };
  const course = assembleCourse(7, { settings: edited });
  expect(course.modules.map((module) => module.moduleId)).toEqual(
    baseline.modules.map((module) => module.moduleId),
  );
  expect(
    course.modules
      .filter((module) => module.moduleId === "chute")
      .every((module) => module.params.length === 1.45),
  ).toBe(true);
  expect(course.board).not.toBe(baseline.board);
  expect(course.board).toEqual(baseline.board);
  expect(course.route).not.toEqual(baseline.route);
  expect(course.connectors).not.toEqual(baseline.connectors);
  expect(course.modules[0].spec.footprint.cells).not.toEqual(
    baseline.modules[0].spec.footprint.cells,
  );
  expect(course.route[0]).toEqual(course.entry.position);
  expect(course.route.at(-1)).toEqual(course.exit.position);
  expect(assembleCourse(7, { settings })).toEqual(baseline);
  expect(() => assembleCourse(7, { source: "legacy", settings })).toThrow("require authored");
  expectDeepFrozen(course);
});

it("rejects overlapping nonadjacent Slots on a configured Board", async () => {
  const { loadSavedModuleSettings } = await import("../assets/settings");
  const original = occupancy.rasterizeFootprintCells;
  const rasterize = vi
    .spyOn(occupancy, "rasterizeFootprintCells")
    .mockImplementation((footprint, board) => [
      ...original(footprint, board),
      { column: 0, row: 0 },
    ]);
  try {
    expect(() => assembleCourse(7, { settings: loadSavedModuleSettings() })).toThrow(
      "overlap outside",
    );
  } finally {
    rasterize.mockRestore();
  }
});

it("keeps every moving obstacle aligned with its placed collider in both directions", () => {
  const course = assembleCourse(7);
  const initial = new Map(stepCourse(course, 0).map((t) => [t.id, t]));
  const later = new Map(stepCourse(course, 0.37).map((t) => [t.id, t]));
  for (const { moduleId, spec } of course.modules) {
    if (
      ![
        "undertow",
        "wrecking-bells",
        "whirligig",
        "whirlpool",
        "escapement",
        "earthquake",
        "trapdoor",
        "avalanche",
      ].includes(moduleId)
    )
      continue;
    const moving = spec.colliders.filter((c) => c.kinematic);
    expect(moving.length).toBeGreaterThan(0);
    for (const part of moving) {
      const pose = initial.get(part.id)!;
      expect(spec.visuals.some((v) => v.id === part.id)).toBe(true);
      part.position.forEach((value, i) => expect(pose.position![i]).toBeCloseTo(value, 8));
      part.rotation.forEach((value, i) => expect(pose.rotation![i]).toBeCloseTo(value, 8));
      expect(later.get(part.id)).toBeDefined();
      expect(later.get(part.id)).not.toEqual(pose);
    }
  }
});

it("packs the quick Course into one final row with a single Express Lane", () => {
  for (const source of ["legacy", "authored"] as const) {
    const quick = assembleCourse(42, { rows: 1, source });
    expect(quick.board.rows).toBe(1);
    expect(quick.modules).toHaveLength(6);
    expect(quick.modules.at(-1)?.moduleId).toBe("final-crossing");
    expect(
      quick.modules.flatMap((m) =>
        m.spec.visuals.filter((v) => v.id.endsWith("express-lane-collar")),
      ),
    ).toHaveLength(1);
    expect(quick.route.at(-1)).toEqual(quick.exit.position);
  }
});

it.each(ROW_COUNTS)("assembles %i rows with Express Lanes only in the final row", (rows) => {
  const arc = randomizedArc(42, rows);
  for (const source of ["authored", "legacy"] as const) {
    const course = assembleCourse(42, { source, rows });
    expect(course.board.rows).toBe(rows);
    expect(course.modules.at(-1)?.moduleId).toBe("final-crossing");
    expect(course.modules.filter((m) => m.moduleId === "final-crossing")).toHaveLength(1);
    expect(course.modules.filter((m) => m.moduleId === "spillway-bowl")).toHaveLength(2 * rows - 1);
    for (const m of course.modules.filter((m) => m.moduleId === "spillway-bowl")) {
      expect(m.spec.visuals.some((v) => v.id.endsWith("express-lane-collar"))).toBe(
        arc[m.slotIndex].row === rows - 1,
      );
    }
    expect(course.route.at(-1)).toEqual(course.exit.position);
  }
});
