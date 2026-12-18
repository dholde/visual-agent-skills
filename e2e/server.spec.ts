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
    expect((await request.get("/api/data")).status()).toBe(401);
    const ok = await request.get("/api/data", {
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
    expect(question.text).toContain("Is this new in this change?");
    await expect(drawer).toContainText("Test agent is listening.");
    await request.post(`/api/agent/answers/${question.id}`, {
      headers: auth,
      data: { text: "Yes. The old completeTodo checked the owner." },
    });

    await expect(drawer).toContainText("Yes. The old completeTodo checked the owner.");
    await expect(drawer).not.toContainText("Waiting for the agent…");

    const width = async () => (await drawer.boundingBox())?.width ?? -1;
    await expect.poll(width).toBeGreaterThan(300);
    await drawer.getByRole("button", { name: "Collapse the chat" }).click();
    await expect(drawer.getByRole("button", { name: "Expand the chat" })).toBeVisible();
    await expect(drawer.getByRole("textbox", { name: "Your question" })).toBeHidden();
    await expect.poll(width).toBeLessThan(60);
    await expect(page.locator("#step-title")).toBeVisible();
    await drawer.getByRole("button", { name: "Expand the chat" }).click();
    await expect(drawer.getByRole("textbox", { name: "Your question" })).toBeVisible();
    await expect(drawer).toContainText("Yes. The old completeTodo checked the owner.");
    await expect.poll(width).toBeGreaterThan(300);

    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(risks.getByRole("button", { name: /Ask the agent/ })).toContainText("· 1");
  });

  test("asks the agent about the risks of the whole change", async ({ page, request }) => {
    await page.goto(`/#token=${E2E_TOKEN}`);
    const changeWide = page.getByRole("region", { name: "Whole change" });

    await changeWide.getByRole("button", { name: "Ask the agent" }).click();
    const drawer = page.getByRole("complementary", { name: "Risks" });
    await expect(drawer).toContainText("Whole change");
    await drawer
      .getByRole("textbox", { name: "Your question" })
      .fill("Must existing deployments change?");
    await drawer.getByRole("button", { name: "Send" }).click();
    await expect(drawer).toContainText("Waiting for the agent…");

    const auth = { Authorization: `Bearer ${E2E_TOKEN}` };
    const next = await request.get("/api/agent/next?timeout=5&fresh=1&agent=Test%20agent", {
      headers: auth,
    });
    const question = await next.json();
    expect(question.text).toContain("Part: Risks of the whole change");
    expect(question.text).toContain("Must existing deployments change?");
    await request.post(`/api/agent/answers/${question.id}`, {
      headers: auth,
      data: { text: "Yes. DATABASE_URL is required before the server starts." },
    });

    await expect(drawer).toContainText("Yes. DATABASE_URL is required before the server starts.");
    await page.keyboard.press("Escape");
    await expect(changeWide.getByRole("button", { name: /Ask the agent/ })).toContainText("· 1");
  });

  test("finishes the review and hands it to the agent", async ({ page, request }) => {
    const auth = { Authorization: `Bearer ${E2E_TOKEN}` };
    await page.goto(`/#token=${E2E_TOKEN}`);
    const finish = page.getByRole("button", { name: "Finish review" });
    await expect(finish).toBeDisabled();

    // Review every part of every step through the API, with one open point.
    const review = await (await request.get("/api/data", { headers: auth })).json();
    for (const step of review.steps as { id: string }[]) {
      for (const box of ["what", "why", "risks", "tests"]) {
        const open = step.id === "add-database-config" && box === "tests";
        await request.post("/api/actions/set-box", {
          headers: auth,
          data: open
            ? { stepId: step.id, box, checked: false, comment: "Test a non-numeric pool size." }
            : { stepId: step.id, box, checked: true, comment: "" },
        });
      }
    }
    await page.reload();
    await expect(finish).toBeDisabled();

    await request.post("/api/actions/set-risks", {
      headers: auth,
      data: { checked: true, comment: "" },
    });
    await page.reload();

    await expect(page.getByRole("region", { name: "Your review" })).toContainText(
      "6 of 7 steps reviewed · 1 open point",
    );
    await finish.click();
    await page.getByRole("button", { name: "Send to the agent" }).click();
    await expect(page.getByText("Review sent to the agent")).toBeVisible();

    const next = await request.get("/api/agent/next?timeout=5&fresh=1", { headers: auth });
    const event = await next.json();
    expect(event.kind).toBe("review");
    expect(event.text).toContain(
      '- Step 2 · Add database config · Test coverage: "Test a non-numeric pool size."',
    );
  });
});
