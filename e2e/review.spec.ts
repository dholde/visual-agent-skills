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

test.describe("overview", () => {
  test("shows the title and the parts in order", async ({ page }) => {
    await page.goto("/");
    const overview = page.getByRole("tabpanel");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Add server and database config and serve data from the database",
    );
    await expect(overview.getByRole("heading", { level: 2 })).toHaveText([
      "Your review",
      "Summary",
      "Motivation",
      "What changed",
      "Affected areas",
      "Risks",
      "Start the semantic tour",
      "How the pieces connect",
    ]);
    await expect(overview.getByText("Inferred from the code")).toBeVisible();
  });

  test("lists critical risks first, and change-wide risks with the same review options as a step", async ({
    page,
  }) => {
    await page.goto("/");
    const section = page.locator('section[aria-labelledby="risks-title"]');
    const changeWide = section.getByRole("region", { name: "Whole change" });
    const changeRisks = changeWide.locator("li");
    const stepRisks = section.getByRole("listitem").filter({ hasText: "Open the step" });

    await expect(section).toContainText("1 critical · 1 required · 1 to consider");
    await expect(section.getByRole("listitem").first()).toContainText("CriticalStep 06");
    await expect(changeRisks).toHaveCount(2);
    await expect(changeRisks.nth(0)).toContainText("Required");
    await expect(changeRisks.nth(0)).toContainText("DATABASE_URL");
    await expect(changeRisks.nth(1)).toContainText("Consider");
    await expect(
      changeWide.getByRole("group", { name: "Review options" }).getByRole("button"),
    ).toHaveText([/Acknowledged$/, /Comment$/, /Ask the agent$/]);

    await expect(stepRisks).toHaveCount(1);
    await expect(stepRisks.nth(0)).toContainText(
      "CriticalStep 06 · Serve requests from the database",
    );
    await stepRisks.nth(0).getByRole("button", { name: "Open the step" }).click();
    await expect(stepTitle(page)).toHaveText("Serve requests from the database");
    await expect(
      stepDetails(page).getByRole("region", { name: "Risks", exact: true }),
    ).toBeVisible();
  });

  test("a comment on the change-wide risks without acknowledgement is an open point", async ({
    page,
  }) => {
    await page.goto("/");
    const changeWide = page.getByRole("region", { name: "Whole change" });

    await changeWide.getByRole("button", { name: "Comment" }).click();
    await changeWide
      .getByRole("textbox", { name: "Comment on Whole change" })
      .fill("Say this in the upgrade notes.");
    await expect(changeWide.getByText("Open", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Your review" })).toContainText("1 open point");

    await changeWide.getByRole("button", { name: "Acknowledged" }).click();
    await expect(changeWide.getByText("Open", { exact: true })).toHaveCount(0);
    await expect(changeWide.getByText("Has a comment")).toBeAttached();
  });
});

test.describe("step review boxes", () => {
  const box = (page: Page, title: string) =>
    stepDetails(page).getByRole("region", { name: title, exact: true });

  test("shows What, Why, Risks and Test coverage, each with the three options", async ({
    page,
  }) => {
    await openTour(page);
    await openStep(page, "Serve requests from the database");

    await expect(stepDetails(page).getByRole("heading", { level: 2 })).toHaveText([
      "What",
      "Why",
      /Risks$/,
      "Test coverage",
      "Affected files",
    ]);
    for (const title of ["What", "Why", "Risks", "Test coverage"]) {
      const options = box(page, title)
        .getByRole("group", { name: "Review options" })
        .getByRole("button");
      await expect(options).toHaveText([
        title === "Risks" ? /Acknowledged$/ : /Looks good$/,
        /Comment$/,
        /Ask the agent$/,
      ]);
    }
    await expect(box(page, "Test coverage")).toContainText("Insufficient");
  });

  test("a comment without approval is an open point, until it is approved", async ({ page }) => {
    await openTour(page);
    const tests = box(page, "Test coverage");

    await tests.getByRole("button", { name: "Comment" }).click();
    await tests.getByRole("textbox", { name: "Comment on Test coverage" }).fill("Add a test.");
    await expect(tests.getByText("Open", { exact: true })).toBeVisible();

    await tests.getByRole("button", { name: "Looks good" }).click();
    await expect(tests.getByText("Open", { exact: true })).toHaveCount(0);
    await expect(tests.getByText("Has a comment")).toBeAttached();

    await tests.getByRole("button", { name: "Test coverage", expanded: false }).click();
    await expect(tests.getByRole("textbox")).toHaveValue("Add a test.");
  });

  test("keeps approvals when moving between steps", async ({ page }) => {
    await openTour(page);
    await box(page, "Why").getByRole("button", { name: "Looks good" }).click();
    const approvedTitle = box(page, "Why").getByRole("button", { name: "Why", expanded: false });
    await expect(approvedTitle).toBeVisible();

    await page.getByRole("button", { name: "Next step" }).click();
    await expect(approvedTitle).toHaveCount(0);
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(approvedTitle).toBeVisible();
  });

  test("turns the step green once every part is approved", async ({ page }) => {
    await openTour(page);
    const panel = stepDetails(page);
    await expect(panel).toHaveAttribute("data-state", "in-progress");

    // The first step has no risks, so every part offers "Looks good".
    for (const title of ["What", "Why", "Risks", "Test coverage"]) {
      await box(page, title).getByRole("button", { name: "Looks good" }).click();
    }

    await expect(panel).toHaveAttribute("data-state", "reviewed");
    await expect(panel.getByText("Reviewed")).toBeVisible();
    await expect
      .poll(() => panel.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe("rgb(37, 55, 44)");

    // The step's card in the timeline turns green too, and keeps its checkmark.
    const rail = page.getByRole("navigation", { name: "Tour steps" });
    const card = rail.getByRole("button", { name: /Add server connection config/ });
    await expect(card).toContainText("Reviewed");
    await expect
      .poll(() => card.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe("rgb(37, 55, 44)");

    await page.getByRole("button", { name: "Next step" }).click();
    await expect(card).toContainText("Reviewed");
    await expect(rail.getByRole("button", { name: /Add database config/ })).not.toContainText(
      "Reviewed",
    );
  });

  test("turns the step peach when it is done with open points", async ({ page }) => {
    await openTour(page);
    const panel = stepDetails(page);

    for (const title of ["What", "Why", "Risks"]) {
      await box(page, title).getByRole("button", { name: "Looks good" }).click();
    }
    const tests = box(page, "Test coverage");
    await tests.getByRole("button", { name: "Comment" }).click();
    await tests.getByRole("textbox").fill("Test the invalid port.");
    await expect(panel).toHaveAttribute("data-state", "open");
    await expect(panel.getByText("1 open point")).toBeVisible();
    await expect
      .poll(() => panel.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe("rgb(59, 51, 48)");

    const card = page
      .getByRole("navigation", { name: "Tour steps" })
      .getByRole("button", { name: /Add server connection config/ });
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(card).toContainText("1 open point");
  });

  test("collapses a part when it is approved, and expands it again", async ({ page }) => {
    await openTour(page);
    const what = box(page, "What");
    const body = page.locator("#box-what-body");
    const height = async () => (await body.boundingBox())?.height ?? -1;

    await what.getByRole("button", { name: "Looks good" }).click();
    const title = what.getByRole("button", { name: "What" });
    await expect(title).toHaveAttribute("aria-expanded", "false");
    await expect(title).toBeFocused();
    await expect.poll(height).toBeLessThan(1);

    await title.click();
    await expect(title).toHaveAttribute("aria-expanded", "true");
    await expect.poll(height).toBeGreaterThan(50);
    await expect(what.getByRole("button", { name: "Looks good" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Taking the approval back leaves the part open, without the checkmark title.
    await what.getByRole("button", { name: "Looks good" }).click();
    await expect(title).toHaveCount(0);
    await expect.poll(height).toBeGreaterThan(50);
  });
});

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

  test("shows a step risk and links it to its code", async ({ page }) => {
    await page.goto("/");
    const flaggedStep = page
      .locator('section[aria-labelledby="tour-title"] li')
      .filter({ hasText: "Serve requests from the database" });
    await expect(flaggedStep).toContainText("Critical risk");

    await page.getByRole("tab", { name: "Semantic-Tour" }).click();
    await openStep(page, "Serve requests from the database");
    const risks = page.getByRole("region", { name: "Risks", exact: true });
    await expect(risks).toContainText("complete any other user's todo");

    await risks.getByRole("button", { name: "Show the code" }).click();
    const block = page.locator("#anchor-2");
    await expect(block).toContainText("Critical risk");
    await expect(risks).toContainText("Critical");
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
      // The compact layout leaves little to scroll on short pages; any real scroll will do.
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

      expect((await header(page).boundingBox())?.y).toBe(0);
      await expect(page.getByRole("tablist")).toBeInViewport();
    });
  }

  test("the step buttons stay at the bottom of the step panel", async ({ page }) => {
    await openTour(page);
    await openStep(page, "Add user and todo repositories");
    await page.evaluate(() => window.scrollTo(0, 1200));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);

    const nav = stepDetails(page).getByRole("navigation", { name: "Step navigation" });
    await expect(nav.getByRole("button", { name: "Next step" })).toBeInViewport();
    const panel = await stepDetails(page).boundingBox();
    const box = await nav.boundingBox();
    // The buttons end where the panel ends, which stays on screen.
    expect(
      Math.abs((panel?.y ?? 0) + (panel?.height ?? 0) - ((box?.y ?? 0) + (box?.height ?? 0))),
    ).toBeLessThan(20);
    expect((panel?.y ?? 0) + (panel?.height ?? 0)).toBeLessThanOrEqual(
      page.viewportSize()?.height ?? 0,
    );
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
