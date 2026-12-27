"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Bell, Bookmark, Bot, CalendarDays, ChevronDown, Cloud, CloudSun, Compass,
  Landmark, LayoutGrid, LogIn, LogOut, Navigation, Route, ShieldCheck, Ticket,
  User, UserCheck, UtensilsCrossed, Wallet,
} from "lucide-react";
import { useYatraMate } from "@/components/YatraMateProvider";
import { buildInAppNotifications } from "@/lib/notifications";
import {
  getServerDismissedNotificationsSnapshot,
  loadDismissedNotificationIds,
  subscribeToStorage,
} from "@/lib/storage";

const PRIMARY_NAV = [
  { href: "/trips", label: "Trips" },
  { href: "/planner", label: "Itinerary" },
  { href: "/explore", label: "Discover" },
  { href: "/budget", label: "Budget" },
  { href: "/assistant", label: "AI Assistant" },
];

const TOOLS = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/journeys", label: "My Journeys", icon: Compass },
  { href: "/route-map", label: "Route Map", icon: Route },
  { href: "/weather", label: "Weather Guide", icon: CloudSun },
  { href: "/temples", label: "Temple & Darshan", icon: Landmark },
  { href: "/food", label: "Food & Dining", icon: UtensilsCrossed },
  { href: "/guides", label: "Guide Contacts", icon: UserCheck },
  { href: "/tickets", label: "Travel Bookings", icon: Ticket },
  { href: "/safety", label: "Safety Info", icon: ShieldCheck },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/assistant", label: "AI Assistant", icon: Bot },
  { href: "/budget", label: "Budget Planner", icon: Wallet },
  { href: "/trips", label: "Saved Trips", icon: Bookmark },
  { href: "/planner", label: "Trip Planner", icon: CalendarDays },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { syncMode, user, trips, pendingLocalTrips, supabaseConfigured, signOut } =
    useYatraMate();
  const [menu, setMenu] = useState<"tools" | "account" | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const dismissed = useSyncExternalStore(
    subscribeToStorage,
    loadDismissedNotificationIds,
    getServerDismissedNotificationsSnapshot
  );
  const unread = useMemo(() => buildInAppNotifications({
    trips, pendingLocalCount: pendingLocalTrips.length, syncMode,
  }).filter((item) => !dismissed.includes(item.id)).length,
  [trips, pendingLocalTrips.length, syncMode, dismissed]);

  useEffect(() => {
    if (!menu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menu]);

  const navigation = (
    <nav className="workspace-nav" aria-label="Main navigation">
      {PRIMARY_NAV.map((item) => (
        <Link key={item.href} href={item.href}
          aria-current={pathname === item.href ? "page" : undefined}
          onClick={() => setMenu(null)}
          className={"workspace-nav-link" + (pathname === item.href ? " is-active" : "")}>
          {item.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="workspace-shell">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <header ref={headerRef} className="workspace-header">
        <div className="workspace-header-inner">
          <Link href="/" className="workspace-brand" onClick={() => setMenu(null)}
            aria-label="YatraMate dashboard">
            <span className="workspace-brand-mark"><Navigation size={19} strokeWidth={2.2} /></span>
            <span>YatraMate</span>
          </Link>
          <div className="workspace-desktop-nav">{navigation}</div>
          <div className="workspace-actions">
            <Link href="/notifications" className="workspace-icon-button"
              aria-label={"Notifications, " + unread + " active"} onClick={() => setMenu(null)}>
              <Bell size={19} />
              {unread > 0 && <span className="workspace-notification-dot" />}
            </Link>
            <button type="button" className={"workspace-tools-button" + (menu === "tools" ? " is-open" : "")}
              aria-expanded={menu === "tools"} aria-controls="workspace-tools"
              onClick={() => setMenu(menu === "tools" ? null : "tools")}>
              <LayoutGrid size={16} /><span>Tools</span><ChevronDown size={14} />
            </button>
            <button type="button" className="workspace-account-button"
              aria-label="Account menu" aria-expanded={menu === "account"} aria-controls="workspace-account"
              onClick={() => setMenu(menu === "account" ? null : "account")}>
              <User size={18} />
            </button>
          </div>
          {menu === "tools" && (
            <div id="workspace-tools" className="workspace-popover workspace-tools-popover">
              <p className="workspace-popover-label">Travel tools</p>
              <nav aria-label="Travel tools" className="workspace-tools-grid">
                {TOOLS.map(({ href, label, icon: Icon }) => (
                  <Link key={href} href={href} onClick={() => setMenu(null)}
                    aria-current={pathname === href ? "page" : undefined}
                    className={"workspace-tool-link" + (pathname === href ? " is-active" : "")}>
                    <Icon size={17} />{label}
                  </Link>
                ))}
              </nav>
            </div>
          )}
          {menu === "account" && (
            <div id="workspace-account" className="workspace-popover workspace-account-popover">
              <p className="workspace-popover-label">{user ? "Signed in" : "Guest workspace"}</p>
              <p className="workspace-account-copy">{user?.email ?? "Trips are saved in this browser."}</p>
              <Link href="/profile" className="workspace-tool-link" onClick={() => setMenu(null)}>
                <User size={17} />Profile
              </Link>
              {user ? (
                <button type="button" className="workspace-tool-link"
                  onClick={() => { setMenu(null); void signOut(); }}>
                  <LogOut size={17} />Sign out
                </button>
              ) : (
                <Link href="/login" className="workspace-tool-link" onClick={() => setMenu(null)}>
                  {supabaseConfigured ? <LogIn size={17} /> : <Cloud size={17} />}
                  {supabaseConfigured ? "Sign in for sync" : "View sync setup"}
                </Link>
              )}
            </div>
          )}
        </div>
        <div className="workspace-mobile-nav">{navigation}</div>
      </header>
      <main id="main-content" className="workspace-content">{children}</main>
    </div>
  );
}
