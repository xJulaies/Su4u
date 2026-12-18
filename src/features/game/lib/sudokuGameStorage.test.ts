import { describe, expect, it, vi } from "vitest";
import type { TSudokuGameState } from "./sudokuGameReducer";
import { createTestBoard } from "../test/testBoards";
import { loadSudokuGame, saveSudokuGame } from "./sudokuGameStorage";

function createState(): TSudokuGameState {
  const board = createTestBoard([{ row: 0, col: 0 }]);
  board[0][0].notes = [1, 5];

  return {
    board,
    selectedCell: { row: 0, col: 0 },
    notesMode: true,
    elapsedMilliseconds: 12_500,
    timerUpdatedAt: 50_000,
    isPaused: false,
    isCompleted: false,
    currentDifficulty: "hard",
  };
}

describe("saveSudokuGame", () => {
  it("writes a versioned snapshot without the runtime clock reference", () => {
    const state = createState();
    const setItem = vi.fn();

    expect(saveSudokuGame(state, { setItem }, 1_000)).toMatchObject({ status: "saved" });
    expect(setItem).toHaveBeenCalledOnce();
    expect(setItem).toHaveBeenCalledWith(
      "su4u.active-game",
      JSON.stringify({
        version: 1,
        savedAt: 1_000,
        game: {
          board: state.board,
          selectedCell: state.selectedCell,
          notesMode: true,
          elapsedMilliseconds: 12_500,
          isPaused: false,
          isCompleted: false,
          currentDifficulty: "hard",
        },
      }),
    );
    expect(state.timerUpdatedAt).toBe(50_000);
  });

  it("reports storage failure without crashing gameplay", () => {
    const setItem = vi.fn(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });

    expect(saveSudokuGame(createState(), { setItem })).toEqual({
      status: "failed",
    });
  });
});

describe("loadSudokuGame", () => {
  function readSnapshot() {
    const setItem = vi.fn();
    saveSudokuGame(createState(), { setItem }, 1_000);
    const text: string = setItem.mock.calls[0][1];
    return text;
  }

  it("restores progress paused without a running clock", () => {
    const result = loadSudokuGame({ getItem: () => readSnapshot() });
    expect(result).toEqual({
      status: "loaded",
      snapshot: readSnapshot(),
      state: { ...createState(), isPaused: true, timerUpdatedAt: null },
    });
  });

  it("distinguishes an empty slot from unavailable storage", () => {
    expect(loadSudokuGame({ getItem: () => null })).toEqual({ status: "empty" });
    expect(loadSudokuGame({
      getItem: () => { throw new DOMException("Blocked", "SecurityError"); },
    })).toEqual({ status: "failed" });
  });

  it.each(["{", "null", "[]", '{"version":2}', '{"version":1,"game":{}}'])(
    "rejects malformed or unsupported data %s",
    (text) => {
      expect(loadSudokuGame({ getItem: () => text })).toEqual({ status: "invalid" });
    },
  );

  it.each([
    { selectedCell: { row: 9, col: 0 } },
    { elapsedMilliseconds: -1 },
    { elapsedMilliseconds: null },
    { currentDifficulty: "expert" },
    { notesMode: "yes" },
    { isPaused: null },
    { isCompleted: true },
    { board: [] },
    { board: Array.from({ length: 9 }, () => Array(9).fill(null)) },
  ])("rejects invalid game fields %j", (fields) => {
    const snapshot: unknown = JSON.parse(readSnapshot());
    if (typeof snapshot !== "object" || snapshot === null || !("game" in snapshot)) {
      throw new Error("Expected snapshot");
    }
    const text = JSON.stringify({ ...snapshot, game: { ...createState(), ...fields } });
    expect(loadSudokuGame({ getItem: () => text })).toEqual({ status: "invalid" });
  });

  it("rejects inconsistent cells and invalid Sudoku solutions", () => {
    for (const cell of [
      { notes: [0] },
      { notes: [1, 1] },
      { isGiven: true },
      { isError: true },
      { solutionValue: 3 },
    ]) {
      const state = createState();
      Object.assign(state.board[0][0], cell);
      const setItem = vi.fn();
      saveSudokuGame(state, { setItem });
      expect(loadSudokuGame({ getItem: () => setItem.mock.calls[0][1] })).toEqual({
        status: "invalid",
      });
    }
  });

  it("keeps a completed game completed instead of making it resumable", () => {
    const state = { ...createState(), board: createTestBoard(), isCompleted: true };
    const setItem = vi.fn();
    saveSudokuGame(state, { setItem });
    expect(loadSudokuGame({ getItem: () => setItem.mock.calls[0][1] })).toMatchObject({
      status: "loaded",
      state: { ...state, isPaused: false, timerUpdatedAt: null },
    });
  });
});
