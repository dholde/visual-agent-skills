import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import type { Review } from "../shared/review";
import { type TabItem, Tabs } from "./components/Tabs";
import { loadReview, reviewFiles } from "./data";
import { DiffPage } from "./diff/DiffPage";
import { assignLabelTones } from "./labels";
import { OverviewPage } from "./overview/OverviewPage";
import type { StepReviews } from "./tour/stepReview";
import { TourPage } from "./tour/TourPage";

type TabId = "overview" | "tour" | "diff";

const TABS: readonly TabItem<TabId>[] = [
  { id: "overview", label: "Overview" },
  { id: "tour", label: "Semantic-Tour" },
  { id: "diff", label: "Diff" },
];

type Loaded =
  | { state: "loading" }
  | { state: "ready"; review: Review }
  | { state: "error"; message: string };

/** Loads the review, then shows it. */
export function App() {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    loadReview().then(
      (review) => setLoaded({ state: "ready", review }),
      (error: unknown) =>
        setLoaded({
          state: "error",
          message: error instanceof Error ? error.message : String(error),
        }),
    );
  }, []);

  if (loaded.state === "ready") return <ReviewApp review={loaded.review} />;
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

function ReviewApp({ review }: { review: Review }) {
  const files = useMemo(() => reviewFiles(review), [review]);
  const tones = useMemo(() => assignLabelTones(review.labels), [review]);
  const [tab, setTab] = useState<TabId>("overview");
  const [stepId, setStepId] = useState<string | undefined>(review.steps[0]?.id);
  // The reviewer's approvals and comments. Only in the page until the local server saves them.
  const [reviews, setReviews] = useState<StepReviews>({});

  const openStep = (id: string) => {
    setStepId(id);
    setTab("tour");
  };

  const header = useRef<HTMLElement>(null);
  const scrolled = useScrolled();
  useHeaderHeight(header);

  // Code needs room: the tour and the diff use a wider page than the overview.
  const width = tab === "overview" ? "max-w-5xl" : "max-w-7xl";

  return (
    <>
      <header
        ref={header}
        className={`sticky top-0 z-30 border-b bg-canvas/85 backdrop-blur-md transition-colors duration-200 ${
          scrolled ? "border-hairline" : "border-transparent"
        }`}
      >
        <div
          className={`mx-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-4 sm:px-10 ${width}`}
        >
          <Tabs items={TABS} active={tab} onChange={setTab} />
          <p className="font-mono text-caption text-ink-muted">
            <span className="text-ink-soft">{review.change.branch}</span>
            <span aria-hidden="true"> → </span>
            <span className="sr-only"> into </span>
            {review.change.base}
          </p>
        </div>
      </header>

      <div className={`mx-auto px-6 sm:px-10 ${width} pb-24`}>
        <main
          key={tab}
          id={`panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          className="mt-8 animate-fade"
        >
          {tab === "overview" && (
            <OverviewPage review={review} tones={tones} onOpenStep={openStep} />
          )}
          {tab === "tour" && (
            <TourPage
              review={review}
              files={files}
              tones={tones}
              stepId={stepId}
              onStepChange={setStepId}
              onFinish={() => setTab("overview")}
              reviews={reviews}
              onReviewsChange={setReviews}
            />
          )}
          {tab === "diff" && <DiffPage files={files} />}
        </main>
      </div>
    </>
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
