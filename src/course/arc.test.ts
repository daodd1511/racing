import { describe, expect, it } from "vitest";

import { createSeededRandom, deriveRaceSeed } from "../race/random";
import {
  ARC,
  BOWLS_PER_ROW,
  COURSE_ROWS,
  randomizedArc,
  enumerateRoleSelections,
  selectRoleModules,
} from "./arc";

describe("ARC", () => {
  it("places seven Modules on each of three alternating rows", () => {
    expect(ARC).toHaveLength(23);
    expect(ARC[0].kind).toBe("start");
    expect(ARC.at(-1)?.kind).toBe("finish");
    for (let seed = 0; seed < 100; seed++) {
      const arc = randomizedArc(seed);
      const modules = arc.filter((slot) => slot.kind === "module");
      for (let i = 1; i < modules.length; i++)
        expect(modules[i].fixedModuleId).not.toBe(modules[i - 1].fixedModuleId);
      for (let row = 0; row < COURSE_ROWS; row++) {
        const slots = arc.filter((slot) => slot.row === row);
        const ids = modules.filter((slot) => slot.row === row).map((slot) => slot.fixedModuleId);
        const count = (id: string) => ids.filter((candidate) => candidate === id).length;
        expect(ids).toHaveLength(7);
        expect(count("whoops")).toBe(0);
        expect(count("staircase")).toBe(0);
        expect(count("pin-field")).toBe(0);
        expect(count("spillway-bowl")).toBe(BOWLS_PER_ROW[row]);
        const distinct = ids.filter((id) => id !== "spillway-bowl");
        expect(new Set(distinct).size).toBe(distinct.length);
        if (row === 0) {
          expect(ids.slice(0, 2)).toEqual(["whirligig", "gambit"]);
          expect(ids).toEqual(
            expect.arrayContaining(["avalanche", "earthquake", "switchback-fork", "chute"]),
          );
        }
        if (row === 1)
          expect(ids).toEqual(
            expect.arrayContaining(["newton", "escapement", "ferryman", "whirlpool", "undertow"]),
          );
        if (row === COURSE_ROWS - 1) {
          expect(ids).toEqual(expect.arrayContaining(["black-ice", "tornado", "trapdoor"]));
          expect(ids.slice(-2)).toEqual(["wrecking-bells", "final-crossing"]);
        }
        expect(slots.every((slot) => slot.direction === (row % 2 === 0 ? "right" : "left"))).toBe(
          true,
        );
      }
    }
    expect(Object.isFrozen(ARC)).toBe(true);
    ARC.forEach((slot) => expect(Object.isFrozen(slot)).toBe(true));
  });
});

it("never gives a row fewer Spillway bowls than the row above it", () => {
  expect(BOWLS_PER_ROW).toEqual([1, 2, 2]);
  expect(BOWLS_PER_ROW).toEqual([...BOWLS_PER_ROW].sort((left, right) => left - right));
  expect(Math.max(...BOWLS_PER_ROW)).toBeLessThanOrEqual(3);
});

it("never places the Spillway bowl directly before Finish", () => {
  for (let seed = 0; seed < 1000; seed++) {
    const last = randomizedArc(seed).at(-2);
    expect(last?.kind === "module" && last.fixedModuleId).not.toBe("spillway-bowl");
  }
});

describe("Role selections", () => {
  it("enumerates the active Module combinations with a single acceleration section", () => {
    const selections = enumerateRoleSelections();
    expect(selections).toHaveLength(128);
    expect(new Set(selections.map((selection) => JSON.stringify(selection))).size).toBe(128);

    expect(ARC.filter((slot) => slot.kind === "module" && slot.role === "accel")).toHaveLength(1);
  });

  it("is deterministic and isolated from Start-substream draws", () => {
    const seed = 193;
    const expected = selectRoleModules(seed);
    const startRandom = createSeededRandom(deriveRaceSeed(seed, "start"));
    for (let draw = 0; draw < 100; draw += 1) {
      startRandom();
    }

    expect(selectRoleModules(seed)).toEqual(expected);
    expect(Object.isFrozen(expected)).toBe(true);
  });
});
