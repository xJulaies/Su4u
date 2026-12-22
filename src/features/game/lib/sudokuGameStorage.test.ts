import { describe, expect, it, vi } from "vitest";
import type { TSudokuGameState } from "./sudokuGameReducer";
import { createTestBoard } from "../test/testBoards";
import { loadSudokuGame, saveSudokuGame } from "./sudokuGameStorage";
import { createSudokuGameIdentity } from "./sudokuGameRecord";
import { createSudokuGameResult } from "./sudokuGameReducer";

function createState(): TSudokuGameState {
  const board = createTestBoard([{ row: 0, col: 0 }]);
  board[0][0].notes = [1, 5];

  return {
    identity: createSudokuGameIdentity(board, "game-1", 500),
    mistakes: 0,
    hintsUsed: 0,
    results: [],
    board,
    selectedCell: { row: 0, col: 0 },
    notesMode: true,
    elapsedMilliseconds: 12_500,
    totalActiveMilliseconds: 12_500,
    timerUpdatedAt: 50_000,
    isPaused: false,
    isCompleted: false,
    currentDifficulty: "hard",
  };
}

describe("saveSudokuGame", () => {
  it("writes a versioned snapshot without the runtime clock reference", () => {
    const state = createState();
    const setItem = vi.fn();

    expect(saveSudokuGame(state, { setItem }, 1_000)).toMatchObject({ status: "saved" });
    expect(setItem).toHaveBeenCalledOnce();
    expect(setItem).toHaveBeenCalledWith(
      "su4u.active-game",
      JSON.stringify({
        version: 3,
        owner: "guest",
        savedAt: 1_000,
        game: {
          identity: state.identity,
          mistakes: 0,
          hintsUsed: 0,
          board: state.board,
          selectedCell: state.selectedCell,
          notesMode: true,
          elapsedMilliseconds: 12_500,
          totalActiveMilliseconds: 12_500,
          isPaused: false,
          isCompleted: false,
          currentDifficulty: "hard",
        },
        results: [],
      }),
    );
    expect(state.timerUpdatedAt).toBe(50_000);
  });

  it("reports storage failure without crashing gameplay", () => {
    const setItem = vi.fn(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });

    expect(saveSudokuGame(createState(), { setItem })).toEqual({
      status: "failed",
    });
  });
});

describe("loadSudokuGame", () => {
  function readSnapshot() {
    const setItem = vi.fn();
    saveSudokuGame(createState(), { setItem }, 1_000);
    const text: string = setItem.mock.calls[0][1];
    return text;
  }

  it("restores progress paused without a running clock", () => {
    const result = loadSudokuGame({ getItem: () => readSnapshot() });
    expect(result).toEqual({
      status: "loaded",
      snapshot: readSnapshot(),
      state: { ...createState(), isPaused: true, timerUpdatedAt: null },
    });
  });

  it("distinguishes an empty slot from unavailable storage", () => {
    expect(loadSudokuGame({ getItem: () => null })).toEqual({ status: "empty" });
    expect(loadSudokuGame({
      getItem: () => { throw new DOMException("Blocked", "SecurityError"); },
    })).toEqual({ status: "failed" });
  });

  it.each(["{", "null", "[]", '{"version":2}', '{"version":1,"game":{}}'])(
    "rejects malformed or unsupported data %s",
    (text) => {
      expect(loadSudokuGame({ getItem: () => text })).toEqual({ status: "invalid" });
    },
  );

  it.each([
    { selectedCell: { row: 9, col: 0 } },
    { elapsedMilliseconds: -1 },
    { elapsedMilliseconds: null },
    { currentDifficulty: "expert" },
    { notesMode: "yes" },
    { isPaused: null },
    { isCompleted: true },
    { board: [] },
    { board: Array.from({ length: 9 }, () => Array(9).fill(null)) },
  ])("rejects invalid game fields %j", (fields) => {
    const snapshot: unknown = JSON.parse(readSnapshot());
    if (typeof snapshot !== "object" || snapshot === null || !("game" in snapshot)) {
      throw new Error("Expected snapshot");
    }
    const text = JSON.stringify({ ...snapshot, game: { ...createState(), ...fields } });
    expect(loadSudokuGame({ getItem: () => text })).toEqual({ status: "invalid" });
  });

  it("rejects inconsistent cells and invalid Sudoku solutions", () => {
    for (const cell of [
      { notes: [0] },
      { notes: [1, 1] },
      { isGiven: true },
      { isError: true },
      { solutionValue: 3 },
    ]) {
      const state = createState();
      Object.assign(state.board[0][0], cell);
      const setItem = vi.fn();
      saveSudokuGame(state, { setItem });
      expect(loadSudokuGame({ getItem: () => setItem.mock.calls[0][1] })).toEqual({
        status: "invalid",
      });
    }
  });

  it("keeps a completed game completed instead of making it resumable", () => {
    const board = createTestBoard();
    const completed = {
      ...createState(), board, isCompleted: true,
      identity: createSudokuGameIdentity(board, "game-1", 500),
    };
    const state = { ...completed, results: [createSudokuGameResult(completed, "completed", 1_000)] };
    const setItem = vi.fn();
    saveSudokuGame(state, { setItem });
    expect(loadSudokuGame({ getItem: () => setItem.mock.calls[0][1] })).toMatchObject({
      status: "loaded",
      state: { ...state, isPaused: false, timerUpdatedAt: null },
    });
  });
});

