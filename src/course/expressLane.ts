import type { Shape, Spec } from "../modules/types";

const BASIN_ID = "basin";
const BASIN_CENTER_Z = 1.02;
/** Angular width of one basin mesh segment. Patch edges on segment boundaries stay straight. */
const SEGMENT_ANGLE = Math.PI / 48;

interface BasinPatch {
  /** Distance from the basin center, meters. */
  readonly innerRadius: number;
  readonly outerRadius: number;
  /** Arc around the basin center, radians from the downstream axis. */
  readonly startAngle: number;
  readonly endAngle: number;
}

/** Sits above the return chute, so a marble that drops through lands on the
 * way out instead of orbiting down to the central drain. */
const OPENING: BasinPatch = {
  innerRadius: 0.24,
  outerRadius: 0.32,
  startAngle: -SEGMENT_ANGLE,
  endAngle: SEGMENT_ANGLE * 3,
};
const COLLAR: BasinPatch = {
  innerRadius: 0.2,
  outerRadius: 0.36,
  startAngle: OPENING.startAngle - SEGMENT_ANGLE,
  endAngle: OPENING.endAngle + SEGMENT_ANGLE,
};
const COLLAR_MATERIAL = { color: "#e95032", metalness: 0.05, roughness: 0.35 };

type Trimesh = Extract<Shape, { readonly kind: "trimesh" }>;

function filterTriangles(
  shape: Trimesh,
  keep: (centerX: number, centerZ: number) => boolean,
): Trimesh {
  const { vertices, indices } = shape;
  const kept: number[] = [];
  for (let index = 0; index < indices.length; index += 3) {
    const triangle = indices.slice(index, index + 3);
    const center = (axis: 0 | 2) =>
      triangle.reduce((sum, vertex) => sum + vertices[vertex * 3 + axis], 0) / 3;
    if (keep(center(0), center(2))) kept.push(...triangle);
  }
  return { ...shape, indices: kept };
}

function isInside(patch: BasinPatch, x: number, z: number): boolean {
  const downstream = z - BASIN_CENTER_Z;
  const radius = Math.hypot(x, downstream);
  const angle = Math.atan2(x, downstream);
  return (
    radius > patch.innerRadius &&
    radius < patch.outerRadius &&
    angle > patch.startAngle &&
    angle < patch.endAngle
  );
}

/** Opens an Express Lane in a Spillway bowl: a marked hole in the basin wall
 * that drops a marble straight onto the return chute. */
export function withExpressLane(spec: Spec): Spec {
  const cutOpening = (shape: Shape): Trimesh => {
    if (shape.kind !== "trimesh") throw new Error("Express Lane needs a trimesh basin");
    return filterTriangles(shape, (x, z) => !isInside(OPENING, x, z));
  };
  const basin = spec.visuals.find(({ id }) => id === BASIN_ID);
  if (!basin || !spec.colliders.some(({ id }) => id === BASIN_ID)) {
    throw new Error("Express Lane needs a Spillway bowl basin");
  }
  const openBasin = cutOpening(basin.shape);

  return {
    ...spec,
    colliders: spec.colliders.map((collider) =>
      collider.id === BASIN_ID ? { ...collider, shape: cutOpening(collider.shape) } : collider,
    ),
    visuals: [
      ...spec.visuals.map((visual) =>
        visual === basin
          ? {
              ...visual,
              shape: filterTriangles(openBasin, (x, z) => !isInside(COLLAR, x, z)),
              authored: visual.authored && { ...visual.authored, deformed: true },
            }
          : visual,
      ),
      {
        id: "express-lane-collar",
        shape: filterTriangles(openBasin, (x, z) => isInside(COLLAR, x, z)),
        material: COLLAR_MATERIAL,
        position: basin.position,
        rotation: basin.rotation,
      },
    ],
  };
}
