import { appendSudokuResult } from "./sudokuGameRecord";
import type { TSudokuGameIdentity, TSudokuGameResult } from "../types/sudokuGameRecord.types";
import type {
  TDifficulty,
  TSudokuBoard,
  TSudokuSelectedCell,
  TSudokuValue,
} from "../types/sudoku.types";
import {
  getCompletedSudokuValues,
  isPeerPosition,
  isSolvedCell,
  restartSudokuBoard,
} from "./sudokuBoardState";

export type TSudokuGameState = {
  identity: TSudokuGameIdentity;
  mistakes: number | null;
  hintsUsed: number;
  results: readonly TSudokuGameResult[];
  board: TSudokuBoard;
  selectedCell: TSudokuSelectedCell;
  notesMode: boolean;
  elapsedMilliseconds: number;
  totalActiveMilliseconds: number | null;
  timerUpdatedAt: number | null;
  isPaused: boolean;
  isCompleted: boolean;
  currentDifficulty: TDifficulty;
};

export type TSudokuGameAction =
  | {
      type: "boardGenerated"; difficulty: TDifficulty; board: TSudokuBoard;
      identity: TSudokuGameIdentity; now: number; at: number;
    }
  | { type: "gameRestarted"; gameId: string; at: number; now: number }
  | { type: "toggleNotesMode" }
  | { type: "tickTimer"; now: number }
  | { type: "gamePaused"; now: number }
  | { type: "gameResumed"; now: number }
  | { type: "cellClicked"; row: number; col: number }
  | { type: "numberEntered"; value: TSudokuValue; at: number };

export function createInitialSudokuGameState(
  difficulty: TDifficulty,
  board: TSudokuBoard,
  identity: TSudokuGameIdentity,
): TSudokuGameState {
  return {
    identity,
    mistakes: 0,
    hintsUsed: 0,
    results: [],
    board,
    selectedCell: null,
    notesMode: false,
    elapsedMilliseconds: 0,
    totalActiveMilliseconds: 0,
    timerUpdatedAt: null,
    isPaused: false,
    isCompleted: false,
    currentDifficulty: difficulty,
  };
}

export function createSudokuGameResult(
  state: TSudokuGameState,
  outcome: TSudokuGameResult["outcome"],
  finishedAt: number | null,
): TSudokuGameResult {
  return {
    identity: state.identity,
    difficulty: state.currentDifficulty,
    outcome,
    finishedAt: finishedAt === null ? null : Math.max(finishedAt, state.identity.startedAt ?? 0),
    elapsedMilliseconds: state.elapsedMilliseconds,
    totalActiveMilliseconds: state.totalActiveMilliseconds,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
  };
}

export function isSudokuSolved(board: TSudokuBoard): boolean {
  return board.every((row) =>
    row.every(
      (cell) => cell.value !== null && cell.value === cell.solutionValue,
    ),
  );
}

function updateTimer(state: TSudokuGameState, now: number): TSudokuGameState {
  const previous = state.timerUpdatedAt ?? now;
  const timestamp = Math.max(previous, now);

  return {
    ...state,
    elapsedMilliseconds: state.elapsedMilliseconds + timestamp - previous,
    totalActiveMilliseconds: state.totalActiveMilliseconds === null
      ? null
      : state.totalActiveMilliseconds + timestamp - previous,
    timerUpdatedAt: timestamp,
  };
}