describe("game record persistence", () => {
  function legacySnapshot(isCompleted = false): string {
    const state = createState();
    return JSON.stringify({
      version: 1,
      savedAt: 1_000,
      game: {
        board: isCompleted ? createTestBoard() : state.board,
        selectedCell: state.selectedCell,
        notesMode: state.notesMode,
        elapsedMilliseconds: state.elapsedMilliseconds,
        isPaused: false,
        isCompleted,
        currentDifficulty: state.currentDifficulty,
      },
    });
  }

  it("migrates a legacy save without fabricating unknown metrics or changing storage on read", () => {
    const text = legacySnapshot();
    const storage = { getItem: vi.fn(() => text), setItem: vi.fn() };
    const first = loadSudokuGame(storage);
    const second = loadSudokuGame(storage);
    if (first.status !== "loaded" || second.status !== "loaded") throw new Error("Expected migration");
    expect(first.state.board).toEqual(createState().board);
    expect(first.state.elapsedMilliseconds).toBe(12_500);
    expect(first.state.isPaused).toBe(true);
    expect(first.state.identity).toEqual(second.state.identity);
    expect(first.state.identity.startedAt).toBeNull();
    expect(first.state.mistakes).toBeNull();
    expect(first.state.totalActiveMilliseconds).toBeNull();
    expect(first.state.results).toEqual([]);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(saveSudokuGame(first.state, storage, 2_000, text).status).toBe("saved");
    const upgraded = loadSudokuGame({ getItem: () => storage.setItem.mock.calls[0][1] });
    expect(upgraded).toMatchObject({ status: "loaded", state: first.state });
  });

  it("migrates a completed legacy game into one stable result with unknown timestamps", () => {
    const text = legacySnapshot(true);
    const migrated = loadSudokuGame({ getItem: () => text });
    if (migrated.status !== "loaded") throw new Error("Expected migration");
    expect(migrated.state.results).toEqual([{
      identity: migrated.state.identity, difficulty: "hard", outcome: "completed",
      elapsedMilliseconds: 12_500, totalActiveMilliseconds: null, mistakes: null, hintsUsed: 0, finishedAt: null,
    }]);
    const setItem = vi.fn();
    saveSudokuGame(migrated.state, { setItem }, 2_000);
    expect(loadSudokuGame({ getItem: () => setItem.mock.calls[0][1] })).toMatchObject({
      status: "loaded", state: { identity: migrated.state.identity, results: migrated.state.results },
    });
  });

  it("commits the result history and current game in one write", () => {
    const state = createState();
    const result = createSudokuGameResult({
      ...state, identity: { ...state.identity, gameId: "previous-game" },
    }, "givenUp", 1_000);
    const setItem = vi.fn();
    saveSudokuGame({ ...state, results: [result] }, { setItem }, 2_000);
    expect(setItem).toHaveBeenCalledOnce();
    expect(loadSudokuGame({ getItem: () => setItem.mock.calls[0][1] })).toMatchObject({
      status: "loaded", state: { identity: state.identity, results: [result] },
    });
  });

  it("preserves both progress and history when saving fails or a competing tab writes", () => {
    const state = createState();
    const previous = JSON.stringify({ keep: "existing progress and history" });
    const storage = {
      getItem: () => previous,
      setItem: vi.fn(() => { throw new DOMException("Full", "QuotaExceededError"); }),
    };
    expect(saveSudokuGame(state, storage, 2_000, "stale")).toEqual({ status: "conflict" });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(saveSudokuGame(state, storage, 2_000, previous)).toEqual({ status: "failed" });
    expect(storage.getItem()).toBe(previous);
  });

  it.each([
    { identity: { gameId: "" } },
    { identity: { puzzleId: "different puzzle" } },
    { identity: { puzzleVersion: 2 } },
    { identity: { startedAt: -1 } },
    { identity: { mode: "unsupported" } },
    { mistakes: -1 },
    { mistakes: 1.5 },
    { hintsUsed: 1 },
    { totalActiveMilliseconds: 12_499 },
    { totalActiveMilliseconds: "unknown" },
  ])("rejects invalid current-game metadata %j", (fields) => {
    const state = createState();
    const setItem = vi.fn();
    saveSudokuGame(state, { setItem });
    const raw: unknown = JSON.parse(setItem.mock.calls[0][1]);
    if (typeof raw !== "object" || raw === null) throw new Error("Expected snapshot");
    const game = {
      ...state, ...fields,
      identity: { ...state.identity, ...fields.identity },
    };
    expect(loadSudokuGame({ getItem: () => JSON.stringify({ ...raw, game }) })).toEqual({ status: "invalid" });
  });

  it("rejects duplicate, invalid, or conflicting result records", () => {
    const state = createState();
    const previous = createSudokuGameResult({
      ...state, identity: { ...state.identity, gameId: "previous-game" },
    }, "givenUp", 1_000);
    for (const results of [
      [previous, previous],
      [{ ...previous, outcome: "lost" }],
      [{ ...previous, elapsedMilliseconds: -1 }],
      [{ ...previous, finishedAt: 100 }],
      [{ ...previous, hintsUsed: 4 }],
      [{ ...previous, identity: { ...previous.identity, gameId: "" } }],
      [createSudokuGameResult(state, "givenUp", 1_000)],
    ]) {
      const setItem = vi.fn();
      saveSudokuGame(state, { setItem });
      const snapshot: unknown = JSON.parse(setItem.mock.calls[0][1]);
      if (typeof snapshot !== "object" || snapshot === null) throw new Error("Expected snapshot");
      expect(loadSudokuGame({ getItem: () => JSON.stringify({ ...snapshot, results }) })).toEqual({ status: "invalid" });
    }
  });

  it("rejects a completed game without its matching result", () => {
    const board = createTestBoard();
    const state = {
      ...createState(), board, isCompleted: true,
      identity: createSudokuGameIdentity(board, "game-1", 500),
    };
    for (const results of [
      [],
      [{ ...createSudokuGameResult(state, "completed", 1_000), mistakes: 2 }],
      [createSudokuGameResult(state, "givenUp", 1_000)],
    ]) {
      const setItem = vi.fn();
      saveSudokuGame({ ...state, results }, { setItem });
      expect(loadSudokuGame({ getItem: () => setItem.mock.calls[0][1] })).toEqual({ status: "invalid" });
    }
  });
});

