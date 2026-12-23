import downhillDriveUrl from "../assets/audio/downhill-drive.mp3";
import finalLapUrl from "../assets/audio/final-lap.mp3";

export interface RaceMusicTrack {
  readonly id: "downhill-drive" | "final-lap";
  readonly title: string;
  readonly artist: string;
  readonly url: string;
}

export const RACE_MUSIC_TRACKS: readonly RaceMusicTrack[] = Object.freeze([
  Object.freeze({
    id: "downhill-drive",
    title: "Downhill Drive",
    artist: "Marble Mayhem",
    url: downhillDriveUrl,
  }),
  Object.freeze({
    id: "final-lap",
    title: "Final Lap",
    artist: "Marble Mayhem",
    url: finalLapUrl,
  }),
]);

export function selectRaceMusicTrack(seed: number): RaceMusicTrack {
  return RACE_MUSIC_TRACKS[seed % RACE_MUSIC_TRACKS.length] ?? RACE_MUSIC_TRACKS[0];
}
