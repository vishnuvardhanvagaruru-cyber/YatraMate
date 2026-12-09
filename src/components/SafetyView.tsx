"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  CheckSquare,
  Compass,
  Droplets,
  ExternalLink,
  Lock,
  Pencil,
  PhoneCall,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Square,
  TrainFront,
  Trash2,
  UserPlus,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StorageScopeBadge } from "@/components/StorageScopeBadge";
import { useYatraMate } from "@/components/YatraMateProvider";
import { DEMO_SAFETY_CONTACTS } from "@/data/mockData";
import type { PersonalSafetyContact } from "@/types/travel";

const OFFICIAL_INDIA_HELPLINES = [
  {
    id: "erss-112",
    number: "112",
    label: "National Emergency / ERSS",
    telHref: "tel:112",
    authority: "Ministry of Home Affairs, Government of India",
    description:
      "Pan-India Emergency Response Support System (ERSS) single emergency number.",
  },
  {
    id: "police-100",
    number: "100",
    label: "Police",
    telHref: "tel:100",
    authority: "Emergency Services, India",
    description: "Direct police emergency helpline across India.",
  },
  {
    id: "fire-101",
    number: "101",
    label: "Fire",
    telHref: "tel:101",
    authority: "Emergency Services, India",
    description: "Fire and rescue emergency helpline.",
  },
  {
    id: "ambulance-102",
    number: "102",
    label: "Ambulance",
    telHref: "tel:102",
    authority: "Emergency Services, India",
    description: "Medical and ambulance emergency helpline.",
  },
  {
    id: "disaster-108",
    number: "108",
    label: "Disaster Management",
    telHref: "tel:108",
    authority: "Emergency Services, India",
    description: "Disaster management emergency helpline.",
  },
  {
    id: "tourism-1363",
    number: "1363 or 1800-11-1363",
    label: "Tourist Helpline",
    telHref: "tel:1800111363",
    authority: "Ministry of Tourism, Government of India",
    description:
      "24x7 toll-free multi-lingual Ministry of Tourism helpline for traveler guidance and assistance.",
  },
];

const OFFICIAL_SOURCES = [
  {
    label: "Ministry of Home Affairs — ERSS (112)",
    href: "https://www.mha.gov.in/emergency-response-support-system-erss",
  },
  {
    label: "Incredible India — Emergency Numbers",
    href: "https://www.incredibleindia.gov.in/en/emergency",
  },
];

const SAFETY_TIPS = [
  {
    id: "transit",
    title: "Transit & Arrival",
    icon: TrainFront,
    points: [
      "Use official prepaid taxi counters, metro stations, or verified transit apps when arriving at stations or airports.",
      "Save your hotel address in local script/offline notes so you can show it clearly if mobile data drops.",
      "Share your daily trip plan manually with a trusted family member or friend before heading out.",
    ],
  },
  {
    id: "heritage",
    title: "Temples, Ghats & Heritage Sites",
    icon: Compass,
    points: [
      "Check footwear storage, dress-code, and camera rules at temple entrances before joining queues.",
      "Wear shoes with good grip on worn stone fort ramps and damp riverside ghats.",
      "Keep small-denomination cash or change for locker fees and local transit.",
    ],
  },
  {
    id: "health",
    title: "Food, Water & Weather",
    icon: Droplets,
    points: [
      "Carry sealed drinking water and oral rehydration packets during warm afternoons.",
      "Prefer busy food stalls with freshly cooked, high-turnover dishes.",
      "Check seasonal conditions (heat, monsoon, or hill fog) when planning early-morning or evening travel.",
    ],
  },
  {
    id: "digital",
    title: "Scams & Digital Hygiene",
    icon: Lock,
    points: [
      "Confirm fares or metered rates before boarding autos and cycle rickshaws.",
      "Avoid signing into sensitive accounts over unverified public Wi-Fi.",
      "Keep digital and offline backups of IDs, bookings, and emergency contacts.",
    ],
  },
];

const CHECKLIST_ITEMS = [
  {
    id: "chk-id",
    label: "Keep a photo ID plus an offline backup copy accessible",
  },
  {
    id: "chk-stay",
    label: "Save accommodation address and check-in timing offline",
  },
  {
    id: "chk-share",
    label: "Share your planned itinerary manually with a trusted contact",
  },
  {
    id: "chk-charge",
    label: "Pack a power bank and charging cable for transit days",
  },
  {
    id: "chk-meds",
    label: "Carry essential personal medicines and basic hydration supplies",
  },
];

