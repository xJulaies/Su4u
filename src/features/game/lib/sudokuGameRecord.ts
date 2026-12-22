import type { TSudokuBoard } from "../types/sudoku.types";
import type { TSudokuGameIdentity, TSudokuGameResult } from "../types/sudokuGameRecord.types";

export function getSudokuPuzzleId(board: TSudokuBoard): string {
  // Content identity stays stable across reloads, restarts, and legacy migration.
  const givens = board.flat().map((cell) => cell.isGiven ? cell.solutionValue : 0).join("");
  const solution = board.flat().map((cell) => cell.solutionValue).join("");
  return `free-v1:${givens}:${solution}`;
}

export function createSudokuGameIdentity(
  board: TSudokuBoard,
  gameId: string,
  startedAt: number | null,
): TSudokuGameIdentity {
  return {
    gameId,
    puzzleId: getSudokuPuzzleId(board),
    puzzleVersion: 1,
    mode: "normal",
    startedAt,
  };
}

export function appendSudokuResult(
  results: readonly TSudokuGameResult[],
  result: TSudokuGameResult,
): readonly TSudokuGameResult[] {
  return results.some((previous) => previous.identity.gameId === result.identity.gameId)
    ? results
    : [...results, result];
}
