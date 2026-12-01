import { buildChannel } from "../modules/geometry/channel";
import type { Shape, Spec } from "../modules/types";
import { SCALE } from "../race/scale";
import type { Vector3 } from "../race/types";

export function withForkApproach(spec: Spec): Spec {
  const length = 0.42;
  const { entry, bounds } = spec.footprint;
  const grade = -entry.tangent[1] / entry.tangent[2];
  const start: Vector3 = [0, length * grade, -length];
  const material = { friction: 0, restitution: 0 };
  const approach = buildChannel(
    [{ start, end: entry.position, width: SCALE.channelWidth }],
    material,
    "fork-approach",
    { openContactSurfaces: true },
  );
  const guides = [-1, 1].map((side) => {
    const edge = SCALE.channelWidth / 2;
    const profile = [
      [edge, -length],
      [0.085, -0.055],
      [0.085, 0],
      [edge, 0],
    ];
    const vertices = [0, 0.078].flatMap((height) =>
      profile.flatMap(([x, z]) => [side * x, height - grade * z, z]),
    );
    const indices = [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 4, 5, 6, 4, 6, 7];
    if (side < 0) indices.reverse();
    const shape: Shape = { kind: "trimesh", vertices, indices };
    return {
      id: "approach-guide-" + (side < 0 ? "left" : "right"),
      shape,
      position: [0, 0, 0] as const,
      rotation: [0, 0, 0, 1] as const,
    };
  });
  return {
    ...spec,
    recoveryBoxes: spec.recoveryBoxes?.length
      ? [
          ...spec.recoveryBoxes,
          {
            position: [0, (length * grade) / 2 + 0.135, -length / 2],
            rotation: [0, 0, 0, 1],
            halfExtents: [
              SCALE.channelWidth / 2 + SCALE.marbleRadius,
              0.16 + (length * grade) / 2,
              length / 2 + SCALE.marbleRadius,
            ],
          },
        ]
      : spec.recoveryBoxes,
    colliders: [
      ...spec.colliders,
      ...approach.colliders,
      ...guides.map((g) => ({ ...g, material })),
    ],
    visuals: [
      ...spec.visuals,
      ...approach.visuals,
      ...guides.map((g) => ({
        ...g,
        material: { color: "#e95032", metalness: 0.05, roughness: 0.35 },
      })),
    ],
    footprint: {
      ...spec.footprint,
      entry: approach.entry,
      route: [start, ...spec.footprint.route],
      bounds: {
        min: [
          Math.min(bounds.min[0], approach.bounds.min[0]),
          Math.min(bounds.min[1], approach.bounds.min[1]),
          Math.min(bounds.min[2], approach.bounds.min[2]),
        ],
        max: [
          Math.max(bounds.max[0], approach.bounds.max[0]),
          Math.max(bounds.max[1], approach.bounds.max[1]),
          Math.max(bounds.max[2], approach.bounds.max[2]),
        ],
      },
    },
  };
}