describe("guest save ownership", () => {
  function readSnapshot(): Record<string, unknown> {
    const state = createState();
    const result = createSudokuGameResult({
      ...state, identity: { ...state.identity, gameId: "previous-game" },
    }, "givenUp", 1_000);
    const setItem = vi.fn();
    saveSudokuGame({ ...state, results: [result] }, { setItem }, 2_000);
    const snapshot: unknown = JSON.parse(setItem.mock.calls[0][1]);
    if (typeof snapshot !== "object" || snapshot === null || Array.isArray(snapshot)) {
      throw new Error("Expected snapshot");
    }
    return { ...snapshot };
  }

  it("upgrades version 2 progress and history as guest data without changing game IDs or counters", () => {
    const snapshot = readSnapshot();
    const text = JSON.stringify({ ...snapshot, version: 2, owner: undefined });
    const storage = { getItem: () => text, setItem: vi.fn() };
    const legacy = loadSudokuGame(storage);
    const current = loadSudokuGame({ getItem: () => JSON.stringify(snapshot) });
    expect(legacy).toMatchObject({ status: "loaded" });
    if (legacy.status !== "loaded" || current.status !== "loaded") throw new Error("Expected guest save");
    expect(legacy.state).toEqual(current.state);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(saveSudokuGame(legacy.state, storage, 3_000, text).status).toBe("saved");
    const upgraded: unknown = JSON.parse(storage.setItem.mock.calls[0][1]);
    expect(upgraded).toMatchObject({ version: 3, owner: "guest", results: snapshot.results });
  });

  it.each([undefined, null, "account", { kind: "account", userId: "test-user" }, "unknown"])(
    "rejects a version 3 save without explicit guest ownership: %j", (owner) => {
      const text = JSON.stringify({ ...readSnapshot(), version: 3, owner });
      const storage = { getItem: () => text, setItem: vi.fn() };
      expect(loadSudokuGame(storage)).toEqual({ status: "invalid" });
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(storage.getItem()).toBe(text);
    },
  );

  it.each([1, 2])("does not reinterpret an explicitly account-owned version %i save as guest data", (version) => {
    const text = JSON.stringify({ ...readSnapshot(), version, owner: "account" });
    expect(loadSudokuGame({ getItem: () => text })).toEqual({ status: "invalid" });
  });
});
