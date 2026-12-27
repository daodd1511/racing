/** @vitest-environment happy-dom */

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_RACE_CONFIG } from "../race/config";
import { ResultPanel } from "./ResultPanel";

afterEach(cleanup);

describe("ResultPanel", () => {
  it("presents the configured result, selected marble, race data, and observed orders", () => {
    render(
      <ResultPanel
        finalRanking={[1, 0, 2]}
        onNewRace={vi.fn()}
        request={{ seed: 91, roster: ["Avery", "Blake", "Casey"], selectionMode: "last" }}
        selectedMarbleIndex={1}
        snapshot={{
          elapsedSeconds: 64.2,
          marbleTransforms: [],
          ranking: [1, 0, 2],
          decisiveMarbleIndex: 1,
          passedCheckpoints: [3, 3, 2],
          splitTimes: [
            [1.2, 2.6],
            [1.1, 2.2],
            [1.4, null],
          ],
        }}
      />,
    );

    expect(screen.getByText(DEFAULT_RACE_CONFIG.resultLabel)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Blake" })).toBeTruthy();
    expect(
      screen.getByLabelText("Selected marble: Blake, band pattern").getAttribute("style"),
    ).toContain("linear-gradient(0deg");
    expect(screen.getByText("91")).toBeTruthy();
    expect(screen.getByText("Last finisher")).toBeTruthy();
    expect(screen.getByText("01:04.20")).toBeTruthy();

    expect(screen.queryByLabelText("Finish order")).toBeNull();
    expect(screen.queryByLabelText("Finish podium")).toBeNull();
    expect(screen.getByLabelText("Final ranking").textContent).toContain("Casey");
  });

  it("expands a large ranking with the last finisher marked as selected", async () => {
    const user = userEvent.setup();
    const ranking = Array.from({ length: 15 }, (_, index) => index);
    const roster = ranking.map((index) => `Racer ${index + 1}`);
    render(
      <ResultPanel
        finalRanking={ranking}
        onNewRace={vi.fn()}
        request={{ seed: 42, roster, selectionMode: "last" }}
        selectedMarbleIndex={14}
        snapshot={{
          elapsedSeconds: 30,
          marbleTransforms: [],
          ranking,
          decisiveMarbleIndex: 14,
          passedCheckpoints: ranking.map(() => 1),
          splitTimes: ranking.map(() => [30]),
        }}
      />,
    );

    const summary = screen.getByText("Final ranking");
    expect(summary.closest("details")?.open).toBe(false);
    await user.click(summary);
    expect(summary.closest("details")?.open).toBe(true);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(15);
    expect(rows[14]?.getAttribute("aria-current")).toBe("true");
    expect(rows[14]?.textContent).toContain("Racer 15");
  });

  it("copies the assignment and replays the cutoff with unfinished marbles identified", async () => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    const onReplay = vi.fn();
    render(
      <ResultPanel
        finalRanking={[1, 0]}
        onNewRace={vi.fn()}
        onReplay={onReplay}
        highlight="Blake gained one place."
        request={{
          seed: 91,
          roster: ["Avery", "Blake"],
          selectionMode: "first",
          task: "Take notes",
        }}
        selectedMarbleIndex={1}
        snapshot={{
          elapsedSeconds: 2,
          marbleTransforms: [],
          ranking: [1, 0],
          decisiveMarbleIndex: 1,
          passedCheckpoints: [1, 1],
          splitTimes: [[null], [2]],
          finishOrder: [1],
        }}
      />,
    );
    expect(screen.getByText("Take notes")).toBeTruthy();
    expect(screen.getByText("Blake gained one place.")).toBeTruthy();
    expect(screen.getByLabelText("Positions at cutoff").textContent).toContain("AveryIn progress");
    await user.click(screen.getByRole("button", { name: "Copy assignment" }));
    expect(copy).toHaveBeenCalledWith("Blake — Take notes");
    await user.click(screen.getByRole("button", { name: "Replay finish" }));
    expect(onReplay).toHaveBeenCalledOnce();
    copy.mockRestore();
  });

  it("starts a new race only from the explicit action", async () => {
    const user = userEvent.setup();
    const onNewRace = vi.fn();
    render(
      <ResultPanel
        finalRanking={[0]}
        onNewRace={onNewRace}
        request={{ seed: 2, roster: ["Avery"], selectionMode: "first" }}
        selectedMarbleIndex={0}
        snapshot={{
          elapsedSeconds: 2,
          marbleTransforms: [],
          ranking: [0],
          decisiveMarbleIndex: 0,
          passedCheckpoints: [1],
          splitTimes: [[2]],
        }}
      />,
    );

    await user.click(screen.getByRole("button", { name: "New race" }));

    expect(onNewRace).toHaveBeenCalledOnce();
  });
});
