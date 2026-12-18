import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Step } from "../../shared/review";
import { BOX_TITLES, type BoxId, type ChatEntry } from "../../shared/session";
import type { AgentStatus } from "../events";

interface ChatDrawerProps {
  step: Step;
  stepNumber: number;
  box: BoxId;
  entries: readonly ChatEntry[];
  agent: AgentStatus;
  onAsk: (text: string) => Promise<void>;
  onClose: () => void;
}

const ICON_BUTTON =
  "grid size-8 place-items-center rounded-sm text-ink-muted hover:bg-surface-soft hover:text-ink-heading focus-visible:outline-2 focus-visible:outline-primary";

/**
 * The conversation with the agent about one part of a step, in a panel on
 * the right (docs/decisions.md #4). Answers arrive live from the server.
 * The panel can collapse to a rail so the page beside it is visible.
 */
export function ChatDrawer({
  step,
  stepNumber,
  box,
  entries,
  agent,
  onAsk,
  onClose,
}: ChatDrawerProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [collapsed, setCollapsed] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const expand = useRef<HTMLButtonElement>(null);
  const waiting = entries.some((entry) => entry.answer === undefined);

  useEffect(() => {
    if (collapsed) expand.current?.focus();
    else field.current?.focus();
  }, [collapsed]);

  // Keep the newest message in view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever the thread changes
  useEffect(() => {
    if (!collapsed) end.current?.scrollIntoView({ block: "end" });
  }, [entries, collapsed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError(undefined);
    try {
      await onAsk(text.trim());
      setText("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSending(false);
      field.current?.focus();
    }
  };

  return (
    <aside
      aria-label={BOX_TITLES[box]}
      className={`fixed inset-y-0 right-0 z-40 animate-slide-in overflow-hidden border-l border-hairline bg-surface transition-[width] duration-200 ease-out motion-reduce:transition-none ${
        collapsed ? "w-11" : "w-full max-w-[420px]"
      }`}
    >
      {collapsed && (
        <button
          ref={expand}
          type="button"
          aria-expanded={false}
          aria-controls="chat-panel"
          aria-label="Expand the chat"
          onClick={() => setCollapsed(false)}
          className="absolute inset-y-0 right-0 z-10 flex w-11 flex-col items-center gap-3 py-4 text-ink-muted hover:bg-surface-soft hover:text-ink-heading focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
        >
          <Chevron dir="left" />
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${
              waiting
                ? "animate-pulse bg-accent-ember"
                : agent.listening
                  ? "bg-diff-add-ink"
                  : "bg-ink-faint"
            }`}
          />
        </button>
      )}

      <div
        id="chat-panel"
        inert={collapsed}
        className={`absolute inset-y-0 right-0 flex w-[min(100vw,420px)] flex-col ${
          collapsed ? "invisible" : ""
        }`}
      >
        <header className="border-b border-hairline px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-eyebrow text-ink-muted uppercase">Ask the agent</p>
              <h2 id="chat-title" className="mt-2 text-name text-ink-heading">
                {BOX_TITLES[box]}
              </h2>
              <p className="mt-0.5 truncate text-small text-ink-muted">
                Step {String(stepNumber).padStart(2, "0")} · {step.title}
              </p>
            </div>
            <div className="flex shrink-0">
              <button
                type="button"
                aria-expanded={true}
                aria-controls="chat-panel"
                aria-label="Collapse the chat"
                onClick={() => setCollapsed(true)}
                className={ICON_BUTTON}
              >
                <Chevron dir="right" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close the chat"
                className={ICON_BUTTON}
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          </div>
          <p role="status" className="mt-3 flex items-center gap-2 text-small text-ink-soft">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${agent.listening ? "bg-diff-add-ink" : "bg-ink-faint"}`}
            />
            {agent.listening
              ? `${agent.name ?? "The agent"} is listening.`
              : 'No agent is listening yet. Your question waits until an agent runs "vr wait".'}
          </p>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {entries.length === 0 && (
            <p className="text-small text-ink-muted">
              Ask about this part. The agent sees the step, this part and its code.
            </p>
          )}
          {entries.map((entry) => (
            <article key={entry.id} aria-label={`Question ${entry.id}`} className="space-y-2">
              <p className="ml-8 rounded-lg bg-surface-chip px-3 py-2 text-small whitespace-pre-wrap text-ink">
                {entry.question}
              </p>
              {entry.answer ? (
                <p className="mr-4 text-small whitespace-pre-wrap text-ink-soft">{entry.answer}</p>
              ) : (
                <p className="animate-pulse font-mono text-caption text-ink-faint">
                  Waiting for the agent…
                </p>
              )}
            </article>
          ))}
          <div ref={end} />
        </div>

        <form onSubmit={send} className="border-t border-hairline px-5 py-4">
          <textarea
            ref={field}
            aria-label="Your question"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send();
            }}
            rows={3}
            placeholder="Your question…"
            className="block w-full resize-none rounded-md border border-hairline bg-surface px-3 py-2 text-small text-ink placeholder:text-ink-faint focus:outline-2 focus:outline-offset-0 focus:outline-primary"
          />
          {error && (
            <p role="alert" className="mt-2 text-small text-accent-ember">
              {error}
            </p>
          )}
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="font-mono text-caption text-ink-faint">⌘/Ctrl + Enter to send</span>
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="inline-flex h-[34px] items-center rounded-md bg-primary px-4 text-button font-medium text-on-primary transition-colors duration-150 hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
            >
              Send
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className={`size-3.5 ${dir === "left" ? "rotate-90" : "-rotate-90"}`}
    >
      <path
        d="M4 6l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
