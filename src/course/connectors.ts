import { Vector3 as ThreeVector3 } from "three";

import {
  FLOOR_THICKNESS,
  RAIL_HEIGHT,
  RAIL_THICKNESS,
  buildChannel,
  type ChannelSegment,
} from "../modules/geometry/channel";
import type { Anchor, ColliderSpec, Spec } from "../modules/types";
import { SCALE } from "../race/scale";
import type { Vector3 } from "../race/types";
import type { CourseConnector } from "./types";

const GRAVITY_MAGNITUDE = Math.hypot(...SCALE.gravity);
const SEGMENT_OVERLAP = SCALE.marbleRadius;
const MINIMUM_HAIRPIN_REACH = SCALE.channelWidth / 2 + SCALE.marbleRadius * 4;
export const HAIRPIN_REACH_PER_DROP = 3.5;
// Same-row links change from a steep Module tangent to the Course's gentle
// inter-Slot drop over a short distance. Coarse facets turn that continuous
// curve into a sequence of collision ramps that visibly kick marbles.
const LINK_SAMPLES = 64;
const HAIRPIN_SAMPLES = 96;
export const CONNECTOR_EDGE_CLEARANCE =
  MINIMUM_HAIRPIN_REACH + SCALE.channelWidth / 2 + RAIL_THICKNESS;
const CONNECTOR_MATERIAL = Object.freeze({
  // Connectors are infrastructure, not obstacles. Any rebound here exposes
  // a sampled contact normal as a visible kick on an otherwise empty run.
  restitution: 0,
  friction: SCALE.defaultFriction,
});

const GOVERNOR_CLEARANCE = SCALE.marbleRadius * 6;

export interface ConnectorRequest {
  readonly id: string;
  readonly fromSlotIndex: number;
  readonly toSlotIndex: number;
  readonly start: Anchor;
  readonly end: Anchor;
  readonly incomingSpeed: number;
  readonly speedGovernor?: boolean;
}

function vector(value: ThreeVector3): Vector3 {
  return [value.x, value.y, value.z];
}

function direction(anchor: Anchor): ThreeVector3 {
  return new ThreeVector3(...anchor.tangent).normalize();
}

function validateRequest(request: ConnectorRequest): void {
  if (request.id.length === 0) throw new Error("Course connector id must not be empty");
  if (request.toSlotIndex !== request.fromSlotIndex + 1) {
    throw new Error("Course connector Slots must be consecutive");
  }
  if (!Number.isFinite(request.incomingSpeed) || request.incomingSpeed < 0) {
    throw new Error("Course connector incoming speed must be finite and non-negative");
  }
  const coordinates = [
    ...request.start.position,
    ...request.start.tangent,
    ...request.end.position,
    ...request.end.tangent,
  ];
  if (!coordinates.every(Number.isFinite)) {
    throw new Error("Course connector Anchors must be finite");
  }
  if (request.end.position[1] >= request.start.position[1]) {
    throw new Error("Course connector must descend continuously");
  }
}

