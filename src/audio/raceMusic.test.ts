import { describe, expect, it } from "vitest";

import { RACE_MUSIC_TRACKS, selectRaceMusicTrack } from "./raceMusic";

describe("raceMusic", () => {
  it("contains only the two selected tracks", () => {
    expect(RACE_MUSIC_TRACKS.map((track) => track.id)).toEqual(["downhill-drive", "final-lap"]);
  });

  it("alternates tracks deterministically from the Race seed", () => {
    expect(selectRaceMusicTrack(8).id).toBe("downhill-drive");
    expect(selectRaceMusicTrack(9).id).toBe("final-lap");
    expect(selectRaceMusicTrack(10).id).toBe("downhill-drive");
  });
});
