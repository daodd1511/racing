import type { PickerSettingsV1 } from "./types";

export interface RaceConfig {
  readonly resultLabel: string;
  readonly maximumRosterSize: number;
  readonly maximumSimulationSeconds: number;
  readonly fixedTimeStepSeconds: number;
  readonly retryLimit: number;
  readonly marbleRadius: number;
}

export const DEFAULT_RACE_CONFIG: RaceConfig = Object.freeze({
  resultLabel: "Winner",
  maximumRosterSize: 15,
  maximumSimulationSeconds: 300,
  fixedTimeStepSeconds: 1 / 60,
  retryLimit: 24,
  marbleRadius: 0.35,
});

export const DEFAULT_PICKER_SETTINGS: PickerSettingsV1 = Object.freeze({
  selectionMode: "first",
});

export const ROW_COUNTS = [1, 2, 3, 4, 5] as const;
export type RowCount = (typeof ROW_COUNTS)[number];
export const DEFAULT_ROWS: RowCount = 3;

export function raceTimeoutSeconds(rows: number): number {
  return (DEFAULT_RACE_CONFIG.maximumSimulationSeconds * rows) / DEFAULT_ROWS;
}
