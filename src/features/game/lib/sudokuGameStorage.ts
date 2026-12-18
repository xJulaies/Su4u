import type { TSudokuGameState } from "./sudokuGameReducer";
import { isSudokuSolved } from "./sudokuGameReducer";
import type { TSudokuBoard, TSudokuCell, TSudokuValue } from "../types/sudoku.types";

const GAME_STORAGE_KEY = "su4u.active-game";

export type TSavedSudokuGame = {
  version: 1;
  savedAt: number;
  game: Omit<TSudokuGameState, "timerUpdatedAt">;
};

type TSaveResult =
  | { status: "saved"; snapshot: string }
  | { status: "failed" | "conflict" };
type TLoadResult =
  | { status: "loaded"; state: TSudokuGameState; snapshot: string }
  | { status: "empty" | "invalid" | "failed" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDigit(value: unknown): value is TSudokuValue {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 9;
}

function isNonnegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isCell(value: unknown): value is TSudokuCell {
  if (!isRecord(value) || !isDigit(value.solutionValue)) return false;
  if (value.value !== null && !isDigit(value.value)) return false;
  if (typeof value.isGiven !== "boolean" || typeof value.isError !== "boolean") return false;
  if (!Array.isArray(value.notes) || !value.notes.every(isDigit)) return false;
  if (new Set(value.notes).size !== value.notes.length) return false;
  if (value.isGiven && value.value !== value.solutionValue) return false;
  if (value.value !== null && value.notes.length > 0) return false;
  return value.isError === (value.value !== null && value.value !== value.solutionValue);
}

function isBoard(value: unknown): value is TSudokuBoard {
  if (!Array.isArray(value) || value.length !== 9) return false;
  if (!value.every((row: unknown) =>
    Array.isArray(row) && row.length === 9 && row.every(isCell),
  )) return false;

  const board: TSudokuBoard = value;
  for (let index = 0; index < 9; index += 1) {
    const row = board[index].map((cell) => cell.solutionValue);
    const column = board.map((cells) => cells[index].solutionValue);
    const box = Array.from({ length: 9 }, (_, offset) => {
      const rowIndex = Math.floor(index / 3) * 3 + Math.floor(offset / 3);
      const colIndex = (index % 3) * 3 + (offset % 3);
      return board[rowIndex][colIndex].solutionValue;
    });
    if ([row, column, box].some((group) => new Set(group).size !== 9)) return false;
  }
  return true;
}

function isSnapshot(value: unknown): value is TSavedSudokuGame {
  if (!isRecord(value) || value.version !== 1 || !isNonnegativeNumber(value.savedAt)) {
    return false;
  }
  const game = value.game;
  if (!isRecord(game) || !isBoard(game.board)) return false;
  if (!isNonnegativeNumber(game.elapsedMilliseconds)) return false;
  if (typeof game.notesMode !== "boolean" || typeof game.isPaused !== "boolean") return false;
  if (typeof game.isCompleted !== "boolean" || game.isCompleted !== isSudokuSolved(game.board)) {
    return false;
  }
  if (
    game.currentDifficulty !== "easy" &&
    game.currentDifficulty !== "medium" &&
    game.currentDifficulty !== "hard"
  ) return false;
  const selection = game.selectedCell;
  return selection === null || (
    isRecord(selection) &&
    typeof selection.row === "number" && Number.isInteger(selection.row) &&
    selection.row >= 0 && selection.row < 9 &&
    typeof selection.col === "number" && Number.isInteger(selection.col) &&
    selection.col >= 0 && selection.col < 9
  );
}

export function loadSudokuGame(storage?: Pick<Storage, "getItem">): TLoadResult {
  let text: string | null;
  try {
    text = (storage ?? window.localStorage).getItem(GAME_STORAGE_KEY);
  } catch {
    return { status: "failed" };
  }
  if (text === null) return { status: "empty" };

  let snapshot: unknown;
  try {
    snapshot = JSON.parse(text);
  } catch {
    return { status: "invalid" };
  }
  if (!isSnapshot(snapshot)) return { status: "invalid" };
  return {
    status: "loaded",
    snapshot: text,
    state: {
      ...snapshot.game,
      isPaused: !snapshot.game.isCompleted,
      timerUpdatedAt: null,
    },
  };
}

export function saveSudokuGame(
  state: TSudokuGameState,
  storage?: Pick<Storage, "setItem"> & Partial<Pick<Storage, "getItem">>,
  savedAt = Date.now(),
  expectedSnapshot?: string | null,
): TSaveResult {
  const snapshot: TSavedSudokuGame = {
    version: 1,
    savedAt,
    game: {
      board: state.board,
      selectedCell: state.selectedCell,
      notesMode: state.notesMode,
      elapsedMilliseconds: state.elapsedMilliseconds,
      isPaused: state.isPaused,
      isCompleted: state.isCompleted,
      currentDifficulty: state.currentDifficulty,
    },
  };

  try {
    const target = storage ?? window.localStorage;
    if (expectedSnapshot !== undefined) {
      if (!target.getItem) return { status: "failed" };
      if (target.getItem(GAME_STORAGE_KEY) !== expectedSnapshot) {
        return { status: "conflict" };
      }
    }
    const serialized = JSON.stringify(snapshot);
    target.setItem(GAME_STORAGE_KEY, serialized);
    return { status: "saved", snapshot: serialized };
  } catch {
    return { status: "failed" };
  }
}
