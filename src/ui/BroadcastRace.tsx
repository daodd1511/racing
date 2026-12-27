import { Stats } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

import { CourseScene } from "../course/render/CourseScene";
import type { Course } from "../course/types";
import { CourseMinimap } from "../race/CourseMinimap";
import { DecisiveCamera } from "../race/DecisiveCamera";
import { LiveRace } from "../race/LiveRace";
import type {
  RaceFrameRef,
  RaceContactEvent,
  RaceOutcome,
  RaceRequest,
  RaceSnapshot,
} from "../race/liveTypes";
import type { CameraMode } from "../race/types";
import { startingGridTransforms } from "../race/startAssignment";
import { createMarbleStyles, marbleStripeBackground } from "../render/marbleStyles";
import { ThemeContext, THEMES } from "../render/theme";
import { raceCallout } from "./raceCommentary";
import "./broadcast.css";
import "./raceSelect.css";
import { formatRaceTime, Standings } from "./Standings";

const INITIAL_CAMERA = Object.freeze({ fov: 42, position: [0, 0, 6] as const });
const COUNTDOWN_STEP_MS = 750;
const TELEMETRY_STEP_SECONDS = 0.1;

function useRaceCountdown(seed: number, frozen: boolean): number {
  const [countdown, setCountdown] = useState(frozen ? -1 : 3);

  useEffect(() => {
    if (frozen) {
      setCountdown(-1);
      return;
    }

    setCountdown(3);
    const timers = [2, 1, 0, -1].map((value, index) =>
      window.setTimeout(() => setCountdown(value), COUNTDOWN_STEP_MS * (index + 1)),
    );
    return () => timers.forEach(window.clearTimeout);
  }, [frozen, seed]);

  return countdown;
}

export interface BroadcastRaceProps {
  readonly course: Course;
  readonly request: RaceRequest;
  readonly snapshot?: RaceSnapshot | null;
  readonly replayFrame?: RaceFrameRef;
  readonly frozen?: boolean;
  readonly cameraMode?: CameraMode;
  readonly onSnapshot?: (snapshot: RaceSnapshot) => void;
  readonly onContact?: (event: RaceContactEvent) => void;
  readonly onOutcome?: (outcome: RaceOutcome) => void;
}

