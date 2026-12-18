import { useState } from "react";
import { PublicLayout } from "../../../shared/templates/publicLayout/public.layout.tpl";
import { SudokuBoard } from "../organisms/sudokuBoard.org";
import styles from "../styles/sudoku.module.css";
import { SudokuNotesToggle } from "../atoms/sudokuNotesToggle.atm";
import { SudokuNumberPad } from "../molecules/sudokuNumberPad.mol";
import { SudokuNewGameButton } from "../atoms/sudokuNewGameBtn.atm";
import { useSudokuGame } from "../hooks/useSudokuGame";
import { SudokuStats } from "../molecules/sudokuStats.mol";
import { SudokuWinDialog } from "../molecules/sudokuWinDialog.mol";
import { SudokuNewGameDialog } from "../molecules/sudokuNewGameDialog.mol";

export function SudokuLayout() {
  const [isGameDialogOpen, setIsGameDialogOpen] = useState(false);
  const {
    board,
    selectedCell,
    notesMode,
    handleGenerateBoard,
    handleCellClick,
    handleNotesToggle,
    handleNumber,
    elapsedSeconds,
    isPaused,
    isCompleted,
    hasSaveError,
    hasLoadError,
    hasSaveConflict,
    completedValues,
    hasProgress,
    currentDifficulty,
    handleRestartBoard,
    handlePause,
    handleResume,
  } = useSudokuGame();

  function handleRestart() {
    handleRestartBoard();
    setIsGameDialogOpen(false);
  }

  function handleNewGame(difficulty: typeof currentDifficulty) {
    handleGenerateBoard(difficulty);
    setIsGameDialogOpen(false);
  }

  function handlePauseToggle() {
    if (isPaused) {
      setIsGameDialogOpen(false);
      handleResume();
      return;
    }

    handlePause();
  }

  return (
    <PublicLayout>
      <section className={styles.layout}>
        <section className={styles.gameShell}>
          <SudokuWinDialog
            isOpen={isCompleted}
            elapsedSeconds={elapsedSeconds}
            onPlayAgain={() => handleGenerateBoard(currentDifficulty)}
          />
          {isGameDialogOpen && !isPaused && (
            <SudokuNewGameDialog
              hasProgress={hasProgress}
              onClose={() => setIsGameDialogOpen(false)}
              onRestart={handleRestart}
              onNewGame={handleNewGame}
            />
          )}
          <section className={styles.playArea}>
            {hasLoadError && (
              <div className="space-y-2 text-center text-text">
                <p role="status">
                  Your saved game could not be loaded. It has been preserved.
                  This temporary game will not be saved. Reloading will discard
                  this temporary game and retry loading your save.
                </p>
                <button
                  type="button"
                  className={styles.dialogSecondaryButton}
                  onClick={() => window.location.reload()}
                >
                  Reload saved game
                </button>
              </div>
            )}
            {hasSaveConflict && (
              <p role="status" className="text-center text-text">
                Another tab changed your saved game. Saving here is paused to protect
                that progress. Continue in the other tab or reload this page to load it.
              </p>
            )}
            {hasSaveError && !hasLoadError && (
              <p role="status" className="text-center text-text">
                Your progress could not be saved in this browser.
                Keep this game open to avoid losing progress.
              </p>
            )}
            <SudokuStats
              elapsedSeconds={elapsedSeconds}
              isPaused={isPaused}
              isCompleted={isCompleted}
              onPauseToggle={handlePauseToggle}
            />
            {isPaused ? (
              <div className={`${styles.board} ${styles.pausedBoard}`}>
                <p role="status">Game paused</p>
              </div>
            ) : (
              <SudokuBoard
                board={board}
                selectedCell={selectedCell}
                onCellClick={handleCellClick}
              />
            )}

            <fieldset className={styles.controls} disabled={isPaused}>
              <SudokuNotesToggle
                isActive={notesMode}
                onClick={handleNotesToggle}
              />
              <SudokuNumberPad
                completedValues={isPaused ? [] : completedValues}
                onNumberClick={handleNumber}
              />
            </fieldset>
          </section>

          <aside className={styles.sidePanel}>
            <SudokuNewGameButton
              isDisabled={isPaused}
              onClick={() => setIsGameDialogOpen(true)}
            />
          </aside>
        </section>
      </section>
    </PublicLayout>
  );
}
