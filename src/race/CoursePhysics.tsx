import RAPIER from "@dimforge/rapier3d-compat";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";

import { KINEMATIC_FIXED_STEP_SECONDS } from "../modules/kinematics";
import type { Course } from "../course/types";
import { CourseRaceRuntime } from "./CourseRaceRuntime";
import { INITIAL_FIXED_STEP_BACKLOG, advanceFixedStepBacklog } from "./fixedStepBacklog";
import type {
  RaceFrameRef,
  RaceContactEvent,
  RaceOutcome,
  RaceRequest,
  RaceSnapshot,
} from "./liveTypes";

const MAXIMUM_STEPS_PER_FRAME = 3;
export const LIVE_RACE_PLAYBACK_RATE = 1;
let rapierReady: Promise<void> | null = null;

function initializeRapier(): Promise<void> {
  rapierReady ??= RAPIER.init();
  return rapierReady;
}

export interface CoursePhysicsProps {
  readonly course: Course;
  readonly frameRef?: RaceFrameRef;
  readonly request: RaceRequest;
  readonly onSnapshot: (snapshot: RaceSnapshot) => void;
  readonly onContact?: (event: RaceContactEvent) => void;
  readonly onOutcome: (outcome: RaceOutcome) => void;
}

interface CallbackRefs {
  readonly onSnapshot: (snapshot: RaceSnapshot) => void;
  readonly onContact?: (event: RaceContactEvent) => void;
  readonly onOutcome: (outcome: RaceOutcome) => void;
}

/** Advances the raw Course world from R3F's render loop while preserving
 * fixed-step backlog semantics. It renders nothing; `CourseScene` consumes
 * the immutable snapshots it emits. */
export function CoursePhysics({
  course,
  frameRef,
  request,
  onSnapshot,
  onContact,
  onOutcome,
}: CoursePhysicsProps) {
  const runtimeRef = useRef<CourseRaceRuntime | null>(null);
  const backlogRef = useRef(INITIAL_FIXED_STEP_BACKLOG);
  const emittedOutcomeRef = useRef<RaceOutcome | null>(null);
  const collectContactEvents = onContact !== undefined;
  const callbacksRef = useRef<CallbackRefs>({ onSnapshot, onContact, onOutcome });
  callbacksRef.current = { onSnapshot, onContact, onOutcome };

  useEffect(() => {
    let active = true;
    void initializeRapier().then(() => {
      if (!active) return;
      const runtime = new CourseRaceRuntime(course, request, { collectContactEvents });
      runtimeRef.current = runtime;
      backlogRef.current = INITIAL_FIXED_STEP_BACKLOG;
      emittedOutcomeRef.current = null;
      if (frameRef) delete frameRef.interpolation;
      callbacksRef.current.onSnapshot(runtime.currentSnapshot);
    });
    return () => {
      active = false;
      runtimeRef.current?.dispose();
      runtimeRef.current = null;
    };
  }, [collectContactEvents, course, frameRef, request]);

  useFrame((_, deltaSeconds) => {
    const runtime = runtimeRef.current;
    if (!runtime || runtime.outcome) return;

    const advance = advanceFixedStepBacklog(
      backlogRef.current,
      Math.min(
        deltaSeconds * LIVE_RACE_PLAYBACK_RATE,
        MAXIMUM_STEPS_PER_FRAME * KINEMATIC_FIXED_STEP_SECONDS,
      ),
      MAXIMUM_STEPS_PER_FRAME,
    );
    backlogRef.current = advance.backlog;
    let latestSnapshot: RaceSnapshot | null = null;
    let terminalOutcome: RaceOutcome | null = null;
    for (const elapsedSeconds of advance.stepTimes) {
      const step = runtime.step(elapsedSeconds);
      if (frameRef?.current) {
        frameRef.interpolation = {
          previous: latestSnapshot ?? frameRef.current,
          recovered: step.recoveredMarbleIndices,
          alpha: 0,
        };
      }
      latestSnapshot = step.snapshot;
      step.contactEvents.forEach((event) => callbacksRef.current.onContact?.(event));
      if (step.outcome && emittedOutcomeRef.current === null) {
        emittedOutcomeRef.current = step.outcome;
        terminalOutcome = step.outcome;
        break;
      }
    }
    if (frameRef?.interpolation) {
      frameRef.interpolation.alpha = terminalOutcome
        ? 1
        : Math.min(1, advance.backlog.pendingSeconds / KINEMATIC_FIXED_STEP_SECONDS);
    }
    if (latestSnapshot) callbacksRef.current.onSnapshot(latestSnapshot);
    if (terminalOutcome) callbacksRef.current.onOutcome(terminalOutcome);
  }, -2);

  return null;
}
