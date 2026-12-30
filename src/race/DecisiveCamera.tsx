import { movingModules } from "../course/movingModules";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import type { Course } from "../course/types";
import type { RaceFrameRef, RaceSnapshot } from "./liveTypes";
import { START_GRID_CAPACITY } from "../course/startFinish";
import type { CameraMode } from "./types";
import { decisiveMarbleTarget, marbleCameraTarget } from "./cameraTarget";
import { PRESENTATION_PRIORITY, sampleMarble } from "./interpolation";
import { startingGridCameraTarget } from "./startAssignment";

const MAX_TURN_RATE = THREE.MathUtils.degToRad(120);
const BROADCAST_FOV = 45;
const CLOSE_UP_FOV = 58;
const BROADCAST_TRAIL_CELLS = 12;
const BROADCAST_ABOVE_CELLS = 6;
const BROADCAST_OUTWARD_CELLS = 4.5;
const BROADCAST_LOOK_AHEAD_CELLS = 2;
const START_BROADCAST_TRAIL_CELLS = 9;
const START_BROADCAST_ABOVE_CELLS = 7;
const START_BROADCAST_OUTWARD_CELLS = 5;
const START_BROADCAST_LOOK_AHEAD_CELLS = 4;
// Close up is a racing-game chase camera: just behind the marble, barely
// above it, no lateral offset at all, looking down the track ahead. The
// lateral offset is what made the old Close up read as a side-on view --
// with zero trail it sat beside the marble rather than behind it.
const CLOSE_UP_TRAIL_CELLS = 3.5;
const CLOSE_UP_ABOVE_CELLS = 1.6;
const CLOSE_UP_LOOK_AHEAD_CELLS = 10;
const START_CLOSE_UP_TRAIL_CELLS = 6;
const START_CLOSE_UP_ABOVE_CELLS = 3;
const START_CLOSE_UP_LOOK_AHEAD_CELLS = 8;
// Keep one short smoothing window for fixed-step motion without making the
// camera visibly trail the marble. The previous low rates compounded target
// and camera damping into roughly a half-second of perceived input lag.
const TARGET_DAMPING = 12;
const TARGET_SWITCH_DAMPING = 0;
const TARGET_SWITCH_SECONDS = 0.8;
// Rankings can alternate every physics snapshot when two marbles run side by
// side. Require one candidate to remain decisive before moving the camera;
// otherwise the camera jumps between two valid but distant transforms.
const TARGET_HANDOFF_SECONDS = 0.6;
const FORWARD_DAMPING = 8;
const CAMERA_DAMPING = 10;
const LOOK_AT_DAMPING = 10;
const BOWL_HOLD_RADIUS = 0.55;
const BOWL_BLEND_RADIUS = 1.65;
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const DEPTH_AXIS = new THREE.Vector3(0, 0, 1);
/** Above this the view is close enough to vertical that a world-up camera
 * roll is undefined, so the up vector falls back to the Course heading. */
const VERTICAL_VIEW_LIMIT = 0.999;

export interface DecisiveCameraProps {
  readonly course: Course;
  readonly snapshot?: RaceSnapshot | null;
  readonly frameRef?: RaceFrameRef;
  readonly favorite?: number | null;
  readonly mode?: CameraMode;
  readonly startingGridSize?: number;
}

interface ChaseFraming {
  readonly fov: number;
  readonly trailCells: number;
  readonly aboveCells: number;
  readonly outwardCells: number;
  readonly lookAheadCells: number;
}

function framingForMode(mode: CameraMode, followingRace: boolean): ChaseFraming {
  if (!followingRace) {
    return mode === "close-up"
      ? {
          fov: CLOSE_UP_FOV,
          trailCells: START_CLOSE_UP_TRAIL_CELLS,
          aboveCells: START_CLOSE_UP_ABOVE_CELLS,
          outwardCells: 0,
          lookAheadCells: START_CLOSE_UP_LOOK_AHEAD_CELLS,
        }
      : {
          fov: BROADCAST_FOV,
          trailCells: START_BROADCAST_TRAIL_CELLS,
          aboveCells: START_BROADCAST_ABOVE_CELLS,
          outwardCells: START_BROADCAST_OUTWARD_CELLS,
          lookAheadCells: START_BROADCAST_LOOK_AHEAD_CELLS,
        };
  }

  return mode === "close-up"
    ? {
        fov: CLOSE_UP_FOV,
        trailCells: CLOSE_UP_TRAIL_CELLS,
        aboveCells: CLOSE_UP_ABOVE_CELLS,
        outwardCells: 0,
        lookAheadCells: CLOSE_UP_LOOK_AHEAD_CELLS,
      }
    : {
        fov: BROADCAST_FOV,
        trailCells: BROADCAST_TRAIL_CELLS,
        aboveCells: BROADCAST_ABOVE_CELLS,
        outwardCells: BROADCAST_OUTWARD_CELLS,
        lookAheadCells: BROADCAST_LOOK_AHEAD_CELLS,
      };
}

