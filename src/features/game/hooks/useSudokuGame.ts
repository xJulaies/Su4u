import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { generateSudokuBoard } from "../lib/sudokuGenerator";
import {
  createInitialSudokuGameState,
  sudokuGameReducer,
} from "../lib/sudokuGameReducer";
import type { TDifficulty, TSudokuValue } from "../types/sudoku.types";
import {
  getCompletedSudokuValues,
  hasSudokuProgress,
} from "../lib/sudokuBoardState";
import { loadSudokuGame, saveSudokuGame } from "../lib/sudokuGameStorage";
import type { TSudokuGameState } from "../lib/sudokuGameReducer";
import { createSudokuGameIdentity } from "../lib/sudokuGameRecord";

function restoreGame(saved: ReturnType<typeof loadSudokuGame>): TSudokuGameState {
  if (saved.status === "loaded") return saved.state;
  const board = generateSudokuBoard("medium");
  return createInitialSudokuGameState(
    "medium", board, createSudokuGameIdentity(board, crypto.randomUUID(), Date.now()),
  );
}

export function useSudokuGame() {
  const [savedGame] = useState(loadSudokuGame);
  const hasLoadError = savedGame.status === "failed" || savedGame.status === "invalid";
  const [hasSaveError, reportSaveError] = useReducer(
    (_previous: boolean, failed: boolean) => failed,
    savedGame.status === "failed",
  );
  const [state, dispatch] = useReducer(
    sudokuGameReducer,
    savedGame,
    restoreGame,
  );
  const latestState = useRef(state);
  const expectedSnapshot = useRef(
    savedGame.status === "loaded" ? savedGame.snapshot : null,
  );
  const [hasSaveConflict, reportSaveConflict] = useReducer(
    (_previous: boolean, conflicted: boolean) => conflicted,
    false,
  );

  const persistGame = useCallback((game: TSudokuGameState, notify: boolean) => {
    if (hasLoadError) return;
    function reportFailure() {
      if (notify) reportSaveError(true);
    }

    try {
      if (!navigator.locks) {
        reportFailure();
        return;
      }
      void navigator.locks.request("su4u.active-game", () => {
        const result = saveSudokuGame(
          game, undefined, Date.now(), expectedSnapshot.current,
        );
        if (result.status === "saved") expectedSnapshot.current = result.snapshot;
        if (notify) {
          reportSaveError(result.status === "failed");
          reportSaveConflict(result.status === "conflict");
        }
      }).catch(reportFailure);
    } catch {
      reportFailure();
    }
  }, [hasLoadError]);

  useLayoutEffect(() => {
    latestState.current = state;
    persistGame(state, true);
  }, [state, persistGame]);

  useEffect(() => {
    function savePausedGame() {
      const paused = sudokuGameReducer(latestState.current, {
        type: "gamePaused",
        now: performance.now(),
      });
      persistGame(paused, false);
    }

    window.addEventListener("pagehide", savePausedGame);
    return () => {
      window.removeEventListener("pagehide", savePausedGame);
      savePausedGame();
    };
  }, [persistGame]);

  useEffect(() => {
    if (state.isCompleted || state.isPaused) return;

    if (document.hidden) {
      dispatch({ type: "gamePaused", now: performance.now() });
      return;
    }

    if (state.timerUpdatedAt === null) {
      dispatch({ type: "tickTimer", now: performance.now() });
      return;
    }

    function tickTimer() {
      dispatch({
        type: document.hidden ? "gamePaused" : "tickTimer",
        now: performance.now(),
      });
    }

    const remaining = 1000 - (state.elapsedMilliseconds % 1000);
    const delay = Math.max(
      0,
      Math.ceil(state.timerUpdatedAt + remaining - performance.now()),
    );
    let intervalId: number | undefined;
    const timeoutId = window.setTimeout(() => {
      tickTimer();
      intervalId = window.setInterval(tickTimer, 1000);
    }, delay);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [
    state.isCompleted,
    state.isPaused,
    state.elapsedMilliseconds,
    state.timerUpdatedAt,
  ]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden) {
        dispatch({ type: "gamePaused", now: performance.now() });
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  function handlePause() {
    dispatch({ type: "gamePaused", now: performance.now() });
  }

  function handleResume() {
    if (!document.hidden) {
      dispatch({ type: "gameResumed", now: performance.now() });
    }
  }

  function handleGenerateBoard(difficulty: TDifficulty) {
    const now = performance.now();
    const at = Date.now();
    // Generate before dispatch so failure leaves the existing game and results intact.
    const board = generateSudokuBoard(difficulty);
    dispatch({
      type: "boardGenerated",
      difficulty,
      board,
      identity: createSudokuGameIdentity(board, crypto.randomUUID(), Date.now()),
      now,
      at,
    });
  }

  function handleRestartBoard() {
    dispatch({ type: "gameRestarted", gameId: crypto.randomUUID(), at: Date.now(), now: performance.now() });
  }

  function handleCellClick(row: number, col: number) {
    dispatch({ type: "cellClicked", row, col });
  }

  function handleNotesToggle() {
    dispatch({ type: "toggleNotesMode" });
  }

  function handleNumber(value: TSudokuValue) {
    dispatch({ type: "tickTimer", now: performance.now() });
    dispatch({ type: "numberEntered", value, at: Date.now() });
  }

  return {
    board: state.board,
    selectedCell: state.selectedCell,
    notesMode: state.notesMode,
    elapsedSeconds: Math.floor(state.elapsedMilliseconds / 1000),
    isPaused: state.isPaused,
    isCompleted: state.isCompleted,
    hasSaveError,
    hasLoadError,
    hasSaveConflict,
    currentDifficulty: state.currentDifficulty,
    completedValues: getCompletedSudokuValues(state.board),
    hasProgress: hasSudokuProgress(state.board),
    handleGenerateBoard,
    handleCellClick,
    handleNotesToggle,
    handleNumber,
    handleRestartBoard,
    handlePause,
    handleResume,
  };
}
