import type { TSudokuGameState } from "./sudokuGameReducer";

const GAME_STORAGE_KEY = "su4u.active-game";

export type TSavedSudokuGame = {
  version: 1;
  savedAt: number;
  game: Omit<TSudokuGameState, "timerUpdatedAt">;
};

type TSaveResult = { status: "saved" } | { status: "failed" };

export function saveSudokuGame(
  state: TSudokuGameState,
  storage: Pick<Storage, "setItem">,
  savedAt = Date.now(),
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
    storage.setItem(GAME_STORAGE_KEY, JSON.stringify(snapshot));
    return { status: "saved" };
  } catch {
    return { status: "failed" };
  }
}
