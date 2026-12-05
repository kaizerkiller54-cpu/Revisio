import React, { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { i18nEn, setEnSpaceLanguage, getEnSpaceLanguage } from "../i18n";
import { User } from "../types";
import { NotificationCenter } from "./NotificationCenter";
import { AppLogo } from "./AppLogo";
import {
  ArrowLeft,
  BookOpen,
  FileUp,
  FileText,
  LayoutDashboard,
  FileCheck2,
  LogOut,
  Menu,
  X,
  Search,
  Home,
  ShieldCheck,
  ShieldAlert,
  History,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Settings,
  Bookmark,
  CalendarDays,
  Sun,
  Moon,
  Laptop,
  ArrowRight,
  Globe,
} from "lucide-react";

interface NavbarProps {
  user: User | null;
  activeTab: string;
  setActiveTab: (tab: string, filterState?: any) => void;
  onLogout: () => void;
  onOpenQuickLogin?: () => void;
  favoritesCount?: number;
  pendingModerationCount?: number;
  currentTheme?: "light" | "dark" | "system";
  onChangeTheme?: (theme: "light" | "dark" | "system") => void;
}

function triggerMenuHaptic(duration: number | number[] = 10) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  try {
    const raw = localStorage.getItem("revisio_en_user_preferences_v1");
    if (raw && JSON.parse(raw)?.hapticFeedbackEnabled === false) {
      return;
    }
    navigator.vibrate(duration);
  } catch {}
}

