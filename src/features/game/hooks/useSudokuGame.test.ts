import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestBoard } from "../test/testBoards";

const { generateSudokuBoardMock } = vi.hoisted(() => ({
  generateSudokuBoardMock: vi.fn(),
}));

vi.mock("../lib/sudokuGenerator", () => ({
  generateSudokuBoard: generateSudokuBoardMock,
}));

import { useSudokuGame } from "./useSudokuGame";
import { loadSudokuGame } from "../lib/sudokuGameStorage";

describe("useSudokuGame", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("navigator", {
      locks: {
        request: (_name: string, callback: () => void) => {
          callback();
          return Promise.resolve();
        },
      },
    });
    vi.useFakeTimers();
    generateSudokuBoardMock.mockImplementation(() =>
      createTestBoard([{ row: 0, col: 0 }]),
    );
  });

  it("saves entries immediately and restores the same game paused", () => {
    const first = renderHook(() => useSudokuGame());
    act(() => {
      first.result.current.handleCellClick(0, 0);
      first.result.current.handleNotesToggle();
      first.result.current.handleNumber(5);
      vi.advanceTimersByTime(600);
    });
    expect(localStorage.getItem("su4u.active-game")).toContain('"notes":[5]');
    first.unmount();
    const second = renderHook(() => useSudokuGame());
    expect(second.result.current.board[0][0].notes).toEqual([5]);
    expect(second.result.current.selectedCell).toEqual({ row: 0, col: 0 });
    expect(second.result.current.notesMode).toBe(true);
    expect(second.result.current.isPaused).toBe(true);
    act(() => { vi.advanceTimersByTime(5_000); });
    expect(second.result.current.elapsedSeconds).toBe(0);
    act(() => { second.result.current.handleResume(); });
    act(() => { vi.advanceTimersByTime(400); });
    expect(second.result.current.elapsedSeconds).toBe(1);
  });

  it("keeps gameplay available if browser storage is blocked", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    const { result } = renderHook(() => useSudokuGame());
    act(() => { result.current.handlePause(); });
    expect(result.current.isPaused).toBe(true);
    expect(result.current.hasSaveError).toBe(true);
  });

  it("clears the save warning when storage becomes writable again", () => {
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    const { result } = renderHook(() => useSudokuGame());
    expect(result.current.hasSaveError).toBe(true);
    write.mockRestore();
    act(() => { result.current.handlePause(); });
    expect(result.current.hasSaveError).toBe(false);
  });

  it("prevents a stale game instance from overwriting newer saved progress", () => {
    const first = renderHook(() => useSudokuGame());
    const second = renderHook(() => useSudokuGame());
    act(() => {
      second.result.current.handleResume();
      second.result.current.handleCellClick(0, 0);
      second.result.current.handleNotesToggle();
      second.result.current.handleNumber(5);
    });
    const newerSave = localStorage.getItem("su4u.active-game");
    act(() => { first.result.current.handlePause(); });
    expect(first.result.current.hasSaveConflict).toBe(true);
    expect(localStorage.getItem("su4u.active-game")).toBe(newerSave);
    first.unmount();
    expect(localStorage.getItem("su4u.active-game")).toBe(newerSave);
    second.unmount();
  });

  it("checks the saved revision only after the queued write acquires its lock", () => {
    const queued: (() => void)[] = [];
    vi.stubGlobal("navigator", {
      locks: {
        request: (_name: string, callback: () => void) => {
          queued.push(callback);
          return Promise.resolve();
        },
      },
    });
    const first = renderHook(() => useSudokuGame());
    const second = renderHook(() => useSudokuGame());
    expect(localStorage.getItem("su4u.active-game")).toBeNull();
    const write = vi.spyOn(Storage.prototype, "setItem");
    act(() => {
      for (const callback of queued.splice(0)) callback();
    });
    expect(first.result.current.hasSaveConflict).toBe(false);
    expect(second.result.current.hasSaveConflict).toBe(true);
    const saved = loadSudokuGame();
    expect(saved.status).toBe("loaded");
    expect(write.mock.calls.length).toBeGreaterThan(0);
    first.unmount();
    second.unmount();
  });

  it("shows a save error instead of writing without cross-tab locks", () => {
    vi.stubGlobal("navigator", {});
    const { result } = renderHook(() => useSudokuGame());
    expect(result.current.hasSaveError).toBe(true);
    expect(localStorage.getItem("su4u.active-game")).toBeNull();
  });

  it("handles rejected lock requests without interrupting gameplay", async () => {
    vi.stubGlobal("navigator", {
      locks: { request: () => Promise.reject(new Error("Lock unavailable")) },
    });
    const { result } = renderHook(() => useSudokuGame());
    await act(async () => { await Promise.resolve(); });
    expect(result.current.hasSaveError).toBe(true);
    expect(result.current.board).toHaveLength(9);
  });

  it("saves partial active time on page exit and restores it paused", () => {
    const first = renderHook(() => useSudokuGame());
    act(() => {
      vi.advanceTimersByTime(600);
      window.dispatchEvent(new Event("pagehide"));
    });
    const saved = loadSudokuGame();
    expect(saved.status).toBe("loaded");
    if (saved.status !== "loaded") throw new Error("Expected saved game");
    expect(saved.state.elapsedMilliseconds).toBe(600);
    expect(saved.state.isPaused).toBe(true);
    first.unmount();
  });

  it("falls back to a playable new game when the saved game is corrupt", () => {
    localStorage.setItem("su4u.active-game", "{broken");
    const { result } = renderHook(() => useSudokuGame());
    expect(result.current.board).toHaveLength(9);
    expect(result.current.isPaused).toBe(false);
  });

  it("keeps account-owned progress out of guest gameplay without overwriting it", () => {
    const first = renderHook(() => useSudokuGame());
    act(() => {
      first.result.current.handleCellClick(0, 0);
      first.result.current.handleNotesToggle();
      first.result.current.handleNumber(5);
    });
    first.unmount();
    const saved: unknown = JSON.parse(localStorage.getItem("su4u.active-game") ?? "null");
    if (typeof saved !== "object" || saved === null) throw new Error("Expected save");
    const accountSave = JSON.stringify({ ...saved, owner: "account" });
    localStorage.setItem("su4u.active-game", accountSave);

    const guest = renderHook(() => useSudokuGame());
    expect(guest.result.current.hasLoadError).toBe(true);
    expect(guest.result.current.board[0][0].notes).toEqual([]);
    act(() => {
      guest.result.current.handleCellClick(0, 0);
      guest.result.current.handleNumber(5);
      window.dispatchEvent(new Event("pagehide"));
    });
    guest.unmount();
    expect(localStorage.getItem("su4u.active-game")).toBe(accountSave);
  });

  it.each(["{broken", '{"version":2,"game":{"progress":"keep"}}'])(
    "preserves unreadable saves through gameplay and page exit: %s",
    (snapshot) => {
      localStorage.setItem("su4u.active-game", snapshot);
      const { result, unmount } = renderHook(() => useSudokuGame());
      expect(result.current.hasLoadError).toBe(true);
      act(() => {
        result.current.handlePause();
        window.dispatchEvent(new Event("pagehide"));
      });
      unmount();
      expect(localStorage.getItem("su4u.active-game")).toBe(snapshot);
    },
  );

  it("preserves a saved game after a transient read failure until reloaded", () => {
    const first = renderHook(() => useSudokuGame());
    act(() => {
      first.result.current.handleCellClick(0, 0);
      first.result.current.handleNotesToggle();
      first.result.current.handleNumber(5);
    });
    first.unmount();
    const snapshot = localStorage.getItem("su4u.active-game");
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
      throw new DOMException("Temporarily blocked", "SecurityError");
    });
    const second = renderHook(() => useSudokuGame());
    read.mockRestore();
    expect(second.result.current.hasLoadError).toBe(true);
    act(() => {
      vi.advanceTimersByTime(2_000);
      second.result.current.handlePause();
    });
    second.unmount();
    expect(localStorage.getItem("su4u.active-game")).toBe(snapshot);

    const third = renderHook(() => useSudokuGame());
    expect(third.result.current.hasLoadError).toBe(false);
    expect(third.result.current.isPaused).toBe(true);
    expect(third.result.current.board[0][0].notes).toEqual([5]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("coordinates timer and game interactions", () => {
    const { result } = renderHook(() => useSudokuGame());

    expect(generateSudokuBoardMock).toHaveBeenCalledWith("medium");

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.elapsedSeconds).toBe(2);

    act(() => {
      result.current.handleCellClick(0, 0);
      result.current.handleNotesToggle();
    });
    act(() => {
      result.current.handleNumber(5);
    });

    expect(result.current.selectedCell).toEqual({ row: 0, col: 0 });
    expect(result.current.notesMode).toBe(true);
    expect(result.current.board[0][0].notes).toEqual([5]);
    expect(result.current.completedValues).not.toContain(5);
    expect(result.current.hasProgress).toBe(true);

    act(() => {
      result.current.handleRestartBoard();
    });

    expect(result.current.board[0][0].notes).toEqual([]);
    expect(result.current.hasProgress).toBe(false);
    expect(result.current.elapsedSeconds).toBe(0);

    act(() => {
      result.current.handleGenerateBoard("hard");
    });

    expect(generateSudokuBoardMock).toHaveBeenLastCalledWith("hard");
    expect(result.current.currentDifficulty).toBe("hard");
    expect(result.current.elapsedSeconds).toBe(0);
  });

  it("stops the timer after completion", () => {
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      result.current.handleCellClick(0, 0);
      result.current.handleNumber(5);
    });
    expect(result.current.isCompleted).toBe(true);
    expect(result.current.completedValues).toContain(5);

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.elapsedSeconds).toBe(0);
  });

  it("preserves progress and fractional active time across repeated pauses", () => {
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      result.current.handleCellClick(0, 0);
      result.current.handleNotesToggle();
      result.current.handleNumber(5);
      vi.advanceTimersByTime(600);
      result.current.handlePause();
    });

    const pausedBoard = result.current.board;
    expect(result.current.isPaused).toBe(true);
    expect(pausedBoard[0][0].notes).toEqual([5]);

    act(() => {
      vi.advanceTimersByTime(5_000);
      result.current.handleCellClick(0, 1);
      result.current.handleNotesToggle();
      result.current.handleNumber(5);
    });

    expect(result.current.board).toBe(pausedBoard);
    expect(result.current.selectedCell).toEqual({ row: 0, col: 0 });
    expect(result.current.notesMode).toBe(true);
    expect(result.current.elapsedSeconds).toBe(0);

    act(() => {
      result.current.handleResume();
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.elapsedSeconds).toBe(1);
    act(() => {
      vi.advanceTimersByTime(200);
      result.current.handlePause();
    });
    expect(result.current.isPaused).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);
    expect(result.current.board).toBe(pausedBoard);
  });

  it("pauses when hidden and requires an explicit resume after returning", () => {
    const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      vi.advanceTimersByTime(1_200);
      visibility.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.isPaused).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);

    act(() => {
      result.current.handleResume();
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.isPaused).toBe(true);

    act(() => {
      visibility.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.isPaused).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);

    act(() => {
      result.current.handleResume();
    });
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.isPaused).toBe(false);
    expect(result.current.elapsedSeconds).toBe(2);
  });

  it("counts partial active time up to the final correct entry", () => {
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      vi.advanceTimersByTime(600);
      result.current.handlePause();
    });
    act(() => {
      vi.advanceTimersByTime(5_000);
      result.current.handleResume();
    });
    act(() => {
      vi.advanceTimersByTime(600);
      result.current.handleCellClick(0, 0);
      result.current.handleNumber(5);
    });

    expect(result.current.isCompleted).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);
    act(() => {
      vi.advanceTimersByTime(5_000);
      result.current.handlePause();
    });
    expect(result.current.elapsedSeconds).toBe(1);
    expect(result.current.isPaused).toBe(false);
  });

  it("starts paused when mounted in a hidden browser tab", () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { result } = renderHook(() => useSudokuGame());

    expect(result.current.isPaused).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.elapsedSeconds).toBe(0);
  });

  it("persists a completion once across refresh and preserves it when starting another game", () => {
    const first = renderHook(() => useSudokuGame());
    const initial = loadSudokuGame();
    if (initial.status !== "loaded") throw new Error("Expected initial save");
    act(() => {
      vi.advanceTimersByTime(600);
      first.result.current.handlePause();
    });
    act(() => {
      vi.advanceTimersByTime(5_000);
      first.result.current.handleResume();
    });
    act(() => {
      vi.advanceTimersByTime(650);
      first.result.current.handleCellClick(0, 0);
      first.result.current.handleNumber(5);
    });
    const completed = loadSudokuGame();
    if (completed.status !== "loaded") throw new Error("Expected completed save");
    expect(completed.state.results).toHaveLength(1);
    expect(completed.state.results[0]).toMatchObject({
      identity: initial.state.identity,
      outcome: "completed", elapsedMilliseconds: 1_250, mistakes: 0, hintsUsed: 0,
      finishedAt: Date.now(),
    });
    first.rerender();
    first.unmount();
    const second = renderHook(() => useSudokuGame());
    expect(loadSudokuGame()).toMatchObject({ status: "loaded", state: { results: completed.state.results } });
    act(() => { second.result.current.handleGenerateBoard("hard"); });
    const next = loadSudokuGame();
    if (next.status !== "loaded") throw new Error("Expected new game save");
    expect(next.state.identity.gameId).not.toBe(initial.state.identity.gameId);
    expect(next.state.results).toEqual(completed.state.results);
  });

  it("keeps restart in the same game and records confirmed replacement as given up", () => {
    const { result } = renderHook(() => useSudokuGame());
    const initial = loadSudokuGame();
    if (initial.status !== "loaded") throw new Error("Expected initial save");
    act(() => {
      vi.advanceTimersByTime(600);
      result.current.handleRestartBoard();
    });
    expect(loadSudokuGame()).toMatchObject({
      status: "loaded", state: { identity: initial.state.identity, mistakes: 0, results: [] },
    });
    act(() => {
      vi.advanceTimersByTime(650);
      result.current.handleGenerateBoard("hard");
    });
    const next = loadSudokuGame();
    if (next.status !== "loaded") throw new Error("Expected replacement save");
    expect(next.state.results).toHaveLength(1);
    expect(next.state.results[0]).toMatchObject({
      identity: initial.state.identity, outcome: "givenUp", elapsedMilliseconds: 650,
      totalActiveMilliseconds: 1_250,
    });
  });

  it("retains the current game and results when generating a replacement fails", () => {
    const { result } = renderHook(() => useSudokuGame());
    const snapshot = localStorage.getItem("su4u.active-game");
    const board = result.current.board;
    generateSudokuBoardMock.mockImplementationOnce(() => { throw new Error("Generation failed"); });
    expect(() => result.current.handleGenerateBoard("hard")).toThrow("Generation failed");
    expect(result.current.board).toBe(board);
    expect(localStorage.getItem("su4u.active-game")).toBe(snapshot);
  });
});
