import { describe, expect, it } from "vitest";
import { createTestBoard } from "../test/testBoards";
import { appendSudokuResult, createSudokuGameIdentity, getSudokuPuzzleId } from "./sudokuGameRecord";
import type { TSudokuGameResult } from "../types/sudokuGameRecord.types";

describe("game records", () => {
  it("identifies a puzzle independently of player entries and notes", () => {
    const board = createTestBoard([{ row: 0, col: 0 }]);
    const id = getSudokuPuzzleId(board);
    board[0][0] = { ...board[0][0], value: 3, isError: true };
    expect(getSudokuPuzzleId(board)).toBe(id);
    board[0][0] = { ...board[0][0], value: null, isError: false, notes: [5] };
    expect(getSudokuPuzzleId(board)).toBe(id);
    expect(getSudokuPuzzleId(createTestBoard([{ row: 0, col: 1 }]))).not.toBe(id);
  });

  it("deduplicates retried results by game ID and preserves the first result", () => {
    const result: TSudokuGameResult = {
      identity: createSudokuGameIdentity(createTestBoard(), "game-1", 1_000),
      difficulty: "medium",
      outcome: "completed",
      finishedAt: 2_000,
      elapsedMilliseconds: 500,
      totalActiveMilliseconds: 500,
      mistakes: 0,
      hintsUsed: 0,
    };
    const results = appendSudokuResult([], result);
    expect(appendSudokuResult(results, { ...result, outcome: "givenUp" })).toBe(results);
    expect(appendSudokuResult(results, {
      ...result, identity: { ...result.identity, gameId: "game-2" },
    })).toHaveLength(2);
  });
});
