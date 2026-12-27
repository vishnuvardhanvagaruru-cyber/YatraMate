"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Info,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StorageScopeBadge } from "@/components/StorageScopeBadge";
import { useYatraMate } from "@/components/YatraMateProvider";
import { CATEGORY_META } from "@/data/mockData";
import { formatInr } from "@/lib/date";
import { calculatePlannedActivitiesCost } from "@/lib/trips";
import type { CustomExpense, PlaceCategory } from "@/types/travel";

export function BudgetView() {
  const {
    trips,
    customExpenses,
    extraStorageScope,
    extraCloudTablesNotice,
    pendingExtraImports,
    saveExpense,
    removeExpense,
    syncMode,
    authLoading,
    cloudLoading,
  } = useYatraMate();

  const [selectedTripId, setSelectedTripId] = useState("");
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PlaceCategory>("food");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isLoadingCloud = syncMode === "cloud" && (authLoading || cloudLoading);

  const activeTrip = useMemo(() => {
    if (selectedTripId) {
      const matched = trips.find((t) => t.id === selectedTripId);
      if (matched) return matched;
    }
    return trips[0] ?? null;
  }, [selectedTripId, trips]);

  const tripExpenses = useMemo(() => {
    if (!activeTrip) return [];
    return customExpenses.filter((e) => e.tripId === activeTrip.id);
  }, [activeTrip, customExpenses]);

  const plannedStopsCost = activeTrip
    ? calculatePlannedActivitiesCost(activeTrip)
    : 0;
  const customExpensesCost = tripExpenses.reduce(
    (sum, item) => sum + item.amountInr,
    0
  );
  const totalEstimatedSpend = plannedStopsCost + customExpensesCost;
  const remaining = activeTrip ? activeTrip.budget - totalEstimatedSpend : 0;
  const budgetUsedPct =
    activeTrip && activeTrip.budget > 0
      ? Math.min(100, Math.round((totalEstimatedSpend / activeTrip.budget) * 100))
      : 0;

  const categoryTotals = useMemo(() => {
    const totals: Record<PlaceCategory, number> = {
      attraction: 0,
      food: 0,
      hotel: 0,
      temple: 0,
      transport: 0,
      shopping: 0,
    };

    if (activeTrip) {
      for (const day of activeTrip.itinerary) {
        for (const act of day.activities) {
          totals[act.category] += Number.isFinite(act.estimatedCostInr)
            ? act.estimatedCostInr
            : 0;
        }
      }
    }

    for (const exp of tripExpenses) {
      totals[exp.category] += exp.amountInr;
    }

    return totals;
  }, [activeTrip, tripExpenses]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;

    const trimmedTitle = title.trim();
    const parsedAmount = Number.parseFloat(amount);
    if (!trimmedTitle) {
      setFeedback("Enter an expense title before adding.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback("Enter an expense amount greater than 0.");
      return;
    }

    setSaving(true);
    const res = await saveExpense({
      id: editingExpenseId ?? undefined,
      tripId: activeTrip.id,
      title: trimmedTitle,
      category,
      amountInr: parsedAmount,
      note,
    });
    setSaving(false);

    setFeedback(res.message);
    if (res.ok) {
      setEditingExpenseId(null);
      setTitle("");
      setAmount("");
      setNote("");
    }
  };

  const handleStartEdit = (exp: CustomExpense) => {
    setEditingExpenseId(exp.id);
    setTitle(exp.title);
    setCategory(exp.category);
    setAmount(String(exp.amountInr));
    setNote(exp.note);
    setFeedback(`Editing "${exp.title}". Save changes below.`);
  };

  const handleCancelEdit = () => {
    setEditingExpenseId(null);
    setTitle("");
    setAmount("");
    setNote("");
    setFeedback(null);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    const res = await removeExpense(expenseId);
    if (editingExpenseId === expenseId) {
      handleCancelEdit();
    }
    setFeedback(res.message);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="budget-intro rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="workspace-eyebrow">Trip finances</p>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                Budget &amp; Expense Tracker
              </h1>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Compare your trip budget against planned itinerary stops and extra
                local expenses. No payments or live currency APIs are used.
              </p>
            </div>

            {activeTrip && (
              <div className="flex flex-wrap items-end gap-2.5">
                <div>
                  <label
                    htmlFor="budget-trip-select"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Selected Trip
                  </label>
                  <select
                    id="budget-trip-select"
                    value={activeTrip.id}
                    onChange={(e) => setSelectedTripId(e.target.value)}
                    className="mt-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800"
                  >
                    {trips.map((trip) => (
                      <option key={trip.id} value={trip.id}>
                        {trip.destination}
                      </option>
                    ))}
                  </select>
                </div>

                <Link
                  href={`/planner?tripId=${encodeURIComponent(activeTrip.id)}`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Edit Trip Budget
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </section>

        {isLoadingCloud && !activeTrip ? (
          <section className="rounded-3xl border border-stone-200 bg-white p-10 text-center text-sm font-semibold text-stone-700">
            Loading your cloud trips...
          </section>
        ) : !activeTrip ? (
          <section className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="text-base font-bold text-stone-900">No trip selected</p>
            <p className="mt-1 text-sm text-stone-500">
              Create a trip in Trip Planner to plan and track your budget.
            </p>
            <Link
              href="/planner?mode=new"
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Plan New Trip
            </Link>
          </section>
        ) : (
          <>
            {/* Summary Metrics */}
            <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>Target Budget</span>
                  <Wallet className="h-4 w-4 text-teal-700" />
                </div>
                <p className="mt-2 text-xl font-bold text-stone-900 sm:text-2xl">
                  {formatInr(activeTrip.budget)}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {activeTrip.days}d · {activeTrip.travelers} travelers
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-stone-500">Estimated Total</p>
                <p className="mt-2 text-xl font-bold text-stone-900 sm:text-2xl">
                  {formatInr(totalEstimatedSpend)}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Stops {formatInr(plannedStopsCost)} + Extra{" "}
                  {formatInr(customExpensesCost)}
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-stone-500">
                  {remaining >= 0 ? "Remaining Buffer" : "Over Target Budget"}
                </p>
                <p
                  className={`mt-2 text-xl font-bold sm:text-2xl ${
                    remaining >= 0 ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {formatInr(Math.abs(remaining))}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {activeTrip.budget > 0
                    ? `${Math.round(
                        (totalEstimatedSpend / activeTrip.budget) * 100
                      )}% of target`
                    : "Set a target budget in Planner"}
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>Per Person / Day</span>
                  <Users className="h-4 w-4 text-teal-700" />
                </div>
                <p className="mt-2 text-xl font-bold text-stone-900 sm:text-2xl">
                  {formatInr(
                    totalEstimatedSpend /
                      Math.max(1, activeTrip.travelers * activeTrip.days)
                  )}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {formatInr(
                    totalEstimatedSpend / Math.max(1, activeTrip.travelers)
                  )}{" "}
                  per traveler total
                </p>
              </div>
            </section>

            {/* Progress Bar & Over-Budget Notice */}
            <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between text-xs font-semibold text-stone-700">
                <span>Budget Utilization</span>
                <span>{budgetUsedPct}%</span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    remaining < 0
                      ? "bg-rose-600"
                      : budgetUsedPct > 85
                      ? "bg-amber-500"
                      : "bg-teal-700"
                  }`}
                  style={{ width: `${budgetUsedPct}%` }}
                />
              </div>
              {remaining < 0 && (
                <div className="mt-3 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700" />
                  <span>
                    Estimated spend exceeds your target budget by{" "}
                    {formatInr(Math.abs(remaining))}. Adjust stop costs or raise
                    your trip budget in Trip Planner.
                  </span>
                </div>
              )}
            </section>

            {/* Category Breakdown + Local Expense Tracker */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="budget-breakdown rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-4">
                <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                  Breakdown by Category
                </h2>
                <div className="mt-4 space-y-3">
                  {(Object.keys(CATEGORY_META) as PlaceCategory[]).map((cat) => {
                    const meta = CATEGORY_META[cat];
                    const val = categoryTotals[cat];
                    const share =
                      totalEstimatedSpend > 0
                        ? Math.round((val / totalEstimatedSpend) * 100)
                        : 0;
                    return (
                      <div key={cat} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-semibold ring-1 ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-semibold text-stone-900">
                            {formatInr(val)}{" "}
                            <span className="font-normal text-stone-500">
                              ({share}%)
                            </span>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="budget-expenses space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-8">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                      Extra Trip Expenses
                    </h2>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {extraStorageScope === "cloud"
                        ? "Log buffer expenses such as trains, SIM cards, or tips. Synced privately to your signed-in account."
                        : "Log buffer expenses such as trains, SIM cards, or tips. Stored only in this browser."}
                    </p>
                  </div>
                  <StorageScopeBadge scope={extraStorageScope} />
                </div>

                {syncMode === "cloud" && extraCloudTablesNotice && (
                  <p className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                    {extraCloudTablesNotice}
                  </p>
                )}

                {syncMode === "cloud" &&
                  extraStorageScope === "cloud" &&
                  pendingExtraImports.expenses.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
                      <span>
                        {pendingExtraImports.expenses.length} local browser{" "}
                        {pendingExtraImports.expenses.length === 1
                          ? "expense is"
                          : "expenses are"}{" "}
                        waiting in this browser and will not upload automatically.
                      </span>
                      <Link
                        href="/profile"
                        className="font-bold text-teal-800 underline hover:text-teal-900"
                      >
                        Review &amp; Import in Profile
                      </Link>
                    </div>
                  )}

                {feedback && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-sky-900"
                  >
                    <Info className="h-4 w-4 shrink-0" />
                    <span>{feedback}</span>
                  </div>
                )}

                <form
                  id="expense-tracker"
                  onSubmit={(e) => void handleAddExpense(e)}
                  className="grid gap-2.5 rounded-2xl border border-stone-200 bg-stone-50 p-4 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    aria-label="Expense item title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Intercity bus tickets"
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 sm:col-span-5"
                  />
                  <select
                    aria-label="Expense category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PlaceCategory)}
                    className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-800 sm:col-span-3"
                  >
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    aria-label="Expense amount in INR"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Amount ₹"
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 sm:col-span-4"
                  />
                  <input
                    type="text"
                    aria-label="Expense note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional note"
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 sm:col-span-8"
                  />
                  <div className="flex gap-2 sm:col-span-4">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {saving
                        ? "Saving..."
                        : editingExpenseId
                        ? "Save Edit"
                        : "Add Expense"}
                    </button>
                    {editingExpenseId && (
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="inline-flex min-h-9 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                {tripExpenses.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-stone-200 p-5 text-center text-xs text-stone-500">
                    No extra expenses logged for {activeTrip.destination} yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {tripExpenses.map((exp) => (
                      <li
                        key={exp.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-stone-900">
                              {exp.title}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                                CATEGORY_META[exp.category].badgeClass
                              }`}
                            >
                              {CATEGORY_META[exp.category].label}
                            </span>
                          </div>
                          {exp.note && (
                            <p className="mt-0.5 text-[11px] text-stone-500">
                              {exp.note}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="mr-1 font-bold text-stone-900">
                            {formatInr(exp.amountInr)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(exp)}
                            aria-label={`Edit ${exp.title}`}
                            className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteExpense(exp.id)}
                            aria-label={`Delete ${exp.title}`}
                            className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
