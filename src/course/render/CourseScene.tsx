import { activeRides } from "../rideMotion";
import { RideVisuals } from "../../modules/render/RideVisuals";
import { Pendulum } from "../../modules/render/Pendulum";
import { cradleFrames } from "../../modules/raceObstacles";
import { useFrame } from "@react-three/fiber";
import { MarbleLabels } from "./MarbleLabels";
import { BowlRim } from "./BowlRim";
import { memo, useMemo, useRef } from "react";
import * as THREE from "three";

import { AuthoredMarbleGeometry } from "../../assets/render/AuthoredVisuals";
import type { Course } from "../types";
import type { Spec, VisualSpec } from "../../modules/types";
import { SpecVisuals } from "../../modules/render/ModuleColliders";
import { StaticSpecVisuals } from "../../modules/render/StaticSpecVisuals";
import { stepCourse } from "../stepCourse";
import { createMarbleStyles, type MarbleStyle } from "../../render/marbleStyles";
import { marbleStripeTexture } from "../../render/marbleSkin";
import { PRESENTATION_PRIORITY, sampleMarble, sampleBody } from "../../race/interpolation";
import { SCALE } from "../../race/scale";
import type { MarbleTransform, RaceFrameRef, RaceSnapshot } from "../../race/liveTypes";
import { RaceEffects } from "./RaceEffects";
import { Festival } from "./Festival";
import { Board } from "./Board";
import { raceVisibleSpec } from "./raceVisuals";

const FALLBACK_MARBLE_STYLE: MarbleStyle = Object.freeze({
  color: "#ffffff",
  accentColor: "#12171c",
  pattern: "stripe",
});

export interface CourseSceneProps {
  readonly course: Course;
  readonly snapshot?: RaceSnapshot | null;
  readonly frameRef?: RaceFrameRef;
  readonly marbleStyles?: readonly MarbleStyle[];
  readonly favorite?: number | null;
  readonly marbleNames?: readonly string[];
  readonly stagedMarbleTransforms?: readonly MarbleTransform[];
}

function isBowlRim(visual: VisualSpec) {
  return visual.id.endsWith(":rim-rail");
}

function splitVisuals(course: Course) {
  const specs = [
    course.start,
    ...course.modules.map((m) => m.spec),
    ...course.connectors.map((c) => c.spec),
    course.finish,
  ].map(raceVisibleSpec);
  const colliders = specs.flatMap((spec) => spec.colliders.filter((c) => c.kinematic));
  const ids = new Set(colliders.map((c) => c.id));
  const moving = {
    colliders,
    visuals: specs.flatMap((spec) => spec.visuals.filter((v) => ids.has(v.id))),
  };
  const rims = specs.flatMap((spec) =>
    spec.visuals
      .filter(isBowlRim)
      .map((visual) => ({ visual, exit: spec.footprint.exit.position })),
  );
  const fixed = specs.map((spec) => ({
    ...spec,
    visuals: spec.visuals.filter((v) => !ids.has(v.id) && !isBowlRim(v)),
  }));
  return { fixed, moving, rims };
}

const StaticCourse = memo(function StaticCourse({
  course,
  specs,
}: {
  readonly course: Course;
  readonly specs: readonly Spec[];
}) {
  return (
    <>
      <Board board={course.board} />
      <Festival course={course} />
      <StaticSpecVisuals specs={specs} />
    </>
  );
});

function presentationTime(frame: RaceFrameRef) {
  const time = frame.current?.elapsedSeconds ?? 0;
  const blend = frame.interpolation;
  return blend ? THREE.MathUtils.lerp(blend.previous.elapsedSeconds, time, blend.alpha) : time;
}

function Pendulums({ course, frameRef, snapshot }: CourseSceneProps) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const rest = useMemo(
    () => cradleFrames(course.modules.map((m) => m.spec)).flatMap((frame) => frame.bobs),
    [course],
  );
  useFrame(() => {
    const blend = frameRef?.interpolation;
    frameRef?.current?.pendulums?.forEach((pose, index) => {
      const group = groups.current[index];
      if (!group) return;
      sampleBody(
        pose,
        blend?.previous.pendulums?.[index],
        blend?.alpha ?? 1,
        group.position,
        group.quaternion,
      );
    });
  }, PRESENTATION_PRIORITY);
  return (
    <>
      {(snapshot?.pendulums ?? rest).map((pose, i) => (
        <group
          key={i}
          position={pose.position}
          quaternion={pose.rotation}
          ref={(group) => {
            groups.current[i] = group;
          }}
        >
          <Pendulum index={i} />
        </group>
      ))}
    </>
  );
}

