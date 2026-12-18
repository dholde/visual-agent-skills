import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import type { Review } from "../shared/review";
import {
  type BoxId,
  type BoxReview,
  boxReview,
  type ChatEntry,
  EMPTY_BOX,
  type Session,
  SessionSchema,
  type StepReviews,
  thread,
  withBoxReview,
} from "../shared/session";
import { client, token } from "./api";
import { ChatDrawer } from "./chat/ChatDrawer";
import { type TabItem, Tabs } from "./components/Tabs";
import { loadReview, reviewFiles } from "./data";
import { DiffPage } from "./diff/DiffPage";
import { type AgentStatus, useServerEvents } from "./events";
import { useFreshness } from "./freshness";
import { assignLabelTones } from "./labels";
import { OverviewPage } from "./overview/OverviewPage";
import { loadSession, type SaveState, useSessionSaver } from "./session";
import { TourPage } from "./tour/TourPage";

type TabId = "overview" | "tour" | "diff";

const TABS: readonly TabItem<TabId>[] = [
  { id: "overview", label: "Overview" },
  { id: "tour", label: "Semantic-Tour" },
  { id: "diff", label: "Diff" },
];

type Loaded =
  | { state: "loading" }
  | { state: "ready"; review: Review; session: Session | undefined }
  | { state: "error"; message: string };

/** Loads the review, then shows it. */
export function App() {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    Promise.all([loadReview(), loadSession()]).then(
      ([review, session]) => setLoaded({ state: "ready", review, session }),
      (error: unknown) =>
        setLoaded({
          state: "error",
          message: error instanceof Error ? error.message : String(error),
        }),
    );
  }, []);

  if (loaded.state === "ready")
    return <ReviewApp review={loaded.review} session={loaded.session} />;
  return (
    <main className="mx-auto grid min-h-screen max-w-xl place-items-center px-6">
      {loaded.state === "loading" ? (
        <p className="animate-fade font-mono text-eyebrow text-ink-muted uppercase">
          Loading the review…
        </p>
      ) : (
        <div role="alert" className="animate-fade">
          <p className="font-mono text-eyebrow text-accent-ember uppercase">
            Could not load the review
          </p>
          <p className="mt-3 text-body text-ink-soft">{loaded.message}</p>
        </div>
      )}
    </main>
  );
}

interface ReviewAppProps {
  review: Review;
  /** The saved session; undefined for the dev sample, which saves nothing. */
  session: Session | undefined;
}

