import type { TSudokuGameState } from "./sudokuGameReducer";
import { createSudokuGameResult, isSudokuSolved } from "./sudokuGameReducer";
import type { TSudokuBoard, TSudokuCell, TSudokuValue } from "../types/sudoku.types";
import type { TSudokuGameIdentity, TSudokuGameResult } from "../types/sudokuGameRecord.types";
import { createSudokuGameIdentity, getSudokuPuzzleId } from "./sudokuGameRecord";

const GAME_STORAGE_KEY = "su4u.active-game";

export type TSavedSudokuGame = {
  version: 3;
  owner: "guest";
  savedAt: number;
  game: Omit<TSudokuGameState, "timerUpdatedAt" | "results">;
  results: readonly TSudokuGameResult[];
};

type TLegacySudokuGame = Omit<TSavedSudokuGame["game"], "identity" | "mistakes" | "hintsUsed" | "totalActiveMilliseconds">;
type TLegacySnapshot = { version: 1; savedAt: number; game: TLegacySudokuGame };
type TVersion2Snapshot = Omit<TSavedSudokuGame, "version" | "owner"> & { version: 2 };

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

function isLegacyGame(game: unknown): game is TLegacySudokuGame {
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

function isTimestamp(value: unknown): value is number {
  return isNonnegativeNumber(value) && Number.isSafeInteger(value);
}

function isNullableTimestamp(value: unknown): value is number | null {
  return value === null || isTimestamp(value);
}

function isMistakeCount(value: unknown): value is number | null {
  return value === null || isTimestamp(value);
}

function isIdentity(value: unknown): value is TSudokuGameIdentity {
  return isRecord(value) &&
    typeof value.gameId === "string" && value.gameId.length > 0 && value.gameId.length <= 512 &&
    typeof value.puzzleId === "string" && /^free-v1:[0-9]{81}:[1-9]{81}$/.test(value.puzzleId) &&
    value.puzzleVersion === 1 && (value.mode === "normal" || value.mode === "hint") &&
    isNullableTimestamp(value.startedAt);
}

function isHintCount(value: unknown, identity: TSudokuGameIdentity): value is number {
  return isTimestamp(value) && value <= (identity.mode === "normal" ? 0 : 3);
}

function isResult(value: unknown): value is TSudokuGameResult {
  return isRecord(value) && isIdentity(value.identity) &&
    (value.difficulty === "easy" || value.difficulty === "medium" || value.difficulty === "hard") &&
    (value.outcome === "completed" || value.outcome === "givenUp") &&
    isNullableTimestamp(value.finishedAt) &&
    (value.finishedAt === null || value.identity.startedAt === null || value.finishedAt >= value.identity.startedAt) &&
    isNonnegativeNumber(value.elapsedMilliseconds) && isMistakeCount(value.mistakes) &&
    (value.totalActiveMilliseconds === null || (
      isNonnegativeNumber(value.totalActiveMilliseconds) && value.totalActiveMilliseconds >= value.elapsedMilliseconds
    )) &&
    isHintCount(value.hintsUsed, value.identity);
}

function isSnapshot(value: unknown): value is TSavedSudokuGame | TLegacySnapshot | TVersion2Snapshot {
  if (!isRecord(value) || !isTimestamp(value.savedAt)) return false;
  // Legacy saves are guest data only when no conflicting owner is declared.
  if ("owner" in value && value.owner !== "guest") return false;
  if (value.version === 3 && value.owner !== "guest") return false;
  if (!isLegacyGame(value.game)) return false;
  if (value.version === 1) return true;
  if (value.version !== 2 && value.version !== 3) return false;
  const game = value.game;
  const fields: Record<string, unknown> = game;
  const identity = fields.identity;
  if (!isIdentity(identity) || !isMistakeCount(fields.mistakes)) return false;
  if (fields.totalActiveMilliseconds !== null && (
    !isNonnegativeNumber(fields.totalActiveMilliseconds) || fields.totalActiveMilliseconds < game.elapsedMilliseconds
  )) return false;
  if (!isHintCount(fields.hintsUsed, identity)) return false;
  if (identity.puzzleId !== getSudokuPuzzleId(game.board)) return false;
  if (!Array.isArray(value.results) || !value.results.every(isResult)) return false;
  const results: TSudokuGameResult[] = value.results;
  if (new Set(results.map((result) => result.identity.gameId)).size !== results.length) return false;
  const result = results.find((entry) => entry.identity.gameId === identity.gameId);
  if (!game.isCompleted) return result === undefined;
  return result !== undefined && result.outcome === "completed" &&
    result.identity.puzzleId === identity.puzzleId &&
    result.identity.puzzleVersion === identity.puzzleVersion &&
    result.identity.mode === identity.mode &&
    result.identity.startedAt === identity.startedAt &&
    result.difficulty === game.currentDifficulty && result.elapsedMilliseconds === game.elapsedMilliseconds &&
    result.totalActiveMilliseconds === fields.totalActiveMilliseconds &&
    result.mistakes === fields.mistakes && result.hintsUsed === fields.hintsUsed;
}

function migrateLegacyGame(snapshot: TLegacySnapshot): TSudokuGameState {
  const puzzleId = getSudokuPuzzleId(snapshot.game.board);
  const state: TSudokuGameState = {
    ...snapshot.game,
    // Deterministic migration gives competing readers the same identity.
    identity: createSudokuGameIdentity(snapshot.game.board, `legacy:${snapshot.savedAt}:${puzzleId}`, null),
    mistakes: null,
    totalActiveMilliseconds: null,
    hintsUsed: 0,
    results: [],
    timerUpdatedAt: null,
  };
  return state.isCompleted ? {
    ...state, results: [createSudokuGameResult(state, "completed", null)],
  } : state;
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
  const state = snapshot.version === 1 ? migrateLegacyGame(snapshot) : {
    ...snapshot.game, results: snapshot.results, timerUpdatedAt: null,
  };
  return {
    status: "loaded",
    snapshot: text,
    state: {
      ...state,
      isPaused: !state.isCompleted,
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
    version: 3,
    owner: "guest",
    savedAt,
    game: {
      identity: state.identity,
      mistakes: state.mistakes,
      hintsUsed: state.hintsUsed,
      board: state.board,
      selectedCell: state.selectedCell,
      notesMode: state.notesMode,
      elapsedMilliseconds: state.elapsedMilliseconds,
      totalActiveMilliseconds: state.totalActiveMilliseconds,
      isPaused: state.isPaused,
      isCompleted: state.isCompleted,
      currentDifficulty: state.currentDifficulty,
    },
    // One storage write commits both progress and its ledger, avoiding partial results.
    results: state.results,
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
