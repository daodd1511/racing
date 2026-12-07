import RAPIER from "@dimforge/rapier3d-compat";
import { it } from "vitest";
import { enumeratePhysicsValidatedSelections, runCourseRaceValidation } from "./validator/validateCourse";
it("dbg", async () => {
  await RAPIER.init();
  const out: string[] = [];
  const sels = enumeratePhysicsValidatedSelections();
  for (const seed of [0, 4]) {
    const t = performance.now();
    const r = runCourseRaceValidation(sels[0].selection, sels[0].shapeIndex, seed);
    out.push(`seed ${seed}: ${((performance.now() - t) / 1000).toFixed(1)}s wall, outcome ${JSON.stringify(r.outcome).slice(0,200)}, finish ${JSON.stringify(r.finishTimes)}`);
  }
  throw new Error(out.join("\n"));
}, 400000);
