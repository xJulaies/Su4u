import { generateSudokuBoard } from "./sudokuGenerator";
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
  board: TSudokuBoard;
  selectedCell: TSudokuSelectedCell;
  notesMode: boolean;
  elapsedMilliseconds: number;
  timerUpdatedAt: number | null;
  isPaused: boolean;
  isCompleted: boolean;
  currentDifficulty: TDifficulty;
};

export type TSudokuGameAction =
  | { type: "boardGenerated"; difficulty: TDifficulty; board: TSudokuBoard }
  | { type: "gameRestarted" }
  | { type: "toggleNotesMode" }
  | { type: "tickTimer"; now: number }
  | { type: "gamePaused"; now: number }
  | { type: "gameResumed"; now: number }
  | { type: "cellClicked"; row: number; col: number }
  | { type: "numberEntered"; value: TSudokuValue };

export function createInitialSudokuGameState(
  difficulty: TDifficulty,
): TSudokuGameState {
  return {
    board: generateSudokuBoard(difficulty),
    selectedCell: null,
    notesMode: false,
    elapsedMilliseconds: 0,
    timerUpdatedAt: null,
    isPaused: false,
    isCompleted: false,
    currentDifficulty: difficulty,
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
    timerUpdatedAt: timestamp,
  };
}

export function sudokuGameReducer(
  state: TSudokuGameState,
  action: TSudokuGameAction,
): TSudokuGameState {
  switch (action.type) {
    case "boardGenerated":
      return {
        board: action.board,
        selectedCell: null,
        notesMode: false,
        elapsedMilliseconds: 0,
        timerUpdatedAt: null,
        isPaused: false,
        isCompleted: false,
        currentDifficulty: action.difficulty,
      };

    case "gameRestarted":
      return {
        ...state,
        board: restartSudokuBoard(state.board),
        selectedCell: null,
        notesMode: false,
        elapsedMilliseconds: 0,
        timerUpdatedAt: null,
        isPaused: false,
        isCompleted: false,
      };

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
      if (state.isPaused || !state.selectedCell) return state;

      const { row, col } = state.selectedCell;
      const selectedBoardCell = state.board[row][col];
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

          if (cell.isError && cell.value === action.value) {
            return {
              ...cell,
              value: null,
              isError: false,
            };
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

      return {
        ...state,
        board: nextBoard,
        isCompleted,
        timerUpdatedAt: isCompleted ? null : state.timerUpdatedAt,
        selectedCell: state.selectedCell,
      };
    }

    default:
      return state;
  }
}