function routePoints(request: ConnectorRequest): readonly Vector3[] {
  const startDirection = direction(request.start);
  const endDirection = direction(request.end);
  const start = new ThreeVector3(...request.start.position);
  const end = new ThreeVector3(...request.end.position);
  if (startDirection.dot(endDirection) >= 0) {
    const seamLength = Math.min(
      SCALE.marbleRadius * 5,
      start.distanceTo(end) / 2.6,
      (start.y - end.y) / (2 * Math.max(0.001, -startDirection.y - endDirection.y)),
    );
    const entrySamples = startDirection.y < 0 ? 1 : 0;
    const exitSamples = endDirection.y < 0 ? 1 : 0;
    const curveStart = start.clone().addScaledVector(startDirection, entrySamples * seamLength);
    const curveEnd = end.clone().addScaledVector(endDirection, -exitSamples * seamLength);
    let controlReach = curveStart.distanceTo(curveEnd) / 3;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const firstControl = curveStart
        .clone()
        .add(startDirection.clone().multiplyScalar(controlReach));
      const secondControl = curveEnd.clone().sub(endDirection.clone().multiplyScalar(controlReach));
      const route = Array.from({ length: LINK_SAMPLES + 1 }, (_, index): Vector3 => {
        if (index === 0) return vector(start);
        if (index === LINK_SAMPLES) return vector(end);
        const t = (index - entrySamples) / (LINK_SAMPLES - entrySamples - exitSamples);
        const inverse = 1 - t;
        return vector(
          curveStart
            .clone()
            .multiplyScalar(inverse ** 3)
            .add(firstControl.clone().multiplyScalar(3 * inverse * inverse * t))
            .add(secondControl.clone().multiplyScalar(3 * inverse * t * t))
            .add(curveEnd.clone().multiplyScalar(t ** 3)),
        );
      });
      if (route.every((point, index) => index === 0 || point[1] < route[index - 1][1])) {
        return route;
      }
      controlReach /= 2;
    }
    throw new Error("Course connector tangent-matched link must descend continuously");
  }

  const drop = start.y - end.y;
  const turnReach = Math.max(MINIMUM_HAIRPIN_REACH, drop * HAIRPIN_REACH_PER_DROP);
  const outwardSign = Math.sign(startDirection.x) || 1;
  const sharedDepth = Math.abs(end.z - start.z) < 0.001;
  const planarRoute = Array.from({ length: HAIRPIN_SAMPLES + 1 }, (_, index): Vector3 => {
    const t = index / HAIRPIN_SAMPLES;
    return [
      start.x + (end.x - start.x) * t + outwardSign * turnReach * Math.sin(Math.PI * t),
      0,
      start.z +
        ((end.z - start.z) * (1 - Math.cos(Math.PI * t))) / 2 +
        (sharedDepth ? drop * 0.75 * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t) ** 2 : 0),
    ];
  });
  const planarDistances = [0];
  for (let index = 1; index < planarRoute.length; index += 1) {
    const previous = planarRoute[index - 1];
    const current = planarRoute[index];
    planarDistances.push(
      planarDistances[index - 1] + Math.hypot(current[0] - previous[0], current[2] - previous[2]),
    );
  }
  const planarLength = planarDistances.at(-1)!;

  const meanGrade = drop / planarLength;
  const relativeGrade = (tangent: ThreeVector3) =>
    Math.min(1.45, Math.max(0.65, -tangent.y / (Math.hypot(tangent.x, tangent.z) * meanGrade)));
  const entryGrade = relativeGrade(startDirection);
  const exitGrade = relativeGrade(endDirection);

  // Bound endpoint grades so the middle of a turn keeps a rolling descent.
  return planarRoute.map(([x, , z], index): Vector3 => {
    const t = planarDistances[index] / planarLength;
    const remaining = 1 - t;
    const descent =
      t * t * (3 - 2 * t) + entryGrade * t * remaining ** 2 - exitGrade * t * t * remaining;
    return [x, start.y - drop * descent, z];
  });
}

function physicalSegments(
  route: readonly Vector3[],
  railHeight: number,
): readonly ChannelSegment[] {
  const segmentIndices = route.slice(0, -1).map((_, index) => index);
  const overlap = SEGMENT_OVERLAP;
  return segmentIndices.map((routeIndex, physicalIndex) => {
    const start = new ThreeVector3(...route[routeIndex]);
    const end = new ThreeVector3(...route[routeIndex + 1]);
    const segmentDirection = end.clone().sub(start).normalize();
    if (physicalIndex > 0) {
      start.sub(segmentDirection.clone().multiplyScalar(overlap));
    }
    if (physicalIndex < segmentIndices.length - 1) {
      end.add(segmentDirection.clone().multiplyScalar(overlap));
    }
    return {
      start: vector(start),
      end: vector(end),
      width: SCALE.channelWidth,
      up: [0, 1, 0],
      railHeight,
    };
  });
}

interface ChannelColliders {
  readonly colliders: readonly ColliderSpec[];
  readonly bounds: { readonly min: Vector3; readonly max: Vector3 };
}

