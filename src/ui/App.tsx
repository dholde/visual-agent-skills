import { useMemo, useState } from "react";
import { Placeholder } from "./components/Placeholder";
import { type TabItem, Tabs } from "./components/Tabs";
import { loadReview } from "./data";
import { assignLabelTones } from "./labels";
import { OverviewPage } from "./overview/OverviewPage";

type TabId = "overview" | "tour" | "diff";

const TABS: readonly TabItem<TabId>[] = [
  { id: "overview", label: "Overview" },
  { id: "tour", label: "Semantic-Tour" },
  { id: "diff", label: "Diff" },
];

export function App() {
  const review = useMemo(loadReview, []);
  const tones = useMemo(() => assignLabelTones(review.labels), [review]);
  const [tab, setTab] = useState<TabId>("overview");
  const [stepId, setStepId] = useState<string | undefined>(review.steps[0]?.id);

  const openStep = (id: string) => {
    setStepId(id);
    setTab("tour");
  };

  const stepIndex = review.steps.findIndex((step) => step.id === stepId);
  const step = review.steps[stepIndex];

  return (
    <div className="mx-auto max-w-5xl px-6 pt-8 pb-24 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Tabs items={TABS} active={tab} onChange={setTab} />
        <p className="font-mono text-caption text-ink-muted">
          <span className="text-ink-soft">{review.change.branch}</span>
          <span aria-hidden="true"> → </span>
          <span className="sr-only"> into </span>
          {review.change.base}
        </p>
      </header>

      <main
        key={tab}
        id={`panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="mt-12 animate-fade"
      >
        {tab === "overview" && <OverviewPage review={review} tones={tones} onOpenStep={openStep} />}
        {tab === "tour" && (
          <Placeholder
            kicker={step ? `Step ${stepIndex + 1} of ${review.steps.length}` : "Semantic tour"}
            title={step?.title ?? "Semantic tour"}
          >
            The step-by-step view with explanations and code comes next.
          </Placeholder>
        )}
        {tab === "diff" && (
          <Placeholder kicker="Diff" title="Full diff">
            The complete diff of the change will be shown here.
          </Placeholder>
        )}
      </main>
    </div>
  );
}
