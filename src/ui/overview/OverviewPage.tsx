import type { Review } from "../../shared/review";
import type { LabelToneMap } from "../labels";
import { DiagramPanel } from "./DiagramPanel";
import { TourEntry } from "./TourEntry";
import { WhatChanged } from "./WhatChanged";

interface OverviewPageProps {
  review: Review;
  tones: LabelToneMap;
  onOpenStep: (stepId: string) => void;
}

export function OverviewPage({ review, tones, onOpenStep }: OverviewPageProps) {
  return (
    <div className="space-y-12">
      <WhatChanged review={review} tones={tones} />
      <TourEntry review={review} tones={tones} onOpenStep={onOpenStep} />
      <DiagramPanel />
    </div>
  );
}