function formatRoleLabel(role?: User["role"]): string {
  if (role === "SuperAdministrateur") return "Super Administrator";
  if (role === "Administrateur") return "Administrator";
  return "Inge1 EN Student";
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  activeTab,
  setActiveTab,
  onLogout,
  favoritesCount = 0,
  pendingModerationCount = 0,
  currentTheme = "light",
  onChangeTheme,
}) => {
  const { t } = useTranslation(undefined, { i18n: i18nEn });
  const [uiLang, setUiLang] = useState<"fr" | "en">(() => getEnSpaceLanguage());
  const [navHistory, setNavHistory] = useState<string[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState("");

  const handleLanguageChange = (lang: "fr" | "en") => {
    triggerMenuHaptic(14);
    setEnSpaceLanguage(lang);
    setUiLang(lang);
  };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 80);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close menus on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        setAdminMenuOpen(false);
        setUserMenuOpen(false);
        setShowLogoutConfirm(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const isAdmin =
    user?.role === "Administrateur" || user?.role === "SuperAdministrateur";
  const isSuperAdmin = user?.role === "SuperAdministrateur";
  const isAdminTabActive =
    activeTab === "admin-dashboard" ||
    activeTab === "admin-documents" ||
    activeTab === "super-admin-audit";

  const userInitials = user
    ? `${(user.prenom?.[0] || "").toUpperCase()}${(
        user.nom?.[0] || "U"
      ).toUpperCase()}`
    : "ISJ";

  const handleNavClick = useCallback(
    (tab: string, filterState?: any) => {
      triggerMenuHaptic(10);
      if (tab !== activeTab) {
        setNavHistory((h) => [...h.slice(-9), activeTab]);
      }
      setActiveTab(tab, filterState);
      setMobileMenuOpen(false);
      setAdminMenuOpen(false);
      setUserMenuOpen(false);
    },
    [activeTab, setActiveTab]
  );

  const handleBack = () => {
    triggerMenuHaptic(10);
    if (navHistory.length === 0) {
      setActiveTab("home");
      return;
    }
    const next = navHistory[navHistory.length - 1];
    setNavHistory((prev) => prev.slice(0, -1));
    setActiveTab(next);
  };

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearchQuery.trim();
    if (!q) {
      handleNavClick("exams");
      return;
    }
    setQuickSearchQuery("");
    handleNavClick("exams", { search: q });
  };

  const handleThemeSwitch = (themeVal: "light" | "dark" | "system") => {
    triggerMenuHaptic(16);
    onChangeTheme?.(themeVal);
  };

  const primaryAcademicItems = [
    {
      id: "home",
      label: t("nav.home", "Home"),
      mobileLabel: t("nav.home", "Home"),
      subtitle: "Inge1 EN overview & latest papers",
      icon: Home,
      activeClass:
        "bg-blue-50/95 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 ring-1 ring-blue-200/75 dark:ring-blue-400/25 font-semibold",
      hoverClass:
        "text-slate-600 dark:text-slate-300 hover:bg-blue-50/55 dark:hover:bg-blue-500/10 hover:text-blue-700 dark:hover:text-blue-300 font-medium",
      iconIdle: "text-blue-500/80 dark:text-blue-400/80 group-hover:text-blue-600 dark:group-hover:text-blue-300",
      iconActive: "text-blue-600 dark:text-blue-300",
      drawerBadgeIdle: "bg-blue-50/80 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400",
      drawerBadgeActive: "bg-white dark:bg-blue-500/25 text-blue-600 dark:text-blue-200 shadow-2xs",
      drawerChevronActive: "text-blue-500",
    },
    {
      id: "subjects",
      label: t("nav.subjects", "Subjects"),
      mobileLabel: t("nav.subjects", "Subjects"),
      subtitle: "Semester 1 & Semester 2 courses",
      icon: BookOpen,
      activeClass:
        "bg-indigo-50/95 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-200/75 dark:ring-indigo-400/25 font-semibold",
      hoverClass:
        "text-slate-600 dark:text-slate-300 hover:bg-indigo-50/55 dark:hover:bg-indigo-500/10 hover:text-indigo-700 dark:hover:text-indigo-300 font-medium",
      iconIdle: "text-indigo-500/80 dark:text-indigo-400/80 group-hover:text-indigo-600 dark:group-hover:text-indigo-300",
      iconActive: "text-indigo-600 dark:text-indigo-300",
      drawerBadgeIdle: "bg-indigo-50/80 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
      drawerBadgeActive: "bg-white dark:bg-indigo-500/25 text-indigo-600 dark:text-indigo-200 shadow-2xs",
      drawerChevronActive: "text-indigo-500",
    },
    {
      id: "exams",
      label: t("nav.exams", "Past Papers"),
      mobileLabel: t("nav.exams", "Past Papers"),
      subtitle: "CA, Normal Session & Catch-up PDFs",
      icon: FileText,
      activeClass:
        "bg-sky-50/95 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-sky-200/75 dark:ring-sky-400/25 font-semibold",
      hoverClass:
        "text-slate-600 dark:text-slate-300 hover:bg-sky-50/55 dark:hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300 font-medium",
      iconIdle: "text-sky-500/85 dark:text-sky-400/80 group-hover:text-sky-600 dark:group-hover:text-sky-300",
      iconActive: "text-sky-600 dark:text-sky-300",
      drawerBadgeIdle: "bg-sky-50/80 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400",
      drawerBadgeActive: "bg-white dark:bg-sky-500/25 text-sky-600 dark:text-sky-200 shadow-2xs",
      drawerChevronActive: "text-sky-500",
    },
    {
      id: "planning",
      label: uiLang === "fr" ? "Planning" : "Planner",
      mobileLabel: t("nav.planning", "Study Planner"),
      subtitle: "Next CA: Sat, Nov 21, 2026",
      icon: CalendarDays,
      activeClass:
        "bg-violet-50/95 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 ring-1 ring-violet-200/75 dark:ring-violet-400/25 font-semibold",
      hoverClass:
        "text-slate-600 dark:text-slate-300 hover:bg-violet-50/55 dark:hover:bg-violet-500/10 hover:text-violet-700 dark:hover:text-violet-300 font-medium",
      iconIdle: "text-violet-500/80 dark:text-violet-400/80 group-hover:text-violet-600 dark:group-hover:text-violet-300",
      iconActive: "text-violet-600 dark:text-violet-300",
      drawerBadgeIdle: "bg-violet-50/80 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400",
      drawerBadgeActive: "bg-white dark:bg-violet-500/25 text-violet-600 dark:text-violet-200 shadow-2xs",
      drawerChevronActive: "text-violet-500",
    },
    {
      id: "contribute",
      label: t("nav.contribute", "Contribute"),
      mobileLabel: t("nav.contribute", "Contribute"),
      subtitle: "Share an exam paper with your class",
      icon: FileUp,
      activeClass:
        "bg-emerald-50/95 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200/75 dark:ring-emerald-400/25 font-semibold",
      hoverClass:
        "text-slate-600 dark:text-slate-300 hover:bg-emerald-50/55 dark:hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300 font-medium",
      iconIdle: "text-emerald-500/85 dark:text-emerald-400/80 group-hover:text-emerald-600 dark:group-hover:text-emerald-300",
      iconActive: "text-emerald-600 dark:text-emerald-300",
      drawerBadgeIdle: "bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      drawerBadgeActive: "bg-white dark:bg-emerald-500/25 text-emerald-600 dark:text-emerald-200 shadow-2xs",
      drawerChevronActive: "text-emerald-500",
    },
  ];

  const adminItems = [
    {
      id: "admin-dashboard",
      label: t("nav.adminDashboard", "Admin Dashboard"),
      subtitle: "Analytics, charts and platform overview",
      icon: LayoutDashboard,
      count: undefined,
      activeClass:
        "bg-blue-50/90 dark:bg-blue-500/15 text-blue-950 dark:text-blue-100 ring-1 ring-blue-200/75 dark:ring-blue-500/30",
      iconIdle: "text-blue-500/85 dark:text-blue-400",
      iconActive: "text-blue-600 dark:text-blue-300",
      badgeIdle: "bg-blue-50/80 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400",
      badgeActive: "bg-white dark:bg-blue-500/25 text-blue-600 dark:text-blue-200 shadow-2xs",
      chevronActive: "text-blue-500",
    },
    {
      id: "admin-documents",
      label: t("nav.adminModeration", "Moderation"),
      subtitle: "Validate and publish student submissions",
      icon: FileCheck2,
      count: pendingModerationCount > 0 ? pendingModerationCount : undefined,
      activeClass:
        "bg-amber-50/90 dark:bg-amber-500/15 text-amber-950 dark:text-amber-100 ring-1 ring-amber-200/80 dark:ring-amber-500/30",
      iconIdle: "text-amber-500/90 dark:text-amber-400",
      iconActive: "text-amber-600 dark:text-amber-300",
      badgeIdle: "bg-amber-50/80 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400",
      badgeActive: "bg-white dark:bg-amber-500/25 text-amber-600 dark:text-amber-200 shadow-2xs",
      chevronActive: "text-amber-500",
    },
    ...(isSuperAdmin
      ? [
          {
            id: "super-admin-audit",
            label: t("nav.superAdminAudit", "Audit & Security"),
            subtitle: "SuperAdmin traceability and governance",
            icon: ShieldAlert,
            count: undefined,
            activeClass:
              "bg-rose-50/90 dark:bg-rose-500/15 text-rose-950 dark:text-rose-100 ring-1 ring-rose-200/75 dark:ring-rose-500/30",
            iconIdle: "text-rose-500/85 dark:text-rose-400",
            iconActive: "text-rose-600 dark:text-rose-300",
            badgeIdle: "bg-rose-50/80 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400",
            badgeActive: "bg-white dark:bg-rose-500/25 text-rose-600 dark:text-rose-200 shadow-2xs",
            chevronActive: "text-rose-500",
          },
          {
            id: "activity-log",
            label: "Global Activity Log",
            subtitle: "Complete activity history & PDF export",
            icon: History,
            count: undefined,
            activeClass:
              "bg-indigo-50/90 dark:bg-indigo-500/15 text-indigo-950 dark:text-indigo-100 ring-1 ring-indigo-200/75 dark:ring-indigo-500/30",
            iconIdle: "text-indigo-500/85 dark:text-indigo-400",
            iconActive: "text-indigo-600 dark:text-indigo-300",
            badgeIdle: "bg-indigo-50/80 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
            badgeActive: "bg-white dark:bg-indigo-500/25 text-indigo-600 dark:text-indigo-200 shadow-2xs",
            chevronActive: "text-indigo-500",
          },
        ]
      : []),
  ];

  return (
    <>
      <header
        className={`sticky top-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl text-slate-900 dark:text-slate-100 border-b border-slate-200/60 dark:border-slate-800/70 transition-shadow duration-200 ${
          isScrolled
            ? "shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_20px_-4px_rgba(0,0,0,0.35)]"
            : ""
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 xl:px-7">
          <div className="flex items-center justify-between gap-3 xl:gap-5 2xl:gap-6 h-16">
            {/* Zone 1 : Logo & Space Context */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {activeTab !== "home" && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="xl:hidden h-9 w-9 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-center shrink-0 transition-colors active:scale-95 cursor-pointer touch-manipulation"
                  title={uiLang === "fr" ? "Page précédente" : "Previous page"}
                  aria-label={uiLang === "fr" ? "Page précédente" : "Previous page"}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNavClick("home")}
                className="cursor-pointer shrink-0 select-none active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-xl"
                aria-label="Revisio Home"
              >
                <AppLogo size="sm" variant="light" showSubtitle={false} />
              </button>

              <span
                aria-hidden="true"
                className="hidden sm:block h-4 w-px bg-slate-200/90 dark:bg-slate-700/80 shrink-0"
              />

              {isSuperAdmin ? (
                <div
                  className="hidden sm:inline-flex items-center p-0.5 rounded-xl bg-slate-100/85 dark:bg-slate-800/75 border border-slate-200/60 dark:border-slate-700/60 text-[11px] font-semibold select-none shrink-0"
                  title="Active space · Switch between Inge1 FR and Inge1 EN (SuperAdmin)"
                >
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem("revisio_selected_space", "fr");
                      window.history.pushState(null, "", "/fr");
                      window.dispatchEvent(new PopStateEvent("popstate"));
                    }}
                    className="px-2 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors duration-200 cursor-pointer leading-none"
                  >
                    FR
                  </button>
                  <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-2xs ring-1 ring-indigo-200/60 dark:ring-indigo-500/30 leading-none">
                    EN
                  </span>
                </div>
              ) : (
                <span
                  title="Isolated Anglophone Space (Inge1 EN)"
                  className="hidden sm:inline text-xs font-medium text-indigo-700/80 dark:text-indigo-300/80 whitespace-nowrap select-none shrink-0"
                >
                  {t("space.badge", "Inge1 EN")}
                </span>
              )}
            </div>

            {/* Zone 2 : Main Navigation (Structured soft dock, centered with guaranteed clearance) */}
            <nav
              aria-label="Main navigation"
              className="hidden xl:flex flex-1 min-w-0 items-center justify-center"
            >
              <div className="inline-flex items-center gap-0.5 2xl:gap-1 p-1 rounded-2xl bg-slate-50/85 dark:bg-slate-800/45 border border-slate-200/65 dark:border-slate-700/55">
                {primaryAcademicItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`group px-2.5 2xl:px-3 py-1.5 rounded-xl text-[12.5px] 2xl:text-[13px] transition-all duration-200 ease-out select-none whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 ${
                        active ? `${item.activeClass} shadow-2xs` : item.hoverClass
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0 transition-colors duration-200 ${
                          active ? item.iconActive : item.iconIdle
                        }`}
                        strokeWidth={active ? 2.15 : 1.85}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}

                {user && (
                  <button
                    type="button"
                    onClick={() => handleNavClick("favorites")}
                    className={`group px-2.5 2xl:px-3 py-1.5 rounded-xl text-[12.5px] 2xl:text-[13px] transition-all duration-200 ease-out select-none whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/30 ${
                      activeTab === "favorites"
                        ? "bg-amber-50/95 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-200/80 dark:ring-amber-400/25 shadow-2xs font-semibold"
                        : "text-slate-600 dark:text-slate-300 hover:bg-amber-50/55 dark:hover:bg-amber-500/10 hover:text-amber-800 dark:hover:text-amber-300 font-medium"
                    }`}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0 transition-colors duration-200 ${
                        activeTab === "favorites"
                          ? "text-amber-500 dark:text-amber-300 fill-amber-400/30"
                          : "text-amber-500/85 dark:text-amber-400/80 group-hover:text-amber-600 dark:group-hover:text-amber-300"
                      }`}
                      strokeWidth={activeTab === "favorites" ? 2.15 : 1.85}
                    />
                    <span>{t("nav.favorites", "Favorites")}</span>
                    {favoritesCount > 0 && (
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {favoritesCount}
                      </span>
                    )}
                  </button>
                )}

                {isAdmin && (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-4 w-px bg-slate-200/90 dark:bg-slate-700/80 mx-0.5 shrink-0"
                    />
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          triggerMenuHaptic(10);
                          setAdminMenuOpen(!adminMenuOpen);
                          setUserMenuOpen(false);
                        }}
                        title="Administration & Governance"
                        className={`group px-2.5 2xl:px-3 py-1.5 rounded-xl text-[12.5px] 2xl:text-[13px] transition-all duration-200 ease-out select-none flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/30 ${
                          isAdminTabActive || adminMenuOpen
                            ? "bg-teal-50/95 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300 ring-1 ring-teal-200/75 dark:ring-teal-400/25 shadow-2xs font-semibold"
                            : "text-slate-600 dark:text-slate-300 hover:bg-teal-50/55 dark:hover:bg-teal-500/10 hover:text-teal-800 dark:hover:text-teal-300 font-medium"
                        }`}
                      >
                        <ShieldCheck
                          className={`w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0 transition-colors duration-200 ${
                            isAdminTabActive || adminMenuOpen
                              ? "text-teal-600 dark:text-teal-300"
                              : "text-teal-600/80 dark:text-teal-400/80 group-hover:text-teal-700 dark:group-hover:text-teal-300"
                          }`}
                          strokeWidth={isAdminTabActive || adminMenuOpen ? 2.15 : 1.85}
                        />
                        <span>
                          {activeTab === "admin-documents"
                            ? uiLang === "fr"
                              ? "Modération"
                              : "Moderation"
                            : activeTab === "super-admin-audit"
                            ? "Audit"
                            : "Admin"}
                        </span>
                        {pendingModerationCount > 0 && (
                          <span className="text-[11px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                            {pendingModerationCount}
                          </span>
                        )}
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
                            adminMenuOpen ? "rotate-180 text-teal-600 dark:text-teal-400" : ""
                          }`}
                        />
                      </button>

                      {adminMenuOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-40"
                            onClick={() => setAdminMenuOpen(false)}
                          />
                          <div className="absolute right-0 top-full mt-2.5 w-76 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-xl shadow-slate-900/8 p-2 z-50 animate-fadeIn space-y-1">
                            <div className="px-3 py-2 text-[11px] font-medium text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800/80">
                              Administration · Inge1 EN
                            </div>

                            {adminItems.map((item) => {
                              const Icon = item.icon;
                              const active = activeTab === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleNavClick(item.id)}
                                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-start justify-between gap-2.5 transition-colors duration-150 select-none cursor-pointer ${
                                    active
                                      ? item.activeClass
                                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                                  }`}
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <Icon
                                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                                        active ? item.iconActive : item.iconIdle
                                      }`}
                                    />
                                    <div className="min-w-0">
                                      <div className="font-semibold truncate">
                                        {item.label}
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {item.subtitle}
                                      </div>
                                    </div>
                                  </div>
                                  {item.count !== undefined && (
                                    <span className="text-[11px] font-bold tabular-nums shrink-0 text-amber-600 dark:text-amber-400">
                                      {item.count}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            </nav>

            {/* Zone 3 : Calm Utility Cluster (Language, Notifications & Account) */}
            <div className="hidden xl:flex items-center shrink-0 gap-1.5 2xl:gap-2">
              <button
                type="button"
                onClick={() => handleLanguageChange(uiLang === "en" ? "fr" : "en")}
                title={t("nav.language", "Display language")}
                className="group h-9 px-2.5 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10 transition-colors duration-200 select-none flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 transition-colors shrink-0" />
                <span className="uppercase">{uiLang}</span>
              </button>

              <NotificationCenter
                currentUser={user}
                onNavigateTab={handleNavClick}
              />

              {user ? (
                <div className="relative flex items-center pl-2.5 ml-0.5 border-l border-slate-200/80 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      triggerMenuHaptic(10);
                      setUserMenuOpen(!userMenuOpen);
                      setAdminMenuOpen(false);
                    }}
                    className={`h-9 pl-1 pr-2 rounded-full flex items-center gap-2 transition-all duration-200 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 ${
                      userMenuOpen
                        ? "bg-blue-50/80 dark:bg-slate-800"
                        : "hover:bg-slate-100/80 dark:hover:bg-slate-800/60"
                    }`}
                    title="Account, settings & activity log"
                  >
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-[11px] font-semibold flex items-center justify-center shrink-0 shadow-xs shadow-blue-600/20">
                      {userInitials}
                    </div>
                    <span className="text-[13px] font-medium text-slate-700 dark:text-slate-200 max-w-[105px] truncate hidden 2xl:inline">
                      {user.prenom}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                        userMenuOpen ? "rotate-180 text-blue-600" : ""
                      }`}
                    />
                  </button>

                  {/* Desktop User Quick Menu Popover */}
                  {userMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setUserMenuOpen(false)}
                      />
                      <div className="absolute right-0 top-full mt-2.5 w-76 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/70 dark:border-slate-800 rounded-2xl shadow-xl shadow-slate-900/8 p-3 z-50 animate-fadeIn space-y-3">
                        {/* Profile Header */}
                        <button
                          type="button"
                          onClick={() => handleNavClick("settings")}
                          className="w-full p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 hover:bg-blue-50/60 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-semibold flex items-center justify-center shrink-0 shadow-xs shadow-blue-600/20">
                              {userInitials}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {user.prenom} {user.nom}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {formatRoleLabel(user.role)} · {user.email}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                        </button>

                        {/* Quick Theme Switcher */}
                        {onChangeTheme && (
                          <div className="space-y-1.5">
                            <div className="px-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span>{uiLang === "fr" ? "Apparence" : "Appearance"}</span>
                              <span className="font-medium">
                                {currentTheme === "dark"
                                  ? uiLang === "fr"
                                    ? "Sombre"
                                    : "Dark"
                                  : currentTheme === "light"
                                  ? uiLang === "fr"
                                    ? "Clair"
                                    : "Light"
                                  : uiLang === "fr"
                                  ? "Système"
                                  : "System"}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-1 bg-slate-100/90 dark:bg-slate-800 p-1 rounded-xl">
                              {(
                                [
                                  {
                                    id: "light",
                                    label: uiLang === "fr" ? "Clair" : "Light",
                                    icon: Sun,
                                  },
                                  {
                                    id: "dark",
                                    label: uiLang === "fr" ? "Sombre" : "Dark",
                                    icon: Moon,
                                  },
                                  { id: "system", label: "Auto", icon: Laptop },
                                ] as const
                              ).map((themeOpt) => {
                                const Icon = themeOpt.icon;
                                const active = currentTheme === themeOpt.id;
                                return (
                                  <button
                                    key={themeOpt.id}
                                    type="button"
                                    onClick={() => handleThemeSwitch(themeOpt.id)}
                                    className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition-all duration-150 select-none cursor-pointer ${
                                      active
                                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-semibold"
                                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5" />
                                    <span>{themeOpt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Quick Links */}
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-b border-slate-100 dark:border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => handleNavClick("favorites")}
                            className="w-full py-2.5 px-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-300 flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                              <span>
                                {uiLang === "fr"
                                  ? "Mes épreuves favorites"
                                  : "Saved past papers"}
                              </span>
                            </span>
                            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                              {favoritesCount}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNavClick("activity-log")}
                            className="w-full py-2.5 px-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <History className="w-3.5 h-3.5 text-indigo-500" />
                              <span>
                                {isSuperAdmin
                                  ? uiLang === "fr"
                                    ? "Journal d'activité global"
                                    : "Global activity log"
                                  : uiLang === "fr"
                                  ? "Mon journal d'activité"
                                  : "My activity log"}
                              </span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNavClick("settings")}
                            className="w-full py-2.5 px-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <Settings className="w-3.5 h-3.5 text-blue-500" />
                              <span>
                                {uiLang === "fr"
                                  ? "Paramètres & Appareils"
                                  : "Settings & Devices"}
                              </span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setUserMenuOpen(false);
                                localStorage.setItem("revisio_selected_space", "fr");
                                window.history.pushState(null, "", "/fr");
                                window.dispatchEvent(new PopStateEvent("popstate"));
                              }}
                              className="w-full py-2.5 px-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:text-blue-900 dark:hover:text-blue-200 flex items-center justify-between transition-colors cursor-pointer"
                            >
                              <span className="flex items-center gap-2">
                                <Globe className="w-3.5 h-3.5 text-blue-500" />
                                <span>
                                  {uiLang === "fr"
                                    ? "Basculer vers Inge1 FR"
                                    : "Switch to Inge1 FR"}
                                </span>
                              </span>
                              <ChevronRight className="w-3.5 h-3.5 text-blue-400" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            triggerMenuHaptic([20, 40, 20]);
                            setUserMenuOpen(false);
                            setShowLogoutConfirm(true);
                          }}
                          className="w-full py-2 px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50/90 dark:hover:bg-rose-500/10 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{t("nav.logout", "Sign out")}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 pl-2.5 ml-0.5 border-l border-slate-200/80 dark:border-slate-800 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNavClick("login")}
                    className="h-9 px-3.5 rounded-xl text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50/60 dark:hover:bg-blue-500/10 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {t("nav.login", "Sign in")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("register")}
                    className="h-9 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 rounded-xl text-[13px] font-medium hover:from-blue-500 hover:to-indigo-500 shadow-xs shadow-blue-600/20 transition-all whitespace-nowrap cursor-pointer"
                  >
                    {t("nav.register", "Create account")}
                  </button>
                </div>
              )}
            </div>

            {/* Mobile & Tablet Actions (< xl): Language, Notifications & Menu Trigger */}
            <div className="flex items-center xl:hidden gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleLanguageChange(uiLang === "en" ? "fr" : "en")}
                title={t("nav.language", "Display language")}
                className="hidden sm:inline-flex group h-9 px-2.5 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10 transition-colors duration-200 select-none items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 transition-colors shrink-0" />
                <span className="uppercase">{uiLang}</span>
              </button>
              <NotificationCenter
                currentUser={user}
                onNavigateTab={handleNavClick}
              />
              <button
                type="button"
                onClick={() => {
                  triggerMenuHaptic(12);
                  setMobileMenuOpen(!mobileMenuOpen);
                }}
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors duration-200 select-none touch-manipulation cursor-pointer ${
                  mobileMenuOpen
                    ? "bg-slate-900/[0.08] dark:bg-white/[0.12] text-slate-950 dark:text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
                }`}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <>
                    <Menu className="w-5 h-5" />
                    <span className="hidden sm:inline text-xs font-medium">
                      Menu
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Floating Back Button (only on ultra-wide screens with free gutter) */}
        {activeTab !== "home" && !mobileMenuOpen && (
          <div className="hidden 2xl:block fixed top-[5.25rem] left-6 z-30 animate-fadeIn">
            <button
              type="button"
              onClick={handleBack}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 shadow-sm hover:shadow-md border border-slate-200/70 dark:border-slate-700/70 backdrop-blur-md transition-all duration-200 hover:text-slate-950 dark:hover:text-white group cursor-pointer"
              title={uiLang === "fr" ? "Page précédente" : "Previous page"}
              aria-label={uiLang === "fr" ? "Page précédente" : "Previous page"}
            >
              <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:-translate-x-0.5 transition-all shrink-0" />
              <span className="text-xs font-medium">
                {uiLang === "fr" ? "Retour" : "Back"}
              </span>
            </button>
          </div>
        )}
      </header>

      {/* =====================================================================
          ADAPTIVE MENU OVERLAY (< xl)
          - Smartphones (< sm): Soft Bottom-Anchored Sheet
          - Tablets & Compact Laptops (sm..xl): Sleek Right-Side Slide-Over Drawer
         ===================================================================== */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex flex-col sm:flex-row sm:justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs animate-fadeIn"
            onClick={() => {
              triggerMenuHaptic(8);
              setMobileMenuOpen(false);
            }}
          />

          {/* Panel Container */}
          <div className="relative z-10 mt-auto sm:mt-0 w-full sm:max-w-[420px] max-h-[88dvh] sm:max-h-none sm:h-[100dvh] bg-white/98 dark:bg-slate-900/98 backdrop-blur-xl text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-slate-200/70 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-fadeIn">
            {/* Mobile Drag Handle (< sm only) */}
            <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
            </div>

            {/* Drawer Header */}
            <div className="px-5 pt-2 sm:pt-5 pb-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3 shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={() => handleNavClick("settings")}
                  className="group flex-1 min-w-0 flex items-center justify-between gap-3 p-2 -m-2 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors select-none touch-manipulation text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-semibold text-xs flex items-center justify-center shrink-0 shadow-xs shadow-blue-600/20">
                      {userInitials}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {user.prenom} {user.nom}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        <span className="font-medium text-blue-600 dark:text-blue-400 shrink-0">
                          {formatRoleLabel(user.role)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{user.email}</span>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <AppLogo size="sm" variant="light" showSubtitle={false} />
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Inge1 EN
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  triggerMenuHaptic(8);
                  setMobileMenuOpen(false);
                }}
                className="min-h-[38px] min-w-[38px] p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
              {/* 1. Quick Search */}
              <form onSubmit={handleQuickSearchSubmit} className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickSearchQuery}
                  onChange={(e) => setQuickSearchQuery(e.target.value)}
                  placeholder={
                    uiLang === "fr"
                      ? "Rechercher une matière ou épreuve..."
                      : "Search a subject or past paper..."
                  }
                  className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:bg-white dark:focus:bg-slate-900 transition-all"
                />
                {quickSearchQuery.trim() && (
                  <button
                    type="submit"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white transition-transform active:scale-95 cursor-pointer"
                    aria-label="Search"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {/* 2. Quick Personal Hub Trio */}
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleNavClick("favorites")}
                  className={`min-h-[64px] p-3 rounded-2xl text-left flex flex-col justify-between transition-all duration-200 select-none touch-manipulation cursor-pointer ${
                    activeTab === "favorites"
                      ? "bg-amber-50/95 dark:bg-amber-500/15 text-amber-900 dark:text-amber-100 ring-1 ring-amber-200/80 dark:ring-amber-500/30"
                      : "bg-slate-50/80 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:bg-amber-50/50 dark:hover:bg-slate-800/80"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <Bookmark
                      className={`w-4 h-4 ${
                        activeTab === "favorites"
                          ? "text-amber-500 dark:text-amber-300 fill-amber-400/30"
                          : "text-amber-500/85 dark:text-amber-400"
                      }`}
                    />
                    <span className="text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                      {favoritesCount}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium truncate mt-2">
                    {t("nav.favorites", "Favorites")}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavClick("activity-log")}
                  className={`min-h-[64px] p-3 rounded-2xl text-left flex flex-col justify-between transition-all duration-200 select-none touch-manipulation cursor-pointer ${
                    activeTab === "activity-log"
                      ? "bg-indigo-50/95 dark:bg-indigo-500/15 text-indigo-950 dark:text-indigo-100 ring-1 ring-indigo-200/80 dark:ring-indigo-500/30"
                      : "bg-slate-50/80 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:bg-indigo-50/50 dark:hover:bg-slate-800/80"
                  }`}
                >
                  <History
                    className={`w-4 h-4 ${
                      activeTab === "activity-log"
                        ? "text-indigo-600 dark:text-indigo-300"
                        : "text-indigo-500/85 dark:text-indigo-400"
                    }`}
                  />
                  <span className="text-[11px] font-medium truncate mt-2">
                    {isSuperAdmin
                      ? uiLang === "fr"
                        ? "Journal global"
                        : "Global log"
                      : uiLang === "fr"
                      ? "Mon journal"
                      : "Activity"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNavClick("settings")}
                  className={`min-h-[64px] p-3 rounded-2xl text-left flex flex-col justify-between transition-all duration-200 select-none touch-manipulation cursor-pointer ${
                    activeTab === "settings"
                      ? "bg-blue-50/95 dark:bg-blue-500/15 text-blue-950 dark:text-blue-100 ring-1 ring-blue-200/80 dark:ring-blue-500/30"
                      : "bg-slate-50/80 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 hover:bg-blue-50/50 dark:hover:bg-slate-800/80"
                  }`}
                >
                  <Settings
                    className={`w-4 h-4 ${
                      activeTab === "settings"
                        ? "text-blue-600 dark:text-blue-300"
                        : "text-blue-500/85 dark:text-blue-400"
                    }`}
                  />
                  <span className="text-[11px] font-medium truncate mt-2">
                    {t("nav.settings", "Settings")}
                  </span>
                </button>
              </div>

              {/* 3. Unified Responsive Academic Grid (1 col on phones, 2 cols on tablets) */}
              <div className="space-y-2">
                <div className="px-1 text-xs font-medium text-slate-400 dark:text-slate-500">
                  {uiLang === "fr" ? "Pôle Académique" : "Academic Hub"}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {primaryAcademicItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={`group w-full min-h-[56px] p-3 rounded-2xl flex sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-2.5 text-left transition-all duration-200 select-none touch-manipulation cursor-pointer ${
                          item.id === "contribute" ? "sm:col-span-2" : ""
                        } ${
                          active
                            ? item.activeClass
                            : "bg-slate-50/75 dark:bg-slate-800/45 text-slate-800 dark:text-slate-200 hover:bg-slate-100/85 dark:hover:bg-slate-800/80"
                        }`}
                      >
                        <div className="flex items-center sm:justify-between gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                              active ? item.drawerBadgeActive : item.drawerBadgeIdle
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 sm:hidden">
                            <div className="text-xs font-semibold truncate">
                              {item.mobileLabel}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.subtitle}
                            </div>
                          </div>
                          <ChevronRight
                            className={`hidden sm:block w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                              active ? item.drawerChevronActive : "text-slate-400"
                            }`}
                          />
                        </div>

                        <div className="hidden sm:block min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {item.mobileLabel}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {item.subtitle}
                          </div>
                        </div>

                        <ChevronRight
                          className={`sm:hidden w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                            active ? item.drawerChevronActive : "text-slate-400"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Administration */}
              {isAdmin && (
                <div className="space-y-2">
                  <div className="px-1 flex items-center justify-between text-xs font-medium text-slate-400 dark:text-slate-500">
                    <span>Administration</span>
                    {pendingModerationCount > 0 && (
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {pendingModerationCount}{" "}
                        {uiLang === "fr" ? "en attente" : "pending"}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {adminItems.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          className={`group w-full min-h-[52px] p-3 rounded-2xl flex items-center justify-between gap-3 text-left transition-all duration-200 select-none touch-manipulation cursor-pointer ${
                            active
                              ? item.activeClass
                              : "bg-slate-50/75 dark:bg-slate-800/45 text-slate-800 dark:text-slate-200 hover:bg-slate-100/85 dark:hover:bg-slate-800/80"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                active ? item.badgeActive : item.badgeIdle
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.count !== undefined && (
                              <span className="text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
                                {item.count}
                              </span>
                            )}
                            <ChevronRight
                              className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 ${
                                active ? item.chevronActive : "text-slate-400"
                              }`}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Pinned Bottom Thumb-Zone Bar */}
            <div className="px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/90 space-y-2.5 shrink-0">
              {/* SuperAdmin Space Switcher on Mobile/Tablet */}
              {isSuperAdmin && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Space (SuperAdmin)
                  </span>
                  <div className="inline-flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        localStorage.setItem("revisio_selected_space", "fr");
                        window.history.pushState(null, "", "/fr");
                        window.dispatchEvent(new PopStateEvent("popstate"));
                      }}
                      className="min-h-[30px] px-3 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      Inge1 FR
                    </button>
                    <span className="min-h-[30px] px-3 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs flex items-center">
                      Inge1 EN
                    </span>
                  </div>
                </div>
              )}

              {/* Instant UI Language Switcher */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t("nav.language", "Language")}</span>
                </span>
                <div className="inline-flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-xl">
                  {(["en", "fr"] as const).map((lng) => {
                    const active = uiLang === lng;
                    return (
                      <button
                        key={lng}
                        type="button"
                        onClick={() => handleLanguageChange(lng)}
                        className={`min-h-[30px] px-3 py-1 rounded-lg text-[11px] font-semibold uppercase transition-all duration-150 select-none touch-manipulation cursor-pointer ${
                          active
                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {lng.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Instant 1-Tap Theme Switcher */}
              {onChangeTheme && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {uiLang === "fr" ? "Apparence" : "Appearance"}
                  </span>
                  <div className="inline-flex bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-xl">
                    {(
                      [
                        {
                          id: "light",
                          label: uiLang === "fr" ? "Clair" : "Light",
                          icon: Sun,
                        },
                        {
                          id: "dark",
                          label: uiLang === "fr" ? "Sombre" : "Dark",
                          icon: Moon,
                        },
                        { id: "system", label: "Auto", icon: Laptop },
                      ] as const
                    ).map((themeOpt) => {
                      const Icon = themeOpt.icon;
                      const active = currentTheme === themeOpt.id;
                      return (
                        <button
                          key={themeOpt.id}
                          type="button"
                          onClick={() => handleThemeSwitch(themeOpt.id)}
                          className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all duration-150 select-none touch-manipulation cursor-pointer ${
                            active
                              ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-semibold"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{themeOpt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerMenuHaptic([20, 40, 20]);
                    setMobileMenuOpen(false);
                    setShowLogoutConfirm(true);
                  }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-800/80 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-center gap-2 transition-colors select-none touch-manipulation cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>{t("nav.logout", "Sign out")}</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleNavClick("login")}
                    className="min-h-[44px] w-full text-center py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 cursor-pointer"
                  >
                    {t("nav.login", "Sign in")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick("register")}
                    className="min-h-[44px] w-full text-center py-2.5 text-xs font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl shadow-xs shadow-blue-600/20 cursor-pointer"
                  >
                    {t("nav.register", "Sign up")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SOFT FLOATING MOBILE DOCK ON SCROLL */}
      {isScrolled && !mobileMenuOpen && (
        <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-4 inset-x-0 z-40 lg:hidden flex justify-center px-2.5 sm:px-4 pointer-events-none animate-fadeIn">
          <div className="pointer-events-auto w-full max-w-[440px] sm:w-auto sm:max-w-none bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl text-slate-700 dark:text-slate-200 p-1.5 sm:px-2 sm:py-1.5 rounded-2xl sm:rounded-full shadow-lg shadow-slate-900/10 dark:shadow-black/40 border border-slate-200/75 dark:border-slate-700/75 grid grid-cols-6 sm:flex items-center gap-0.5 sm:gap-1">
            {(
              [
                {
                  id: "home",
                  label: t("nav.home", "Home"),
                  icon: Home,
                  activeClass:
                    "bg-blue-50/95 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-semibold",
                  iconIdle: "text-blue-500/80 dark:text-blue-400/80",
                  iconActive: "text-blue-600 dark:text-blue-300",
                },
                {
                  id: "exams",
                  label: uiLang === "fr" ? "Épreuves" : "Papers",
                  icon: FileText,
                  activeClass:
                    "bg-sky-50/95 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-semibold",
                  iconIdle: "text-sky-500/80 dark:text-sky-400/80",
                  iconActive: "text-sky-600 dark:text-sky-300",
                },
                {
                  id: "planning",
                  label: uiLang === "fr" ? "Planning" : "Planner",
                  icon: CalendarDays,
                  activeClass:
                    "bg-violet-50/95 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 font-semibold",
                  iconIdle: "text-violet-500/80 dark:text-violet-400/80",
                  iconActive: "text-violet-600 dark:text-violet-300",
                },
                {
                  id: "contribute",
                  label: uiLang === "fr" ? "Déposer" : "Upload",
                  icon: FileUp,
                  activeClass:
                    "bg-emerald-50/95 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold",
                  iconIdle: "text-emerald-500/80 dark:text-emerald-400/80",
                  iconActive: "text-emerald-600 dark:text-emerald-300",
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`min-h-[44px] sm:min-h-[38px] min-w-0 px-1.5 sm:px-3 py-1.5 rounded-xl sm:rounded-full flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 whitespace-nowrap transition-colors duration-200 select-none touch-manipulation cursor-pointer ${
                    active
                      ? item.activeClass
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70 font-medium"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 ${
                      active ? item.iconActive : item.iconIdle
                    }`}
                  />
                  <span className="text-[10px] sm:text-xs leading-tight truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                triggerMenuHaptic(12);
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              className="min-h-[44px] sm:min-h-[38px] px-2 sm:px-2.5 rounded-xl sm:rounded-full flex flex-col sm:flex-row items-center justify-center gap-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors select-none touch-manipulation cursor-pointer"
              title="Full menu"
              aria-label="Full menu"
            >
              <Menu className="w-4 h-4" />
              <span className="text-[10px] sm:hidden font-medium leading-tight">
                Menu
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerMenuHaptic(10);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="min-h-[44px] sm:min-h-[38px] px-2 sm:px-2.5 rounded-xl sm:rounded-full flex flex-col sm:flex-row items-center justify-center gap-0.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors select-none touch-manipulation cursor-pointer"
              title="Back to top"
              aria-label="Back to top"
            >
              <ChevronUp className="w-4 h-4" />
              <span className="text-[10px] sm:hidden font-medium leading-tight">
                Top
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs animate-fadeIn"
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200/80 dark:border-slate-800 space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1.5">
              <h3
                id="logout-confirm-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {uiLang === "fr" ? "Confirmer la déconnexion" : "Confirm sign out"}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {uiLang === "fr" ? "Souhaitez-vous fermer la session de " : "Sign out of "}
                {user ? (
                  <strong className="text-slate-800 dark:text-slate-200">
                    {user.prenom} {user.nom}
                  </strong>
                ) : uiLang === "fr" ? (
                  "votre compte"
                ) : (
                  "your account"
                )}
                {uiLang === "fr" ? " sur cet appareil ?" : " on this device?"}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  triggerMenuHaptic(8);
                  setShowLogoutConfirm(false);
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              >
                {uiLang === "fr" ? "Annuler" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerMenuHaptic([20, 40, 20]);
                  setShowLogoutConfirm(false);
                  onLogout();
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-medium shadow-2xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>{t("nav.logout", "Sign out")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
