import { useEffect, useRef } from "react";
import type { createPlayback } from "./raceRecording";
import "./finishReplay.css";

export function FinishReplay({
  playback,
  name,
  onClose,
}: {
  playback: ReturnType<typeof createPlayback>;
  name: string;
  onClose: () => void;
}) {
  const bar = useRef<HTMLProgressElement>(null);
  useEffect(() => {
    let id = 0;
    let start: number | undefined;
    function step(now: number) {
      start ??= now;
      const seconds = (now - start) / 2000;
      playback.seek(seconds);
      if (bar.current) bar.current.value = seconds;
      if (seconds < playback.duration + 0.3) id = requestAnimationFrame(step);
      else onClose();
    }
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    id = requestAnimationFrame(step);
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", key);
    };
  }, [playback, onClose]);
  return (
    <aside className="finish-replay" aria-label="Finish replay">
      <div>
        <span>Replay · ½ speed</span>
        <strong>{name}</strong>
      </div>
      <button type="button" onClick={onClose}>
        Back to result
      </button>
      <progress ref={bar} aria-label="Replay progress" value={0} max={playback.duration} />
    </aside>
  );
}
