export type TSudokuValue = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type TSudokuCell = {
  value: TSudokuValue | null;
  solutionValue: TSudokuValue | null;
  notes: TSudokuValue[];
  isGiven: boolean;
  isError: boolean;
};

export type TDifficulty = "easy" | "medium" | "hard";

export type TSudokuBoard = TSudokuCell[][];

export type TSudokuGrid = (TSudokuValue | null)[][];

export type TSudokuCellPosition = {
  row: number;
  col: number;
};

export type TSudokuSelectedCell = TSudokuCellPosition | null;

export type TSudokuNotesProps = {
  notes: TSudokuValue[];
};

export type TSudokuCellProps = {
  cell: TSudokuCell;
  isSelected: boolean;
  isPeer: boolean;
  isMatchingValue: boolean;
  rowIndex: number;
  colIndex: number;
};

export type TSudokuBoardProps = {
  board: TSudokuBoard;
  selectedCell: TSudokuSelectedCell;
  onCellClick: (row: number, col: number) => void;
};

export type TSudokuNewGameBtnProps = {
  isDisabled: boolean;
  onClick: () => void;
};

export type TSudokuNewGameDialogProps = {
  hasProgress: boolean;
  onClose: () => void;
  onRestart: () => void;
  onNewGame: (difficulty: TDifficulty) => void;
};

export type TSudokuNotesToggleProps = {
  isActive: boolean;
  onClick: () => void;
};

export type TSudokuNumberBtnProps = {
  value: TSudokuValue;
  isDisabled: boolean;
  onClick: (value: TSudokuValue) => void;
};

export type TSudokuNumberPadProps = {
  completedValues: TSudokuValue[];
  onNumberClick: (value: TSudokuValue) => void;
};

export type TSudokuTimerProps = {
  elapsedSeconds: number;
};

export type TSudokuStatsProps = {
  elapsedSeconds: number;
  isPaused: boolean;
  isCompleted: boolean;
  onPauseToggle: () => void;
};

export type TSudokuPauseBtnProps = {
  isPaused: boolean;
  isDisabled: boolean;
  onClick: () => void;
};

export type TSudokuWinDialogProps = {
  isOpen: boolean;
  elapsedSeconds: number;
  onPlayAgain: () => void;
};
