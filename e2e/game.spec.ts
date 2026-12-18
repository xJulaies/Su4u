import { expect, test } from "@playwright/test";
import type { Page as TPage } from "@playwright/test";

async function setPageHidden(page: TPage, hidden: boolean) {
  await page.locator("html").evaluate((element, value) => {
    const ownerDocument = element.ownerDocument;
    Object.defineProperty(ownerDocument, "hidden", { configurable: true, value });
    ownerDocument.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("respects reduced motion on the pause and continue control", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("game");

  const pause = page.getByRole("button", { name: "Pause", exact: true });
  await expect(pause).toHaveCSS("transition-duration", "0s");
  await pause.hover();
  await expect(pause).toHaveCSS("transform", "none");
  await pause.click();

  const continueButton = page.getByRole("button", { name: "Continue", exact: true });
  await expect(continueButton).toHaveCSS("transition-duration", "0s");
  await continueButton.hover();
  await expect(continueButton).toHaveCSS("transform", "none");
});

test("pauses and resumes the same game without counting paused time", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("game");
  const cells = page.locator("button[data-row][data-col]");
  await expect(cells).toHaveCount(81);
  const firstEditable = await cells.evaluateAll((elements) =>
    elements.findIndex((element) => element.textContent?.trim() === ""),
  );
  expect(firstEditable).toBeGreaterThanOrEqual(0);
  const editableCell = cells.nth(firstEditable);
  await editableCell.click();
  await page.getByRole("button", { name: "Notes off" }).click();
  const noteButton = page
    .locator("button:not([data-row]):enabled")
    .filter({ hasText: /^[1-9]$/ })
    .first();
  const note = (await noteButton.innerText()).trim();
  await noteButton.click();
  await expect(editableCell).toContainText(note);

  const timer = page.getByText(/^Time: \d/);
  await page.clock.runFor(1_000);
  await page.getByRole("button", { name: "Pause", exact: true }).press("Enter");
  const continueButton = page.getByRole("button", { name: "Continue", exact: true });
  await expect(continueButton).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Game paused" })).toBeVisible();
  await expect(cells).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Notes on" })).toBeDisabled();
  await expect(page.getByRole("button", { name: note, exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "New Game" })).toBeDisabled();

  const pausedTime = await timer.innerText();
  await page.clock.runFor(2_000);
  await expect(timer).toHaveText(pausedTime);
  await continueButton.press("Enter");
  await expect(cells).toHaveCount(81);
  await expect(editableCell).toContainText(note);
  await expect(editableCell).toHaveAttribute("aria-pressed", "true");
  await page.clock.runFor(2_000);
  await expect(timer).not.toHaveText(pausedTime);

  const root = page.locator("html");
  await setPageHidden(page, true);
  await expect(continueButton).toBeVisible();
  await expect(cells).toHaveCount(0);
  await setPageHidden(page, false);
  await expect(continueButton).toBeVisible();

  const initialTheme = await root.getAttribute("data-theme");
  await page.getByRole("button", { name: "change Theme" }).press("Enter");
  await expect(root).toHaveAttribute(
    "data-theme",
    initialTheme === "light" ? "dark" : "light",
  );
  await expect(continueButton).toBeVisible();
  await continueButton.press("Enter");
  await expect(cells).toHaveCount(81);
  await expect(editableCell).toContainText(note);
});

test("cancels a pending new game when the browser tab is hidden", async ({ page }) => {
  await page.goto("game");
  const cells = page.locator("button[data-row][data-col]");
  await expect(cells).toHaveCount(81);
  const editableCellIndex = await cells.evaluateAll((elements) =>
    elements.findIndex((element) => element.textContent?.trim() === ""),
  );
  expect(editableCellIndex).toBeGreaterThanOrEqual(0);
  const editableCell = cells.nth(editableCellIndex);
  await editableCell.click();

  const numberButton = page
    .locator("button:not([data-row]):enabled")
    .filter({ hasText: /^[1-9]$/ })
    .first();
  const value = (await numberButton.innerText()).trim();
  await numberButton.click();
  await expect(editableCell).toHaveText(value);
  const originalBoard = await cells.allTextContents();

  await page.getByRole("button", { name: "New Game" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Easy", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Discard current progress?" }),
  ).toBeVisible();

  await setPageHidden(page, true);
  await expect(dialog).toHaveCount(0);
  await expect(cells).toHaveCount(0);
  await setPageHidden(page, false);
  const continueButton = page.getByRole("button", { name: "Continue", exact: true });
  await expect(continueButton).toBeFocused();
  await expect(cells).toHaveCount(0);
  await continueButton.press("Enter");

  await expect(cells).toHaveText(originalBoard);
  await expect(editableCell).toHaveAttribute("aria-pressed", "true");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New Game" })).toBeEnabled();
});

