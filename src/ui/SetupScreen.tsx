import { useState } from "react";

import { DEFAULT_RACE_CONFIG, DEFAULT_ROWS, ROW_COUNTS, type RowCount } from "../race/config";
import type { CameraMode, SelectionMode } from "../race/types";

import { THEMES, type ThemeId } from "../render/theme";
import "./SetupScreen.css";
import "./raceSelect.css";

export interface SetupRaceInput {
  readonly rows: RowCount;
  readonly theme?: ThemeId;
  readonly roster: readonly string[];
  readonly selectionMode: SelectionMode;
  readonly cameraMode: CameraMode;
}

export interface SetupScreenProps {
  readonly initialRows?: RowCount;
  readonly initialTheme?: ThemeId;
  readonly roster: readonly string[];
  readonly selectionMode: SelectionMode;
  readonly cameraMode?: CameraMode;
  readonly onRosterChange: (roster: readonly string[]) => void;
  readonly onSelectionModeChange: (selectionMode: SelectionMode) => void;
  readonly onCameraModeChange?: (cameraMode: CameraMode) => void;
  readonly onStart: (input: SetupRaceInput) => void;
  readonly copyRoster?: (value: string) => Promise<void>;
}

function themeSwatch({ accent, trim, ink }: (typeof THEMES)[number]) {
  return {
    "--swatch": `linear-gradient(135deg, ${accent} 40%, ${trim} 40% 65%, ${ink} 65%)`,
  } as React.CSSProperties;
}

function CameraOption({
  mode,
  title,
  cameraMode,
  onCameraModeChange,
}: {
  readonly mode: CameraMode;
  readonly title: string;
  readonly cameraMode: CameraMode;
  readonly onCameraModeChange?: (cameraMode: CameraMode) => void;
}) {
  function handleChange(event: React.ChangeEvent<HTMLInputElement>): void {
    if (event.currentTarget.checked) {
      onCameraModeChange?.(mode);
    }
  }

  return (
    <label className="setup-screen__mode-option">
      <input
        checked={cameraMode === mode}
        name="camera-mode"
        onChange={handleChange}
        type="radio"
        value={mode}
      />
      <span className="setup-screen__mode-copy">
        <strong>{title}</strong>
      </span>
    </label>
  );
}

type CopyState = "idle" | "copied" | "unavailable";

function isValidRoster(roster: readonly string[]): boolean {
  return roster.length >= 1 && roster.length <= DEFAULT_RACE_CONFIG.maximumRosterSize;
}

export function parseRoster(value: string): readonly string[] {
  return Object.freeze(
    value
      .split(/\r?\n/)
      .map((name) => name.trim())
      .filter((name) => name.length > 0),
  );
}

function copyLabel(copyState: CopyState): string {
  switch (copyState) {
    case "copied":
      return "Copied";
    case "unavailable":
      return "Copy unavailable";
    case "idle":
      return "Copy list";
  }
}

export async function writeRosterToClipboard(value: string): Promise<void> {
  await navigator.clipboard.writeText(value);
}

function ModeOption({
  mode,
  title,
  selectionMode,
  onSelectionModeChange,
}: {
  readonly mode: SelectionMode;
  readonly title: string;
  readonly selectionMode: SelectionMode;
  readonly onSelectionModeChange: (selectionMode: SelectionMode) => void;
}) {
  function handleChange(event: React.ChangeEvent<HTMLInputElement>): void {
    if (event.currentTarget.checked) {
      onSelectionModeChange(mode);
    }
  }

  return (
    <label className="setup-screen__mode-option">
      <input
        checked={selectionMode === mode}
        name="selection-mode"
        onChange={handleChange}
        type="radio"
        value={mode}
      />
      <span className="setup-screen__mode-copy">
        <strong>{title}</strong>
      </span>
    </label>
  );
}

