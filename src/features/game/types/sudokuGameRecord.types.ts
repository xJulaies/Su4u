import type { TDifficulty } from "./sudoku.types";

export type TSudokuGameIdentity = Readonly<{
  gameId: string;
  puzzleId: string;
  puzzleVersion: 1;
  mode: "normal" | "hint";
  // Legacy saves did not record lifecycle timestamps or mistake totals.
  startedAt: number | null;
}>;

export type TSudokuGameResult = Readonly<{
  identity: TSudokuGameIdentity;
  difficulty: TDifficulty;
  outcome: "completed" | "givenUp";
  finishedAt: number | null;
  elapsedMilliseconds: number;
  totalActiveMilliseconds: number | null;
  mistakes: number | null;
  hintsUsed: number;
}>;
