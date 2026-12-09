"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ExternalLink,
  Info,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StorageScopeBadge } from "@/components/StorageScopeBadge";
import { useYatraMate } from "@/components/YatraMateProvider";
import type { UserGuideContact } from "@/types/travel";

const OFFICIAL_GUIDE_DIRECTORIES = [
  {
    name: "NIDHI+ (Ministry of Tourism)",
    href: "https://nidhi.tourism.gov.in/",
    description:
      "National Integrated Database of Hospitality Industry — look up registered tour operators, travel agents, and accommodation providers.",
  },
  {
    name: "Ministry of Tourism (India)",
    href: "https://tourism.gov.in/",
    description:
      "Official Ministry of Tourism site for regional tourism offices, approved schemes, and traveler advisories.",
  },
  {
    name: "Incredible India Portal",
    href: "https://www.incredibleindia.gov.in/",
    description:
      "Official destination resources and tourism department listings across Indian states.",
  },
];

export function GuidesView() {
  const {
    trips,
    guideContacts: contacts,
    extraStorageScope,
    extraCloudTablesNotice,
    pendingExtraImports,
    syncMode,
    saveGuideContact,
    removeGuideContact,
  } = useYatraMate();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [destination, setDestination] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [languages, setLanguages] = useState("");
  const [tripId, setTripId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "warning" | "info";
    text: string;
  } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDestination("");
    setContactInfo("");
    setLanguages("");
    setTripId("");
    setNotes("");
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanDestination = destination.trim();
    if (!cleanName || !cleanDestination) {
      setStatusMessage({
        tone: "warning",
        text: "Enter both a guide/host name and a destination before saving.",
      });
      return;
    }

    setSaving(true);
    const res = await saveGuideContact({
      id: editingId ?? undefined,
      name: cleanName,
      destination: cleanDestination,
      contactInfo,
      languages,
      tripId: tripId || undefined,
      notes,
    });
    setSaving(false);

    setStatusMessage({
      tone: res.ok ? "success" : "warning",
      text: res.message,
    });
    if (res.ok) {
      resetForm();
    }
  };

  const handleStartEdit = (contact: UserGuideContact) => {
    setEditingId(contact.id);
    setName(contact.name);
    setDestination(contact.destination);
    setContactInfo(contact.contactInfo);
    setLanguages(contact.languages);
    setTripId(contact.tripId ?? "");
    setNotes(contact.notes);
    setStatusMessage({
      tone: "info",
      text: `Editing contact "${contact.name}". Save changes below.`,
    });
  };

  const handleRemoveContact = async (id: string) => {
    const res = await removeGuideContact(id);
    if (editingId === id) {
      resetForm();
    }
    setStatusMessage({
      tone: res.ok ? "info" : "warning",
      text: res.message,
    });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                Guide &amp; Local Host Contacts
              </h1>
              <p className="mt-1 text-xs text-stone-500 sm:text-sm">
                Look up government-registered operators through official
                tourism portals and store your own personal guide or host
                contact notes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StorageScopeBadge scope={extraStorageScope} />
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
                <UserCheck className="h-3.5 w-3.5 text-teal-700" />
                Personal Contact Book
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
            <p>
              YatraMate does not vet, verify, employ, or book tour guides. Check
              state tourism desks or Ministry of Tourism directories before
              arranging services, and save only contacts you choose. Existing
              local browser contacts never upload automatically without your
              confirmation.
            </p>
          </div>

          {syncMode === "cloud" && extraCloudTablesNotice && (
            <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              {extraCloudTablesNotice}
            </p>
          )}

          {syncMode === "cloud" &&
            extraStorageScope === "cloud" &&
            pendingExtraImports.guides.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
                <span>
                  {pendingExtraImports.guides.length} local guide/host{" "}
                  {pendingExtraImports.guides.length === 1
                    ? "contact is"
                    : "contacts are"}{" "}
                  stored only in this browser and will not upload automatically.
                </span>
                <Link
                  href="/profile"
                  className="font-bold text-teal-800 underline hover:text-teal-900"
                >
                  Review &amp; Import in Profile
                </Link>
              </div>
            )}
        </section>

        {statusMessage && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              statusMessage.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : statusMessage.tone === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-sky-200 bg-sky-50 text-sky-900"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Official Directories */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-stone-900">
            Official Tourism Registries &amp; Directories
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Use official government portals to check registered tourism
            operators and local tourism offices.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {OFFICIAL_GUIDE_DIRECTORIES.map((dir) => (
              <a
                key={dir.href}
                href={dir.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 transition hover:border-teal-300 hover:bg-teal-50/30"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-stone-900">{dir.name}</p>
                  <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                </div>
                <p className="text-xs text-stone-600">{dir.description}</p>
              </a>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Add/Edit personal guide/host contact */}
          <section className="lg:col-span-5">
            <form
              onSubmit={(e) => void handleAddContact(e)}
              className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-base font-bold text-stone-900">
                {editingId
                  ? "Edit Guide or Host Contact"
                  : "Save Guide or Host Contact"}
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                {extraStorageScope === "cloud"
                  ? "Saves privately to your signed-in account."
                  : "Saves locally in this browser only."}
              </p>

              <div className="mt-4 space-y-3">
                <label className="block">
                  <span className="text-xs font-semibold text-stone-700">
                    Guide / Host / Operator Name
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Tourism Desk Guide or Homestay Host"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-stone-700">
                    Destination / City
                  </span>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="e.g., Jaipur, Rajasthan"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-stone-700">
                    Phone / Email / Meeting Info
                  </span>
                  <input
                    type="text"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="Optional contact number or desk location"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-stone-700">
                    Languages
                  </span>
                  <input
                    type="text"
                    value={languages}
                    onChange={(e) => setLanguages(e.target.value)}
                    placeholder="e.g., Hindi, English"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                  />
                </label>

                {trips.length > 0 && (
                  <label className="block">
                    <span className="text-xs font-semibold text-stone-700">
                      Link to Trip (Optional)
                    </span>
                    <select
                      value={tripId}
                      onChange={(e) => setTripId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                    >
                      <option value="">No specific trip</option>
                      {trips.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.destination} ({t.startDate})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block">
                  <span className="text-xs font-semibold text-stone-700">
                    Notes (Agreed Fee, Badge ID, Pickup Spot)
                  </span>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional notes"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-teal-600"
                  />
                </label>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    {saving
                      ? "Saving..."
                      : editingId
                      ? "Save Contact Changes"
                      : extraStorageScope === "cloud"
                      ? "Save Contact to Cloud"
                      : "Save Contact Locally"}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </form>
          </section>

          {/* Saved guide contacts */}
          <section className="lg:col-span-7">
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-stone-900">
                  Saved Guide &amp; Host Contacts ({contacts.length})
                </h2>
                <StorageScopeBadge scope={extraStorageScope} />
              </div>

              {contacts.length === 0 ? (
                <p className="mt-3 text-sm text-stone-500">
                  No guide or local host contacts saved yet. Add your own
                  contacts on the left when planning tours or local pickups.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {contacts.map((contact) => {
                    const linkedTrip = contact.tripId
                      ? trips.find((t) => t.id === contact.tripId)
                      : null;
                    return (
                      <li
                        key={contact.id}
                        className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-stone-200/70 px-2.5 py-0.5 text-[11px] font-medium text-stone-700">
                                Personal Contact — Not Verified by YatraMate
                              </span>
                              {linkedTrip && (
                                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-stone-700 ring-1 ring-stone-200">
                                  {linkedTrip.destination}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-2 text-sm font-bold text-stone-900">
                              {contact.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-stone-600">
                              {contact.destination}
                              {contact.languages
                                ? ` · Languages: ${contact.languages}`
                                : ""}
                            </p>
                            {contact.contactInfo && (
                              <p className="mt-1 text-xs font-medium text-stone-800">
                                Contact: {contact.contactInfo}
                              </p>
                            )}
                            {contact.notes && (
                              <p className="mt-1 text-xs text-stone-500">
                                {contact.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(contact)}
                              aria-label={`Edit contact ${contact.name}`}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveContact(contact.id)}
                              aria-label={`Remove contact ${contact.name}`}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
