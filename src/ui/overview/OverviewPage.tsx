import type { Review } from "../../shared/review";
import type { LabelToneMap } from "../labels";
import { ChangeOverview } from "./ChangeOverview";
import { DiagramPanel } from "./DiagramPanel";
import { TourEntry } from "./TourEntry";

interface OverviewPageProps {
  review: Review;
  tones: LabelToneMap;
  onOpenStep: (stepId: string) => void;
}

export function OverviewPage({ review, tones, onOpenStep }: OverviewPageProps) {
  return (
    <div className="space-y-12">
      <ChangeOverview review={review} tones={tones} onOpenStep={onOpenStep} />
      <TourEntry review={review} tones={tones} onOpenStep={onOpenStep} />
      <DiagramPanel />
    </div>
  );
}
