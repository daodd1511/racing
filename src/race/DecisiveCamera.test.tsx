/** @vitest-environment happy-dom */

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

import { assembleCourse } from "../course/assembleCourse";
import type { BoardSpec, Course } from "../course/types";
import type { RaceFrameRef, RaceSnapshot } from "./liveTypes";
import type { Vector3 } from "./types";

const cameraRuntime = vi.hoisted(() => ({
  camera: null as THREE.PerspectiveCamera | null,
  frame: null as ((state: unknown, deltaSeconds: number) => void) | null,
}));

vi.mock("@react-three/fiber", () => ({
  useFrame(callback: (state: unknown, deltaSeconds: number) => void) {
    cameraRuntime.frame = callback;
  },
  useThree() {
    return { camera: cameraRuntime.camera };
  },
}));

import { DecisiveCamera } from "./DecisiveCamera";

const BOARD: BoardSpec = Object.freeze({
  columns: 3,
  rows: 3,
  cellPitch: 0.1,
  bayWidth: 1,
  bayHeight: 1,
  edgeMargin: 0.2,
  bounds: Object.freeze({ min: [-2, -2, -0.5] as const, max: [2, 2, 0.5] as const }),
});

function course(route: readonly Vector3[]): Course {
  const start = route[0];
  const next = route[1];
  const length = Math.hypot(next[0] - start[0], next[1] - start[1], next[2] - start[2]);
  return {
    seed: 1,
    board: BOARD,
    modules: [],
    connectors: [],
    route,
    checkpoints: [],
    start: {} as Course["start"],
    finish: {} as Course["finish"],
    entry: {
      position: start,
      tangent: [
        (next[0] - start[0]) / length,
        (next[1] - start[1]) / length,
        (next[2] - start[2]) / length,
      ],
      up: [0, 1, 0],
    },
    exit: {} as Course["exit"],
  };
}

const EASTBOUND_COURSE = course([
  [-2, 0, 0],
  [2, 0, 0],
]);

function snapshotAt(x: number, y: number, z = 0): RaceSnapshot {
  return {
    elapsedSeconds: 1,
    marbleTransforms: [{ marbleIndex: 0, position: [x, y, z], rotation: [0, 0, 0, 1] }],
    ranking: [0],
    decisiveMarbleIndex: 0,
    passedCheckpoints: [0],
    splitTimes: [[]],
  };
}

function handoffSnapshot(elapsedSeconds: number, decisiveMarbleIndex: number): RaceSnapshot {
  return {
    elapsedSeconds,
    marbleTransforms: [
      { marbleIndex: 0, position: [0, 0, 0], rotation: [0, 0, 0, 1] },
      { marbleIndex: 1, position: [1.5, 0, 0], rotation: [0, 0, 0, 1] },
    ],
    ranking: decisiveMarbleIndex === 0 ? [0, 1] : [1, 0],
    decisiveMarbleIndex,
    passedCheckpoints: [0, 0],
    splitTimes: [[], []],
  };
}

function advanceCamera(deltaSeconds: number): void {
  if (cameraRuntime.frame === null) {
    throw new Error("Expected DecisiveCamera to register a frame callback");
  }
  cameraRuntime.frame({}, deltaSeconds);
}

function settleCamera(): void {
  for (let frame = 0; frame < 240; frame += 1) {
    advanceCamera(1 / 60);
  }
}

afterEach(() => {
  cleanup();
  cameraRuntime.camera = null;
  cameraRuntime.frame = null;
  vi.clearAllMocks();
});

