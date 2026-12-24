/** @vitest-environment happy-dom */

import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RaceSnapshot } from "../../race/liveTypes";
import { assembleCourse } from "../assembleCourse";
import { layoutLabels } from "./MarbleLabels";
import { rimOpacity } from "./BowlRim";
import { CourseScene } from "./CourseScene";

const renderCounts = vi.hoisted(() => ({
  board: 0,
  festival: 0,
  movingSpecs: 0,
  staticSpecs: 0,
  readTransforms: undefined as undefined | (() => readonly unknown[]),
}));

vi.mock("@react-three/fiber", () => ({
  useFrame() {},
}));

vi.mock("@react-three/drei", () => ({
  Html({ children }: { readonly children: ReactNode }) {
    return children;
  },
}));

vi.mock("../../modules/render/ModuleColliders", () => ({
  SpecVisuals({
    transforms,
    readTransforms,
  }: {
    readonly transforms?: readonly unknown[];
    readonly readTransforms?: () => readonly unknown[];
  }) {
    renderCounts.readTransforms = readTransforms;
    if (transforms !== undefined) {
      renderCounts.movingSpecs += 1;
    }
    return null;
  },
}));

vi.mock("../../modules/render/StaticSpecVisuals", () => ({
  StaticSpecVisuals() {
    renderCounts.staticSpecs += 1;
    return null;
  },
}));

vi.mock("./Festival", () => ({
  Festival() {
    renderCounts.festival += 1;
    return null;
  },
}));

vi.mock("./Board", () => ({
  Board() {
    renderCounts.board += 1;
    return null;
  },
}));

function snapshot(elapsedSeconds: number): RaceSnapshot {
  return {
    elapsedSeconds,
    marbleTransforms: [],
    ranking: [],
    decisiveMarbleIndex: 0,
    passedCheckpoints: [],
    splitTimes: [],
  };
}

beforeEach(() => {
  renderCounts.board = 0;
  renderCounts.festival = 0;
  renderCounts.movingSpecs = 0;
  renderCounts.staticSpecs = 0;
});

afterEach(cleanup);

describe("CourseScene", () => {
  it("does not reconcile static Course geometry when a live snapshot advances", () => {
    const course = assembleCourse(17);
    const view = render(<CourseScene course={course} snapshot={snapshot(1)} />);
    const initialStaticRenders = renderCounts.staticSpecs;
    const initialMovingRenders = renderCounts.movingSpecs;

    expect(initialStaticRenders).toBeGreaterThan(0);
    expect(renderCounts.board).toBe(1);
    expect(renderCounts.festival).toBe(1);
    expect(initialMovingRenders).toBeGreaterThan(0);

    view.rerender(<CourseScene course={course} snapshot={snapshot(2)} />);

    expect(renderCounts.staticSpecs).toBe(initialStaticRenders);
    expect(renderCounts.board).toBe(1);
    expect(renderCounts.festival).toBe(1);
    expect(renderCounts.movingSpecs).toBe(initialMovingRenders * 2);
  });
});

it("reads gate motion from the current frame without another scene render", () => {
  const frameRef = { current: snapshot(0) };
  render(<CourseScene course={assembleCourse(17)} frameRef={frameRef} />);
  const initial = renderCounts.readTransforms!();
  const count = renderCounts.movingSpecs;
  frameRef.current = snapshot(3);
  expect(renderCounts.readTransforms!()).not.toEqual(initial);
  expect(renderCounts.movingSpecs).toBe(count);
});

describe("marble labels", () => {
  function label(index: number, x: number, y = 80) {
    return { index, x, y, width: 80, height: 24, marbleY: y + 46, visible: false };
  }

  it("reserves space for the decisive name during a crowded handoff", () => {
    const labels = Array.from({ length: 15 }, (_, i) => label(i, 100 + i));
    layoutLabels(labels, 6);
    expect(labels.filter((item) => item.visible).map((item) => item.index)).toEqual([6]);
    layoutLabels(labels, 12);
    expect(labels.filter((item) => item.visible).map((item) => item.index)).toEqual([12]);
  });

  it("keeps a long name clear until the pack separates", () => {
    const first = label(0, 100);
    const other = { ...label(1, 200), width: 140 };
    const labels = [first, other];
    layoutLabels(labels, 0);
    expect(other.visible).toBe(false);
    other.x = 220;
    layoutLabels(labels, 0);
    expect(other.visible).toBe(false);
    other.x = 230;
    layoutLabels(labels, 0);
    expect(other.visible).toBe(true);
    other.x = 220;
    layoutLabels(labels, 0);
    expect(other.visible).toBe(true);
  });

  it("keeps another name off the tracked marble", () => {
    const first = label(0, 100);
    const other = label(1, 100, first.marbleY);
    layoutLabels([other, first], 0);
    expect(first.visible).toBe(true);
    expect(other.visible).toBe(false);
  });
});

it("clears the rim for the exiting marble and keeps it clear until the camera passes", () => {
  expect(rimOpacity(2.1, 0.9)).toBe(1);
  expect(rimOpacity(2.1, 0.56)).toBeCloseTo(0.5);
  expect(rimOpacity(2.1, 0.2)).toBe(0);
  expect(rimOpacity(0.7, 1.2)).toBe(0);
  expect(rimOpacity(1.725, 2)).toBeCloseTo(0.5);
  expect(rimOpacity(2, 3)).toBe(1);
});
