import { expect, test } from "@playwright/test";

test("closing an older tab preserves progress saved by another tab", async ({ page, context }) => {
  await page.goto("game");
  await expect(page.locator("button[data-row][data-col]")).toHaveCount(81);
  const second = await context.newPage();
  await second.goto("game");
  await second.getByRole("button", { name: "Continue", exact: true }).click();
  const cells = second.locator("button[data-row][data-col]");
  const index = await cells.evaluateAll((elements) =>
    elements.findIndex((element) => element.textContent?.trim() === ""),
  );
  expect(index).toBeGreaterThanOrEqual(0);
  await cells.nth(index).click();
  await second.getByRole("button", { name: "Notes off" }).click();
  const number = second.locator("button:not([data-row]):enabled")
    .filter({ hasText: /^[1-9]$/ }).first();
  const note = (await number.innerText()).trim();
  await number.click();
  await expect(cells.nth(index)).toContainText(note);
  const board = await cells.allTextContents();
  await page.close();
  await second.reload();
  await second.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(cells).toHaveText(board);
});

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
    hasText: "Your saved game could not be loaded.",
  })).toBeVisible();
  await page.getByRole("button", { name: "change Theme" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("button[data-row][data-col]")).toHaveCount(81);
  expect(errors).toEqual([]);
});

test("reloads the preserved game after a temporary read failure", async ({ page }) => {
  await page.goto("game");
  const cells = page.locator("button[data-row][data-col]");
  await expect(cells).toHaveCount(81);
  const index = await cells.evaluateAll((elements) =>
    elements.findIndex((element) => element.textContent?.trim() === ""),
  );
  expect(index).toBeGreaterThanOrEqual(0);
  await cells.nth(index).click();
  await page.getByRole("button", { name: "Notes off" }).click();
  const number = page.locator("button:not([data-row]):enabled")
    .filter({ hasText: /^[1-9]$/ }).first();
  const note = (await number.innerText()).trim();
  await number.click();
  await expect(cells.nth(index)).toContainText(note);
  const board = await cells.allTextContents();
  await page.getByRole("button", { name: "Pause", exact: true }).click();

  await page.addInitScript(`
    if (!sessionStorage.getItem("test-read-failure-seen")) {
      sessionStorage.setItem("test-read-failure-seen", "true");
      const originalGetItem = Storage.prototype.getItem;
      Storage.prototype.getItem = function(key) {
        if (key === "su4u.active-game") {
          throw new DOMException("Temporarily blocked", "SecurityError");
        }
        return originalGetItem.call(this, key);
      };
    }
  `);
  await page.reload();
  await expect(page.getByRole("status").filter({
    hasText: "Your saved game could not be loaded.",
  })).toBeVisible();
  await page.getByRole("button", { name: "Reload saved game" }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(cells).toHaveText(board);
});