export function BroadcastRace({
  course,
  request,
  snapshot: externalSnapshot,
  replayFrame,
  frozen = false,
  cameraMode: initialMode = "broadcast",
  onSnapshot,
  onContact,
  onOutcome,
}: BroadcastRaceProps) {
  useLayoutEffect(() => {
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
  }, [request.seed]);

  const theme = useContext(ThemeContext);
  const sky = THEMES.find(({ id }) => id === theme)?.sky ?? "#95d3e6";
  const [cameraMode, setCameraMode] = useState(initialMode);
  const [selected, setSelected] = useState<number | null>(null);
  const favorite = replayFrame ? null : selected;
  const [latestSnapshot, setLatestSnapshot] = useState<RaceSnapshot | null>(null);
  const telemetrySnapshotRef = useRef<RaceSnapshot | null>(null);
  const [marbleStyles] = useState(() => createMarbleStyles(request.roster.length));
  const [swatches] = useState(() =>
    marbleStyles.map(
      (style) =>
        ({
          "--swatch": marbleStripeBackground(style),
        }) as React.CSSProperties,
    ),
  );
  const stagedMarbleTransforms = startingGridTransforms(
    course,
    request.seed,
    request.roster.length,
  );
  const snapshot = externalSnapshot ?? latestSnapshot;
  const countdown = useRaceCountdown(request.seed, frozen || !!replayFrame);
  const raceStarted = frozen || countdown <= 0;
  const marbleNames =
    (cameraMode === "close-up" || favorite !== null) && raceStarted ? request.roster : undefined;
  const decisiveMarbleIndex = favorite ?? snapshot?.decisiveMarbleIndex ?? null;
  const rule = request.selectionMode === "first" ? "First finisher" : "Last finisher";
  const callout =
    snapshot && !frozen && countdown < 0 ? raceCallout(course, request, snapshot) : null;
  const remaining = request.roster.length - (snapshot?.finishOrder?.length ?? 0);
  const contender = request.selectionMode === "first" ? "Leader" : "Trailer";
  const autoLabel = `Tracking ${contender.toLowerCase()}`;
  const trackedName =
    decisiveMarbleIndex === null
      ? "Waiting for release"
      : (request.roster[decisiveMarbleIndex] ?? `Marble ${decisiveMarbleIndex + 1}`);
  const trackingLabel = favorite === null ? autoLabel : "Following";
  const courseContent =
    frozen || replayFrame ? (
      <>
        <CourseScene
          course={course}
          favorite={favorite}
          marbleNames={marbleNames}
          marbleStyles={marbleStyles}
          frameRef={replayFrame}
          snapshot={snapshot}
        />
        <DecisiveCamera
          course={course}
          favorite={favorite}
          mode={cameraMode}
          frameRef={replayFrame}
          snapshot={snapshot}
          startingGridSize={request.roster.length}
        />
      </>
    ) : raceStarted ? (
      <LiveRace
        course={course}
        onContact={onContact}
        onOutcome={onOutcome}
        onSnapshot={handleSnapshot}
        request={request}
      >
        {({ frameRef }) => (
          <>
            <CourseScene
              course={course}
              favorite={favorite}
              marbleNames={marbleNames}
              marbleStyles={marbleStyles}
              frameRef={frameRef}
              stagedMarbleTransforms={stagedMarbleTransforms}
            />
            <DecisiveCamera
              course={course}
              favorite={favorite}
              mode={cameraMode}
              frameRef={frameRef}
              startingGridSize={request.roster.length}
            />
          </>
        )}
      </LiveRace>
    ) : (
      <>
        <CourseScene
          course={course}
          marbleStyles={marbleStyles}
          favorite={favorite}
          marbleNames={favorite !== null ? request.roster : undefined}
          snapshot={null}
          stagedMarbleTransforms={stagedMarbleTransforms}
        />
        <DecisiveCamera
          course={course}
          favorite={favorite}
          mode={cameraMode}
          snapshot={null}
          startingGridSize={request.roster.length}
        />
      </>
    );

  function handleSnapshot(nextSnapshot: RaceSnapshot): void {
    onSnapshot?.(nextSnapshot);
    const previous = telemetrySnapshotRef.current;
    if (
      previous === null ||
      nextSnapshot.elapsedSeconds < previous.elapsedSeconds ||
      nextSnapshot.elapsedSeconds - previous.elapsedSeconds >= TELEMETRY_STEP_SECONDS
    ) {
      telemetrySnapshotRef.current = nextSnapshot;
      setLatestSnapshot(nextSnapshot);
    }
  }

  const view = (
    <section key="course" aria-label="Live Course" className="broadcast-race__course">
      <Canvas
        camera={INITIAL_CAMERA}
        dpr={[1, 1.25]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        {import.meta.env.DEV && <Stats showPanel={0} />}
        <color attach="background" args={[sky]} />
        <fog attach="fog" args={[sky, 9, 36]} />
        <hemisphereLight args={["#fff6de", "#637766", 1.1]} />
        <ambientLight intensity={1.05} />
        <directionalLight castShadow intensity={2.2} position={[4, 8, 8]} />
        {courseContent}
      </Canvas>
      {!replayFrame && (
        <>
          <div className="broadcast-race__tracking" aria-live="polite">
            <span>{trackingLabel}</span>
            <strong>{trackedName}</strong>
            {favorite !== null && snapshot && (
              <small>
                Position {snapshot.ranking.indexOf(favorite) + 1} / {request.roster.length}
              </small>
            )}
            {favorite !== null && (
              <small>
                {contender} · {request.roster[snapshot?.decisiveMarbleIndex ?? -1] ?? "Pending"}
              </small>
            )}
            {request.selectionMode === "last" && <small>{remaining} left to finish</small>}
          </div>
          {countdown >= 0 ? (
            <div aria-live="assertive" className="broadcast-race__countdown" role="status">
              <span>
                {rule} {request.task ? "gets the task" : "gets picked"}
              </span>
              {request.task && <b>{request.task}</b>}
              <div className="starting-lights" aria-hidden="true">
                {[3, 2, 1].map((light) => (
                  <i
                    key={light}
                    data-light={countdown === 0 ? "go" : countdown <= light ? "red" : "off"}
                  />
                ))}
              </div>
              <strong>{countdown === 0 ? "GO!" : countdown}</strong>
            </div>
          ) : null}
          <div className="race-callout" role="status">
            {callout}
          </div>
        </>
      )}
    </section>
  );
  if (replayFrame) return <main className="broadcast-race race-replay">{view}</main>;
  return (
    <main className="broadcast-race">
      <div className="race-hud">
        <header aria-label="Race telemetry" className="broadcast-race__telemetry">
          <p className="broadcast-race__live" data-state={countdown >= 0 ? "grid" : "live"}>
            <span>Race status</span>
            <strong>{countdown >= 0 ? "Starting grid" : "Live"}</strong>
          </p>
          <p>
            <span>Mode</span>
            <strong>{rule}</strong>
          </p>
          <p>
            <span>Simulation time</span>
            <strong>{formatRaceTime(snapshot?.elapsedSeconds ?? 0)}</strong>
          </p>
          <p>
            <span>{request.task ? "Task" : "Seed"}</span>
            <strong className={request.task ? "task-copy" : undefined} title={request.task}>
              {request.task || request.seed}
            </strong>
          </p>
        </header>
        <div className="race-controls">
          <select
            aria-label="Follow marble"
            className="race-select"
            style={favorite === null ? undefined : swatches[favorite]}
            value={favorite ?? ""}
            onChange={(event) =>
              setSelected(event.target.value === "" ? null : Number(event.target.value))
            }
          >
            <option value="">Auto · {contender}</option>
            {request.roster.map((name, index) => (
              <option key={index} value={index} style={swatches[index]}>
                {index + 1} · {name}
              </option>
            ))}
          </select>
          {favorite !== null && (
            <button type="button" onClick={() => setSelected(null)}>
              Auto
            </button>
          )}
          <button
            type="button"
            onClick={() => setCameraMode(cameraMode === "broadcast" ? "close-up" : "broadcast")}
          >
            {cameraMode === "broadcast" ? "Close up" : "Broadcast"}
          </button>
        </div>
      </div>
      {view}
      <aside aria-label="Broadcast information" className="broadcast-race__chrome">
        <CourseMinimap
          board={course.board}
          course={course}
          marbleStyles={marbleStyles}
          roster={request.roster}
          snapshot={snapshot}
        />
        <Standings
          favorite={favorite}
          onFollow={setSelected}
          course={course}
          marbleStyles={marbleStyles}
          roster={request.roster}
          selectionMode={request.selectionMode}
          snapshot={snapshot}
        />
      </aside>
    </main>
  );
}
