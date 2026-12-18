import type { Review } from "../../shared/review";
import type { BoxReview, ChatEntry, StepReviews } from "../../shared/session";
import type { LabelToneMap } from "../labels";
import { ChangeOverview } from "./ChangeOverview";
import { DiagramPanel } from "./DiagramPanel";
import { ReviewProgress } from "./ReviewProgress";
import { TourEntry } from "./TourEntry";

interface OverviewPageProps {
  review: Review;
  tones: LabelToneMap;
  onOpenStep: (stepId: string) => void;
  reviews: StepReviews;
  risks: BoxReview;
  onRisks: (value: BoxReview) => void;
  onAskRisks?: () => void;
  chat: readonly ChatEntry[];
  finishedAt: string | undefined;
  onFinish?: () => Promise<void>;
}

export function OverviewPage({
  review,
  tones,
  onOpenStep,
  reviews,
  risks,
  onRisks,
  onAskRisks,
  chat,
  finishedAt,
  onFinish,
}: OverviewPageProps) {
  const riskQuestions = chat.filter(
    (entry) => entry.stepId === undefined && entry.box === "risks",
  ).length;
  return (
    <div className="space-y-6">
      <ReviewProgress
        review={review}
        reviews={reviews}
        risks={risks}
        chat={chat}
        finishedAt={finishedAt}
        onFinish={onFinish}
      />
      <ChangeOverview
        review={review}
        tones={tones}
        onOpenStep={onOpenStep}
        risks={risks}
        onRisks={onRisks}
        onAskRisks={onAskRisks}
        riskQuestions={riskQuestions}
      />
      <TourEntry review={review} tones={tones} onOpenStep={onOpenStep} />
      <DiagramPanel />
    </div>
  );
}
