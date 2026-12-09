"use client";

import { Cloud, HardDrive } from "lucide-react";
import type { ExtraStorageScope } from "@/components/YatraMateProvider";

export function StorageScopeBadge({ scope }: { scope: ExtraStorageScope }) {
  if (scope === "cloud") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
        <Cloud className="h-3.5 w-3.5" />
        Synced to Signed-in Account
      </span>
    );
  }

  if (scope === "browser-pending-migration") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-950 ring-1 ring-amber-200">
        <HardDrive className="h-3.5 w-3.5" />
        Stored in This Browser (Migration Pending)
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200">
      <HardDrive className="h-3.5 w-3.5" />
      Stored in This Browser Only
    </span>
  );
}