export function sudokuGameReducer(
  state: TSudokuGameState,
  action: TSudokuGameAction,
): TSudokuGameState {
  switch (action.type) {
    case "boardGenerated": {
      if (
        action.identity.gameId === state.identity.gameId ||
        state.results.some((result) => result.identity.gameId === action.identity.gameId)
      ) return state;
      const previous = state.isPaused || state.isCompleted ? state : updateTimer(state, action.now);
      const results = state.isCompleted ? state.results : appendSudokuResult(
        state.results, createSudokuGameResult(previous, "givenUp", action.at),
      );
      return {
        ...createInitialSudokuGameState(action.difficulty, action.board, action.identity),
        results,
      };
    }

    case "gameRestarted": {
      if (state.isCompleted && (
        action.gameId === state.identity.gameId ||
        state.results.some((result) => result.identity.gameId === action.gameId)
      )) return state;
      const previous = state.isPaused || state.isCompleted ? state : updateTimer(state, action.now);
      return {
        ...previous,
        identity: state.isCompleted
          ? { ...state.identity, gameId: action.gameId, startedAt: action.at }
          : state.identity,
        mistakes: 0,
        hintsUsed: 0,
        board: restartSudokuBoard(state.board),
        selectedCell: null,
        notesMode: false,
        elapsedMilliseconds: 0,
        totalActiveMilliseconds: state.isCompleted ? 0 : previous.totalActiveMilliseconds,
        timerUpdatedAt: null,
        isPaused: false,
        isCompleted: false,
      };
    }

    case "toggleNotesMode":
      if (state.isPaused) return state;
      return {
        ...state,
        notesMode: !state.notesMode,
      };

    case "tickTimer":
      if (state.isPaused || state.isCompleted) return state;
      return updateTimer(state, action.now);

    case "gamePaused":
      if (state.isPaused || state.isCompleted) return state;
      return {
        ...updateTimer(state, action.now),
        timerUpdatedAt: null,
        isPaused: true,
      };

    case "gameResumed":
      if (!state.isPaused || state.isCompleted) return state;
      return {
        ...state,
        timerUpdatedAt: action.now,
        isPaused: false,
      };

    case "cellClicked": {
      if (state.isPaused) return state;
      if (
        state.selectedCell?.row === action.row &&
        state.selectedCell?.col === action.col
      ) {
        return {
          ...state,
          selectedCell: null,
        };
      }

      return {
        ...state,
        selectedCell: {
          row: action.row,
          col: action.col,
        },
      };
    }

    case "numberEntered": {
      if (state.isPaused || state.isCompleted || !state.selectedCell) return state;

      const { row, col } = state.selectedCell;
      const selectedBoardCell = state.board[row][col];
      if (selectedBoardCell.isError && selectedBoardCell.value === action.value) {
        return state;
      }
      const isSelectedCellImmutable =
        selectedBoardCell.isGiven || isSolvedCell(selectedBoardCell);

      if (
        isSelectedCellImmutable ||
        getCompletedSudokuValues(state.board).includes(action.value)
      ) {
        return state;
      }

      const isCorrectValue = action.value === selectedBoardCell.solutionValue;

      const nextBoard = state.board.map((boardRow, rowIndex) =>
        boardRow.map((cell, colIndex) => {
          const isSelectedCell = row === rowIndex && col === colIndex;

          if (state.notesMode) {
            if (!isSelectedCell || cell.value !== null) return cell;

            const hasNote = cell.notes.includes(action.value);

            return {
              ...cell,
              notes: hasNote
                ? cell.notes.filter((note) => note !== action.value)
                : [...cell.notes, action.value],
            };
          }

          if (!isSelectedCell) {
            if (
              isCorrectValue &&
              isPeerPosition(
                { row, col },
                { row: rowIndex, col: colIndex },
              ) &&
              cell.notes.includes(action.value)
            ) {
              return {
                ...cell,
                notes: cell.notes.filter((note) => note !== action.value),
              };
            }

            return cell;
          }

          return {
            ...cell,
            value: action.value,
            notes: [],
            isError: !isCorrectValue,
          };
        }),
      );

      const isCompleted = isCorrectValue && isSudokuSolved(nextBoard);

      const nextState: TSudokuGameState = {
        ...state,
        board: nextBoard,
        mistakes: !state.notesMode && !isCorrectValue && state.mistakes !== null
          ? state.mistakes + 1
          : state.mistakes,
        isCompleted,
        timerUpdatedAt: isCompleted ? null : state.timerUpdatedAt,
        selectedCell: state.selectedCell,
      };
      return isCompleted ? {
        ...nextState,
        results: appendSudokuResult(state.results, createSudokuGameResult(nextState, "completed", action.at)),
      } : nextState;
    }

    default:
      return state;
  }
}
