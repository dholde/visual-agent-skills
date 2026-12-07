import { expect, type Locator, type Page, test } from "@playwright/test";

/** Browser tests of the review UI with the bundled sample review and diff. */

const stepTitle = (page: Page) => page.locator("#step-title");
const stepDetails = (page: Page) => page.locator('section[aria-labelledby="step-title"]');
const header = (page: Page) => page.locator("header");

async function openTour(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Semantic-Tour" }).click();
  await expect(stepTitle(page)).toBeVisible();
}

async function openStep(page: Page, title: string) {
  await page
    .getByRole("navigation", { name: "Tour steps" })
    .getByRole("button", { name: title })
    .click();
  await expect(stepTitle(page)).toHaveText(title);
}

/** Waits until a (smooth) scroll has come to rest. */
async function waitForScrollToSettle(page: Page) {
  let last = Number.NaN;
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => window.scrollY);
        const settled = y === last;
        last = y;
        return settled;
      },
      { intervals: [150] },
    )
    .toBe(true);
}

/**
 * After the scroll has settled, the element's top edge is in the viewport and
 * not hidden under the sticky header. (Checking during a smooth scroll would
 * pass too early, while the element moves past the right spot.)
 */
async function expectInViewBelowHeader(page: Page, target: Locator) {
  await waitForScrollToSettle(page);
  const bar = await header(page).boundingBox();
  const box = await target.boundingBox();
  const height = page.viewportSize()?.height ?? 0;
  expect(bar).not.toBeNull();
  expect(box).not.toBeNull();
  expect(box?.y, "hidden under the sticky header").toBeGreaterThanOrEqual(
    (bar?.y ?? 0) + (bar?.height ?? 0) - 1,
  );
  expect(box?.y, "below the visible area").toBeLessThan(height - 100);
}

/** The jump highlight is on the element and visible. */
async function expectSpotlight(target: Locator) {
  const mark = target.locator("span.animate-spotlight");
  await expect(mark).toBeAttached();
  await expect
    .poll(() => mark.evaluate((el) => Number(getComputedStyle(el).opacity)))
    .toBeGreaterThan(0.5);
}

test.describe("semantic tour", () => {
  test("starts from the overview", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Start tour" }).click();

    await expect(page.getByRole("tab", { name: "Semantic-Tour" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(stepTitle(page)).toHaveText("Add server connection config");
    await expect(stepDetails(page)).toContainText("Step 01 / 07");
  });

  test("moves between steps with Previous and Next", async ({ page }) => {
    await openTour(page);
    const previous = page.getByRole("button", { name: "Previous step" });
    const next = page.getByRole("button", { name: "Next step" });

    await expect(previous).toBeDisabled();
    await next.click();
    await expect(stepTitle(page)).toHaveText("Add database config");
    await previous.click();
    await expect(stepTitle(page)).toHaveText("Add server connection config");
  });

  test("moves between steps with the arrow keys", async ({ page }) => {
    await openTour(page);
    // Move focus away from the tabs, which use the arrow keys themselves.
    await stepTitle(page).click();

    await page.keyboard.press("ArrowRight");
    await expect(stepTitle(page)).toHaveText("Add database config");
    await page.keyboard.press("ArrowLeft");
    await expect(stepTitle(page)).toHaveText("Add server connection config");
  });

  test("jumps to a step from the timeline and ends on the overview", async ({ page }) => {
    await openTour(page);
    await openStep(page, "Test the config loading");

    await page.getByRole("button", { name: "Back to overview" }).click();
    await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("jumps from Affected files to the code and highlights it", async ({ page }) => {
    await openTour(page);
    await openStep(page, "Add user and todo repositories");
    await stepDetails(page)
      .getByRole("button", { name: /lines 50–126/ })
      .click();

    const block = page.locator("#anchor-1");
    await expect(block).toContainText("One class per table");
    await expectInViewBelowHeader(page, block);
    await expectSpotlight(block);
  });

  test("shows a concern and links it to its code", async ({ page }) => {
    await page.goto("/");
    const flaggedStep = page
      .getByRole("listitem")
      .filter({ hasText: "Serve requests from the database" });
    await expect(flaggedStep).toContainText("Review closely");

    await page.getByRole("tab", { name: "Semantic-Tour" }).click();
    await openStep(page, "Serve requests from the database");
    const concern = page.getByRole("complementary", { name: "Review closely" });
    await expect(concern).toContainText("complete any other user's todo");

    await concern.getByRole("button", { name: "Show the code" }).click();
    const block = page.locator("#anchor-2");
    await expect(block).toContainText("Review closely");
    await expect(block).toContainText("repos.todos.complete(id)");
    await expectInViewBelowHeader(page, block);
    await expectSpotlight(block);
  });

  test("colors the code", async ({ page }) => {
    await openTour(page);
    await expect(page.locator("#anchor-1 td span[style*='--shiki-dark']").first()).toBeVisible();
  });

  test("keeps the highlight still under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openTour(page);
    await stepDetails(page)
      .getByRole("button", { name: /AGENTS\.md/ })
      .click();

    const mark = page.locator("#anchor-3 span.animate-spotlight");
    await expect
      .poll(() => mark.evaluate((el) => getComputedStyle(el).animationName))
      .toBe("spotlight-still");
  });
});

test.describe("sticky bars", () => {
  for (const tab of ["Overview", "Semantic-Tour", "Diff"]) {
    test(`the tabs stay at the top on ${tab}`, async ({ page }) => {
      await page.goto("/");
      await page.getByRole("tab", { name: tab }).click();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);

      expect((await header(page).boundingBox())?.y).toBe(0);
      await expect(page.getByRole("tablist")).toBeInViewport();
    });
  }

  test("the step buttons stay at the bottom of the tour", async ({ page }) => {
    await openTour(page);
    await openStep(page, "Add user and todo repositories");
    await page.evaluate(() => window.scrollTo(0, 1200));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);

    const nav = page.getByRole("navigation", { name: "Step navigation" });
    await expect(nav.getByRole("button", { name: "Next step" })).toBeInViewport();
    const box = await nav.boundingBox();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(page.viewportSize()?.height);
  });
});

test.describe("diff", () => {
  test("lists every file and jumps to one with a highlight", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Diff" }).click();
    const files = page.getByRole("navigation", { name: "Changed files" });
    await expect(files.getByRole("listitem")).toHaveCount(9);

    await files.getByRole("button", { name: /^routes\.ts/ }).click();
    const card = page.getByRole("article", { name: "src/routes.ts" });
    await expectInViewBelowHeader(page, card);
    await expectSpotlight(card);
  });

  test("jumps below the taller header on a narrow screen", async ({ page }) => {
    await page.setViewportSize({ width: 500, height: 800 });
    await page.goto("/");
    await page.getByRole("tab", { name: "Diff" }).click();

    await page
      .getByRole("navigation", { name: "Changed files" })
      .getByRole("button", { name: /^db\.ts/ })
      .click();
    await expectInViewBelowHeader(page, page.getByRole("article", { name: "src/db.ts" }));
  });
});
