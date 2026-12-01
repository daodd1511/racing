import type { Role } from "../modules/types";
import { createSeededRandom, deriveRaceSeed } from "../race/random";
import { COURSE_MODULES, courseModulesByRole } from "./courseModules";
import type { ArcSlot } from "./types";

export const COURSE_ROWS = 4;
export const COURSE_COLUMNS = 8;
const priorityObstacles = ["pin-field", "spillway-bowl", "switchback-fork"];
export const COURSE_OBSTACLES: readonly string[] = Object.freeze([
  ...priorityObstacles,
  "whoops",
  "staircase",
]);

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

export function randomizedArc(seed: number): readonly ArcSlot[] {
  const random = createSeededRandom(deriveRaceSeed(seed, "course-obstacles"));
  const slots: ArcSlot[] = [];
  let previous: string | undefined;
  for (let row = 0; row < COURSE_ROWS; row++) {
    const obstacles = shuffle([...COURSE_OBSTACLES], random);
    if (obstacles[0] === previous) [obstacles[0], obstacles[1]] = [obstacles[1], obstacles[0]];
    for (const extra of shuffle([...priorityObstacles], random).slice(0, 2)) {
      const gaps = Array.from({ length: obstacles.length + 1 }, (_, i) => i).filter(
        (i) => (i === 0 ? previous : obstacles[i - 1]) !== extra && obstacles[i] !== extra,
      );
      obstacles.splice(gaps[Math.floor(random() * gaps.length)], 0, extra);
    }
    previous = obstacles.at(-1);
    if (row === 0) obstacles.unshift("start");
    if (row === COURSE_ROWS - 1) obstacles.push("finish");
    const direction = row % 2 === 0 ? "right" : "left";
    obstacles.forEach((id, offset) => {
      const column = direction === "right" ? offset : obstacles.length - 1 - offset;
      const placement = { slotIndex: slots.length, row, column, direction } as const;
      if (id === "start" || id === "finish") slots.push(Object.freeze({ ...placement, kind: id }));
      else {
        const module = COURSE_MODULES.find((module) => module.id === id);
        if (!module) throw new Error(`Unknown Course obstacle ${id}`);
        slots.push(
          Object.freeze({ ...placement, kind: "module", role: module.role, fixedModuleId: id }),
        );
      }
    });
  }
  return Object.freeze(slots);
}

export const ARC = randomizedArc(0);

const ROLE_ORDER: readonly Role[] = ["accel", "scatter", "shuffle", "sort"];

export type RoleSelection = Readonly<Record<Role, string>>;

function moduleIds(role: Role): readonly string[] {
  const ids = courseModulesByRole(role).map(({ id }) => id);
  if (ids.length === 0) {
    throw new Error(`Role ${role} has no registered Module`);
  }
  return ids;
}

export function enumerateRoleSelections(): readonly RoleSelection[] {
  let selections: readonly Partial<Record<Role, string>>[] = [Object.freeze({})];

  for (const role of ROLE_ORDER) {
    selections = selections.flatMap((selection) =>
      moduleIds(role).map((moduleId) => Object.freeze({ ...selection, [role]: moduleId })),
    );
  }

  return Object.freeze(selections as readonly RoleSelection[]);
}

export function selectRoleModules(seed: number): RoleSelection {
  const random = createSeededRandom(deriveRaceSeed(seed, "course"));
  const selection = {} as Record<Role, string>;

  for (const role of ROLE_ORDER) {
    const ids = moduleIds(role);
    selection[role] = ids[Math.floor(random() * ids.length)];
  }

  return Object.freeze(selection);
}