function smoothOpenChannelColliders(
  route: readonly Vector3[],
  start: Anchor,
  end: Anchor,
  railHeight: number,
  id: string,
  material: ColliderSpec["material"] = CONNECTOR_MATERIAL,
): ChannelColliders {
  // Meet the neighboring open contact surfaces exactly at their shared
  // Anchors. Extending this mesh beneath either neighbor creates two nearly
  // coplanar contacts; Rapier resolves both and visibly kicks a marble at an
  // otherwise tangent-continuous seam.
  const floorRoute: readonly Vector3[] = route.map((point): Vector3 => [...point]);

  const vertices: number[] = [];
  const floorIndices: number[] = [];
  const leftRailIndices: number[] = [];
  const rightRailIndices: number[] = [];
  floorRoute.forEach((point, index) => {
    const before = new ThreeVector3(...floorRoute[Math.max(0, index - 1)]);
    const after = new ThreeVector3(...floorRoute[Math.min(floorRoute.length - 1, index + 1)]);
    const tangent = after.sub(before).normalize();
    const worldUp = new ThreeVector3(0, 1, 0);
    const up =
      index <= 1
        ? new ThreeVector3(...start.up).normalize()
        : index >= floorRoute.length - 2
          ? new ThreeVector3(...end.up).normalize()
          : worldUp
              .clone()
              .sub(tangent.clone().multiplyScalar(worldUp.dot(tangent)))
              .normalize();
    const lateral = up.clone().cross(tangent).normalize();
    const center = new ThreeVector3(...point).add(up.clone().multiplyScalar(FLOOR_THICKNESS / 2));
    const floorLeft = center.clone().sub(lateral.clone().multiplyScalar(SCALE.channelWidth / 2));
    const floorRight = center.clone().add(lateral.multiplyScalar(SCALE.channelWidth / 2));
    const wallOffset = up.clone().multiplyScalar(railHeight);
    const wallLeftTop = floorLeft.clone().add(wallOffset);
    const wallRightTop = floorRight.clone().add(wallOffset);
    [floorLeft, floorRight, wallLeftTop, wallRightTop].forEach((vertex) =>
      vertices.push(vertex.x, vertex.y, vertex.z),
    );
  });

  const addQuad = (indices: number[], a: number, b: number, nextA: number, nextB: number) => {
    indices.push(nextA, b, a, nextA, nextB, b);
  };
  for (let index = 0; index < floorRoute.length - 1; index += 1) {
    const current = index * 4;
    const next = current + 4;
    addQuad(floorIndices, current, current + 1, next, next + 1);
    addQuad(rightRailIndices, current + 1, current + 3, next + 1, next + 3);
    addQuad(leftRailIndices, current + 2, current, next + 2, next);
  }
  const coordinates = (axis: 0 | 1 | 2) => vertices.filter((_, index) => index % 3 === axis);
  const collider = (part: string, indices: readonly number[]): ColliderSpec => ({
    id: `${id}-${part}`,
    shape: { kind: "trimesh", vertices, indices },
    position: [0, 0, 0],
    rotation: [0, 0, 0, 1],
    material,
  });
  return {
    // Keep the concave floor-to-rail creases out of Rapier's internal-edge
    // smoothing. In one trimesh, FIX_INTERNAL_EDGES blends that intentional
    // 90-degree crease into an upward-facing ramp during a fast hairpin hit.
    colliders: [
      collider("floor", floorIndices),
      collider("rail-left", leftRailIndices),
      collider("rail-right", rightRailIndices),
    ],
    bounds: {
      min: [Math.min(...coordinates(0)), Math.min(...coordinates(1)), Math.min(...coordinates(2))],
      max: [Math.max(...coordinates(0)), Math.max(...coordinates(1)), Math.max(...coordinates(2))],
    },
  };
}

export function buildCourseConnector(request: ConnectorRequest): CourseConnector {
  validateRequest(request);
  const route = routePoints(request);
  const isHairpin = direction(request.start).dot(direction(request.end)) < 0;
  const railHeight = Math.max(
    isHairpin ? Math.max(GOVERNOR_CLEARANCE + FLOOR_THICKNESS, RAIL_HEIGHT) : RAIL_HEIGHT,
    (request.incomingSpeed * request.incomingSpeed) / (2 * GRAVITY_MAGNITUDE) +
      SCALE.marbleRadius * 2,
  );
  const channel = buildChannel(physicalSegments(route, railHeight), CONNECTOR_MATERIAL, request.id);
  // The open swept mesh removes the old closed hairpin roof, while the
  // zero-restitution track material prevents sampled surface normals from
  // becoming visible rebound kicks.
  const smoothChannel = smoothOpenChannelColliders(
    route,
    request.start,
    request.end,
    railHeight,
    `${request.id}-continuous-channel`,
    CONNECTOR_MATERIAL,
  );
  const extraBounds = [smoothChannel.bounds];
  const bounds = extraBounds.reduce(
    (current, partBounds) => ({
      min: current.min.map((value, axis) =>
        Math.min(value, partBounds.min[axis]),
      ) as unknown as Vector3,
      max: current.max.map((value, axis) =>
        Math.max(value, partBounds.max[axis]),
      ) as unknown as Vector3,
    }),
    channel.bounds,
  );
  const spec: Spec = {
    colliders: smoothChannel.colliders,
    visuals: channel.visuals,
    footprint: {
      cells: [],
      entry: { ...channel.entry, position: request.start.position },
      exit: { ...channel.exit, position: request.end.position },
      route,
      bounds,
    },
  };
  return Object.freeze({
    id: request.id,
    fromSlotIndex: request.fromSlotIndex,
    toSlotIndex: request.toSlotIndex,
    spec,
  });
}
