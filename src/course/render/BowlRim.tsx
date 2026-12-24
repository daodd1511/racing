import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, type MeshStandardMaterial, Vector3 } from "three";
import { geometryForShape } from "../../modules/render/visualGeometry";
import type { VisualSpec } from "../../modules/types";
import type { RaceFrameRef } from "../../race/liveTypes";
import type { Vector3 as Position } from "../../race/types";

export function rimOpacity(cameraDistance: number, marbleDistance: number) {
  const cameraClear = MathUtils.smootherstep(cameraDistance, 1.5, 1.95);
  const marbleClear = MathUtils.smootherstep(marbleDistance, 0.42, 0.7);
  return Math.min(cameraClear, marbleClear);
}

interface BowlRimProps {
  readonly visual: VisualSpec;
  readonly exit: Position;
  readonly frameRef?: RaceFrameRef;
}

export function BowlRim({ visual, exit, frameRef }: BowlRimProps) {
  const geometry = useMemo(() => geometryForShape(visual.shape), [visual.shape]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const target = useMemo(() => new Vector3(...exit), [exit]);
  const material = useRef<MeshStandardMaterial>(null);
  useFrame(({ camera }) => {
    if (!material.current) return;
    const snapshot = frameRef?.current;
    const marble = snapshot?.marbleTransforms[snapshot.decisiveMarbleIndex];
    const distance = marble
      ? Math.hypot(
          marble.position[0] - exit[0],
          marble.position[1] - exit[1],
          marble.position[2] - exit[2],
        )
      : Infinity;
    material.current.opacity = rimOpacity(camera.position.distanceTo(target), distance);
  });
  return (
    <mesh geometry={geometry} position={visual.position} quaternion={visual.rotation}>
      <meshStandardMaterial ref={material} {...visual.material} transparent depthWrite={false} />
    </mesh>
  );
}
