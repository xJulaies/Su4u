import { describe, expect, it } from "vitest";
import {
  isSudokuSolved,
  sudokuGameReducer,
  type TSudokuGameState,
} from "./sudokuGameReducer";
import { createTestBoard } from "../test/testBoards";
import { getCompletedSudokuValues } from "./sudokuBoardState";
import { createSudokuGameIdentity } from "./sudokuGameRecord";

function createState(): TSudokuGameState {
  return {
    identity: createSudokuGameIdentity(createTestBoard([{ row: 0, col: 0 }]), "game-1", 1_000),
    mistakes: 0,
    hintsUsed: 0,
    results: [],
    board: createTestBoard([{ row: 0, col: 0 }]),
    selectedCell: null,
    notesMode: false,
    elapsedMilliseconds: 0,
    totalActiveMilliseconds: 0,
    timerUpdatedAt: null,
    isPaused: false,
    isCompleted: false,
    currentDifficulty: "medium",
  };
}

describe("sudokuGameReducer", () => {
  it("replaces and resets the game when a board is generated", () => {
    const state = {
      ...createState(),
      selectedCell: { row: 0, col: 0 },
      notesMode: true,
      elapsedMilliseconds: 30_000,
      totalActiveMilliseconds: 30_000,
      timerUpdatedAt: null,
      isPaused: true,
    };
    const board = createTestBoard([{ row: 1, col: 1 }]);

    const nextState = sudokuGameReducer(state, {
      type: "boardGenerated",
      difficulty: "hard",
      board,
      identity: createSudokuGameIdentity(board, "game-2", 2_000),
      now: 30_000,
      at: 2_000,
    });

    expect(nextState).toEqual({
      identity: createSudokuGameIdentity(board, "game-2", 2_000),
      mistakes: 0,
      hintsUsed: 0,
      results: [{
        identity: state.identity, difficulty: "medium", outcome: "givenUp",
        finishedAt: 2_000, elapsedMilliseconds: 30_000, totalActiveMilliseconds: 30_000, mistakes: 0, hintsUsed: 0,
      }],
      board,
      selectedCell: null,
      notesMode: false,
      elapsedMilliseconds: 0,
      totalActiveMilliseconds: 0,
      timerUpdatedAt: null,
      isPaused: false,
      isCompleted: false,
      currentDifficulty: "hard",
    });
  });

  it("toggles notes mode and advances the timer", () => {
    const notesState = sudokuGameReducer(createState(), {
      type: "toggleNotesMode",
    });
    const startedState = sudokuGameReducer(notesState, {
      type: "tickTimer",
      now: 100,
    });
    const timerState = sudokuGameReducer(startedState, {
      type: "tickTimer",
      now: 1_100,
    });

    expect(notesState.notesMode).toBe(true);
    expect(timerState.elapsedMilliseconds).toBe(1_000);
  });

  it("restarts the same puzzle and clears player progress", () => {
    const board = createTestBoard([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
    ]);
    board[0][0] = {
      ...board[0][0],
      value: 3,
      notes: [5],
      isError: true,
    };
    const state: TSudokuGameState = {
      ...createState(),
      board,
      selectedCell: { row: 0, col: 0 },
      notesMode: true,
      elapsedMilliseconds: 42_000,
      isPaused: true,
    };

    const restartedState = sudokuGameReducer(state, {
      type: "gameRestarted",
      gameId: "unused",
      at: 2_000,
      now: 0,
    });

    expect(restartedState.board[0][0]).toMatchObject({
      value: null,
      notes: [],
      isError: false,
      isGiven: false,
    });
    expect(restartedState.board[0][2]).toBe(board[0][2]);
    expect(restartedState.selectedCell).toBeNull();
    expect(restartedState.notesMode).toBe(false);
    expect(restartedState.elapsedMilliseconds).toBe(0);
    expect(restartedState.timerUpdatedAt).toBeNull();
    expect(restartedState.isPaused).toBe(false);
    expect(restartedState.currentDifficulty).toBe("medium");
  });

  it("selects every cell and deselects a repeated selection", () => {
    const selectedState = sudokuGameReducer(createState(), {
      type: "cellClicked",
      row: 0,
      col: 0,
    });
    const repeatedState = sudokuGameReducer(selectedState, {
      type: "cellClicked",
      row: 0,
      col: 0,
    });
    const givenState = sudokuGameReducer(repeatedState, {
      type: "cellClicked",
      row: 0,
      col: 1,
    });

    expect(selectedState.selectedCell).toEqual({ row: 0, col: 0 });
    expect(repeatedState.selectedCell).toBeNull();
    expect(givenState.selectedCell).toEqual({ row: 0, col: 1 });
  });

  it("adds and removes notes from the selected editable cell", () => {
    const selectedState = {
      ...createState(),
      selectedCell: { row: 0, col: 0 },
      notesMode: true,
    };
    const withNote = sudokuGameReducer(selectedState, {
      type: "numberEntered", at: 2_000,
      value: 5,
    });
    const withoutNote = sudokuGameReducer(withNote, {
      type: "numberEntered", at: 2_000,
      value: 5,
    });

    expect(withNote.board[0][0].notes).toEqual([5]);
    expect(withoutNote.board[0][0].notes).toEqual([]);
  });

  it("keeps a repeated incorrect value and allows replacing it", () => {
    const board = createTestBoard([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
    ]);
    const selectedState = {
      ...createState(),
      board,
      selectedCell: { row: 0, col: 0 },
    };
    const errorState = sudokuGameReducer(selectedState, {
      type: "numberEntered", at: 2_000,
      value: 3,
    });
    const repeatedState = sudokuGameReducer(errorState, {
      type: "numberEntered", at: 2_000,
      value: 3,
    });

    expect(errorState.board[0][0]).toMatchObject({
      value: 3,
      isError: true,
    });
    expect(repeatedState).toBe(errorState);
    expect(repeatedState.board[0][0]).toMatchObject({
      value: 3,
      isError: true,
    });
    const replacedState = sudokuGameReducer(repeatedState, {
      type: "numberEntered", at: 2_000,
      value: 5,
    });
    expect(replacedState.board[0][0]).toMatchObject({
      value: 5,
      isError: false,
    });
  });

  it("removes the entered value from peer notes after a correct entry", () => {
    const board = createTestBoard([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
      { row: 3, col: 3 },
    ]);

    for (const [row, col] of [
      [0, 1],
      [1, 0],
      [1, 1],
      [3, 3],
    ] as const) {
      board[row][col] = { ...board[row][col], notes: [3, 5] };
    }

    const nextState = sudokuGameReducer(
      { ...createState(), board, selectedCell: { row: 0, col: 0 } },
      { type: "numberEntered", at: 2_000, value: 5 },
    );

    expect(nextState.board[0][1].notes).toEqual([3]);
    expect(nextState.board[1][0].notes).toEqual([3]);
    expect(nextState.board[1][1].notes).toEqual([3]);
    expect(nextState.board[3][3].notes).toEqual([3, 5]);
  });

  it("does not remove peer notes after an incorrect entry", () => {
    const board = createTestBoard([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
    ]);
    board[0][1] = { ...board[0][1], notes: [3] };

    const nextState = sudokuGameReducer(
      { ...createState(), board, selectedCell: { row: 0, col: 0 } },
      { type: "numberEntered", at: 2_000, value: 3 },
    );

    expect(nextState.board[0][1].notes).toEqual([3]);
  });

  it("ignores number entry without a selected cell", () => {
    const state = createState();

    expect(
      sudokuGameReducer(state, { type: "numberEntered", at: 2_000, value: 5 }),
    ).toBe(state);
  });

  it("completes the board after the final correct value", () => {
    const state = {
      ...createState(),
      selectedCell: { row: 0, col: 0 },
    };

    const completedState = sudokuGameReducer(state, {
      type: "numberEntered", at: 2_000,
      value: 5,
    });

    expect(completedState.board[0][0].value).toBe(5);
    expect(completedState.board[0][0].isGiven).toBe(false);
    expect(completedState.selectedCell).toEqual({ row: 0, col: 0 });
    expect(completedState.isCompleted).toBe(true);
    expect(isSudokuSolved(completedState.board)).toBe(true);
  });

  it("keeps solved player cells immutable", () => {
    const selectedState = {
      ...createState(),
      selectedCell: { row: 0, col: 0 },
    };
    const solvedState = sudokuGameReducer(selectedState, {
      type: "numberEntered", at: 2_000,
      value: 5,
    });

    expect(
      sudokuGameReducer(solvedState, { type: "numberEntered", at: 2_000, value: 3 }),
    ).toBe(solvedState);
  });

  it("recognizes complete values and ignores their input", () => {
    const state = createState();

    expect(getCompletedSudokuValues(state.board)).not.toContain(5);
    expect(getCompletedSudokuValues(state.board)).toContain(3);
    expect(
      sudokuGameReducer(state, { type: "numberEntered", at: 2_000, value: 3 }),
    ).toBe(state);
  });

  it("recognizes an incomplete board", () => {
    expect(isSudokuSolved(createState().board)).toBe(false);
  });

  it("preserves state while paused and does not accrue paused time", () => {
    const state = {
      ...createState(),
      elapsedMilliseconds: 1_000,
      totalActiveMilliseconds: 1_000,
      timerUpdatedAt: 1_000,
    };
    const paused = sudokuGameReducer(state, { type: "gamePaused", now: 1_250 });

    expect(paused).toEqual({
      ...state,
      elapsedMilliseconds: 1_250,
      totalActiveMilliseconds: 1_250,
      timerUpdatedAt: null,
      isPaused: true,
    });
    expect(sudokuGameReducer(paused, { type: "gamePaused", now: 2_000 })).toBe(paused);
    expect(sudokuGameReducer(paused, { type: "tickTimer", now: 2_000 })).toBe(paused);

    const resumed = sudokuGameReducer(paused, { type: "gameResumed", now: 5_000 });
    expect(resumed.isPaused).toBe(false);
    expect(resumed.elapsedMilliseconds).toBe(1_250);
    expect(sudokuGameReducer(resumed, { type: "gameResumed", now: 5_100 })).toBe(resumed);
    expect(
      sudokuGameReducer(resumed, { type: "tickTimer", now: 5_750 }).elapsedMilliseconds,
    ).toBe(2_000);
  });

  it("does not pause, resume, or advance a completed game", () => {
    const completed = { ...createState(), isCompleted: true };
    expect(sudokuGameReducer(completed, { type: "gamePaused", now: 1 })).toBe(completed);
    expect(sudokuGameReducer(completed, { type: "gameResumed", now: 1 })).toBe(completed);
    expect(sudokuGameReducer(completed, { type: "tickTimer", now: 1 })).toBe(completed);
  });
});
