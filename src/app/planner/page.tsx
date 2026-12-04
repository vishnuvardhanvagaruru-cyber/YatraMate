import { Suspense } from "react";
import { TripPlannerView } from "@/components/TripPlannerView";

export default function PlannerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50 text-sm font-medium text-stone-600">
          Loading Trip Planner...
        </div>
      }
    >
      <TripPlannerView />
    </Suspense>
  );
}
