import { Stats } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import {
  lazy,
  Suspense,
  StrictMode,
  useMemo,
  useState,
  type ReactNode,
  type ChangeEvent,
} from "react";
import { createRoot } from "react-dom/client";

import { MODULE_IDS } from "../assets/settings";
import { COURSE_OBSTACLES } from "../course/arc";
import type { ModuleSettings } from "../assets/types";
import { useAuthoredAssets } from "../assets/render/useAuthoredAssets";
import { AssetComparison, type ComparisonSource } from "./AssetComparison";
import { assembleCourse } from "../course/assembleCourse";
import { CourseScene } from "../course/render/CourseScene";
import { CourseMinimap } from "../race/CourseMinimap";
import { DecisiveCamera } from "../race/DecisiveCamera";
import { startingGridTransforms } from "../race/startAssignment";
import { LiveRace } from "../race/LiveRace";
import type { RaceOutcome, RaceSnapshot } from "../race/liveTypes";
import { createMarbleStyles } from "../render/marbleStyles";
import type { CameraMode, SelectionMode } from "../race/types";
import "../styles/course.css";

const courseModuleIds = MODULE_IDS.filter((id) => COURSE_OBSTACLES.includes(id));
const ModuleTuningPanel = import.meta.env.DEV
  ? lazy(() =>
      import("./ModuleTuningPanel").then((module) => ({ default: module.ModuleTuningPanel })),
    )
  : null;

export const FIXED_ROSTER = Object.freeze([
  "Avery",
  "Blake",
  "Casey",
  "Devon",
  "Emery",
  "Finley",
  "Gray",
  "Harper",
  "Indigo",
  "Jules",
  "Kai",
  "Logan",
  "Morgan",
  "Noel",
  "Oakley",
]);