describe("DecisiveCamera", () => {
  it("frames the staged Start grid while the countdown has no snapshot", () => {
    const camera = new THREE.PerspectiveCamera();
    const viewDirection = new THREE.Vector3();
    cameraRuntime.camera = camera;
    render(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={null} startingGridSize={7} />);
    advanceCamera(1 / 60);

    expect(camera.fov).toBe(45);
    expect(camera.position.x).toBeLessThan(-2.4);
    expect(camera.position.y).toBeGreaterThan(0.6);
    expect(camera.position.z).toBeCloseTo(0.5, 5);
    camera.getWorldDirection(viewDirection);
    expect(viewDirection.x).toBeGreaterThan(0.75);
    expect(viewDirection.y).toBeLessThan(-0.35);
  });

  it("chases behind and above the decisive marble while looking forward and down", () => {
    const camera = new THREE.PerspectiveCamera();
    const viewDirection = new THREE.Vector3();
    cameraRuntime.camera = camera;
    render(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshotAt(0, 0)} />);
    settleCamera();

    expect(camera.fov).toBe(45);
    expect(camera.position.x).toBeCloseTo(-1.2, 3);
    expect(camera.position.y).toBeCloseTo(0.6, 3);
    expect(camera.position.z).toBeCloseTo(0.45, 3);
    expect(camera.up.toArray()).toEqual([0, 1, 0]);
    camera.getWorldDirection(viewDirection);
    expect(viewDirection.x).toBeGreaterThan(0.8);
    expect(viewDirection.y).toBeGreaterThan(-0.4);
    expect(viewDirection.y).toBeLessThan(-0.35);
    expect(viewDirection.z).toBeLessThan(-0.25);
  });

  it("limits rotation through a tight turn after a slow frame", () => {
    const camera = new THREE.PerspectiveCamera();
    cameraRuntime.camera = camera;
    const bend = course([
      [-2, 0, 0],
      [0, 0, 0],
      [0, 0, 2],
    ]);
    const frameRef = { current: snapshotAt(-1, 0) };
    render(<DecisiveCamera course={bend} mode="close-up" frameRef={frameRef} />);
    settleCamera();
    const start = camera.quaternion.clone();
    frameRef.current = snapshotAt(0, 0, 1);
    for (let i = 0; i < 40; i++) {
      const previous = camera.quaternion.clone();
      advanceCamera(0.05);
      expect(previous.angleTo(camera.quaternion)).toBeLessThanOrEqual(
        THREE.MathUtils.degToRad(5) + 1e-6,
      );
    }
    expect(start.angleTo(camera.quaternion)).toBeGreaterThan(1);
  });

  it("moves behind the Course after its direction turns", () => {
    const southboundCourse = course([
      [0, 2, 0],
      [0, -2, 0],
    ]);
    const camera = new THREE.PerspectiveCamera();
    const viewDirection = new THREE.Vector3();
    cameraRuntime.camera = camera;
    render(<DecisiveCamera course={southboundCourse} snapshot={snapshotAt(0, 0)} />);
    settleCamera();

    expect(camera.position.x).toBeCloseTo(0, 5);
    expect(camera.position.y).toBeCloseTo(1.8, 3);
    camera.getWorldDirection(viewDirection);
    expect(viewDirection.x).toBeCloseTo(0, 5);
    expect(viewDirection.y).toBeLessThan(-0.95);
  });

  it("keeps its heading stable through tiny marble movement", () => {
    const camera = new THREE.PerspectiveCamera();
    const initialDirection = new THREE.Vector3();
    const jitteredDirection = new THREE.Vector3();
    cameraRuntime.camera = camera;
    const view = render(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshotAt(0, 0)} />);
    advanceCamera(1 / 60);
    camera.getWorldDirection(initialDirection);

    for (const [x, y] of [
      [0.001, -0.001],
      [-0.001, 0.001],
      [0.002, -0.002],
    ] as const) {
      view.rerender(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshotAt(x, y)} />);
      advanceCamera(1 / 60);
    }

    camera.getWorldDirection(jitteredDirection);
    expect(jitteredDirection.angleTo(initialDirection)).toBeCloseTo(0, 8);
  });

  it("catches up promptly when the tracked marble advances", () => {
    const camera = new THREE.PerspectiveCamera();
    cameraRuntime.camera = camera;
    const view = render(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshotAt(0, 0)} />);
    settleCamera();

    view.rerender(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshotAt(1, 0)} />);
    for (let frame = 0; frame < 12; frame += 1) {
      advanceCamera(1 / 60);
    }

    expect(camera.position.x).toBeGreaterThan(-0.65);
  });

  it.each(["broadcast", "close-up"] as const)("eases through a distant %s handoff", (mode) => {
    const camera = new THREE.PerspectiveCamera();
    cameraRuntime.camera = camera;
    const view = render(
      <DecisiveCamera course={EASTBOUND_COURSE} mode={mode} snapshot={handoffSnapshot(1, 0)} />,
    );
    settleCamera();

    const startX = camera.position.x;
    const frameDisplacements: number[] = [];
    let previousX = camera.position.x;
    for (let frame = 1; frame <= 100; frame += 1) {
      view.rerender(
        <DecisiveCamera
          course={EASTBOUND_COURSE}
          mode={mode}
          snapshot={handoffSnapshot(1 + frame / 60, 1)}
        />,
      );
      advanceCamera(1 / 60);
      frameDisplacements.push(camera.position.x - previousX);
      previousX = camera.position.x;
    }

    const displacementChanges = frameDisplacements
      .slice(1)
      .map((displacement, index) => Math.abs(displacement - frameDisplacements[index]));
    expect(Math.max(...displacementChanges)).toBeLessThan(0.01);
    expect(camera.position.x - startX).toBeGreaterThan(1.4);
  });
});