function Marble({
  style,
  position,
  rotation,
  marbleIndex,
  frameRef,
  favorite,
  authored = false,
}: {
  readonly favorite: boolean;
  readonly authored?: boolean;
  readonly marbleIndex: number;
  readonly frameRef?: RaceFrameRef;
  readonly style: MarbleStyle;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number, number];
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const initialPositionRef = useRef(position);
  const initialRotationRef = useRef(rotation);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const live = frameRef?.current?.marbleTransforms[marbleIndex];
    if (frameRef && live) {
      sampleMarble(frameRef, live, mesh.position, mesh.quaternion);
    } else {
      mesh.position.set(...position);
      mesh.quaternion.set(...rotation).normalize();
    }
  }, PRESENTATION_PRIORITY);

  return (
    <mesh
      ref={meshRef}
      castShadow
      position={initialPositionRef.current}
      quaternion={initialRotationRef.current}
    >
      {authored ? (
        <AuthoredMarbleGeometry />
      ) : (
        <sphereGeometry args={[SCALE.marbleRadius, 20, 14]} />
      )}
      <meshStandardMaterial
        color="#ffffff"
        map={marbleStripeTexture(style)}
        metalness={style.pattern === "stripe" ? 0.2 : 0.06}
        roughness={style.pattern === "stripe" ? 0.22 : 0.34}
      />
      {favorite && (
        <mesh>
          <sphereGeometry args={[SCALE.marbleRadius * 1.32, 16, 12]} />
          <meshBasicMaterial side={THREE.BackSide} color="#fffb9c" depthWrite={false} />
        </mesh>
      )}
    </mesh>
  );
}

/** Visual Course counterpart to the raw live world. Specs come from the
 * materialized Course exactly once; only moving visuals and marble meshes
 * consume live snapshots. */
export function CourseScene({
  course,
  snapshot = null,
  frameRef,
  marbleStyles,
  favorite,
  marbleNames,
  stagedMarbleTransforms = [],
}: CourseSceneProps) {
  const marbleTransforms =
    (frameRef ? frameRef.current : snapshot)?.marbleTransforms ?? stagedMarbleTransforms;
  const styles = marbleStyles ?? createMarbleStyles(marbleTransforms.length);
  const time = snapshot?.elapsedSeconds ?? 0;
  const transforms = useMemo(() => stepCourse(course, time), [course, time]);
  const readTransforms = useMemo(() => {
    if (!frameRef) return undefined;
    let last = -1;
    let current = transforms;
    return () => {
      const t = presentationTime(frameRef);
      if (t !== last) {
        current = stepCourse(course, t);
        last = t;
      }
      return current;
    };
  }, [course, frameRef, transforms]);
  const rides = useMemo(
    () =>
      activeRides(course).filter(
        ({ name }) => name === "Ferryman" || name === "Black Ice" || name === "Tornado",
      ),
    [course],
  );
  const { fixed, moving, rims } = useMemo(() => splitVisuals(course), [course]);

  return (
    <group name="course-scene">
      {rides.map(({ name, slotIndex, anchor }) => (
        <group key={slotIndex} position={anchor.position} quaternion={anchor.rotation}>
          <RideVisuals ride={name} time={() => (frameRef ? presentationTime(frameRef) : time)} />
        </group>
      ))}
      <StaticCourse course={course} specs={fixed} />
      <RaceEffects
        course={course}
        frameRef={frameRef}
        snapshot={snapshot}
        styles={styles}
        transforms={transforms}
        readTransforms={readTransforms}
      />
      <Pendulums course={course} frameRef={frameRef} snapshot={snapshot} />
      {rims.map(({ visual, exit }) => (
        <BowlRim key={visual.id} visual={visual} exit={exit} frameRef={frameRef} />
      ))}
      {marbleNames && (
        <MarbleLabels
          favorite={favorite}
          names={marbleNames}
          styles={styles}
          transforms={marbleTransforms}
          frameRef={frameRef}
          snapshot={snapshot}
        />
      )}
      <SpecVisuals spec={moving} transforms={transforms} readTransforms={readTransforms} />
      {marbleTransforms.map(({ marbleIndex, position, rotation }) => (
        <Marble
          key={marbleIndex}
          favorite={favorite === marbleIndex}
          authored={course.start.visuals.some((visual) => visual.authored !== undefined)}
          marbleIndex={marbleIndex}
          frameRef={frameRef}
          style={styles[marbleIndex] ?? FALLBACK_MARBLE_STYLE}
          position={position}
          rotation={rotation}
        />
      ))}
    </group>
  );
}
