import type { Review } from "../../shared/review";
import type { ChatEntry, StepReviews } from "../../shared/session";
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
  chat: readonly ChatEntry[];
  finishedAt: string | undefined;
  onFinish?: () => Promise<void>;
}

export function OverviewPage({
  review,
  tones,
  onOpenStep,
  reviews,
  chat,
  finishedAt,
  onFinish,
}: OverviewPageProps) {
  return (
    <div className="space-y-12">
      <ReviewProgress
        review={review}
        reviews={reviews}
        chat={chat}
        finishedAt={finishedAt}
        onFinish={onFinish}
      />
      <ChangeOverview review={review} tones={tones} onOpenStep={onOpenStep} />
      <TourEntry review={review} tones={tones} onOpenStep={onOpenStep} />
      <DiagramPanel />
    </div>
  );
}
