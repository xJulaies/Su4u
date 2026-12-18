import { expect, test } from "@playwright/test";

test("restores saved progress paused after a refresh", async ({ page }) => {
  await page.clock.install();
  await page.goto("game");
  const cells = page.locator("button[data-row][data-col]");
  await expect(cells).toHaveCount(81);
  const index = await cells.evaluateAll((elements) =>
    elements.findIndex((element) => element.textContent?.trim() === ""),
  );
  expect(index).toBeGreaterThanOrEqual(0);
  const cell = cells.nth(index);
  await cell.click();
  await page.getByRole("button", { name: "Notes off" }).click();
  const number = page.locator("button:not([data-row]):enabled")
    .filter({ hasText: /^[1-9]$/ }).first();
  const note = (await number.innerText()).trim();
  await number.click();
  await expect(cell).toContainText(note);
  const board = await cells.allTextContents();
  await page.clock.runFor(2_000);
  const timer = page.getByText(/^Time: \d/);
  const savedTime = await timer.innerText();

  await page.reload();
  const continueButton = page.getByRole("button", { name: "Continue", exact: true });
  await expect(continueButton).toBeVisible();
  await expect(cells).toHaveCount(0);
  await expect(timer).toHaveText(savedTime);
  await page.clock.runFor(5_000);
  await expect(timer).toHaveText(savedTime);
  await continueButton.press("Enter");
  await expect(cells).toHaveText(board);
  await expect(cell).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Notes on" })).toBeVisible();
  await page.clock.runFor(1_000);
  await expect(timer).not.toHaveText(savedTime);
});

test("warns about failed saves while keeping the game playable", async ({ page }) => {
  await page.addInitScript(`
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "su4u.active-game") {
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      return originalSetItem.call(this, key, value);
    };
  `);
  await page.goto("game");
  await expect(page.getByRole("status").filter({
    hasText: "Your progress could not be saved in this browser.",
  })).toBeVisible();
  await expect(page.locator("button[data-row][data-col]")).toHaveCount(81);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("button[data-row][data-col]")).toHaveCount(81);
});

test("keeps the game and theme control usable when all local storage is blocked", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(`
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() { throw new DOMException("Blocked", "SecurityError"); },
    });
  `);
  await page.goto("game");
  await expect(page.locator("button[data-row][data-col]")).toHaveCount(81);
  await expect(page.getByRole("status").filter({
    hasText: "Your progress could not be saved in this browser.",
  })).toBeVisible();
  await page.getByRole("button", { name: "change Theme" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("button[data-row][data-col]")).toHaveCount(81);
  expect(errors).toEqual([]);
});
