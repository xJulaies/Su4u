import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { createTestBoard } from "../src/features/game/test/testBoards";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readGame(page: Page) {
  const text = await page.evaluate(() => localStorage.getItem("su4u.active-game"));
  const saved: unknown = JSON.parse(text ?? "null");
  if (
    !isRecord(saved) || saved.version !== 3 || saved.owner !== "guest" || !isRecord(saved.game) ||
    !isRecord(saved.game.identity) || !Array.isArray(saved.results)
  ) throw new Error("Expected a version 3 guest save");
  const results: unknown[] = saved.results;
  return { identity: saved.game.identity, mistakes: saved.game.mistakes, results };
}

for (const theme of ["light", "dark"] as const) {
  test(`migrates, restarts, and preserves completed results in ${theme} theme`, async ({ page }) => {
    await page.addInitScript(({ board, theme }) => {
      if (localStorage.getItem("su4u.active-game") !== null) return;
      localStorage.setItem("theme", theme);
      localStorage.setItem("su4u.active-game", JSON.stringify({
        version: 1,
        savedAt: 1_000,
        game: {
          board, selectedCell: null, notesMode: false, elapsedMilliseconds: 600,
          isPaused: false, isCompleted: false, currentDifficulty: "medium",
        },
      }));
    }, { board: createTestBoard([{ row: 0, col: 0 }, { row: 0, col: 1 }]), theme });
    await page.goto("game");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.getByRole("button", { name: "Continue", exact: true }).press("Enter");
    const migrated = await readGame(page);
    expect(migrated.identity.startedAt).toBeNull();
    expect(migrated.mistakes).toBeNull();

    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await page.getByRole("button", { name: "Restart current game" }).press("Enter");
    await expect.poll(async () => (await readGame(page)).mistakes).toBe(0);
    const restarted = await readGame(page);
    expect(restarted.identity).toEqual(migrated.identity);
    expect(restarted.mistakes).toBe(0);
    expect(restarted.results).toEqual([]);

    const firstCell = page.locator('button[data-row="0"][data-col="0"]');
    const numberPad = page.locator("fieldset");
    await firstCell.click();
    await numberPad.getByRole("button", { name: "3", exact: true }).click();
    await numberPad.getByRole("button", { name: "3", exact: true }).click();
    await expect.poll(async () => (await readGame(page)).mistakes).toBe(1);

    // Canceling replacement must leave the current game without a terminal result.
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await page.getByRole("button", { name: "Hard", exact: true }).click();
    await page.getByRole("button", { name: "Keep playing", exact: true }).click();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    expect((await readGame(page)).results).toEqual([]);

    await numberPad.getByRole("button", { name: "5", exact: true }).click();
    await page.locator('button[data-row="0"][data-col="1"]').click();
    await numberPad.getByRole("button", { name: "3", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "You win!" })).toBeVisible();
    await expect.poll(async () => (await readGame(page)).results.length).toBe(1);
    const completed = await readGame(page);
    expect(completed.results).toHaveLength(1);
    expect(completed.results[0]).toMatchObject({
      identity: migrated.identity, outcome: "completed", mistakes: 1, hintsUsed: 0,
    });

    await page.reload();
    await expect(page.getByRole("dialog", { name: "You win!" })).toBeVisible();
    expect((await readGame(page)).results).toEqual(completed.results);
    await page.getByRole("button", { name: "Play again", exact: true }).click();
    await expect.poll(async () => (await readGame(page)).identity.gameId).not.toBe(completed.identity.gameId);
    const replay = await readGame(page);
    expect(replay.identity.gameId).not.toBe(completed.identity.gameId);
    expect(replay.results).toEqual(completed.results);

    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await page.getByRole("button", { name: "Hard", exact: true }).click();
    await expect.poll(async () => (await readGame(page)).results.length).toBe(2);
    const replaced = await readGame(page);
    expect(replaced.results).toHaveLength(2);
    expect(replaced.results[1]).toMatchObject({ identity: replay.identity, outcome: "givenUp" });
    await page.reload();
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
    expect((await readGame(page)).results).toEqual(replaced.results);
  });
}
