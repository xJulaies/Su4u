import { describe, expect, it } from "vitest";
import { createTestBoard } from "../test/testBoards";
import { createInitialSudokuGameState, sudokuGameReducer } from "./sudokuGameReducer";
import { createSudokuGameIdentity } from "./sudokuGameRecord";

function createState() {
  const board = createTestBoard([{ row: 0, col: 0 }, { row: 0, col: 1 }]);
  return createInitialSudokuGameState("medium", board, createSudokuGameIdentity(board, "game-1", 1_000));
}

describe("game lifecycle records", () => {
  it("counts new wrong entries, excluding repeated values, notes, and locked cells", () => {
    const state = {
      ...createState(), selectedCell: { row: 0, col: 0 },
      board: createTestBoard([{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }]),
    };
    const wrong = sudokuGameReducer(state, { type: "numberEntered", value: 3, at: 1_100 });
    expect(wrong.mistakes).toBe(1);
    const repeated = sudokuGameReducer(wrong, { type: "numberEntered", value: 3, at: 1_200 });
    expect(repeated).toBe(wrong);
    const changed = sudokuGameReducer(wrong, { type: "numberEntered", value: 4, at: 1_300 });
    expect(changed.mistakes).toBe(2);
    const solved = sudokuGameReducer(changed, { type: "numberEntered", value: 5, at: 1_400 });
    expect(solved.mistakes).toBe(2);
    expect(sudokuGameReducer(solved, { type: "numberEntered", value: 3, at: 1_500 })).toBe(solved);
    const notes = sudokuGameReducer({ ...state, notesMode: true }, {
      type: "numberEntered", value: 4, at: 1_600,
    });
    expect(notes.mistakes).toBe(0);
  });

  it("records completion once with active time and keeps it when starting another game", () => {
    const state = {
      ...createState(), selectedCell: { row: 0, col: 0 },
      elapsedMilliseconds: 600, totalActiveMilliseconds: 600, timerUpdatedAt: 10_000,
    };
    const first = sudokuGameReducer(state, { type: "numberEntered", value: 5, at: 1_600 });
    const completed = sudokuGameReducer({ ...first, selectedCell: { row: 0, col: 1 } }, {
      type: "numberEntered", value: 3, at: 1_800,
    });
    expect(completed.results).toEqual([{
      identity: state.identity, difficulty: "medium", outcome: "completed",
      finishedAt: 1_800, elapsedMilliseconds: 600, totalActiveMilliseconds: 600, mistakes: 0, hintsUsed: 0,
    }]);
    expect(sudokuGameReducer(completed, {
      type: "numberEntered", value: 3, at: 1_900,
    })).toBe(completed);
    const board = createTestBoard([{ row: 1, col: 0 }]);
    const next = sudokuGameReducer(completed, {
      type: "boardGenerated", board, difficulty: "hard",
      identity: createSudokuGameIdentity(board, "game-2", 2_000),
      now: 11_000, at: 2_000,
    });
    expect(next.results).toBe(completed.results);
    expect(next.identity.gameId).toBe("game-2");
    expect(next.identity.puzzleId).not.toBe(state.identity.puzzleId);
  });

  it("records a replaced game as given up including the final partial second", () => {
    const state = { ...createState(), elapsedMilliseconds: 600, totalActiveMilliseconds: 600, timerUpdatedAt: 10_000 };
    const board = createTestBoard([{ row: 1, col: 0 }]);
    const action = {
      type: "boardGenerated" as const, board, difficulty: "hard" as const,
      identity: createSudokuGameIdentity(board, "game-2", 2_000),
      now: 10_250, at: 2_000,
    };
    const next = sudokuGameReducer(state, action);
    expect(next.results[0]).toMatchObject({
      outcome: "givenUp", finishedAt: 2_000, elapsedMilliseconds: 850,
      identity: state.identity,
    });
    expect(sudokuGameReducer(next, action)).toBe(next);
  });

  it("keeps restart within an unfinished game and resets its counters", () => {
    const state = { ...createState(), mistakes: 4, elapsedMilliseconds: 600, totalActiveMilliseconds: 600, timerUpdatedAt: 10_000 };
    const next = sudokuGameReducer(state, {
      type: "gameRestarted", gameId: "unused-new-id", at: 2_000, now: 10_250,
    });
    expect(next.identity).toBe(state.identity);
    expect(next.mistakes).toBe(0);
    expect(next.elapsedMilliseconds).toBe(0);
    expect(next.totalActiveMilliseconds).toBe(850);
    expect(next.results).toEqual([]);
  });

  it("replays a completed puzzle under a new game ID without altering its result", () => {
    const initial = createState();
    const first = sudokuGameReducer({ ...initial, selectedCell: { row: 0, col: 0 } }, {
      type: "numberEntered", value: 5, at: 1_500,
    });
    const completed = sudokuGameReducer({ ...first, selectedCell: { row: 0, col: 1 } }, {
      type: "numberEntered", value: 3, at: 1_600,
    });
    const replay = sudokuGameReducer(completed, {
      type: "gameRestarted", gameId: "game-2", at: 2_000, now: 2_000,
    });
    expect(replay.identity).toEqual({ ...initial.identity, gameId: "game-2", startedAt: 2_000 });
    expect(replay.results).toBe(completed.results);
    expect(replay.isCompleted).toBe(false);
    expect(replay.totalActiveMilliseconds).toBe(0);
  });

  it("does not turn pause, navigation, or clock ticks into results", () => {
    const state = createState();
    const paused = sudokuGameReducer(state, { type: "gamePaused", now: 1_500 });
    expect(paused.results).toEqual([]);
    expect(sudokuGameReducer(paused, { type: "tickTimer", now: 2_000 }).results).toEqual([]);
  });

  it("keeps unknown legacy mistakes unknown until restart", () => {
    const state = {
      ...createState(), mistakes: null, totalActiveMilliseconds: null,
      selectedCell: { row: 0, col: 0 },
    };
    const wrong = sudokuGameReducer(state, { type: "numberEntered", value: 3, at: 1_500 });
    expect(wrong.mistakes).toBeNull();
    expect(sudokuGameReducer(wrong, { type: "tickTimer", now: 1_500 }).totalActiveMilliseconds).toBeNull();
    const restarted = sudokuGameReducer(wrong, {
      type: "gameRestarted", gameId: "unused", at: 2_000, now: 2_000,
    });
    expect(restarted.mistakes).toBe(0);
    expect(restarted.totalActiveMilliseconds).toBeNull();
  });
});
