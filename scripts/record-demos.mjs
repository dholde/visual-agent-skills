// Records the README's demo GIFs (docs/media/*.gif) from the built UI and
// `vr` server with the e2e sample review. A drawn cursor moves, clicks and
// types; Chrome's screencast captures every repaint, and ffmpeg turns the
// frames into a GIF.
// Usage: npm run record:demos [-- name ...] (builds first), or
// node scripts/record-demos.mjs [name ...] after npm run build.
// DEMO_DEBUG=1 shows the server output.
// Needs Google Chrome (as the e2e tests do) and ffmpeg on the PATH.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const PORT = 4420;
const TOKEN = "demo";
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 1280, height: 800 };
const GIF_WIDTH = 960;
const GIF_FPS = 15;
const OUT_DIR = resolve("docs/media");

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Starts `vr serve` on a fresh copy of the sample review, so every demo starts clean. */
async function startServer() {
  const root = mkdtempSync(join(tmpdir(), "vr-demo-"));
  mkdirSync(join(root, "review"));
  cpSync("e2e/fixtures/sample-review.json", join(root, "review/review.json"));
  const server = spawn(
    "node",
    [
      "dist/vr.mjs",
      "serve",
      "--foreground",
      "--root",
      root,
      "--data",
      join(root, "review/review.json"),
      "--port",
      String(PORT),
      "--token",
      TOKEN,
    ],
    { stdio: process.env.DEMO_DEBUG ? "inherit" : "ignore" },
  );
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(BASE)).ok) break;
    } catch {
      await sleep(100);
    }
  }
  return {
    async stop() {
      server.kill();
      await new Promise((done) => server.once("exit", done));
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** The agent's side of the chat, the way `vr wait` and `vr answer` do it. */
const agent = {
  headers: { Authorization: `Bearer ${TOKEN}` },
  async next() {
    // A kept-alive socket the server has closed in the meantime fails once; try again.
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(`${BASE}/api/agent/next?timeout=120&fresh=1&agent=Claude`, {
          headers: this.headers,
        });
        return await res.json();
      } catch (error) {
        if (attempt >= 2) throw error;
      }
    }
  },
  answer(id, text) {
    return fetch(`${BASE}/api/agent/answers/${encodeURIComponent(id)}`, {
      method: "POST",
      headers: { ...this.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
  },
};

/** A cursor drawn into the page (headless Chrome paints none), with a ring on each click. */
function installCursor() {
  const add = () => {
    const cursor = document.createElement("div");
    cursor.id = "demo-cursor";
    cursor.innerHTML =
      '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 21 L7 16.5 L10.5 24 L14 22.5 L10.5 15 L17 15 Z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    Object.assign(cursor.style, {
      position: "fixed",
      left: "0",
      top: "0",
      zIndex: "2147483647",
      pointerEvents: "none",
      transform: "translate(-100px, -100px)",
      filter: "drop-shadow(0 1px 2px rgba(0,0,0,.5))",
    });
    document.body.append(cursor);
    let x = -100;
    let y = -100;
    addEventListener(
      "mousemove",
      (event) => {
        x = event.clientX;
        y = event.clientY;
        cursor.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
      },
      true,
    );
    addEventListener(
      "mousedown",
      () => {
        const ring = document.createElement("div");
        Object.assign(ring.style, {
          position: "fixed",
          left: `${x - 14}px`,
          top: `${y - 14}px`,
          width: "28px",
          height: "28px",
          borderRadius: "50%",
          border: "2px solid rgba(255,255,255,.85)",
          zIndex: "2147483646",
          pointerEvents: "none",
        });
        document.body.append(ring);
        ring
          .animate(
            [
              { transform: "scale(.4)", opacity: 1 },
              { transform: "scale(1.4)", opacity: 0 },
            ],
            { duration: 450, easing: "ease-out" },
          )
          .finished.then(() => ring.remove());
      },
      true,
    );
  };
  if (document.body) add();
  else addEventListener("DOMContentLoaded", add);
}

/** Drives the page like a person: eased mouse moves, pauses, typing. */
function actor(page) {
  let pos = { x: VIEWPORT.width * 0.62, y: VIEWPORT.height * 0.72 };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  async function moveTo(x, y) {
    const from = pos;
    const distance = Math.hypot(x - from.x, y - from.y);
    const steps = Math.max(12, Math.min(40, Math.round(distance / 18)));
    for (let i = 1; i <= steps; i++) {
      const t = ease(i / steps);
      await page.mouse.move(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
      await sleep(16);
    }
    pos = { x, y };
  }

  /** Smooth page scroll, like a trackpad. */
  async function scrollTo(top, ms = 900) {
    const from = await page.evaluate(() => window.scrollY);
    const frames = Math.round(ms / 16);
    for (let i = 1; i <= frames; i++) {
      const y = from + (top - from) * ease(i / frames);
      await page.evaluate((value) => window.scrollTo(0, value), y);
      await sleep(16);
    }
  }

  /** The point of the element to aim at, scrolled into view if it is off screen or covered. */
  async function target(locator, dx, dy) {
    await locator.waitFor();
    for (let attempt = 0; ; attempt++) {
      const box = await locator.boundingBox();
      if (!box) throw new Error(`No box for ${locator}`);
      const x = box.x + box.width * dx;
      const y = box.y + box.height * dy;
      const visible = await locator.evaluate(
        (el, [px, py]) => el.contains(document.elementFromPoint(px, py)),
        [x, y],
      );
      if ((visible && y > 70 && y < VIEWPORT.height - 40) || attempt >= 1) return { x, y };
      const scrollY = await page.evaluate(() => window.scrollY);
      await scrollTo(scrollY + y - VIEWPORT.height * 0.45, 700);
    }
  }

  async function point(locator, { dx = 0.5, dy = 0.5 } = {}) {
    const { x, y } = await target(locator, dx, dy);
    await moveTo(x, y);
  }

  return {
    pause: sleep,
    async show() {
      await page.mouse.move(pos.x, pos.y);
    },
    point,
    async hover(locator, ms = 900, at) {
      await point(locator, at);
      await sleep(ms);
    },
    async click(locator, at) {
      await point(locator, at);
      await sleep(180);
      await page.mouse.down();
      await sleep(70);
      await page.mouse.up();
      await sleep(250);
    },
    async type(locator, text) {
      await locator.pressSequentially(text, { delay: 38 });
    },
    scrollTo,
    /** Waits for the app's own smooth scroll (a jump) to come to rest. */
    async settle() {
      let last = Number.NaN;
      for (;;) {
        const y = await page.evaluate(() => window.scrollY);
        if (y === last) return;
        last = y;
        await sleep(120);
      }
    },
  };
}

const tourStep = (page, name) =>
  page.getByRole("navigation", { name: "Tour steps" }).getByRole("button", { name });
const stepPart = (page, title) =>
  page
    .locator('section[aria-labelledby="step-title"]')
    .getByRole("region", { name: title, exact: true });

/** The demos, in the README's order. Each starts on the overview of a fresh review. */
const demos = {
  async overview(page, a) {
    await a.pause(1200);
    await a.hover(page.getByRole("heading", { level: 1 }), 900, { dx: 0.35 });
    await a.hover(page.getByText("Users and todos move from in-memory arrays"), 1100);
    await a.hover(page.getByText("Users and todos lived in memory"), 1100);
    await a.hover(page.getByText("Moves users and todos from memory"), 900);
    await a.hover(page.getByText("1 critical · 1 required · 1 to consider"), 900);
    await a.hover(page.getByText("Any logged-in user can complete"), 1200, { dx: 0.3 });
    // Down until the tour's list ends at the bottom of the window.
    const tour = page.locator('section[aria-labelledby="tour-title"]');
    await a.scrollTo(
      await tour.evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY - 780),
    );
    await a.hover(page.getByText("Critical risk").first(), 1200);
    await a.scrollTo(0, 1000);
    await a.hover(page.getByText("0 of 7 steps reviewed"), 1200);
  },

  async risks(page, a) {
    await a.pause(1000);
    const risk = page
      .locator('section[aria-labelledby="risks-title"] li')
      .filter({ hasText: "Any logged-in user can complete" });
    await a.hover(risk.getByText("Any logged-in user can complete"), 1800, { dx: 0.3 });
    await a.click(risk.getByRole("button", { name: "Open the step" }));
    await a.settle();
    await a.pause(1200);
    const risks = stepPart(page, "Risks");
    await a.hover(risks.getByText("complete any other user's todo"), 1500, { dx: 0.4 });
    await a.click(risks.getByRole("button", { name: "Show the code" }));
    await a.settle();
    await a.hover(page.locator("#anchor-2").getByText("repos.todos.complete(id)").first(), 2600);
  },

  async tour(page, a) {
    await a.pause(900);
    await a.click(page.getByRole("button", { name: "Start tour" }));
    await a.settle();
    await a.pause(900);
    await a.hover(stepPart(page, "What").getByText("BEFORE"), 1000);
    await a.click(stepPart(page, "What").getByRole("button", { name: "Looks good" }));
    await a.pause(500);
    await a.click(stepPart(page, "Why").getByRole("button", { name: "Looks good" }));
    await a.pause(500);
    const files = page.locator('section[aria-labelledby="step-title"]');
    await a.click(files.getByRole("button", { name: /AGENTS\.md/ }));
    await a.settle();
    await a.pause(1500);
    await a.click(stepPart(page, "Risks").getByRole("button", { name: "Looks good" }));
    await a.pause(400);
    const tests = stepPart(page, "Test coverage");
    await a.click(tests.getByRole("button", { name: "Comment" }));
    await a.type(tests.getByRole("textbox"), "Also test an invalid port.");
    await a.pause(500);
    await a.click(tests.getByRole("button", { name: "Looks good" }));
    await a.pause(1400);
    await a.click(page.getByRole("button", { name: "Next step" }));
    await a.settle();
    await a.pause(900);
    await a.hover(stepPart(page, "What").getByText("AFTER"), 1800);
  },

  async chat(page, a) {
    // The agent waits for a question, as `vr wait` does.
    const question = agent.next();
    question.catch(() => {}); // Fails only when the demo has failed already.
    await a.pause(700);
    await a.click(page.getByRole("tab", { name: "Semantic-Tour" }));
    await a.pause(600);
    await a.click(tourStep(page, /Serve requests from the database/));
    await a.settle();
    await a.pause(700);
    const risks = stepPart(page, "Risks");
    await a.hover(risks.getByText("complete any other user's todo"), 1000, { dx: 0.4 });
    await a.click(risks.getByRole("button", { name: "Ask the agent" }));
    await a.pause(900);
    const drawer = page.getByRole("complementary", { name: "Risks" });
    const field = drawer.getByRole("textbox", { name: "Your question" });
    await a.click(field);
    await a.type(field, "Did the old code check that the todo belongs to the user?");
    await a.pause(400);
    await a.click(drawer.getByRole("button", { name: "Send" }));
    const { id } = await question;
    await a.pause(2200);
    await agent.answer(
      id,
      "Yes. The old completeTodo looked the todo up with t.userId === userId, so users could " +
        "only complete their own. TodoRepository.complete(id) updates by id alone, and the " +
        "handler no longer gets the user. Pass userId through and add “and user_id = $2” to " +
        "the update.",
    );
    // `vr answer` waits for the next question right away, so the agent stays listening.
    agent.next().catch(() => {});
    await drawer.getByText("TodoRepository.complete(id)").waitFor();
    await a.pause(3800);
  },
};

/** Records one demo into docs/media/<name>.gif. */
async function record(browser, name) {
  const server = await startServer();
  const frames = mkdtempSync(join(tmpdir(), `vr-demo-${name}-`));
  try {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
    await context.addInitScript(installCursor);
    const page = await context.newPage();
    await page.goto(`${BASE}/#token=${TOKEN}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const a = actor(page);
    await a.show();
    await sleep(300);

    const cdp = await context.newCDPSession(page);
    const shots = [];
    cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      const file = join(frames, `${String(shots.length).padStart(5, "0")}.jpg`);
      writeFileSync(file, Buffer.from(data, "base64"));
      shots.push({ file, time: metadata.timestamp });
      cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 95,
      maxWidth: VIEWPORT.width * 2,
      maxHeight: VIEWPORT.height * 2,
    });
    await demos[name](page, a);
    const end = Date.now() / 1000;
    await cdp.send("Page.stopScreencast");
    await context.close();

    // Each frame lasts until the next one; the last one until the end.
    const list = shots.map((shot, i) => {
      const until = i + 1 < shots.length ? shots[i + 1].time : Math.max(end, shot.time + 0.5);
      return `file '${shot.file}'\nduration ${Math.max(0.001, until - shot.time).toFixed(4)}`;
    });
    const listFile = join(frames, "frames.txt");
    writeFileSync(listFile, `${list.join("\n")}\nfile '${shots.at(-1).file}'\n`);

    mkdirSync(OUT_DIR, { recursive: true });
    const out = join(OUT_DIR, `${name}.gif`);
    const filter =
      `fps=${GIF_FPS},scale=${GIF_WIDTH}:-1:flags=lanczos,split[a][b];` +
      "[a]palettegen=max_colors=256:stats_mode=diff[p];" +
      "[b][p]paletteuse=dither=none:diff_mode=rectangle";
    const result = spawnSync(
      "ffmpeg",
      [
        ...["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile],
        ...["-filter_complex", filter],
        ...["-loop", "0", out],
      ],
      { stdio: "inherit" },
    );
    if (result.status !== 0) throw new Error(`ffmpeg failed for ${name}`);
    console.log(`Recorded ${out} (${shots.length} frames)`);
  } finally {
    await server.stop();
    rmSync(frames, { recursive: true, force: true });
  }
}

const names = process.argv.slice(2);
for (const name of names) {
  if (!Object.hasOwn(demos, name)) {
    console.error(`Unknown demo "${name}". Known: ${Object.keys(demos).join(", ")}`);
    process.exit(1);
  }
}
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const name of names.length > 0 ? names : Object.keys(demos)) await record(browser, name);
} finally {
  await browser.close();
}
