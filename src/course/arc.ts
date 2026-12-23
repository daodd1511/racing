import type { Role } from "../modules/types";
import { createSeededRandom, deriveRaceSeed } from "../race/random";
import { COURSE_MODULES, courseModulesByRole } from "./courseModules";
import type { ArcSlot } from "./types";

/** Spillway bowls in each row, top to bottom. Bowls open the largest gaps in the
 * field, so a row never has fewer than the row above it. Three is the most a row
 * can hold without placing two side by side or one directly before Finish. */
export const BOWLS_PER_ROW: readonly number[] = Object.freeze([1, 2, 2]);
export const COURSE_ROWS = BOWLS_PER_ROW.length;
export const COURSE_COLUMNS = 8;
const BOWL_ID = "spillway-bowl";
const MOVING = ["whirligig", "wrecking-bells", "undertow"];
export const COURSE_OBSTACLES: readonly string[] = Object.freeze([
  ...MOVING,
  "whoops",
  "switchback-fork",
  BOWL_ID,
]);

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function randomizedRow(row: number, previous: string | undefined, random: () => number): string[] {
  if (row === 0) {
    const [early, late] = shuffle(["wrecking-bells", "undertow"], random);
    return ["whirligig", "whoops", early, "switchback-fork", BOWL_ID, late, "switchback-fork"];
  }
  const last = row === COURSE_ROWS - 1;
  const moving = shuffle(
    MOVING.filter((id) => !last || id !== "wrecking-bells"),
    random,
  );
  const breaks = [...Array<string>(BOWLS_PER_ROW[row]).fill(BOWL_ID), "switchback-fork"];
  if (!last) breaks.push("whoops");
  do shuffle(breaks, random);
  while (breaks[0] === previous);
  if (last)
    return [breaks[0], moving[0], breaks[1], moving[1], breaks[2], "wrecking-bells", "whoops"];
  return [breaks[0], moving[0], breaks[1], moving[1], breaks[2], moving[2], breaks[3]];
}

export function randomizedArc(seed: number): readonly ArcSlot[] {
  const random = createSeededRandom(deriveRaceSeed(seed, "course-obstacles"));
  const slots: ArcSlot[] = [];
  let previous: string | undefined;
  for (let row = 0; row < COURSE_ROWS; row++) {
    const obstacles = randomizedRow(row, previous, random);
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
