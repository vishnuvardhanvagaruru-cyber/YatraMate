"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import {
  ArrowRight,
  Bell,
  Check,
  Info,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useYatraMate } from "@/components/YatraMateProvider";
import { buildInAppNotifications } from "@/lib/notifications";
import {
  getServerDismissedNotificationsSnapshot,
  loadDismissedNotificationIds,
  persistDismissedNotificationIds,
  subscribeToStorage,
} from "@/lib/storage";

export function NotificationsView() {
  const { trips, pendingLocalTrips, syncMode } = useYatraMate();
  const dismissedIds = useSyncExternalStore(
    subscribeToStorage,
    loadDismissedNotificationIds,
    getServerDismissedNotificationsSnapshot
  );

  const allNotifications = useMemo(
    () =>
      buildInAppNotifications({
        trips,
        pendingLocalCount: pendingLocalTrips.length,
        syncMode,
      }),
    [pendingLocalTrips.length, syncMode, trips]
  );

  const activeNotifications = useMemo(
    () => allNotifications.filter((n) => !dismissedIds.includes(n.id)),
    [allNotifications, dismissedIds]
  );

  const handleDismiss = (id: string) => {
    if (dismissedIds.includes(id)) return;
    persistDismissedNotificationIds([...dismissedIds, id]);
  };

  const handleRestoreAll = () => {
    persistDismissedNotificationIds([]);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white">
                <Bell className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                  Notifications Center
                </h1>
                <p className="text-xs text-stone-500 sm:text-sm">
                  In-app trip reminders and labeled demo notices ({activeNotifications.length}{" "}
                  active).
                </p>
              </div>
            </div>

            {dismissedIds.length > 0 && (
              <button
                type="button"
                onClick={handleRestoreAll}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Dismissed ({dismissedIds.length})
              </button>
            )}
          </div>

          <div
            role="note"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-700"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
            <span>
              Reminders are computed locally in your browser from your trip
              dates, empty days, and budgets. YatraMate does not send mobile
              push alerts, live weather alerts, or real booking confirmations.
            </span>
          </div>
        </section>

        {activeNotifications.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="text-sm font-bold text-stone-900">
              All caught up!
            </p>
            <p className="mt-1 text-xs text-stone-500">
              No active notifications right now.
            </p>
          </section>
        ) : (
          <section className="space-y-3">
            {activeNotifications.map((item) => (
              <article
                key={item.id}
                className={`rounded-3xl border p-5 shadow-sm ${
                  item.kind === "demo"
                    ? "border-amber-200 bg-amber-50/60"
                    : "border-stone-200 bg-white"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        item.kind === "demo"
                          ? "bg-amber-200 text-amber-950"
                          : "bg-teal-50 text-teal-800 ring-1 ring-teal-200"
                      }`}
                    >
                      {item.kind === "demo" ? "Demo Notice" : "Trip Reminder"}
                    </span>
                    <h2 className="mt-2 text-sm font-bold text-stone-900 sm:text-base">
                      {item.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-stone-600">
                      {item.body}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDismiss(item.id)}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Dismiss
                  </button>
                </div>

                <div className="mt-3 border-t border-stone-200/70 pt-3">
                  <Link
                    href={item.actionHref}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-900"
                  >
                    {item.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </AppShell>
  );
}
