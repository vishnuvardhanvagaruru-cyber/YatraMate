"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Bell,
  Bookmark,
  Bot,
  CalendarDays,
  ChevronDown,
  Cloud,
  CloudSun,
  Compass,
  Landmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Route,
  ShieldAlert,
  Ticket,
  User,
  UserCheck,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { useYatraMate } from "@/components/YatraMateProvider";
import { buildInAppNotifications } from "@/lib/notifications";
import {
  getServerDismissedNotificationsSnapshot,
  loadDismissedNotificationIds,
  subscribeToStorage,
} from "@/lib/storage";

interface AppShellProps {
  children: React.ReactNode;
}

const ACTIVE_NAV = [
  {
    href: "/",
    label: "Dashboard",
    shortLabel: "Home",
    icon: LayoutDashboard,
  },
  {
    href: "/planner",
    label: "Trip Planner",
    shortLabel: "Plan",
    icon: CalendarDays,
  },
  {
    href: "/trips",
    label: "Saved Trips",
    shortLabel: "Trips",
    icon: Bookmark,
  },
  {
    href: "/explore",
    label: "Place Explorer",
    shortLabel: "Explore",
    icon: Compass,
  },
  {
    href: "/safety",
    label: "Safety Info",
    shortLabel: "Safety",
    icon: ShieldAlert,
  },
  {
    href: "/profile",
    label: "Profile",
    shortLabel: "Profile",
    icon: User,
  },
];

const TRIP_TOOLS_NAV = [
  {
    href: "/journeys",
    label: "My Journeys",
    icon: Compass,
  },
  {
    href: "/notifications",
    label: "Notifications",
    icon: Bell,
  },
  {
    href: "/budget",
    label: "Budget Planner",
    icon: Wallet,
  },
  {
    href: "/route-map",
    label: "Route Map",
    icon: Route,
  },
  {
    href: "/weather",
    label: "Weather Guide",
    icon: CloudSun,
  },
  {
    href: "/temples",
    label: "Temple & Darshan",
    icon: Landmark,
  },
  {
    href: "/food",
    label: "Food & Dining",
    icon: UtensilsCrossed,
  },
  {
    href: "/assistant",
    label: "Travel Assistant",
    icon: Bot,
  },
  {
    href: "/guides",
    label: "Guide Contacts",
    icon: UserCheck,
  },
  {
    href: "/tickets",
    label: "Travel Bookings",
    icon: Ticket,
  },
];

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { syncMode, user, trips, pendingLocalTrips, supabaseConfigured, signOut } =
    useYatraMate();
  const [toolsOpen, setToolsOpen] = useState(false);
  const dismissedNotifIds = useSyncExternalStore(
    subscribeToStorage,
    loadDismissedNotificationIds,
    getServerDismissedNotificationsSnapshot
  );

  const unreadNotifications = useMemo(() => {
    const all = buildInAppNotifications({
      trips,
      pendingLocalCount: pendingLocalTrips.length,
      syncMode,
    });
    return all.filter((n) => !dismissedNotifIds.includes(n.id)).length;
  }, [dismissedNotifIds, pendingLocalTrips.length, syncMode, trips]);

  const isToolRoute = TRIP_TOOLS_NAV.some((item) => item.href === pathname);

  return (
    <div className="min-h-screen overflow-x-clip bg-stone-50 text-stone-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Mobile & Tablet Top Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <MapPin className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold leading-tight text-stone-900">
                YatraMate
              </p>
              <p className="truncate text-[11px] font-medium text-stone-600">
                {syncMode === "cloud" ? "Cloud Synced" : "Saved in Browser"}
              </p>
            </div>
          </Link>

          <nav
            aria-label="Primary tablet navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {ACTIVE_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
                    isActive
                      ? "bg-teal-700 text-white shadow-sm"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.shortLabel}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/notifications"
              aria-label={`Notifications (${unreadNotifications} active)`}
              className="relative inline-flex min-h-9 min-w-9 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-bold text-white">
                  {unreadNotifications}
                </span>
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                aria-expanded={toolsOpen}
                aria-controls="mobile-tools-menu"
                onClick={() => setToolsOpen((prev) => !prev)}
                className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  isToolRoute || toolsOpen
                    ? "border-teal-600 bg-teal-50 text-teal-800"
                    : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                <span>Tools</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition ${
                    toolsOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {toolsOpen && (
                <div
                  id="mobile-tools-menu"
                  className="absolute right-0 mt-2 w-52 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-lg"
                >
                  {TRIP_TOOLS_NAV.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => setToolsOpen(false)}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          isActive
                            ? "bg-teal-700 text-white"
                            : "text-stone-700 hover:bg-stone-100"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-200 hover:bg-teal-100"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{supabaseConfigured ? "Sign In" : "Sync Setup"}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-stone-200 lg:bg-white lg:p-5">
          <div className="space-y-5 overflow-y-auto pr-1">
            <Link href="/" className="flex items-center gap-3 px-1">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
                <MapPin className="h-5 w-5" />
              </span>
              <div>
                <p className="text-lg font-semibold leading-tight text-stone-900">
                  YatraMate
                </p>
                <p className="text-xs text-stone-500">Free Travel Planner</p>
              </div>
            </Link>

            <nav aria-label="Primary sidebar navigation" className="space-y-1">
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Navigation
              </p>
              {ACTIVE_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? "bg-teal-700 text-white shadow-sm"
                        : "text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.href === "/notifications" && unreadNotifications > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? "bg-white text-teal-800"
                            : "bg-teal-100 text-teal-800"
                        }`}
                      >
                        {unreadNotifications}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <nav aria-label="Trip tools navigation" className="space-y-1 pt-1">
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Trip Tools
              </p>
              {TRIP_TOOLS_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? "bg-teal-700 text-white shadow-sm"
                        : "text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.href === "/notifications" && unreadNotifications > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? "bg-white text-teal-800"
                            : "bg-teal-100 text-teal-800"
                        }`}
                      >
                        {unreadNotifications}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3">
            {user ? (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-950">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Cloud className="h-4 w-4 text-teal-700" />
                  <span>Cloud Sync Active</span>
                </div>
                <p className="mt-1 truncate text-[11px] text-teal-800">
                  {user.email ?? "Signed-in account"}
                </p>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900">
                <p className="font-semibold">Local Demo Mode</p>
                <p className="mt-1 leading-relaxed text-amber-800">
                  {supabaseConfigured
                    ? "Sign in to sync trips & places across your devices."
                    : "Running locally in browser storage. Configure Supabase keys when ready."}
                </p>
                <Link
                  href="/login"
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {supabaseConfigured ? "Sign In for Sync" : "View Sync Setup"}
                </Link>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content */}
        <main
          id="main-content"
          className="min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-10 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-6">
          {ACTIVE_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium ${
                  isActive ? "text-teal-700" : "text-stone-500 hover:text-stone-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
