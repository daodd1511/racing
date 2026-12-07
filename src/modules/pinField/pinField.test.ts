import { beforeAll, describe, expect, it } from "vitest";

import { pinField, type PinFieldParams } from "./index";
import { defaultParamValues } from "../params";
import { validateModule, type ValidationReport } from "../../validator/validateModule";
import { MINIMUM_VISIBLE_DISPLACEMENT_PER_SECOND } from "../../validator/metrics";

// Dwell range: a `scatter` Module isn't racing to a fast exit like the
// zigzag, but it isn't holding the field like a queue either. With alternating
// rail bumpers closing both straight bypass lanes, 5 rows measure p50 ~3.1s
// and p99 ~4.7s across the seed sweep below. Declared with margin, not pinned
// to those exact numbers.
const DWELL_P50_MAX_SECONDS = 4;
const DWELL_P99_MAX_SECONDS = 5.5;
// Shuffle is measured across races (see CONTEXT.md), so one race may keep
// its entry order. 20 seeds measure a mean of ~0.5 with one such race.
const MINIMUM_MEAN_SHUFFLE = 0.3;
const MAXIMUM_ORDER_PRESERVING_SEEDS = 1;

describe("pinField guardrails", () => {
  let report: ValidationReport;

  beforeAll(async () => {
    const params = defaultParamValues(pinField.meta.params) as unknown as PinFieldParams;
    report = await validateModule(pinField, params, {
      seedCount: 20,
      marbleCount: 5,
      maxSimulationSeconds: 6,
    });
  }, 30_000);

  it("zero stalls and visible motion across a 20-seed x 5-marble sweep", () => {
    expect(report.stalledMarbles).toBe(0);
    expect(report.minDisplacementPerSecond).toBeGreaterThan(
      MINIMUM_VISIBLE_DISPLACEMENT_PER_SECOND,
    );
    expect(report.dwellSecondsP50).not.toBeNull();
    expect(report.dwellSecondsP50 as number).toBeLessThan(DWELL_P50_MAX_SECONDS);
    expect(report.dwellSecondsP99 as number).toBeLessThan(DWELL_P99_MAX_SECONDS);
  });

  it("changes exit order across equivalent races", () => {
    expect(report.stalledMarbles).toBe(0);
    const coefficients = report.shuffleCoefficients;
    const mean = coefficients.reduce((sum, value) => sum + value, 0) / coefficients.length;
    expect(mean).toBeGreaterThanOrEqual(MINIMUM_MEAN_SHUFFLE);
    expect(coefficients.filter((value) => value === 0).length).toBeLessThanOrEqual(
      MAXIMUM_ORDER_PRESERVING_SEEDS,
    );
  });
});
