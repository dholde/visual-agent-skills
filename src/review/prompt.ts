import type { Review, Step } from "../shared/review";
import { BOX_TITLES, type BoxId, type ChatEntry, thread } from "../shared/session";

/**
 * The text `vr wait` prints for a question: everything the agent needs to
 * answer it without looking anything up in the UI.
 */

function lineRange(anchor: Step["anchors"][number]): string {
  if (!anchor.lines) return "all changes";
  const { start, end } = anchor.lines;
  return start === end ? `line ${start}` : `lines ${start}–${end}`;
}

function riskLines(risks: Review["risks"] | Step["risks"]): string {
  return risks.length === 0
    ? "No risks noted."
    : risks.map((risk) => `- [${risk.severity}] ${risk.text}`).join("\n");
}

/** The content of one part of a step, as the reviewer sees it. */
export function partText(step: Step, box: BoxId): string {
  switch (box) {
    case "what":
      return [
        step.summary,
        step.before ? `Before: ${step.before}` : "",
        step.after ? `After: ${step.after}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    case "why":
      return step.why;
    case "risks":
      return riskLines(step.risks);
    case "tests":
      return `Verdict: ${step.testCoverage.verdict}\n${step.testCoverage.text}`;
  }
}

export function questionPrompt(
  review: Review,
  chat: readonly ChatEntry[],
  entry: ChatEntry,
): string {
  const lines = [`The reviewer asked a question in the visual review of "${review.title}".`, ""];

  if (entry.stepId === undefined) {
    lines.push("Part: Risks of the whole change", riskLines(review.risks), "");
  } else {
    const index = review.steps.findIndex((step) => step.id === entry.stepId);
    const step = review.steps[index];
    if (step) {
      lines.push(
        `Step ${index + 1} of ${review.steps.length}: ${step.title}`,
        `Part: ${BOX_TITLES[entry.box]}`,
        partText(step, entry.box),
        "",
        "Code of this step (line numbers of the new files):",
        ...step.anchors.map((anchor) => `- ${anchor.file}, ${lineRange(anchor)}: ${anchor.note}`),
        "",
      );
    } else {
      lines.push(`(The step "${entry.stepId}" is no longer part of the review.)`, "");
    }
  }

  const earlier = thread(chat, entry.stepId, entry.box).filter(
    (other) => other.id !== entry.id && other.askedAt <= entry.askedAt && other.answer,
  );
  if (earlier.length > 0) {
    lines.push("Earlier questions about this part:");
    for (const other of earlier) lines.push(`Q: ${other.question}`, `A: ${other.answer}`, "");
  }

  lines.push(
    "Question:",
    entry.question,
    "",
    "Answer briefly and directly for the reviewer, who reads it next to this part of the review. Read the code if you need to. Plain text or simple Markdown. Do not change any files.",
    `Write the answer to a file outside the repository and send it with: vr answer ${entry.id} <file>`,
  );
  return lines.join("\n");
}
