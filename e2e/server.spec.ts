import { expect, test } from "@playwright/test";
import { E2E_TOKEN } from "../playwright.config";

/** The UI served by the real `vr` server (project "server"). */

test.describe("served by vr", () => {
  // The tests share one server and its session (e.g. the step open last), so one at a time.
  test.describe.configure({ mode: "serial" });

  test("loads the review from the server and keeps the token out of the address", async ({
    page,
  }) => {
    await page.goto(`/#token=${E2E_TOKEN}`);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Add server and database config and serve data from the database",
    );
    expect(page.url()).not.toContain("token");

    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("explains that the page needs the address with the token", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("alert")).toContainText('the address that "vr serve" printed');
  });

  test("refuses API calls without the token", async ({ request }) => {
    expect((await request.get("/api/review")).status()).toBe(401);
    const ok = await request.get("/api/review", {
      headers: { Authorization: `Bearer ${E2E_TOKEN}` },
    });
    expect(ok.status()).toBe(200);
  });

  test("saves approvals, comments and the open step across a reload", async ({ page }) => {
    await page.goto(`/#token=${E2E_TOKEN}`);
    await page.getByRole("tab", { name: "Semantic-Tour" }).click();
    await page
      .getByRole("navigation", { name: "Tour steps" })
      .getByRole("button", { name: /Connect database/ })
      .click();
    const details = page.locator('section[aria-labelledby="step-title"]');
    const part = (title: string) => details.getByRole("region", { name: title, exact: true });

    await part("Why").getByRole("button", { name: "Looks good" }).click();
    await part("Test coverage").getByRole("button", { name: "Comment" }).click();
    await part("Test coverage").getByRole("textbox").fill("Use a test database in CI.");
    await expect(page.getByRole("status")).toHaveText("Saved");

    await page.reload();
    await page.getByRole("tab", { name: "Semantic-Tour" }).click();

    await expect(page.locator("#step-title")).toHaveText("Connect database");
    await expect(part("Why").getByRole("button", { name: "Why", expanded: false })).toBeVisible();
    await expect(part("Test coverage").getByRole("textbox")).toHaveValue(
      "Use a test database in CI.",
    );
    await expect(part("Test coverage").getByText("Open", { exact: true })).toBeVisible();
  });

  test("asks the agent about a part and shows the answer live", async ({ page, request }) => {
    await page.goto(`/#token=${E2E_TOKEN}`);
    await page.getByRole("tab", { name: "Semantic-Tour" }).click();
    await page
      .getByRole("navigation", { name: "Tour steps" })
      .getByRole("button", { name: /Serve requests from the database/ })
      .click();
    const risks = page
      .locator('section[aria-labelledby="step-title"]')
      .getByRole("region", { name: "Risks", exact: true });

    await risks.getByRole("button", { name: "Ask the agent" }).click();
    const drawer = page.getByRole("complementary", { name: "Risks" });
    await expect(drawer).toContainText("No agent is listening yet.");
    await drawer
      .getByRole("textbox", { name: "Your question" })
      .fill("Is this new in this change?");
    await drawer.getByRole("button", { name: "Send" }).click();
    await expect(drawer).toContainText("Waiting for the agent…");

    // The test plays the agent, the way vr wait and vr answer do.
    const auth = { Authorization: `Bearer ${E2E_TOKEN}` };
    const next = await request.get("/api/agent/next?timeout=5&fresh=1&agent=Test%20agent", {
      headers: auth,
    });
    const question = await next.json();
    expect(question.prompt).toContain("Is this new in this change?");
    await expect(drawer).toContainText("Test agent is listening.");
    await request.post(`/api/agent/answers/${question.id}`, {
      headers: auth,
      data: { text: "Yes. The old completeTodo checked the owner." },
    });

    await expect(drawer).toContainText("Yes. The old completeTodo checked the owner.");
    await expect(drawer).not.toContainText("Waiting for the agent…");
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(risks.getByRole("button", { name: /Ask the agent/ })).toContainText("· 1");
  });
});