test("keeps guest Sudoku playable when external services are unavailable", async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error("The app base URL is required");

  const appOrigin = new URL(baseURL).origin;
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === appOrigin
      ? route.continue()
      : route.abort(),
  );

  await page.goto("game");
  const cells = page.locator("button[data-row][data-col]");
  await expect(cells).toHaveCount(81);
  const editableCellIndex = await cells.evaluateAll((elements) =>
    elements.findIndex((element) => element.textContent?.trim() === ""),
  );
  expect(editableCellIndex).toBeGreaterThanOrEqual(0);
  const editableCell = cells.nth(editableCellIndex);
  await editableCell.click();
  await page.getByRole("button", { name: "Notes off" }).click();
  const noteButton = page
    .locator("button:not([data-row]):enabled")
    .filter({ hasText: /^[1-9]$/ })
    .first();
  const note = (await noteButton.innerText()).trim();
  await noteButton.click();
  await expect(editableCell).toContainText(note);

  await page.goto("dashboard");
  const playLink = page.getByRole("link", { name: "Play Sudoku" });
  await expect(playLink).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toHaveCount(0);

  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "change Theme" }).press("Enter");
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(playLink).toBeVisible();
  await playLink.press("Enter");
  await page.getByRole("button", { name: "Continue", exact: true }).press("Enter");
  await expect(cells).toHaveCount(81);
});

test("supports the current public Sudoku flow", async ({ page }) => {
  await page.goto("game");

  const cells = page.locator("button[data-row][data-col]");
  await expect(cells).toHaveCount(81);

  const editableCellIndex = await cells.evaluateAll((elements) =>
    elements.findIndex((element) => element.textContent?.trim() === ""),
  );
  expect(editableCellIndex).toBeGreaterThanOrEqual(0);

  const editableCell = cells.nth(editableCellIndex);
  await editableCell.click();
  await expect(editableCell).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator('button[data-peer="true"]'),
  ).toHaveCount(20);
  await page.getByRole("button", { name: "Notes off" }).click();
  await page
    .locator("button:not([data-row])")
    .filter({ hasText: /^1$/ })
    .click();

  await expect(page.getByRole("button", { name: "Notes on" })).toBeVisible();
  await expect(editableCell).toContainText("1");

  const numberControls = page
    .locator("button:not([data-row])")
    .filter({ hasText: /^[1-9]$/ });
  const numberControlPositions = await numberControls.evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().y),
  );
  expect(numberControlPositions).toHaveLength(9);
  expect(
    Math.max(...numberControlPositions) - Math.min(...numberControlPositions),
  ).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "New Game" }).click();
  const gameDialog = page.getByRole("dialog");
  await expect(gameDialog).toBeVisible();
  const gameDialogBox = await gameDialog.boundingBox();
  const dialogViewport = page.viewportSize();

  expect(gameDialogBox).not.toBeNull();
  expect(dialogViewport).not.toBeNull();

  if (gameDialogBox && dialogViewport) {
    expect(
      Math.abs(
        gameDialogBox.x + gameDialogBox.width / 2 - dialogViewport.width / 2,
      ),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(
        gameDialogBox.y +
          gameDialogBox.height / 2 -
          dialogViewport.height / 2,
      ),
    ).toBeLessThanOrEqual(1);
  }

  await page.getByRole("button", { name: "Easy", exact: true }).click();
  await page
    .getByRole("button", { name: "Start easy game", exact: true })
    .click();
  await expect(cells).toHaveCount(81);

  const board = page.locator("button[data-row][data-col]").first().locator("..");
  const boardBox = await board.boundingBox();
  const viewport = page.viewportSize();

  expect(boardBox).not.toBeNull();
  expect(viewport).not.toBeNull();

  if (boardBox && viewport) {
    expect(boardBox.x).toBeGreaterThanOrEqual(0);
    expect(boardBox.x + boardBox.width).toBeLessThanOrEqual(viewport.width);

    if (viewport.width <= 500) {
      expect(boardBox.width).toBeGreaterThanOrEqual(viewport.width - 20);
    }
  }
});
