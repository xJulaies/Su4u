import { SudokuTimer } from "../atoms/sudokuTimer.atm";
import { SudokuPauseButton } from "../atoms/sudokuPauseBtn.atm";
import styles from "../styles/sudoku.module.css";
import type { TSudokuStatsProps } from "../types/sudoku.types";

export function SudokuStats({
  elapsedSeconds,
  isPaused,
  isCompleted,
  onPauseToggle,
}: TSudokuStatsProps) {
  return (
    <div className={styles.stats}>
      <div className={styles.statItem}>
        <SudokuTimer elapsedSeconds={elapsedSeconds} />
      </div>
      <SudokuPauseButton
        isPaused={isPaused}
        isDisabled={isCompleted}
        onClick={onPauseToggle}
      />
    </div>
  );
}
