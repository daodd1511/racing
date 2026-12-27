import { DEFAULT_ROWS, ROW_COUNTS, type RowCount } from "../race/config";
import type { Role } from "../modules/types";
import { createSeededRandom, deriveRaceSeed } from "../race/random";
import { COURSE_MODULES, courseModulesByRole } from "./courseModules";
import type { ArcSlot } from "./types";

/** Spillway bowls in each row, top to bottom. Bowls open the largest gaps in the
 * field, so a row never has fewer than the row above it. Three is the most a row
 * can hold without placing two side by side or one directly before Finish. */
export const BOWLS_PER_ROW: readonly number[] = Object.freeze([1, 2, 2]);
export const COURSE_ROWS = DEFAULT_ROWS;
export const COURSE_COLUMNS = 8;
const BOWL_ID = "spillway-bowl";

export const COURSE_OBSTACLES: readonly string[] = Object.freeze([
  "whirligig",
  "wrecking-bells",
  "undertow",
  "gambit",
  "newton",
  "whirlpool",
  "final-crossing",
  "chute",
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

function randomizedRow(row: number, rows: RowCount, random: () => number): string[] {
  if (row === 0) {
    const [early, late] = shuffle(["wrecking-bells", "undertow"], random);
    return ["whirligig", "gambit", early, "switchback-fork", BOWL_ID, late, "chute"];
  }
  if (row < rows - 1 && row === 2) {
    const [early, late] = shuffle(["whirligig", "undertow"], random);
    return ["gambit", BOWL_ID, early, "switchback-fork", late, BOWL_ID, "chute"];
  }
  if (row < rows - 1 && row === 3) {
    const [early, late] = shuffle(["newton", "wrecking-bells"], random);
    return ["whirlpool", early, BOWL_ID, "switchback-fork", late, BOWL_ID, "undertow"];
  }
  if (row < rows - 1) {
    const [early, late] = shuffle(["wrecking-bells", "undertow"], random);
    return [BOWL_ID, "newton", early, "switchback-fork", "whirlpool", BOWL_ID, late];
  }
  const [early, late] = shuffle(["whirligig", "undertow"], random);
  const breaks = shuffle([BOWL_ID, BOWL_ID, "switchback-fork"], random);
  return [breaks[0], early, breaks[1], late, breaks[2], "wrecking-bells", "final-crossing"];
}

export function randomizedArc(seed: number, rows: RowCount = DEFAULT_ROWS): readonly ArcSlot[] {
  const random = createSeededRandom(deriveRaceSeed(seed, "course-obstacles"));
  const slots: ArcSlot[] = [];

  if (!ROW_COUNTS.includes(rows)) throw new RangeError("Course requires 1–5 rows");
  for (let row = 0; row < rows; row++) {
    const obstacles =
      rows === 1
        ? [
            "whirligig",
            "gambit",
            random() < 0.5 ? "newton" : "undertow",
            BOWL_ID,
            "wrecking-bells",
            "final-crossing",
          ]
        : randomizedRow(row, rows, random);

    if (row === 0) obstacles.unshift("start");
    if (row === rows - 1) obstacles.push("finish");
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