export function SetupScreen({
  roster,
  initialRows = DEFAULT_ROWS,
  initialTheme = "factory",
  selectionMode,
  cameraMode = "close-up",
  onRosterChange,
  onSelectionModeChange,
  onCameraModeChange,
  onStart,
  copyRoster = writeRosterToClipboard,
}: SetupScreenProps) {
  const [rows, setRows] = useState<RowCount>(initialRows);
  const [theme, setTheme] = useState(initialTheme);
  const [rosterInput, setRosterInput] = useState(() => roster.join("\n"));
  const [showValidation, setShowValidation] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const normalizedRoster = parseRoster(rosterInput);
  const validRoster = isValidRoster(normalizedRoster);
  const maximumRosterSize = DEFAULT_RACE_CONFIG.maximumRosterSize;
  const countText = `${normalizedRoster.length} / ${maximumRosterSize} marbles`;
  const validationMessage = `Add between 1 and ${maximumRosterSize} non-empty names.`;
  const copyButtonLabel = copyLabel(copyState);
  const fillRatio = Math.min(1, normalizedRoster.length / maximumRosterSize);

  function handleRosterChange(event: React.ChangeEvent<HTMLTextAreaElement>): void {
    const value = event.currentTarget.value;
    setRosterInput(value);
    setShowValidation(true);
    setCopyState("idle");
    onRosterChange(parseRoster(value));
  }

  function handleCopy(): void {
    if (!validRoster) {
      setShowValidation(true);
      return;
    }

    void copyRoster(normalizedRoster.join("\n")).then(
      () => setCopyState("copied"),
      () => setCopyState("unavailable"),
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setShowValidation(true);
    if (!validRoster) {
      return;
    }

    onStart({
      roster: normalizedRoster,
      selectionMode,
      cameraMode,
      rows,
      ...(theme !== "factory" && { theme }),
    });
  }

  return (
    <main className="setup-screen">
      <section aria-labelledby="setup-title" className="setup-screen__card">
        <div className="setup-screen__content">
          <h1 id="setup-title">Ready, set, pick.</h1>
          <form className="setup-screen__form" onSubmit={handleSubmit}>
            <div className="setup-screen__field">
              <label className="setup-screen__label" htmlFor="race-roster">
                Race Roster
              </label>
              <textarea
                aria-describedby="roster-count roster-validation"
                aria-invalid={showValidation && !validRoster}
                id="race-roster"
                maxLength={1200}
                name="roster"
                onChange={handleRosterChange}
                placeholder={"Avery\nBlake\nCasey"}
                rows={5}
                value={rosterInput}
              />
              <div className="setup-screen__roster-footer">
                <span className="setup-screen__count" id="roster-count">
                  <span aria-hidden="true" className="setup-screen__meter">
                    <span
                      className="setup-screen__meter-fill"
                      style={{ width: `${(fillRatio * 100).toFixed(1)}%` }}
                    />
                  </span>
                  {countText}
                </span>
                <button className="setup-screen__copy" onClick={handleCopy} type="button">
                  {copyButtonLabel}
                </button>
              </div>
            </div>
            <div className="setup-screen__settings">
              <fieldset className="setup-screen__modes">
                <legend className="setup-screen__label">Pick</legend>
                <div className="setup-screen__mode-options">
                  <ModeOption
                    mode="first"
                    onSelectionModeChange={onSelectionModeChange}
                    selectionMode={selectionMode}
                    title="First finisher"
                  />
                  <ModeOption
                    mode="last"
                    onSelectionModeChange={onSelectionModeChange}
                    selectionMode={selectionMode}
                    title="Last finisher"
                  />
                </div>
              </fieldset>
              <fieldset className="setup-screen__modes">
                <legend className="setup-screen__label">Camera</legend>
                <div className="setup-screen__mode-options">
                  <CameraOption
                    cameraMode={cameraMode}
                    mode="close-up"
                    onCameraModeChange={onCameraModeChange}
                    title="Close-up"
                  />
                  <CameraOption
                    cameraMode={cameraMode}
                    mode="broadcast"
                    onCameraModeChange={onCameraModeChange}
                    title="Broadcast"
                  />
                </div>
              </fieldset>
              <div className="setup-screen__course">
                <div className="row-choice" role="radiogroup" aria-labelledby="row-label">
                  <span id="row-label">Race length</span>
                  {ROW_COUNTS.map((count) => (
                    <label key={count}>
                      <input
                        type="radio"
                        name="rows"
                        aria-label={count === 1 ? "1 row" : `${count} rows`}
                        value={count}
                        checked={rows === count}
                        onChange={() => setRows(count)}
                      />
                      <span>{count}</span>
                    </label>
                  ))}
                </div>
                <label
                  className="theme-choice"
                  style={themeSwatch(THEMES.find((item) => item.id === theme) ?? THEMES[0])}
                >
                  Theme
                  <select
                    className="race-select"
                    name="theme"
                    value={theme}
                    onChange={(event) => setTheme(event.currentTarget.value as ThemeId)}
                  >
                    {THEMES.map((item) => (
                      <option key={item.id} value={item.id} style={themeSwatch(item)}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <p
              aria-live="polite"
              className="setup-screen__validation"
              id="roster-validation"
              role="status"
            >
              {showValidation && !validRoster ? validationMessage : ""}
            </p>
            <button className="setup-screen__start" type="submit">
              Release the marbles
            </button>
          </form>
        </div>
        <div aria-hidden="true" className="setup-screen__marbles">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      </section>
    </main>
  );
}