export function SafetyView() {
  const {
    safetyChecklistIds: checkedIds,
    personalSafetyContacts: personalContacts,
    extraStorageScope,
    extraCloudTablesNotice,
    safetyChecklistConflict,
    pendingExtraImports,
    syncMode,
    toggleSafetyChecklistItem,
    resolveSafetyChecklistConflict,
    savePersonalSafetyContact,
    removePersonalSafetyContact,
  } = useYatraMate();

  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactLabel, setContactLabel] = useState("");
  const [contactDetail, setContactDetail] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [savingContact, setSavingContact] = useState(false);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<string | null>(null);
  const [checklistFeedback, setChecklistFeedback] = useState<string | null>(null);

  const toggleChecklist = async (id: string) => {
    setSavingChecklist(true);
    const res = await toggleSafetyChecklistItem(id);
    setSavingChecklist(false);
    setChecklistFeedback(res.message);
  };

  const handleResolveChecklistConflict = async (
    choice: "use_cloud" | "overwrite_cloud"
  ) => {
    setSavingChecklist(true);
    const res = await resolveSafetyChecklistConflict(choice);
    setSavingChecklist(false);
    setChecklistFeedback(res.message);
  };

  const resetContactForm = () => {
    setEditingContactId(null);
    setContactLabel("");
    setContactDetail("");
    setContactNote("");
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = contactLabel.trim();
    const detail = contactDetail.trim();
    if (!label || !detail) {
      setContactFeedback("Enter both a contact name/role and phone or detail.");
      return;
    }

    setSavingContact(true);
    const res = await savePersonalSafetyContact({
      id: editingContactId ?? undefined,
      label,
      contactDetail: detail,
      note: contactNote,
    });
    setSavingContact(false);

    setContactFeedback(res.message);
    if (res.ok) {
      resetContactForm();
    }
  };

  const handleStartEditContact = (contact: PersonalSafetyContact) => {
    setEditingContactId(contact.id);
    setContactLabel(contact.label);
    setContactDetail(contact.contactDetail);
    setContactNote(contact.note);
    setContactFeedback(`Editing "${contact.label}". Save changes below.`);
  };

  const handleRemoveContact = async (id: string) => {
    const res = await removePersonalSafetyContact(id);
    if (editingContactId === id) {
      resetContactForm();
    }
    setContactFeedback(res.message);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header & Explicit Scope Disclaimer */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                Travel Preparedness &amp; Safety Guide
              </div>
              <h1 className="text-xl font-bold text-stone-900 sm:text-2xl">
                Safety Information
              </h1>
              <p className="max-w-2xl text-xs leading-relaxed text-stone-600 sm:text-sm">
                Practical safety reminders, verified Indian national emergency
                numbers, your personal emergency contacts, and a saved readiness
                checklist.
              </p>
            </div>

            <Link
              href="/planner"
              className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Back to Trip Planner
            </Link>
          </div>

          <div
            role="note"
            className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-xs text-rose-950 sm:text-sm"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
            <div>
              <p className="font-bold">
                Informational Planning Only — No Emergency Dispatch or Live Tracking
              </p>
              <p className="mt-1 leading-relaxed text-rose-900">
                YatraMate does <strong>not</strong> dispatch emergency help, contact
                authorities on your behalf, or track your live location in the
                background. Browser location is requested only when you tap a
                Directions button to open Google Maps. In an urgent situation,
                contact local emergency services directly.
              </p>
            </div>
          </div>
        </section>

        {/* Verified Official Helplines + Personal Contacts + Demo Placeholders */}
        <section className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Official Emergency &amp; Tourist Helplines (India)
              </h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                Official Gov. Sources
              </span>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Referenced from the Ministry of Home Affairs (ERSS) and Incredible
              India (Ministry of Tourism). Verify local numbers when travelling
              outside India.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {OFFICIAL_SOURCES.map((source) => (
                <a
                  key={source.href}
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-[11px] font-semibold text-teal-800 hover:border-teal-300 hover:bg-teal-50/50"
                >
                  <span>{source.label}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {OFFICIAL_INDIA_HELPLINES.map((line) => (
                <div
                  key={line.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-stone-50/70 p-4"
                >
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">
                      {line.number} — {line.label}
                    </h3>
                    <p className="mt-0.5 text-[11px] font-medium text-stone-500">
                      {line.authority}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-stone-600">
                      {line.description}
                    </p>
                  </div>

                  <div className="mt-3">
                    <a
                      href={line.telHref}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-1.5 font-mono text-xs font-bold text-white shadow-sm hover:bg-teal-800"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Dial {line.number}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: User's Own Emergency Contacts + Demo Placeholders */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-teal-700" />
                  <h2 className="text-base font-bold text-stone-900">
                    My Emergency Contacts
                  </h2>
                </div>
                <StorageScopeBadge scope={extraStorageScope} />
              </div>
              <p className="mt-1 text-xs text-stone-500">
                {extraStorageScope === "cloud"
                  ? "Saved privately to your signed-in account. Local browser contacts stay local unless you confirm an import."
                  : "Save your own trusted family, hotel, or embassy contacts in this browser only."}
              </p>

              {syncMode === "cloud" && extraCloudTablesNotice && (
                <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  {extraCloudTablesNotice}
                </p>
              )}

              {syncMode === "cloud" &&
                extraStorageScope === "cloud" &&
                pendingExtraImports.safetyContacts.length > 0 && (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
                    <p>
                      {pendingExtraImports.safetyContacts.length} local{" "}
                      {pendingExtraImports.safetyContacts.length === 1
                        ? "contact is"
                        : "contacts are"}{" "}
                      saved only in this browser and will never upload
                      automatically.
                    </p>
                    <Link
                      href="/profile"
                      className="mt-1 inline-block font-bold text-teal-800 underline hover:text-teal-900"
                    >
                      Review &amp; Import in Profile
                    </Link>
                  </div>
                )}

              {contactFeedback && (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900"
                >
                  {contactFeedback}
                </p>
              )}

              <form onSubmit={(e) => void handleAddContact(e)} className="mt-3 space-y-2.5">
                <input
                  type="text"
                  aria-label="Personal contact label"
                  value={contactLabel}
                  onChange={(e) => setContactLabel(e.target.value)}
                  placeholder="Name or role (e.g., Family / Hotel Desk)"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900"
                />
                <input
                  type="text"
                  aria-label="Personal contact phone or detail"
                  value={contactDetail}
                  onChange={(e) => setContactDetail(e.target.value)}
                  placeholder="Phone number or address note (sensitive)"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900"
                />
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    aria-label="Personal contact optional note"
                    value={contactNote}
                    onChange={(e) => setContactNote(e.target.value)}
                    placeholder="Optional note"
                    className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900"
                  />
                  <button
                    type="submit"
                    disabled={savingContact}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {savingContact
                      ? "Saving..."
                      : editingContactId
                      ? "Update"
                      : "Save"}
                  </button>
                  {editingContactId && (
                    <button
                      type="button"
                      onClick={resetContactForm}
                      className="inline-flex min-h-9 items-center rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              {personalContacts.length === 0 ? (
                <p className="mt-3 text-xs text-stone-500">
                  No personal contacts saved yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {personalContacts.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-start justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50/70 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-stone-900">{c.label}</p>
                        <p className="font-medium text-teal-800">
                          {c.contactDetail}
                        </p>
                        {c.note && (
                          <p className="mt-0.5 text-[11px] text-stone-500">
                            {c.note}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${c.label}`}
                          onClick={() => handleStartEditContact(c)}
                          className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-200/70"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${c.label}`}
                          onClick={() => void handleRemoveContact(c.id)}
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

            {/* Demo Sample Contacts */}
            <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-amber-950">
                      Sample Contact Placeholders
                    </h2>
                    <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-950">
                      Demo Data Only
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    Non-callable UI placeholders only — add your real contacts
                    above.
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {DEMO_SAFETY_CONTACTS.map((contact) => (
                  <div
                    key={contact.id}
                    className="rounded-2xl border border-amber-200 bg-white/90 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-stone-900">
                        {contact.label}
                      </span>
                      <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                        {contact.sampleNumber}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-stone-600">
                      {contact.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Practical Travel Safety Tips */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-stone-900 sm:text-lg">
            Practical Travel Safety Tips
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {SAFETY_TIPS.map((section) => {
              const Icon = section.icon;
              return (
                <article
                  key={section.id}
                  className="rounded-2xl border border-stone-200 p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-bold text-stone-900">
                      {section.title}
                    </h3>
                  </div>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-stone-600">
                    {section.points.map((point) => (
                      <li key={point} className="flex gap-2">
                        <span className="text-teal-700" aria-hidden="true">
                          •
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>

        {/* Persisted Pre-Trip Readiness Checklist */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Pre-Trip Readiness Checklist
              </h2>
              <p className="text-xs text-stone-500">
                {extraStorageScope === "cloud"
                  ? "Synced to your signed-in account"
                  : "Saved locally in this browser"}{" "}
                ({checkedIds.length}/{CHECKLIST_ITEMS.length} checked).
              </p>
            </div>
            <StorageScopeBadge scope={extraStorageScope} />
          </div>

          {safetyChecklistConflict && (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
            >
              <p className="font-bold">Checklist Sync Conflict</p>
              <p className="mt-1">{safetyChecklistConflict.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingChecklist}
                  onClick={() => void handleResolveChecklistConflict("use_cloud")}
                  className="inline-flex min-h-8 items-center rounded-xl bg-stone-900 px-3 py-1.5 font-semibold text-white hover:bg-stone-800"
                >
                  Load Latest Cloud Checklist ({safetyChecklistConflict.latestChecklistIds.length} checked)
                </button>
                <button
                  type="button"
                  disabled={savingChecklist}
                  onClick={() => void handleResolveChecklistConflict("overwrite_cloud")}
                  className="inline-flex min-h-8 items-center rounded-xl border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-100"
                >
                  Overwrite Cloud with Mine ({safetyChecklistConflict.pendingLocalChecklistIds.length} checked)
                </button>
              </div>
            </div>
          )}

          {checklistFeedback && !safetyChecklistConflict && (
            <p
              role="status"
              className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900"
            >
              {checklistFeedback}
            </p>
          )}

          <ul className="mt-4 space-y-2">
            {CHECKLIST_ITEMS.map((item) => {
              const checked = checkedIds.includes(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    disabled={savingChecklist}
                    onClick={() => void toggleChecklist(item.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-xs font-medium transition disabled:opacity-60 sm:text-sm ${
                      checked
                        ? "border-teal-200 bg-teal-50/70 text-teal-950"
                        : "border-stone-200 bg-stone-50/50 text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-teal-700" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-stone-400" />
                    )}
                    <span className={checked ? "line-through opacity-80" : ""}>
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
