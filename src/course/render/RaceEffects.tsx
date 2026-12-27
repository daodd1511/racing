import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, InstancedMesh, Object3D, Vector3 } from "three";
import { PRESENTATION_PRIORITY, sampleMarble } from "../../race/interpolation";
import type { RaceFrameRef, RaceSnapshot } from "../../race/liveTypes";
import { SCALE } from "../../race/scale";
import { useReducedMotion } from "../../render/theme";
import type { MarbleStyle } from "../../render/marbleStyles";
import type { Course } from "../types";
import type { KinematicTransform } from "../../modules/types";

interface EffectsProps {
  course: Course;
  frameRef?: RaceFrameRef;
  snapshot: RaceSnapshot | null;
  styles: readonly MarbleStyle[];
  readTransforms?: () => readonly KinematicTransform[];
  transforms: readonly KinematicTransform[];
}

export function checkpointLight(
  splits: RaceSnapshot["splitTimes"],
  index: number,
  time: number,
  reduced: boolean,
) {
  let passed = false;
  for (const row of splits) {
    const split = row[index];
    if (split == null || split > time) continue;
    if (!reduced && time - split < 0.28) return "#fff4a4";
    passed = true;
  }
  return passed ? "#33efbf" : "#425472";
}

const tailLength = 5;
export function advanceTail(tail: Vector3[], point: Vector3, recovered: boolean) {
  if (recovered || tail[0].distanceToSquared(point) > 0.16) {
    for (const p of tail) p.copy(point);
  }
  for (let i = tail.length - 1; i > 0; i--) tail[i].copy(tail[i - 1]);
  tail[0].copy(point);
}

export function RaceEffects({
  course,
  frameRef,
  snapshot,
  styles,
  transforms,
  readTransforms,
}: EffectsProps) {
  const reduced = useReducedMotion();
  const signals = useRef<InstancedMesh>(null);
  const trails = useRef<InstancedMesh>(null);
  const bells = useMemo(
    () =>
      course.modules
        .filter((m) => m.moduleId === "wrecking-bells")
        .flatMap((m) =>
          m.spec.colliders.flatMap((c) =>
            c.shape.kind === "ball" && c.kinematic
              ? [{ id: c.id, radius: c.shape.radius, until: -1 }]
              : [],
          ),
        ),
    [course],
  );
  const scratch = useMemo(
    () => ({
      obj: new Object3D(),
      color: new Color(),
      point: new Vector3(),
      tails: Array.from({ length: styles.length }, () =>
        Array.from({ length: tailLength }, () => new Vector3()),
      ),
      last: -1,
    }),
    [styles.length],
  );
  useFrame(() => {
    const lights = signals.current;
    if (!lights) return;
    const race = frameRef?.current ?? snapshot;
    const time = race?.elapsedSeconds ?? 0;
    const { obj, color, point, tails, last } = scratch;
    const count = course.checkpoints.length;
    course.checkpoints.forEach(({ anchor }, index) => {
      const [x, y, z] = anchor.position;
      const tint = checkpointLight(race?.splitTimes ?? [], index, time, reduced);
      for (const side of [-1, 1]) {
        obj.position.set(
          x + side * anchor.tangent[2] * 0.272,
          y + 0.047,
          z - side * anchor.tangent[0] * 0.272,
        );
        obj.scale.set(0.018, 0.027, 0.018);
        obj.updateMatrix();
        const slot = index * 2 + (side === 1 ? 1 : 0);
        lights.setMatrixAt(slot, obj.matrix);
        lights.setColorAt(slot, color.set(tint));
      }
    });
    let used = count * 2;
    const poses = bells.length ? (readTransforms?.() ?? transforms) : transforms;
    for (const bell of bells) {
      if (!race || time < last || time + 0.24 < bell.until) bell.until = -1;
      const center = poses.find((t) => t.id === bell.id)?.position;
      if (!center || !race) continue;
      obj.position.set(...center);
      const reach = bell.radius + SCALE.marbleRadius + 0.002;
      if (
        race.marbleTransforms.some(
          (m) => point.set(...m.position).distanceToSquared(obj.position) <= reach * reach,
        )
      )
        bell.until = time + 0.23;
      if (bell.until <= time) continue;
      obj.scale.setScalar(bell.radius * 1.012);
      obj.updateMatrix();
      lights.setMatrixAt(used, obj.matrix);
      lights.setColorAt(used++, color.set("#fff3a2"));
    }
    lights.count = used;
    lights.instanceMatrix.needsUpdate = true;
    if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
    const mesh = trails.current;
    scratch.last = race ? time : -1;
    if (!mesh) return;
    if (!race || !frameRef) {
      mesh.count = 0;
      return;
    }
    let n = 0;
    for (const marble of race.marbleTransforms) {
      const i = marble.marbleIndex;
      const tail = tails[i];
      if (!tail) continue;
      sampleMarble(frameRef, marble, point);
      advanceTail(
        tail,
        point,
        last < 0 ||
          time < last ||
          time - last > 0.12 ||
          !!frameRef.interpolation?.recovered.includes(i),
      );
      color.set(styles[i].color);
      for (let j = 1; j < tailLength; j++) {
        if (point.distanceToSquared(tail[j]) < SCALE.marbleRadius ** 2) continue;
        obj.position.copy(tail[j]);
        obj.scale.setScalar(0.011 * (1 - j / tailLength));
        obj.updateMatrix();
        mesh.setMatrixAt(n, obj.matrix);
        mesh.setColorAt(n++, color);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, PRESENTATION_PRIORITY);
  return (
    <>
      <instancedMesh
        ref={signals}
        frustumCulled={false}
        args={[undefined, undefined, course.checkpoints.length * 2 + bells.length]}
      >
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial />
      </instancedMesh>
      {!reduced && frameRef && (
        <instancedMesh
          ref={trails}
          frustumCulled={false}
          args={[undefined, undefined, styles.length * (tailLength - 1)]}
        >
          <icosahedronGeometry args={[1, 0]} />
          <meshBasicMaterial transparent opacity={0.42} depthWrite={false} />
        </instancedMesh>
      )}
    </>
  );
}
