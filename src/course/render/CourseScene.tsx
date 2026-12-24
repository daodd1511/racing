import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { memo, useMemo, useRef } from "react";
import * as THREE from "three";

import { AuthoredMarbleGeometry } from "../../assets/render/AuthoredVisuals";
import type { Course } from "../types";
import type { Spec } from "../../modules/types";
import { SpecVisuals } from "../../modules/render/ModuleColliders";
import { StaticSpecVisuals } from "../../modules/render/StaticSpecVisuals";
import { stepCourse } from "../stepCourse";
import { createMarbleStyles, type MarbleStyle } from "../../render/marbleStyles";
import { marbleStripeTexture } from "../../render/marbleSkin";
import { PRESENTATION_PRIORITY, sampleMarble } from "../../race/interpolation";
import { SCALE } from "../../race/scale";
import type { MarbleTransform, RaceFrameRef, RaceSnapshot } from "../../race/liveTypes";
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
  readonly marbleNames?: readonly string[];
  readonly stagedMarbleTransforms?: readonly MarbleTransform[];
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
  const fixed = specs.map((spec) => ({
    ...spec,
    visuals: spec.visuals.filter((v) => !ids.has(v.id)),
  }));
  return { fixed, moving };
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

function Marble({
  style,
  name,
  position,
  rotation,
  marbleIndex,
  frameRef,
  authored = false,
}: {
  readonly authored?: boolean;
  readonly marbleIndex: number;
  readonly frameRef?: RaceFrameRef;
  readonly style: MarbleStyle;
  readonly name?: string;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number, number];
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const labelRef = useRef<THREE.Group>(null);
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
    labelRef.current?.position.copy(mesh.position);
  }, PRESENTATION_PRIORITY);

  return (
    <>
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
          metalness={0.2}
          roughness={0.22}
        />
      </mesh>
      {name === undefined ? null : (
        <group ref={labelRef} position={initialPositionRef.current}>
          <Html aria-hidden="true" center pointerEvents="none" zIndexRange={[1, 0]}>
            <span className="marble-name-label">
              <span
                className="marble-name-label__swatch"
                style={{ backgroundColor: style.color }}
              />
              <span className="marble-name-label__text">{name}</span>
            </span>
          </Html>
        </group>
      )}
    </>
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
  marbleNames,
  stagedMarbleTransforms = [],
}: CourseSceneProps) {
  const marbleTransforms =
    (frameRef ? frameRef.current : snapshot)?.marbleTransforms ?? stagedMarbleTransforms;
  const styles = marbleStyles ?? createMarbleStyles(marbleTransforms.length);
  const time = snapshot?.elapsedSeconds ?? 0;
  const transforms = useMemo(() => stepCourse(course, time), [course, time]);
  const readTransforms = frameRef
    ? () => stepCourse(course, presentationTime(frameRef))
    : undefined;
  const { fixed, moving } = useMemo(() => splitVisuals(course), [course]);

  return (
    <group name="course-scene">
      <StaticCourse course={course} specs={fixed} />
      <SpecVisuals spec={moving} transforms={transforms} readTransforms={readTransforms} />
      {marbleTransforms.map(({ marbleIndex, position, rotation }) => (
        <Marble
          key={marbleIndex}
          authored={course.start.visuals.some((visual) => visual.authored !== undefined)}
          marbleIndex={marbleIndex}
          frameRef={frameRef}
          name={marbleNames?.[marbleIndex]}
          style={styles[marbleIndex] ?? FALLBACK_MARBLE_STYLE}
          position={position}
          rotation={rotation}
        />
      ))}
    </group>
  );
}
