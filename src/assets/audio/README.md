# Race music

Both tracks are original to Marble Mayhem. `scripts/audio/` synthesizes them from code, without
samples or third-party recordings.

- `downhill-drive.mp3`: "Downhill Drive," 150 BPM in D minor.
- `final-lap.mp3`: "Final Lap," 160 BPM in E minor.

To change a track, edit `scripts/audio/raceTracks.ts`, then run `pnpm music:render`. The command
requires `ffmpeg` and overwrites both files.