function validSeed(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

export function raceStatus(snapshot: RaceSnapshot | null, outcome: RaceOutcome | null): string {
  if (outcome?.kind === "completed") {
    return `Completed in ${outcome.elapsedSeconds.toFixed(2)} seconds`;
  }
  if (outcome?.kind === "watchdog") {
    return `Watchdog at ${outcome.elapsedSeconds.toFixed(2)} seconds; ${outcome.unfinishedMarbleIndices.length} unfinished`;
  }
  return snapshot ? `Racing — ${snapshot.elapsedSeconds.toFixed(2)} seconds` : "Ready to race";
}

export interface CourseControlsProps {
  readonly children?: ReactNode;
  readonly disabled?: boolean;
  readonly seed: number;
  readonly selectionMode: SelectionMode;
  readonly onSeedChange: (seed: number) => void;
  readonly onSelectionModeChange: (selectionMode: SelectionMode) => void;
  readonly onStart: () => void;
}

export function CourseControls({
  children,
  disabled = false,
  seed,
  selectionMode,
  onSeedChange,
  onSelectionModeChange,
  onStart,
}: CourseControlsProps) {
  function handleSeedChange(event: ChangeEvent<HTMLInputElement>): void {
    const next = Number(event.target.value);
    if (validSeed(next)) onSeedChange(next);
  }

  function handleSelectionModeChange(event: ChangeEvent<HTMLSelectElement>): void {
    onSelectionModeChange(event.target.value as SelectionMode);
  }

  return (
    <section aria-label="Course race controls" className="course-preview__controls">
      <label>
        Seed
        <input min="0" onChange={handleSeedChange} step="1" type="number" value={seed} />
      </label>
      <label>
        Selection mode
        <select onChange={handleSelectionModeChange} value={selectionMode}>
          <option value="first">First finisher</option>
          <option value="last">Last finisher</option>
        </select>
      </label>
      {children}
      <button disabled={disabled} onClick={onStart} type="button">
        Start or restart
      </button>
    </section>
  );
}

export function CoursePreview() {
  const [appliedSettings, setAppliedSettings] = useState<ModuleSettings | null>(null);
  const [pendingUsesAppliedSettings, setPendingUsesAppliedSettings] = useState(false);
  const [pendingSource, setPendingSource] = useState<ComparisonSource>("legacy");
  const [activeSource, setActiveSource] = useState<ComparisonSource>("legacy");
  const [assemblyError, setAssemblyError] = useState<string | null>(null);
  const assets = useAuthoredAssets(pendingSource === "authored" || activeSource === "authored");
  const [cameraMode, setCameraMode] = useState<CameraMode>("close-up");
  const [pendingSeed, setPendingSeed] = useState(7);
  const [pendingSelectionMode, setPendingSelectionMode] = useState<SelectionMode>("last");
  const [activeSeed, setActiveSeed] = useState(7);
  const [activeSelectionMode, setActiveSelectionMode] = useState<SelectionMode>("last");
  const [runNumber, setRunNumber] = useState(0);
  const [snapshot, setSnapshot] = useState<RaceSnapshot | null>(null);
  const [outcome, setOutcome] = useState<RaceOutcome | null>(null);
  const [course, setCourse] = useState(() => assembleCourse(7));
  const request = useMemo(
    () => ({ seed: activeSeed, roster: FIXED_ROSTER, selectionMode: activeSelectionMode }),
    [activeSeed, activeSelectionMode],
  );
  const marbleStyles = useMemo(() => createMarbleStyles(FIXED_ROSTER.length), []);

  const stagedMarbleTransforms = useMemo(
    () => startingGridTransforms(course, request.seed, request.roster.length),
    [course, request],
  );
  function handleSnapshot(next: RaceSnapshot): void {
    setSnapshot((previous) =>
      previous === null ||
      next.elapsedSeconds < previous.elapsedSeconds ||
      next.elapsedSeconds - previous.elapsedSeconds >= 0.1
        ? next
        : previous,
    );
  }

  function startRace(): void {
    if (pendingSource === "authored" && assets.state.status !== "ready") return;
    try {
      const next = assembleCourse(pendingSeed, {
        source: pendingSource,
        ...(pendingSource === "authored" && pendingUsesAppliedSettings && appliedSettings
          ? { settings: appliedSettings }
          : {}),
      });
      setCourse(next);
    } catch (error) {
      setAssemblyError(error instanceof Error ? error.message : String(error));
      return;
    }
    setAssemblyError(null);
    setActiveSource(pendingSource);
    if (!pendingUsesAppliedSettings) setAppliedSettings(null);
    setActiveSeed(pendingSeed);
    setActiveSelectionMode(pendingSelectionMode);
    setSnapshot(null);
    setOutcome(null);
    setRunNumber((previous) => previous + 1);
  }

  function applySettings(settings: ModuleSettings): void {
    const next = assembleCourse(activeSeed, { source: "authored", settings });
    setCourse(next);
    setAppliedSettings(settings);
    setPendingUsesAppliedSettings(true);
    setPendingSource("authored");
    setActiveSource("authored");
    setSnapshot(null);
    setOutcome(null);
    setAssemblyError(null);
    setRunNumber((previous) => previous + 1);
  }

  return (
    <main className="course-preview">
      <header className="course-preview__header">
        <div>
          <p className="course-preview__eyebrow">Development harness</p>
          <h1>Course review</h1>
          <p>
            Active source: {activeSource === "authored" ? "Blender assets" : "Original baseline"}.
            Apply the selected source with Start or restart.
          </p>
          {assemblyError && (
            <p role="alert">
              Could not assemble selected Course: {assemblyError}. The previous Course remains
              active.
            </p>
          )}
        </div>
        <p aria-live="polite" className="course-preview__status" role="status">
          {raceStatus(snapshot, outcome)}
        </p>
      </header>
      <CourseControls
        disabled={pendingSource === "authored" && assets.state.status !== "ready"}
        onSeedChange={setPendingSeed}
        onSelectionModeChange={setPendingSelectionMode}
        onStart={startRace}
        seed={pendingSeed}
        selectionMode={pendingSelectionMode}
      >
        {import.meta.env.DEV && (
          <AssetComparison
            source={pendingSource}
            onChange={(source) => {
              setPendingSource(source);
              setPendingUsesAppliedSettings(false);
            }}
            state={assets.state}
            onRetry={() => {
              void assets.retry();
            }}
          />
        )}
        <label>
          Camera
          <select
            value={cameraMode}
            onChange={(event) => setCameraMode(event.target.value as CameraMode)}
          >
            <option value="close-up">Close up</option>
            <option value="broadcast">Broadcast</option>
          </select>
        </label>
      </CourseControls>
      <section aria-label="Live Course" className="course-preview__stage">
        <Canvas dpr={[1, 1.25]} camera={{ fov: 42, position: [0, 0, 6] }}>
          {import.meta.env.DEV && <Stats showPanel={0} />}
          <color attach="background" args={["#afc8d1"]} />
          <fog attach="fog" args={["#afc8d1", 18, 58]} />
          <hemisphereLight args={["#fff6de", "#637766", 1.1]} />
          <ambientLight intensity={0.8} />
          <directionalLight castShadow intensity={1.8} position={[4, 8, 6]} />
          {(activeSource !== "authored" || assets.state.status === "ready") && (
            <LiveRace
              key={runNumber}
              course={course}
              request={request}
              onOutcome={setOutcome}
              onSnapshot={handleSnapshot}
            >
              {({ frameRef }) => (
                <>
                  <CourseScene
                    course={course}
                    marbleStyles={marbleStyles}
                    frameRef={frameRef}
                    stagedMarbleTransforms={stagedMarbleTransforms}
                  />
                  <DecisiveCamera course={course} frameRef={frameRef} mode={cameraMode} />
                </>
              )}
            </LiveRace>
          )}
        </Canvas>
      </section>
      <section aria-label="Course overview" className="course-preview__overview">
        {import.meta.env.DEV && ModuleTuningPanel && (
          <Suspense fallback={<p>Loading tuning controls…</p>}>
            <ModuleTuningPanel
              moduleIds={courseModuleIds}
              applied={appliedSettings}
              onApply={applySettings}
            />
          </Suspense>
        )}
        <CourseMinimap
          board={course.board}
          course={course}
          marbleStyles={marbleStyles}
          roster={FIXED_ROSTER}
          snapshot={snapshot}
        />
        <ol aria-label="Fixed roster" className="course-preview__roster">
          {FIXED_ROSTER.map((name, marbleIndex) => (
            <li key={name}>
              <span aria-hidden="true">{marbleIndex + 1}</span>
              {name}
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

const root = document.querySelector<HTMLDivElement>("#app");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <CoursePreview />
    </StrictMode>,
  );
}
