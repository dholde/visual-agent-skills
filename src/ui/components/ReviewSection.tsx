import { type ReactNode, useEffect, useRef, useState } from "react";
import { type BoxId, type BoxReview, isOpenPoint } from "../../shared/session";
import { Checkmark } from "./Checkmark";

interface ReviewSectionProps {
  box: BoxId;
  title: string;
  /** Text of the approval option, e.g. "Looks good" or "Acknowledged". */
  approveLabel: string;
  /** Shown next to the title, e.g. the test coverage verdict. */
  badge?: ReactNode;
  /** Warm (risk) colors for the title, e.g. when the step has risks. */
  warm?: boolean;
  /** Heading level; 3 when the part sits inside another titled section. */
  headingLevel?: 2 | 3;
  value: BoxReview;
  onChange: (value: BoxReview) => void;
  /** Opens the chat about this part; without it (no server) the option is off. */
  onAsk?: () => void;
  /** Questions asked about this part so far. */
  questions?: number;
  children: ReactNode;
}

/** Small option buttons: compact chips on a light grey fill with a hairline border. */
const OPTION =
  "inline-flex h-6 items-center gap-1 rounded-sm border px-2 text-caption font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const OPTION_IDLE =
  "border-hairline-chip bg-surface-chip text-ink-chip hover:border-hairline-card hover:bg-surface-soft";

/**
 * One judged part of the review (a step's What, Why, Risks or Test coverage,
 * or the risks of the whole change), followed by the same three options:
 * approve, comment, ask the agent. Parts are separated by hairlines, not
 * boxed, so a step stays compact.
 *
 * Approving is the final action for a part: it collapses to its title with a
 * green checkmark, and the title expands it again.
 */
export function ReviewSection({
  box,
  title,
  approveLabel,
  badge,
  warm = false,
  headingLevel = 2,
  value,
  onChange,
  onAsk,
  questions = 0,
  children,
}: ReviewSectionProps) {
  const headingId = `box-${box}-title`;
  const bodyId = `box-${box}-body`;
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Animate the checkmark only when the reviewer approves now, not when an
  // already approved part comes back into view.
  const [justApproved, setJustApproved] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const open = isOpenPoint(value);
  const collapsed = value.checked && !expanded;
  const showComment = editing || value.comment !== "";

  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);

  const openComment = () => {
    if (showComment) field.current?.focus();
    else setEditing(true);
  };

  const approve = () => {
    if (value.checked) {
      onChange({ ...value, checked: false });
      return;
    }
    onChange({ ...value, checked: true });
    setExpanded(false);
    setJustApproved(true);
    // The approve button is about to be hidden; keep focus on this part.
    requestAnimationFrame(() => toggle.current?.focus());
  };

  return (
    <section aria-labelledby={headingId} className="py-2.5">
      <div className="flex min-h-5 flex-wrap items-center gap-2">
        <Heading
          id={headingId}
          className={`font-mono text-eyebrow uppercase ${
            warm ? "text-accent-ember" : "text-ink-muted"
          }`}
        >
          {value.checked ? (
            <button
              ref={toggle}
              type="button"
              aria-expanded={!collapsed}
              aria-controls={bodyId}
              onClick={() => setExpanded(collapsed)}
              className="group inline-flex items-center gap-2 rounded-sm uppercase hover:text-ink-heading focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {warm && <span aria-hidden="true">⚠</span>}
              {title}
              <Checkmark animate={justApproved} />
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className={`size-3.5 text-ink-faint transition-transform duration-300 group-hover:text-ink-heading motion-reduce:transition-none ${
                  collapsed ? "" : "rotate-180"
                }`}
              >
                <path
                  d="M4 6l4 4 4-4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : (
            <span className="inline-flex items-center gap-2">
              {warm && <span aria-hidden="true">⚠</span>}
              {title}
            </span>
          )}
        </Heading>
        {badge}
        {open && (
          <span className="inline-flex h-5 items-center rounded-sm bg-badge-blush px-1.5 font-mono text-caption font-medium text-accent-ember ring-1 ring-accent-peach ring-inset">
            Open
          </span>
        )}
        {collapsed && value.comment.trim() !== "" && (
          <span title="Has a comment" className="text-small text-ink-faint">
            <span aria-hidden="true">✎</span>
            <span className="sr-only">Has a comment</span>
          </span>
        )}
      </div>

      {/* Collapses by animating the grid row from its content height to 0. */}
      <div
        id={bodyId}
        inert={collapsed}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
          collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
        }`}
      >
        <div className="min-h-0 overflow-clip [overflow-clip-margin:6px]">
          <div className="mt-1">{children}</div>

          <fieldset
            aria-label="Review options"
            className="mt-2 flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              aria-pressed={value.checked}
              onClick={approve}
              className={`${OPTION} ${
                value.checked
                  ? "border-diff-add-ink/30 bg-diff-add text-diff-add-ink hover:bg-diff-add-gutter"
                  : OPTION_IDLE
              }`}
            >
              <span aria-hidden="true">✓</span>
              {approveLabel}
            </button>
            <button
              type="button"
              aria-expanded={showComment}
              onClick={openComment}
              className={`${OPTION} ${OPTION_IDLE}`}
            >
              <span aria-hidden="true">✎</span>
              Comment
            </button>
            {onAsk ? (
              <button type="button" onClick={onAsk} className={`${OPTION} ${OPTION_IDLE}`}>
                <span aria-hidden="true">↗</span>
                Ask the agent
                {questions > 0 && (
                  <span className="font-mono text-caption text-ink-muted">· {questions}</span>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled
                title="The chat needs the review server (vr serve)"
                className={`${OPTION} cursor-not-allowed border-hairline bg-transparent text-ink-faint`}
              >
                <span aria-hidden="true">↗</span>
                Ask the agent
              </button>
            )}
          </fieldset>

          {showComment && (
            <textarea
              ref={field}
              aria-label={`Comment on ${title}`}
              value={value.comment}
              onChange={(event) => onChange({ ...value, comment: event.target.value })}
              onBlur={() => setEditing(false)}
              rows={2}
              placeholder={`Without "${approveLabel}", a comment is an open point.`}
              className={`mt-2 block w-full resize-y rounded-md border bg-surface px-3 py-2 text-small text-ink placeholder:text-ink-faint focus:outline-2 focus:outline-offset-0 focus:outline-primary ${
                open ? "border-accent-peach" : "border-hairline"
              }`}
            />
          )}
        </div>
      </div>
    </section>
  );
}
