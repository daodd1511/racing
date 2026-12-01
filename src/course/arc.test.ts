import { describe, expect, it } from "vitest";

import { createSeededRandom, deriveRaceSeed } from "../race/random";
import { ARC, randomizedArc, enumerateRoleSelections, selectRoleModules } from "./arc";

describe("ARC", () => {
  it("places seven full obstacles on each of four alternating rows", () => {
    expect(ARC).toHaveLength(30);
    expect(ARC[0].kind).toBe("start");
    expect(ARC.at(-1)?.kind).toBe("finish");
    for (let seed = 0; seed < 100; seed++) {
      const arc = randomizedArc(seed);
      const modules = arc.filter((slot) => slot.kind === "module");
      for (let i = 1; i < modules.length; i++)
        expect(modules[i].fixedModuleId).not.toBe(modules[i - 1].fixedModuleId);
      for (let row = 0; row < 4; row++) {
        const slots = arc.filter((slot) => slot.row === row);
        const ids = modules.filter((slot) => slot.row === row).map((slot) => slot.fixedModuleId);
        expect(ids).toHaveLength(7);
        expect(new Set(ids)).toEqual(
          new Set(["pin-field", "spillway-bowl", "switchback-fork", "staircase", "whoops"]),
        );
        const extras = ids.filter((id, index) => ids.indexOf(id) !== index);
        expect(new Set(extras).size).toBe(2);
        expect(
          extras.every((id) => ["pin-field", "spillway-bowl", "switchback-fork"].includes(id!)),
        ).toBe(true);
        expect(slots.every((slot) => slot.direction === (row % 2 === 0 ? "right" : "left"))).toBe(
          true,
        );
      }
    }
    expect(Object.isFrozen(ARC)).toBe(true);
    ARC.forEach((slot) => expect(Object.isFrozen(slot)).toBe(true));
  });
});

describe("Role selections", () => {
  it("enumerates the active Module combinations without accelerator Slots", () => {
    const selections = enumerateRoleSelections();
    expect(selections).toHaveLength(3);
    expect(new Set(selections.map((selection) => JSON.stringify(selection))).size).toBe(3);

    expect(ARC.some((slot) => slot.kind === "module" && slot.role === "accel")).toBe(false);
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
