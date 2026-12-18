import { useEffect, useRef } from "react";
import styles from "../styles/sudoku.module.css";
import type { TSudokuPauseBtnProps } from "../types/sudoku.types";

export function SudokuPauseButton({
  isPaused,
  isDisabled,
  onClick,
}: TSudokuPauseBtnProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isPaused) buttonRef.current?.focus();
  }, [isPaused]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={styles.pauseButton}
      disabled={isDisabled}
      onClick={onClick}
    >
      {isPaused ? "Continue" : "Pause"}
    </button>
  );
}
