import type { RowCount } from "./config";
import type { Quaternion, SelectionMode, Vector3 } from "./types";

export interface RaceRequest {
  readonly task?: string;
  readonly rows?: RowCount;
  readonly seed: number;
  readonly roster: readonly string[];
  readonly selectionMode: SelectionMode;
}

export interface MarbleTransform extends BodyTransform {
  readonly marbleIndex: number;
}

export interface BodyTransform {
  readonly position: Vector3;
  readonly rotation: Quaternion;
}

export interface RaceContactEvent {
  readonly elapsedSeconds: number;
  readonly marbleIndices: readonly number[];
  readonly impulse: number;
}

export interface RaceSnapshot {
  readonly finishOrder?: readonly number[];
  readonly elapsedSeconds: number;
  readonly pendulums?: readonly BodyTransform[];
  readonly marbleTransforms: readonly MarbleTransform[];
  readonly ranking: readonly number[];
  readonly decisiveMarbleIndex: number;
  readonly passedCheckpoints: readonly number[];
  readonly splitTimes: readonly (readonly (number | null)[])[];
}

export type RaceOutcome =
  | {
      readonly kind: "completed";
      readonly seed: number;
      readonly selectedMarbleIndex: number;
      readonly finishOrder: readonly number[];
      readonly finalRanking: readonly number[];
      readonly elapsedSeconds: number;
    }
  | {
      readonly kind: "watchdog";
      readonly seed: number;
      readonly unfinishedMarbleIndices: readonly number[];
      readonly elapsedSeconds: number;
    };

/** Direct presentation channel; replaced when the Course or request changes. */
export interface RaceFrameRef {
  current: RaceSnapshot | null;
  interpolation?: {
    previous: RaceSnapshot;
    recovered: readonly number[];
    alpha: number;
  };
}