it("follows a frame ref in Close up without rerendering and resets on null", () => {
  const camera = new THREE.PerspectiveCamera();
  cameraRuntime.camera = camera;
  const frameRef: RaceFrameRef = { current: snapshotAt(0, 0) };
  render(<DecisiveCamera course={EASTBOUND_COURSE} frameRef={frameRef} mode="close-up" />);
  settleCamera();
  const initialX = camera.position.x;
  frameRef.current = { ...snapshotAt(1, 0), elapsedSeconds: 2 };
  settleCamera();
  expect(camera.position.x - initialX).toBeCloseTo(1, 3);
  expect(camera.fov).toBe(58);
  frameRef.current = null;
  advanceCamera(1 / 60);
  expect(camera.position.x).toBeLessThan(-2);
});

it.each(["close-up", "broadcast"] as const)(
  "keeps the %s view stable through a Spillway orbit and handoff",
  (mode) => {
    const course = assembleCourse(133327318);
    const bowl = course.modules.find(({ moduleId }) => moduleId === "spillway-bowl")!;
    const checkpoint =
      course.checkpoints.findIndex(({ slotIndex }) => slotIndex === bowl.slotIndex) - 1;
    const { bounds } = bowl.spec.footprint;
    const center = new THREE.Vector3(...bounds.min).lerp(new THREE.Vector3(...bounds.max), 0.5);
    const camera = new THREE.PerspectiveCamera(45, 16 / 9);
    cameraRuntime.camera = camera;
    const frameRef: RaceFrameRef = { current: null };
    render(<DecisiveCamera course={course} mode={mode} frameRef={frameRef} />);
    const start = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    for (let tick = 0; tick <= 120; tick++) {
      const snapshot = handoffSnapshot(tick / 60, tick < 30 ? 0 : 1);
      const angle = (tick * Math.PI) / 60;
      const marbleTransforms = snapshot.marbleTransforms.map((marble) => {
        const radius = marble.marbleIndex === 0 ? 0.34 : -0.34;
        const position: Vector3 = [
          center.x + radius * Math.cos(angle),
          center.y,
          center.z + radius * Math.sin(angle),
        ];
        return { ...marble, position };
      });
      frameRef.current = {
        ...snapshot,
        marbleTransforms,
        passedCheckpoints: [checkpoint, checkpoint],
      };
      advanceCamera(1 / 60);
      if (tick === 0) {
        start.copy(camera.position);
        rotation.copy(camera.quaternion);
      }
      expect(camera.position.distanceTo(start)).toBeLessThan(0.001);
      expect(camera.quaternion.angleTo(rotation)).toBeLessThan(0.001);
      camera.updateMatrixWorld();
      for (const marble of marbleTransforms) {
        const point = new THREE.Vector3(...marble.position).project(camera);
        expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(1);
      }
    }
  },
);

it("switches targets and resumes automatic tracking on the same frame", () => {
  const camera = new THREE.PerspectiveCamera();
  cameraRuntime.camera = camera;
  const snapshot = handoffSnapshot(1, 0);
  const { rerender } = render(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshot} />);
  settleCamera();
  const start = camera.position.clone();
  rerender(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshot} favorite={1} />);
  settleCamera();
  expect(camera.position.x - start.x).toBeCloseTo(1.5, 3);
  rerender(<DecisiveCamera course={EASTBOUND_COURSE} snapshot={snapshot} favorite={null} />);
  settleCamera();
  expect(camera.position.distanceTo(start)).toBeLessThan(0.001);
});
