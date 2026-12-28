import { floor, rig, type Ride } from "../modules/rides";
import { gambit, crossing, newton, whirlpool } from "../modules/raceObstacles";
import { buildChannel, FLOOR_THICKNESS } from "../modules/geometry/channel";
import { transformForAnchor, type ModuleAnchor } from "../modules/kinematics";
import {
  LENGTH,
  PITCH,
  mechanism,
  undertow,
  whirligig,
  wreckingBells,
} from "../modules/mechanisms";
import type { RegisteredModule } from "../modules/registry";
import type { Anchor, ColliderSpec, Role, Spec, VisualSpec } from "../modules/types";
import { SCALE } from "../race/scale";

function deckFrame(entry: Anchor, floor: ColliderSpec): ModuleAnchor {
  const [x, y, z] = entry.position;
  const [ux, uy, uz] = entry.up;
  const h = FLOOR_THICKNESS / 2;
  return { position: [x + h * ux, y + h * uy, z + h * uz], rotation: floor.rotation };
}

function movingModule(
  id: string,
  name: string,
  role: Role,
  assemble: (deck: ReturnType<typeof mechanism>, width: number) => void,
  customFloor = false,
): RegisteredModule {
  const deck = mechanism();
  assemble(deck, SCALE.channelWidth);
  const frames = new WeakMap<Spec, { anchor: ModuleAnchor; prefix: string }>();
  return {
    id,
    role,
    meta: { name, params: { fields: [] } },
    course: { defaults: {} },
    buildSpec() {
      const { colliders, visuals, entry, exit, route, bounds } = buildChannel(
        [
          {
            start: [0, 0, 0],
            end: [0, -LENGTH * Math.sin(PITCH), LENGTH * Math.cos(PITCH)],
            width: SCALE.channelWidth,
            railHeight: 0.32,
          },
        ],
        { friction: SCALE.defaultFriction, restitution: 0 },
        "",
        { openContactSurfaces: true },
      );
      const anchor = deckFrame(entry, colliders[0]);
      function place<T extends ColliderSpec | VisualSpec>(part: T) {
        return { ...part, ...transformForAnchor(part, anchor) };
      }
      return {
        colliders: [
          ...colliders.filter((c) => !customFloor || c.id !== "floor"),
          ...deck.colliders.map(place),
        ],
        visuals: [
          ...visuals.filter((c) => !customFloor || c.id !== "floor"),
          ...deck.visuals.map(place),
        ],
        footprint: { cells: [], entry, exit, route, bounds },
        ...(id === "trapdoor"
          ? {
              recoveryBoxes: [
                {
                  position: transformForAnchor(
                    { id: "recess", position: [0, -0.0295, 0.94] },
                    anchor,
                  ).position!,
                  rotation: colliders[0].rotation,
                  halfExtents: [SCALE.channelWidth / 2, 0.0295, 0.43] as const,
                },
              ],
            }
          : {}),
      };
    },
    step(spec, seconds) {
      let frame = frames.get(spec);
      if (!frame) {
        const rail = leftRail(spec);
        frame = {
          anchor: deckFrame(spec.footprint.entry, rail),
          prefix: rail.id.slice(0, -"rail-left".length),
        };
        frames.set(spec, frame);
      }
      const { anchor, prefix } = frame;
      return deck
        .step(seconds)
        .map((transform) =>
          transformForAnchor({ ...transform, id: prefix + transform.id }, anchor),
        );
    },
  };
}

function leftRail(spec: Spec) {
  const rail = spec.colliders.find((c) => c.id === "rail-left" || c.id.endsWith(":rail-left"));
  if (!rail) throw new Error("Moving Module requires channel rails");
  return rail;
}
export function rideAnchor(spec: Spec) {
  return deckFrame(spec.footprint.entry, leftRail(spec));
}

export const raceRides = [
  ["escapement", "Escapement", "sort"],
  ["avalanche", "Avalanche", "scatter"],
  ["trapdoor", "Trapdoor", "shuffle"],
  ["tornado", "Tornado", "shuffle"],
  ["earthquake", "Earthquake", "scatter"],
  ["ferryman", "Ferryman", "sort"],
  ["black-ice", "Black Ice", "shuffle"],
] as const satisfies readonly [string, Exclude<Ride, "Catapult">, Role][];

export const movingModules = [
  movingModule("whirligig", "Whirligig", "shuffle", whirligig),
  movingModule("wrecking-bells", "Wrecking Bells", "sort", wreckingBells),
  movingModule("undertow", "The Undertow", "scatter", undertow),
  movingModule("gambit", "The Gambit", "sort", gambit),
  movingModule("newton", "The Newton", "scatter", newton),
  movingModule("whirlpool", "The Whirlpool", "shuffle", whirlpool),
  movingModule("final-crossing", "The Final Crossing", "shuffle", crossing),
  ...raceRides.map(([id, name, role]) => {
    const customFloor = name === "Ferryman" || name === "Trapdoor";
    return movingModule(
      id,
      name,
      role,
      (deck) => {
        if (customFloor) floor(deck, name, SCALE.channelWidth);
        rig(deck, name);
      },
      customFloor,
    );
  }),
];
