import { describe, expect, it, vi } from "vitest";
import type { TSudokuGameState } from "./sudokuGameReducer";
import { createTestBoard } from "../test/testBoards";
import { saveSudokuGame } from "./sudokuGameStorage";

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

    expect(saveSudokuGame(state, { setItem }, 1_000)).toEqual({ status: "saved" });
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
