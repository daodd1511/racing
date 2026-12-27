import { useState } from "react";
import { DEFAULT_RACE_CONFIG } from "../race/config";
import type { RaceRequest, RaceSnapshot } from "../race/liveTypes";
import {
  createMarbleStyles,
  marbleStripeBackground,
  type MarbleStyle,
} from "../render/marbleStyles";
import { Confetti, WinnerCrest } from "./WinnerCelebration";
import { formatRaceTime } from "./Standings";

import "./ResultPanel.css";

export interface ResultPanelProps {
  readonly highlight?: string;
  readonly onReplay?: () => void;
  readonly request: RaceRequest;
  readonly snapshot: RaceSnapshot;
  readonly selectedMarbleIndex: number;
  readonly finalRanking: readonly number[];
  readonly onNewRace: () => void;
}

function marbleName(roster: readonly string[], marbleIndex: number): string {
  return roster[marbleIndex] ?? `Marble ${marbleIndex + 1}`;
}

function selectionModeLabel(selectionMode: RaceRequest["selectionMode"]): string {
  return selectionMode === "first" ? "First finisher" : "Last finisher";
}

function stripeBackground(style: MarbleStyle | undefined): string {
  return style === undefined ? "#ffffff" : marbleStripeBackground(style);
}

function RaceOrder({
  finishOrder,
  selectedMarbleIndex,
  order,
  roster,
  marbleStyles,
}: {
  readonly selectedMarbleIndex: number;
  readonly finishOrder?: readonly number[];
  readonly order: readonly number[];
  readonly roster: readonly string[];
  readonly marbleStyles: readonly MarbleStyle[];
}) {
  return (
    <details
      className="result-panel__order"
      open={order.length <= 5}
      onToggle={({ currentTarget }) => {
        if (currentTarget.open) {
          currentTarget
            .querySelector('[aria-current="true"]')
            ?.scrollIntoView({ block: "nearest" });
        }
      }}
    >
      <summary>
        {finishOrder ? "Positions at cutoff" : "Final ranking"} <span>{order.length}</span>
      </summary>
      <ol aria-label={finishOrder ? "Positions at cutoff" : "Final ranking"}>
        {order.map((marbleIndex, index) => (
          <li
            key={marbleIndex}
            aria-current={marbleIndex === selectedMarbleIndex ? "true" : undefined}
          >
            <span className="result-panel__rank">{String(index + 1).padStart(2, "0")}</span>
            <span
              aria-hidden="true"
              className="result-panel__swatch"
              style={{
                background: stripeBackground(marbleStyles[marbleIndex]),
              }}
            />
            <span>{marbleName(roster, marbleIndex)}</span>
            {finishOrder && !finishOrder.includes(marbleIndex) && <small>In progress</small>}
            {marbleIndex === selectedMarbleIndex && <strong>Selected</strong>}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function ResultPanel({
  request,
  snapshot,
  selectedMarbleIndex,
  finalRanking,
  onNewRace,
  onReplay,
  highlight,
}: ResultPanelProps) {
  const [copyLabel, setCopyLabel] = useState("Copy assignment");
  const selectedName = marbleName(request.roster, selectedMarbleIndex);
  const marbleStyles = createMarbleStyles(request.roster.length);
  const selectedStyle = marbleStyles[selectedMarbleIndex];

  async function copyAssignment(): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${selectedName} — ${request.task}`);
      setCopyLabel("Copied");
    } catch {
      setCopyLabel("Copy unavailable");
    }
  }

  return (
    <>
      <Confetti seed={request.seed} />
      <section aria-labelledby="result-panel-title" className="result-panel">
        <div className="result-panel__selection">
          <div className="result-panel__crest">
            <span
              aria-label={`Selected marble: ${selectedName}, ${selectedStyle?.pattern ?? "solid"} pattern`}
              className="result-panel__marble"
              style={{
                background: stripeBackground(selectedStyle),
                borderColor: selectedStyle?.accentColor ?? "#12171c",
              }}
            />
            <WinnerCrest />
          </div>
          <p className="result-panel__label">{DEFAULT_RACE_CONFIG.resultLabel}</p>
          <h1 aria-live="polite" id="result-panel-title">
            {selectedName}
          </h1>
          {request.task && <p className="result-panel__task">{request.task}</p>}
        </div>
        {highlight && <p className="result-panel__highlight">{highlight}</p>}
        {(request.task || onReplay) && (
          <div className="result-panel__actions">
            {request.task && (
              <button type="button" onClick={copyAssignment}>
                {copyLabel}
              </button>
            )}
            {onReplay && (
              <button type="button" onClick={onReplay}>
                Replay finish
              </button>
            )}
          </div>
        )}
        <dl className="result-panel__details">
          <div>
            <dt>Seed</dt>
            <dd>{request.seed}</dd>
          </div>
          <div>
            <dt>Selection Mode</dt>
            <dd>{selectionModeLabel(request.selectionMode)}</dd>
          </div>
          <div>
            <dt>Simulation time</dt>
            <dd>{formatRaceTime(snapshot.elapsedSeconds)}</dd>
          </div>
        </dl>
        <RaceOrder
          finishOrder={
            request.selectionMode === "first"
              ? (snapshot.finishOrder ?? [selectedMarbleIndex])
              : undefined
          }
          selectedMarbleIndex={selectedMarbleIndex}
          marbleStyles={marbleStyles}
          order={finalRanking}
          roster={request.roster}
        />
        <button className="result-panel__new-race" onClick={onNewRace} type="button">
          New race
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
          >
            <path d="M2 12H21M13 4L21 12L13 20" />
          </svg>
        </button>
      </section>
    </>
  );
}