function bowlViews(course: Course, mode: CameraMode) {
  const close = mode === "close-up";
  return course.modules
    .filter(({ moduleId }) => moduleId === "spillway-bowl")
    .map(({ spec }) => {
      const { bounds, entry, exit } = spec.footprint;
      const center = new THREE.Vector3(...bounds.min).lerp(new THREE.Vector3(...bounds.max), 0.5);
      const heading = new THREE.Vector3(...exit.position).sub(new THREE.Vector3(...entry.position));
      heading.y = 0;
      heading.normalize();
      const position = center.clone().addScaledVector(heading, close ? -0.65 : -1.2);
      position.y += close ? 0.92 : 1.05;
      if (!close) position.z += course.board.cellPitch * BROADCAST_OUTWARD_CELLS;
      return { center, heading, position, focus: center.clone().addScaledVector(heading, 0.04) };
    });
}

function frameDamping(rate: number, deltaSeconds: number): number {
  return 1 - Math.exp(-rate * deltaSeconds);
}

/** Chases the decisive marble from behind along the local Course direction. */
export function DecisiveCamera({
  course,
  snapshot: staticSnapshot = null,
  frameRef,
  favorite = null,
  mode = "broadcast",
  startingGridSize = START_GRID_CAPACITY,
}: DecisiveCameraProps) {
  const { board } = course;
  const { camera } = useThree();
  const mechanisms = useMemo(
    () =>
      course.modules
        .filter(({ moduleId }) => movingModules.some((m) => m.id === moduleId))
        .map(
          ({
            spec: {
              footprint: { bounds },
            },
          }) => new THREE.Box3(new THREE.Vector3(...bounds.min), new THREE.Vector3(...bounds.max)),
        ),
    [course],
  );
  const bowls = useMemo(() => bowlViews(course, mode), [course, mode]);
  const startingTarget = startingGridCameraTarget(course, startingGridSize);
  const targetRef = useRef(new THREE.Vector3(...startingTarget.position));
  const desiredTargetRef = useRef(new THREE.Vector3(...startingTarget.position));
  const lookAtRef = useRef(new THREE.Vector3(...startingTarget.position));
  const desiredPositionRef = useRef(new THREE.Vector3(...startingTarget.position));
  const desiredLookAtRef = useRef(new THREE.Vector3(...startingTarget.position));
  // A damped three-dimensional heading, not a planar angle. The angle form
  // could only express directions in the Board's face, so a Course that
  // turned through depth placed the camera off to one side of the marble.
  const forwardRef = useRef(new THREE.Vector3(...startingTarget.forward));
  const desiredForwardRef = useRef(new THREE.Vector3(...startingTarget.forward));
  const viewDirectionRef = useRef(new THREE.Vector3());
  const cameraUpRef = useRef(new THREE.Vector3(0, 1, 0));
  const followingRef = useRef(false);
  const trackedMarbleIndexRef = useRef<number | null>(null);
  const pendingMarbleIndexRef = useRef<number | null>(null);
  const pendingMarbleSecondsRef = useRef(0);
  const targetSwitchSecondsRef = useRef(0);
  const snapshotElapsedSecondsRef = useRef(0);
  const snapshotRef = useRef<RaceSnapshot | null>(null);
  const courseRef = useRef(course);
  const sourceRef = useRef(frameRef);
  const favoriteRef = useRef(favorite);
  const modeRef = useRef(mode);
  const startingGridSizeRef = useRef(startingGridSize);
  const previousRotation = useRef(new THREE.Quaternion());
  const initializedRef = useRef(false);

  useFrame((_, frameSeconds) => {
    const deltaSeconds = Math.min(frameSeconds, 0.05);
    const snapshot = frameRef ? frameRef.current : staticSnapshot;
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    if (
      sourceRef.current !== frameRef ||
      courseRef.current !== course ||
      modeRef.current !== mode ||
      favoriteRef.current !== favorite ||
      startingGridSizeRef.current !== startingGridSize ||
      (snapshot !== null && snapshot.elapsedSeconds < snapshotElapsedSecondsRef.current) ||
      (snapshot === null && snapshotRef.current !== null)
    ) {
      sourceRef.current = frameRef;
      courseRef.current = course;
      modeRef.current = mode;
      favoriteRef.current = favorite;
      startingGridSizeRef.current = startingGridSize;
      const nextStartingTarget = startingGridCameraTarget(course, startingGridSize);
      targetRef.current.set(...nextStartingTarget.position);
      desiredTargetRef.current.copy(targetRef.current);
      lookAtRef.current.copy(targetRef.current);
      forwardRef.current.set(...nextStartingTarget.forward);
      desiredForwardRef.current.copy(forwardRef.current);
      followingRef.current = false;
      trackedMarbleIndexRef.current = null;
      pendingMarbleIndexRef.current = null;
      pendingMarbleSecondsRef.current = 0;
      targetSwitchSecondsRef.current = 0;
      snapshotElapsedSecondsRef.current = 0;
      snapshotRef.current = null;
      initializedRef.current = false;
    }

    if (snapshotRef.current !== snapshot) {
      snapshotRef.current = snapshot;
      const decisiveMarble =
        snapshot === null
          ? null
          : favorite === null
            ? decisiveMarbleTarget(course, snapshot)
            : marbleCameraTarget(course, snapshot, favorite);
      const snapshotDelta =
        snapshot === null
          ? 0
          : Math.max(0, snapshot.elapsedSeconds - snapshotElapsedSecondsRef.current);
      if (snapshot !== null) snapshotElapsedSecondsRef.current = snapshot.elapsedSeconds;
      let marble = decisiveMarble;
      if (
        snapshot !== null &&
        decisiveMarble !== null &&
        trackedMarbleIndexRef.current !== null &&
        decisiveMarble.marbleIndex !== trackedMarbleIndexRef.current
      ) {
        if (pendingMarbleIndexRef.current === decisiveMarble.marbleIndex) {
          pendingMarbleSecondsRef.current += snapshotDelta;
        } else {
          pendingMarbleIndexRef.current = decisiveMarble.marbleIndex;
          pendingMarbleSecondsRef.current = 0;
        }
        if (pendingMarbleSecondsRef.current < TARGET_HANDOFF_SECONDS) {
          marble = marbleCameraTarget(course, snapshot, trackedMarbleIndexRef.current);
        }
      } else {
        pendingMarbleIndexRef.current = null;
        pendingMarbleSecondsRef.current = 0;
      }
      if (marble === null) {
        const nextStartingTarget = startingGridCameraTarget(course, startingGridSize);
        desiredTargetRef.current.set(...nextStartingTarget.position);
        desiredForwardRef.current.set(...nextStartingTarget.forward);
        forwardRef.current.copy(desiredForwardRef.current);
        followingRef.current = false;
        trackedMarbleIndexRef.current = null;
        pendingMarbleIndexRef.current = null;
        pendingMarbleSecondsRef.current = 0;
        targetSwitchSecondsRef.current = 0;
      } else {
        if (
          trackedMarbleIndexRef.current !== null &&
          trackedMarbleIndexRef.current !== marble.marbleIndex
        ) {
          targetSwitchSecondsRef.current = TARGET_SWITCH_SECONDS;
          pendingMarbleIndexRef.current = null;
          pendingMarbleSecondsRef.current = 0;
        }
        trackedMarbleIndexRef.current = marble.marbleIndex;
        desiredTargetRef.current.set(...marble.position);
        desiredForwardRef.current.set(...marble.forward).normalize();
        if (!followingRef.current) forwardRef.current.copy(desiredForwardRef.current);
        followingRef.current = true;
      }
    }

    const tracked = trackedMarbleIndexRef.current;
    const transform = tracked === null ? undefined : snapshot?.marbleTransforms[tracked];
    if (frameRef && transform) sampleMarble(frameRef, transform, desiredTargetRef.current);

    if (!initializedRef.current) targetRef.current.copy(desiredTargetRef.current);

    const switchProgress = THREE.MathUtils.clamp(
      1 - targetSwitchSecondsRef.current / TARGET_SWITCH_SECONDS,
      0,
      1,
    );
    // Ease from rest to the normal follow rate. Starting at a non-zero rate
    // jolts the camera when the pending target becomes active; changing the
    // rate abruptly at the end causes the same defect a second time.
    const targetDamping = THREE.MathUtils.lerp(
      TARGET_SWITCH_DAMPING,
      TARGET_DAMPING,
      THREE.MathUtils.smootherstep(switchProgress, 0, 1),
    );
    targetSwitchSecondsRef.current = Math.max(0, targetSwitchSecondsRef.current - deltaSeconds);
    targetRef.current.lerp(desiredTargetRef.current, frameDamping(targetDamping, deltaSeconds));
    const framing = framingForMode(mode, followingRef.current);
    const { fov } = framing;
    let lift = 0;
    if (mode === "close-up" && followingRef.current) {
      for (const bounds of mechanisms) {
        const distance = bounds.distanceToPoint(targetRef.current);
        lift = Math.max(lift, 1 - THREE.MathUtils.smootherstep(distance, 0, board.cellPitch * 9));
      }
    }
    if (
      snapshot &&
      course.checkpoints.length > 2 &&
      favorite === null &&
      tracked !== null &&
      snapshot.passedCheckpoints[tracked] >= course.checkpoints.length - 3
    ) {
      const neighbor =
        snapshot.ranking[0] === tracked ? snapshot.ranking[1] : snapshot.ranking.at(-2);
      const rival = neighbor === undefined ? undefined : snapshot.marbleTransforms[neighbor];
      if (rival && !snapshot.finishOrder?.includes(rival.marbleIndex)) {
        const gap = viewDirectionRef.current
          .set(...rival.position)
          .distanceTo(desiredTargetRef.current);
        lift = Math.max(
          lift,
          1 - THREE.MathUtils.smootherstep(gap, board.cellPitch * 4, board.cellPitch * 10),
        );
      }
    }
    const desiredPosition = desiredPositionRef.current.copy(targetRef.current);
    if (followingRef.current) {
      forwardRef.current
        .lerp(desiredForwardRef.current, frameDamping(FORWARD_DAMPING, deltaSeconds))
        .normalize();
    }
    const forward = forwardRef.current;
    // Both the countdown and live view frame a concrete Course target from
    // behind and above. A null snapshot therefore stays on the staged Start
    // grid instead of falling back to the unrelated Board center.
    desiredPosition
      .addScaledVector(forward, -board.cellPitch * (framing.trailCells + 1.5 * lift))
      .addScaledVector(WORLD_UP, board.cellPitch * (framing.aboveCells + 4.2 * lift));
    desiredPosition.z += board.cellPitch * framing.outwardCells;
    desiredLookAtRef.current
      .copy(targetRef.current)
      .addScaledVector(
        forward,
        board.cellPitch * (framing.lookAheadCells - Math.min(6.5, framing.lookAheadCells) * lift),
      );
    const desiredLookAt = desiredLookAtRef.current;

    // The nearest route segment changes during an orbit, even when the bowl stays in view.
    if (followingRef.current) {
      for (const bowl of bowls) {
        const offset = viewDirectionRef.current.subVectors(targetRef.current, bowl.center);
        let distance = offset.length();
        if (distance >= BOWL_BLEND_RADIUS) continue;
        // Hold the bowl through a pending handoff if the previous target exits first.
        if (favorite === null && frameRef && snapshot && offset.dot(bowl.heading) > 0) {
          const decisive = snapshot.marbleTransforms[snapshot.decisiveMarbleIndex];
          if (decisive) {
            sampleMarble(frameRef, decisive, offset);
            const release = THREE.MathUtils.smootherstep(distance, 1.1, BOWL_BLEND_RADIUS);
            distance = THREE.MathUtils.lerp(
              Math.min(distance, bowl.center.distanceTo(offset)),
              distance,
              release,
            );
          }
        }
        const weight =
          1 - THREE.MathUtils.smootherstep(distance, BOWL_HOLD_RADIUS, BOWL_BLEND_RADIUS);
        desiredPosition.lerp(bowl.position, weight);
        desiredLookAt.lerp(bowl.focus, weight);
        break;
      }
    }

    const continuous = initializedRef.current;
    if (!continuous) {
      camera.position.copy(desiredPosition);
      lookAtRef.current.copy(desiredLookAt);
      initializedRef.current = true;
    } else {
      camera.position.lerp(desiredPosition, frameDamping(CAMERA_DAMPING, deltaSeconds));
      lookAtRef.current.lerp(desiredLookAt, frameDamping(LOOK_AT_DAMPING, deltaSeconds));
    }

    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    // World up everywhere except a near-vertical view, where up and the view
    // direction are parallel and `lookAt` has no roll left to resolve. There
    // the Course heading's horizontal part stands in, so a steep drop tips
    // the frame instead of collapsing it.
    const viewDirection = viewDirectionRef.current.copy(lookAtRef.current).sub(camera.position);
    const vertical =
      viewDirection.lengthSq() > 0 &&
      Math.abs(viewDirection.normalize().dot(WORLD_UP)) > VERTICAL_VIEW_LIMIT;
    if (vertical) {
      const fallback = cameraUpRef.current.set(forwardRef.current.x, 0, forwardRef.current.z);
      camera.up.copy(fallback.lengthSq() > 0 ? fallback.normalize() : DEPTH_AXIS);
    } else {
      camera.up.copy(WORLD_UP);
    }
    previousRotation.current.copy(camera.quaternion);
    camera.lookAt(lookAtRef.current);
    if (continuous) {
      const turn = MAX_TURN_RATE * Math.min(deltaSeconds, 1 / 24);
      camera.quaternion.copy(previousRotation.current.rotateTowards(camera.quaternion, turn));
    }
  }, PRESENTATION_PRIORITY);

  return null;
}
