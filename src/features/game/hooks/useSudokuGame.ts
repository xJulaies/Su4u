import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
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

function restoreGame(): TSudokuGameState {
  const saved = loadSudokuGame();
  return saved.status === "loaded"
    ? saved.state
    : createInitialSudokuGameState("medium");
}

export function useSudokuGame() {
  const [hasSaveError, reportSaveError] = useReducer(
    (_previous: boolean, failed: boolean) => failed,
    false,
  );
  const [state, dispatch] = useReducer(
    sudokuGameReducer,
    undefined,
    restoreGame,
  );
  const latestState = useRef(state);

  useLayoutEffect(() => {
    latestState.current = state;
    reportSaveError(saveSudokuGame(state).status === "failed");
  }, [state]);

  useEffect(() => {
    function savePausedGame() {
      const paused = sudokuGameReducer(latestState.current, {
        type: "gamePaused",
        now: performance.now(),
      });
      saveSudokuGame(paused);
    }

    window.addEventListener("pagehide", savePausedGame);
    return () => {
      window.removeEventListener("pagehide", savePausedGame);
      savePausedGame();
    };
  }, []);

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
    dispatch({
      type: "boardGenerated",
      difficulty,
      board: generateSudokuBoard(difficulty),
    });
  }

  function handleRestartBoard() {
    dispatch({ type: "gameRestarted" });
  }

  function handleCellClick(row: number, col: number) {
    dispatch({ type: "cellClicked", row, col });
  }

  function handleNotesToggle() {
    dispatch({ type: "toggleNotesMode" });
  }

  function handleNumber(value: TSudokuValue) {
    dispatch({ type: "tickTimer", now: performance.now() });
    dispatch({ type: "numberEntered", value });
  }

  return {
    board: state.board,
    selectedCell: state.selectedCell,
    notesMode: state.notesMode,
    elapsedSeconds: Math.floor(state.elapsedMilliseconds / 1000),
    isPaused: state.isPaused,
    isCompleted: state.isCompleted,
    hasSaveError,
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