function ReviewApp({ review, session }: ReviewAppProps) {
  const files = useMemo(() => reviewFiles(review), [review]);
  const tones = useMemo(() => assignLabelTones(review.labels), [review]);
  const [tab, setTab] = useState<TabId>("overview");
  const [stepId, setStepId] = useState<string | undefined>(() => {
    const saved = session?.position?.stepId;
    return review.steps.some((step) => step.id === saved) ? saved : review.steps[0]?.id;
  });
  // The reviewer's approvals and comments, saved to the server as they change.
  const [reviews, setReviews] = useState<StepReviews>(session?.steps ?? {});
  const [risks, setRisks] = useState<BoxReview>(session?.risks ?? EMPTY_BOX);
  const saver = useSessionSaver();
  const freshness = useFreshness();
  // The conversation with the agent, kept current by the server's events.
  const [chat, setChat] = useState<readonly ChatEntry[]>(session?.chat ?? []);
  const [agent, setAgent] = useState<AgentStatus>({ listening: false });
  const [chatAbout, setChatAbout] = useState<{ stepId?: string; box: BoxId } | undefined>();
  const [finishedAt, setFinishedAt] = useState<string | undefined>(session?.finishedAt);
  useServerEvents({
    onState: (next) => {
      setChat(next.chat);
      setFinishedAt(next.finishedAt);
    },
    onAgent: setAgent,
  });

  const finish = async () => {
    const updated = SessionSchema.parse(await client.action("finish"));
    setFinishedAt(updated.finishedAt);
  };

  const ask = async (about: { stepId?: string; box: BoxId }, text: string) => {
    const payload = about.stepId
      ? { stepId: about.stepId, box: about.box, text }
      : { box: about.box, text };
    const updated = SessionSchema.parse(await client.action("ask", payload));
    setChat(updated.chat);
  };
  const chatStepIndex = chatAbout?.stepId
    ? review.steps.findIndex((step) => step.id === chatAbout.stepId)
    : -1;
  const chatStep = chatStepIndex >= 0 ? review.steps[chatStepIndex] : undefined;
  const chatOpen = Boolean(chatAbout && (chatAbout.stepId === undefined || chatStep));

  const changeBox = (step: string, box: BoxId, value: BoxReview) => {
    const before = boxReview(reviews, step, box);
    setReviews((current) => withBoxReview(current, step, box, value));
    // Typing is saved when it pauses; approvals at once.
    saver.save(
      `box:${step}:${box}`,
      "set-box",
      { stepId: step, box, ...value },
      value.comment !== before.comment ? 400 : 0,
    );
  };

  const changeRisks = (value: BoxReview) => {
    const before = risks;
    setRisks(value);
    saver.save("risks", "set-risks", value, value.comment !== before.comment ? 400 : 0);
  };

  const changeStep = (id: string) => {
    setStepId(id);
    saver.save("position", "set-position", { stepId: id }, 300);
  };

  const openStep = (id: string) => {
    changeStep(id);
    setTab("tour");
  };

  const header = useRef<HTMLElement>(null);
  const scrolled = useScrolled();
  useHeaderHeight(header);

  // Code needs room: the tour and the diff use a wider page than the overview.
  const width = "max-w-7xl";

  return (
    <>
      <header
        ref={header}
        className={`sticky top-0 z-30 border-b bg-canvas/85 backdrop-blur-md transition-colors duration-200 ${
          scrolled ? "border-hairline" : "border-transparent"
        }`}
      >
        <div
          className={`mx-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-2.5 sm:px-10 ${width}`}
        >
          <Tabs items={TABS} active={tab} onChange={setTab} />
          <SaveNote state={saver.state} />
          <p className="font-mono text-caption text-ink-muted">
            <span className="text-ink-soft">{review.change.branch}</span>
            <span aria-hidden="true"> → </span>
            <span className="sr-only"> into </span>
            {review.change.base}
          </p>
        </div>
        {freshness === "outdated" && (
          <div className="border-t border-accent-peach/60 bg-badge-blush">
            <p
              role="status"
              className={`mx-auto px-6 py-2 text-small text-ink-warm sm:px-10 ${width}`}
            >
              <span aria-hidden="true">⚠ </span>
              The branch has changed since this review was written. Ask the agent to update the
              review.
            </p>
          </div>
        )}
      </header>

      <div className={`mx-auto px-6 sm:px-10 ${width} pb-24`}>
        <main
          key={tab}
          id={`panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          // The tour starts right under the tabs; it needs the room for code.
          className={`animate-fade ${tab === "tour" ? "mt-3" : "mt-4"}`}
        >
          {tab === "overview" && (
            <OverviewPage
              review={review}
              tones={tones}
              onOpenStep={openStep}
              reviews={reviews}
              risks={risks}
              onRisks={changeRisks}
              onAskRisks={token ? () => setChatAbout({ box: "risks" }) : undefined}
              chat={chat}
              finishedAt={finishedAt}
              onFinish={token ? finish : undefined}
            />
          )}
          {tab === "tour" && (
            <TourPage
              review={review}
              files={files}
              tones={tones}
              stepId={stepId}
              onStepChange={changeStep}
              onFinish={() => setTab("overview")}
              reviews={reviews}
              onBoxReview={changeBox}
              chat={chat}
              onAsk={token ? (stepId, box) => setChatAbout({ stepId, box }) : undefined}
            />
          )}
          {tab === "diff" && <DiffPage files={files} />}
        </main>
      </div>

      {chatOpen && chatAbout && (
        <ChatDrawer
          key={chatAbout.stepId ? `${chatAbout.stepId}:${chatAbout.box}` : "change:risks"}
          box={chatAbout.box}
          context={
            chatStep
              ? `Step ${String(chatStepIndex + 1).padStart(2, "0")} · ${chatStep.title}`
              : "Whole change"
          }
          emptyHint={
            chatStep
              ? "Ask about this part. The agent sees the step, this part and its code."
              : "Ask about this part. The agent sees the risks of the whole change."
          }
          entries={thread(chat, chatAbout.stepId, chatAbout.box)}
          agent={agent}
          onAsk={(text) => ask(chatAbout, text)}
          onClose={() => setChatAbout(undefined)}
        />
      )}
    </>
  );
}

const SAVE_TEXT: Record<SaveState, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved",
  error: "Not saved, retrying…",
};

/** A quiet note in the header about saving the reviewer's work. */
function SaveNote({ state }: { state: SaveState }) {
  return (
    <p
      role="status"
      className={`mr-auto font-mono text-caption ${state === "error" ? "text-accent-ember" : "text-ink-faint"}`}
    >
      {SAVE_TEXT[state]}
    </p>
  );
}

/** True once the page is scrolled, so the sticky header can show its border. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 0);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return scrolled;
}

/** Keeps `--header-height` equal to the header's height (it wraps on narrow screens). */
function useHeaderHeight(header: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty("--header-height", `${element.offsetHeight}px`);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [header]);
}
