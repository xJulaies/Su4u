import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestBoard } from "../test/testBoards";

const { generateSudokuBoardMock } = vi.hoisted(() => ({
  generateSudokuBoardMock: vi.fn(),
}));

vi.mock("../lib/sudokuGenerator", () => ({
  generateSudokuBoard: generateSudokuBoardMock,
}));

import { useSudokuGame } from "./useSudokuGame";

describe("useSudokuGame", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    generateSudokuBoardMock.mockImplementation(() =>
      createTestBoard([{ row: 0, col: 0 }]),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("coordinates timer and game interactions", () => {
    const { result } = renderHook(() => useSudokuGame());

    expect(generateSudokuBoardMock).toHaveBeenCalledWith("medium");

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.elapsedSeconds).toBe(2);

    act(() => {
      result.current.handleCellClick(0, 0);
      result.current.handleNotesToggle();
    });
    act(() => {
      result.current.handleNumber(5);
    });

    expect(result.current.selectedCell).toEqual({ row: 0, col: 0 });
    expect(result.current.notesMode).toBe(true);
    expect(result.current.board[0][0].notes).toEqual([5]);
    expect(result.current.completedValues).not.toContain(5);
    expect(result.current.hasProgress).toBe(true);

    act(() => {
      result.current.handleRestartBoard();
    });

    expect(result.current.board[0][0].notes).toEqual([]);
    expect(result.current.hasProgress).toBe(false);
    expect(result.current.elapsedSeconds).toBe(0);

    act(() => {
      result.current.handleGenerateBoard("hard");
    });

    expect(generateSudokuBoardMock).toHaveBeenLastCalledWith("hard");
    expect(result.current.currentDifficulty).toBe("hard");
    expect(result.current.elapsedSeconds).toBe(0);
  });

  it("stops the timer after completion", () => {
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      result.current.handleCellClick(0, 0);
      result.current.handleNumber(5);
    });
    expect(result.current.isCompleted).toBe(true);
    expect(result.current.completedValues).toContain(5);

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.elapsedSeconds).toBe(0);
  });

  it("preserves progress and fractional active time across repeated pauses", () => {
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      result.current.handleCellClick(0, 0);
      result.current.handleNotesToggle();
      result.current.handleNumber(5);
      vi.advanceTimersByTime(600);
      result.current.handlePause();
    });

    const pausedBoard = result.current.board;
    expect(result.current.isPaused).toBe(true);
    expect(pausedBoard[0][0].notes).toEqual([5]);

    act(() => {
      vi.advanceTimersByTime(5_000);
      result.current.handleCellClick(0, 1);
      result.current.handleNotesToggle();
      result.current.handleNumber(5);
    });

    expect(result.current.board).toBe(pausedBoard);
    expect(result.current.selectedCell).toEqual({ row: 0, col: 0 });
    expect(result.current.notesMode).toBe(true);
    expect(result.current.elapsedSeconds).toBe(0);

    act(() => {
      result.current.handleResume();
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.elapsedSeconds).toBe(1);
    act(() => {
      vi.advanceTimersByTime(200);
      result.current.handlePause();
    });
    expect(result.current.isPaused).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);
    expect(result.current.board).toBe(pausedBoard);
  });

  it("pauses when hidden and requires an explicit resume after returning", () => {
    const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      vi.advanceTimersByTime(1_200);
      visibility.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.isPaused).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);

    act(() => {
      result.current.handleResume();
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.isPaused).toBe(true);

    act(() => {
      visibility.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.isPaused).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);

    act(() => {
      result.current.handleResume();
    });
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.isPaused).toBe(false);
    expect(result.current.elapsedSeconds).toBe(2);
  });

  it("counts partial active time up to the final correct entry", () => {
    const { result } = renderHook(() => useSudokuGame());

    act(() => {
      vi.advanceTimersByTime(600);
      result.current.handlePause();
    });
    act(() => {
      vi.advanceTimersByTime(5_000);
      result.current.handleResume();
    });
    act(() => {
      vi.advanceTimersByTime(600);
      result.current.handleCellClick(0, 0);
      result.current.handleNumber(5);
    });

    expect(result.current.isCompleted).toBe(true);
    expect(result.current.elapsedSeconds).toBe(1);
    act(() => {
      vi.advanceTimersByTime(5_000);
      result.current.handlePause();
    });
    expect(result.current.elapsedSeconds).toBe(1);
    expect(result.current.isPaused).toBe(false);
  });

  it("starts paused when mounted in a hidden browser tab", () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { result } = renderHook(() => useSudokuGame());

    expect(result.current.isPaused).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.elapsedSeconds).toBe(0);
  });
});
