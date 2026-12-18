import styles from "../styles/sudoku.module.css";
import type { TSudokuNewGameBtnProps } from "../types/sudoku.types";

export function SudokuNewGameButton({
  isDisabled,
  onClick,
}: TSudokuNewGameBtnProps) {
  return (
    <button
      type="button"
      className={styles.newGameButton}
      disabled={isDisabled}
      onClick={onClick}
    >
      New Game
    </button>
  );
}
