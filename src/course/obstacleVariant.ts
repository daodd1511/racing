import type { Anchor, Shape, Spec } from "../modules/types";
import type { Vector3, Quaternion } from "../race/types";

export function obstacleVariant(id: string, spec: Spec, mirrored: boolean): Spec {
  if (!mirrored || (id !== "switchback-fork" && id !== "spillway-bowl")) return spec;
  const sign = -1;
  const point = ([x, y, z]: Vector3): Vector3 => [sign * x, y, z];
  const rotation = ([x, y, z, w]: Quaternion): Quaternion => [x, sign * y, sign * z, w];
  const anchor = (a: Anchor): Anchor => ({
    position: point(a.position),
    up: point(a.up),
    tangent: point(a.tangent),
  });
  function shape(part: { id: string; shape: Shape }): Shape {
    const s = part.shape;
    if (s.kind !== "trimesh") return s;
    const vertices = s.vertices.map((value, index) => (index % 3 === 0 ? -value : value));
    const indices = mirrored
      ? s.indices.map((_, i) => s.indices[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i])
      : s.indices;
    return { ...s, vertices, indices };
  }
  const f = spec.footprint;
  return {
    ...spec,
    footprint: {
      ...f,
      entry: anchor(f.entry),
      exit: anchor(f.exit),
      route: f.route.map(point),
      bounds: mirrored
        ? {
            min: [-f.bounds.max[0], f.bounds.min[1], f.bounds.min[2]],
            max: [-f.bounds.min[0], f.bounds.max[1], f.bounds.max[2]],
          }
        : f.bounds,
    },
    recoveryBoxes: spec.recoveryBoxes?.map((b) => ({
      ...b,
      position: point(b.position),
      rotation: rotation(b.rotation),
    })),
    colliders: spec.colliders.map((c) => ({
      ...c,
      shape: shape(c),
      position: point(c.position),
      rotation: rotation(c.rotation),
      motion: c.motion
        ? {
            ...c.motion,
            pivot: point(c.motion.pivot),
            axis: point(c.motion.axis),
            angularVelocity: sign * c.motion.angularVelocity,
          }
        : undefined,
    })),
    visuals: spec.visuals.map((v) => ({
      ...v,
      shape: shape(v),
      position: point(v.position),
      rotation: rotation(v.rotation),
      authored: v.authored ? { ...v.authored, deformed: true } : undefined,
    })),
  };
}
