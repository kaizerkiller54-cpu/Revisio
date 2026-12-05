import React, { useState, useEffect } from "react";
import { AnimatePresence, MotionConfig } from "motion/react";
import { useTranslation } from "react-i18next";
import { i18nFr } from "./i18n";
import { PageTransition } from "./components/motion";
import { User, DocumentModel, MatiereModel, ContributionModel, DashboardStats } from "./types";
import {
  getMeApi,
  logoutApi,
  getSubjectsApi,
  getDocumentsApi,
  getHiddenDocumentsApi,
  getContributionsApi,
  getAdminStatsApi,
  downloadDocumentFileApi,
  getUserFavoritesApi,
  toggleUserFavoriteApi,
  clearClientAuthSession,
  saveClientAuthSession,
  hasStoredSessionCandidate,
  getStoredCachedUser,
  getAuthHeader,
} from "./lib/api";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { PdfViewerModal } from "./components/PdfViewerModal";
import { CookieConsent } from "./components/CookieConsent";
import { DownloadStatusToast, DownloadToastState } from "./components/DownloadStatusToast";
import { GlobalProgressBar } from "./components/GlobalProgressBar";
import { PullToRefreshWrapper } from "./components/PullToRefreshWrapper";
import { HomeView } from "./views/HomeView";
import { SubjectsView } from "./views/SubjectsView";
import { ExamsView } from "./views/ExamsView";
import { ContributeView } from "./views/ContributeView";
import { AdminDashboardView } from "./views/AdminDashboardView";
import { AdminDocumentsView } from "./views/AdminDocumentsView";
import { SuperAdminAuditView } from "./views/SuperAdminAuditView";
import { UserActivityLogView } from "./views/UserActivityLogView";
import { LoginView } from "./views/LoginView";
import { RegisterView } from "./views/RegisterView";
import { SettingsView } from "./views/SettingsView";
import { FavoritesView } from "./views/FavoritesView";
import { PlanningView } from "./views/PlanningView";

function updateMatieresCounts(mats: MatiereModel[], docs: DocumentModel[]): MatiereModel[] {
  return mats.map((m) => {
    const cnt = docs.filter(
      (d) => d.matiereId === m.id || d.matiere?.toLowerCase().trim() === m.nom?.toLowerCase().trim()
    ).length;
    return { ...m, countDocs: cnt };
  });
}

export interface FrSpaceAppProps {
  onExitToEntry?: (mode?: "login" | "register", redirectReason?: string | null) => void;
}

export default function App({ onExitToEntry }: FrSpaceAppProps = {}) {
  const { t } = useTranslation(undefined, { i18n: i18nFr });
  const [user, setUser] = useState<User | null>(() => getStoredCachedUser());
  const [activeTab, setActiveTab] = useState<string>(() => {
    try {
      const savedTab =
        sessionStorage.getItem("revisio_fr_active_tab") ||
        sessionStorage.getItem("revisio_active_tab");
      const cachedUser = getStoredCachedUser();
      if (savedTab && savedTab !== "login" && savedTab !== "register") {
        if (
          (savedTab === "admin-dashboard" || savedTab === "admin-documents") &&
          cachedUser?.role !== "Administrateur" &&
          cachedUser?.role !== "SuperAdministrateur"
        ) {
          return "home";
        }
        if (savedTab === "super-admin-audit" && cachedUser?.role !== "SuperAdministrateur") {
          return "home";
        }
        return savedTab;
      }
    } catch {}
    return "home";
  });
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark" | "system">(() => {
    const saved =
      localStorage.getItem("revisio_fr_app_theme") ||
      localStorage.getItem("isj_app_theme");
    if (saved === "dark" || saved === "light" || saved === "system") return saved;
    return "light";
  });
  const [favorites, setFavorites] = useState<string[]>([]);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [downloadToast, setDownloadToast] = useState<DownloadToastState | null>(null);

  const [documents, setDocuments] = useState<DocumentModel[]>([]);
  const [hiddenDocuments, setHiddenDocuments] = useState<DocumentModel[]>([]);
  const [matieres, setMatieres] = useState<MatiereModel[]>([]);
  const [contributions, setContributions] = useState<ContributionModel[]>([]);
  const [adminStats, setAdminStats] = useState<DashboardStats | null>(null);

  const [previewDocument, setPreviewDocument] = useState<DocumentModel | null>(null);

  const [examsFilters, setExamsFilters] = useState<any>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshingData, setIsRefreshingData] = useState(false);
  const [isContributionSubmitting, setIsContributionSubmitting] = useState(false);
  const [dataLoadError, setDataLoadError] = useState(false);
  const [consentReminderKey, setConsentReminderKey] = useState(0);

  useEffect(() => {
    try {
      if (activeTab && activeTab !== "login" && activeTab !== "register") {
        sessionStorage.setItem("revisio_fr_active_tab", activeTab);
      }
    } catch {}
  }, [activeTab]);

  // Load initial datasets from API (real Supabase database)
  const loadData = async (showProgress = false) => {
    if (showProgress && !isLoading) {
      setIsRefreshingData(true);
    }
    try {
      const me = await getMeApi().catch(() => null);
      const effectiveUser = me || user || getStoredCachedUser();
      if (me) {
        setUser(me);
        saveClientAuthSession({ user: me });
      } else if (!hasStoredSessionCandidate()) {
        setUser(null);
      }

      const isAdminRole =
        effectiveUser?.role === "Administrateur" ||
        effectiveUser?.role === "SuperAdministrateur";
      const [docsData, subjectsData, contribsData, statsData, hiddenData] = await Promise.all([
        getDocumentsApi().catch(() => []),
        getSubjectsApi().catch(() => []),
        getContributionsApi().catch(() => []),
        isAdminRole ? getAdminStatsApi().catch(() => null) : Promise.resolve(null),
        effectiveUser?.role === "SuperAdministrateur"
          ? getHiddenDocumentsApi().catch(() => [])
          : Promise.resolve([]),
      ]);

      const fetchedDocs = Array.isArray(docsData) ? docsData : [];
      const fetchedSubjects = Array.isArray(subjectsData) ? subjectsData : [];

      setDocuments(fetchedDocs);
      setMatieres(updateMatieresCounts(fetchedSubjects, fetchedDocs));

      if (Array.isArray(hiddenData)) setHiddenDocuments(hiddenData);
      if (Array.isArray(contribsData)) setContributions(contribsData);
      if (statsData) setAdminStats(statsData);

      setDataLoadError(false);
    } catch (err) {
      console.error("Erreur de chargement des données:", err);
      setDataLoadError(false);
    } finally {
      setIsLoading(false);
      setIsRefreshingData(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Sync favorites strictly for the currently authenticated user
  useEffect(() => {
    // Purge any legacy shared favorites key to prevent cross-account pollution
    try {
      localStorage.removeItem("isj_favorites");
    } catch {}

    if (user?.id) {
      const userKey = `revisio_fr_user_favs_${user.id}`;
      // 1. Read immediate isolated cache for this specific user
      try {
        const cached =
          localStorage.getItem(userKey) ||
          localStorage.getItem(`revisio_user_favs_${user.id}`);
        if (cached) {
          setFavorites(JSON.parse(cached));
        } else {
          setFavorites([]);
        }
      } catch {
        setFavorites([]);
      }

      // 2. Fetch fresh user favorites from their own backend account
      getUserFavoritesApi()
        .then((serverFavs) => {
          if (Array.isArray(serverFavs)) {
            setFavorites(serverFavs);
            try {
              localStorage.setItem(userKey, JSON.stringify(serverFavs));
            } catch {}
          }
        })
        .catch(() => undefined);
    } else {
      // Unauthenticated: always empty
      setFavorites([]);
    }
  }, [user?.id]);

  // Vérification automatique et transparente de la validité de la session de l'appareil au retour sur l'onglet
  useEffect(() => {
    let lastCheckedAt = Date.now();
    const verifyDeviceSessionOnResume = async () => {
      if (document.visibilityState === "hidden") return;
      // Limiter les vérifications automatiques à une toutes les 2 minutes maximum
      if (Date.now() - lastCheckedAt < 2 * 60 * 1000) return;
      if (!user && !hasStoredSessionCandidate()) return;
      lastCheckedAt = Date.now();
      const verifiedUser = await getMeApi().catch(() => null);
      if (verifiedUser) {
        setUser(verifiedUser);
        saveClientAuthSession({ user: verifiedUser });
      } else if (!hasStoredSessionCandidate()) {
        // Uniquement si la session a été explicitement révoquée
        setUser(null);
        setFavorites([]);
      }
    };

    window.addEventListener("focus", verifyDeviceSessionOnResume);
    document.addEventListener("visibilitychange", verifyDeviceSessionOnResume);
    return () => {
      window.removeEventListener("focus", verifyDeviceSessionOnResume);
      document.removeEventListener("visibilitychange", verifyDeviceSessionOnResume);
    };
  }, [user]);

  useEffect(() => {
    if (!user || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (!hasStoredSessionCandidate()) return;
    try {
      const prefsRaw =
        localStorage.getItem("revisio_fr_user_preferences_v1") ||
        localStorage.getItem("revisio_user_preferences_v1");
      if (prefsRaw && JSON.parse(prefsRaw)?.notificationsEnabled === false) return;
    } catch {}
    const seenKey = `revisio_fr_seen_publications_${user.id}`;
    let cancelled = false;

    fetch("/api/fr/notifications", {
      credentials: "include",
      headers: { ...getAuthHeader() },
    })
      .then((response) => response.ok ? response.json() : [])
      .then((items: Array<{ id: string; titre: string; message: string; userId: string; date: string }>) => {
        if (cancelled) return;
        const seen = new Set<string>(JSON.parse(localStorage.getItem(seenKey) || "[]"));
        const fresh = items.filter((item) => item.userId === "ALL" && !seen.has(item.id) && Date.now() - new Date(item.date).getTime() < 30 * 24 * 60 * 60 * 1000);
        if (fresh.length) {
          const latest = fresh[0];
          new Notification(latest.titre, { body: fresh.length > 1 ? `${latest.message} (+${fresh.length - 1} autre(s))` : latest.message });
          const updated = new Set([...seen, ...fresh.map((item) => item.id)]);
          localStorage.setItem(seenKey, JSON.stringify([...updated].slice(-200)));
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [user?.id]);

  const handleNavigate = (tab: string, filterState?: any) => {
    if ((tab === "login" || tab === "register") && onExitToEntry) {
      onExitToEntry(tab, authNotice);
      return;
    }
    if (!user && tab !== "login" && tab !== "register") {
      const reason =
        "Connexion Obligatoire : Veuillez vous connecter ou créer un compte pour accéder aux ressources d'épreuves.";
      setAuthNotice(reason);
      if (onExitToEntry) {
        onExitToEntry("login", reason);
        return;
      }
      setActiveTab("login");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (filterState && typeof filterState === "object") {
      const normalizedFilters: any = {};
      if (typeof filterState.search === "string") normalizedFilters.search = filterState.search;
      if (typeof filterState.matiere === "string") normalizedFilters.matiere = filterState.matiere;
      else if (filterState.matiere && typeof filterState.matiere === "object" && typeof filterState.matiere.matiere === "string") {
        normalizedFilters.matiere = filterState.matiere.matiere;
      }
      if (typeof filterState.semestre === "string") normalizedFilters.semestre = filterState.semestre;
      if (typeof filterState.typeEpreuve === "string") normalizedFilters.typeEpreuve = filterState.typeEpreuve;
      if (typeof filterState.anneeAcademique === "string") normalizedFilters.anneeAcademique = filterState.anneeAcademique;
      setExamsFilters(normalizedFilters);
    } else {
      setExamsFilters({});
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogout = async () => {
    try {
      await logoutApi();
    } finally {
      clearClientAuthSession();
      setUser(null);
      setFavorites([]);
      if (onExitToEntry) {
        onExitToEntry("login", null);
      } else {
        setActiveTab("login");
      }
    }
  };

  const handleThemeChange = (newTheme: "light" | "dark" | "system") => {
    setTheme(newTheme);
    localStorage.setItem("revisio_fr_app_theme", newTheme);
  };

  const handleToggleFavorite = (doc: DocumentModel) => {
    if (!user) {
      const reason =
        "Connexion Requise : Veuillez vous connecter ou créer un compte pour marquer des épreuves comme favorites.";
      setAuthNotice(reason);
      if (onExitToEntry) {
        onExitToEntry("login", reason);
        return;
      }
      setActiveTab("login");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const currentUserId = user.id;
    const userKey = `revisio_fr_user_favs_${currentUserId}`;

    // 1. Optimistic update in state and user-specific local storage
    setFavorites((prev) => {
      const isFav = prev.includes(doc.id);
      const updated = isFav ? prev.filter((id) => id !== doc.id) : [...prev, doc.id];
      try {
        localStorage.setItem(userKey, JSON.stringify(updated));
      } catch (err) {
        console.error("Erreur de sauvegarde locale des favoris:", err);
      }
      return updated;
    });

    // 2. Synchronize with the student's personal backend account
    toggleUserFavoriteApi(doc.id)
      .then((res) => {
        if (res && Array.isArray(res.favorites)) {
          setFavorites(res.favorites);
          try {
            localStorage.setItem(userKey, JSON.stringify(res.favorites));
          } catch {}
        }
      })
      .catch((err) => {
        console.error("Erreur synchronisation favoris serveur:", err);
      });
  };

  const handleDownloadDocument = async (doc: DocumentModel) => {
    if (!user) {
      setAuthNotice(
        "Accès Téléchargement Restreint : Vous devez être connecté ou créer un compte pour télécharger les épreuves au format PDF."
      );
      setActiveTab("register");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (downloadingDocId) return; // Évite les doubles clics simultanés

    setDownloadingDocId(doc.id);
    setDownloadToast({
      id: doc.id,
      title: doc.titre,
      status: "preparing",
    });

    try {
      const result = await downloadDocumentFileApi(doc.id, {
        isContribution: Boolean(doc.isContributionPreview),
      });

      const filename = result.filename || doc.fichierNom || `${doc.titre}.pdf`;
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      // Met à jour le compteur avec la valeur exacte renvoyée par le serveur
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                telechargementsCount:
                  typeof result.telechargementsCount === "number"
                    ? result.telechargementsCount
                    : (d.telechargementsCount || 0) + 1,
              }
            : d
        )
      );
      setPreviewDocument((prev) =>
        prev && prev.id === doc.id
          ? {
              ...prev,
              telechargementsCount:
                typeof result.telechargementsCount === "number"
                  ? result.telechargementsCount
                  : (prev.telechargementsCount || 0) + 1,
            }
          : prev
      );

      setDownloadToast({
        id: doc.id,
        title: doc.titre,
        filename,
        status: "success",
      });
    } catch (err: any) {
      console.error("Erreur lors du téléchargement:", err);
      setDownloadToast({
        id: doc.id,
        title: doc.titre,
        status: "error",
        error: err?.message || "Une erreur est survenue lors du téléchargement du document.",
      });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const userContributions = contributions.filter(
    (c) => c.utilisateurEmail?.toLowerCase() === user?.email?.toLowerCase()
  );

  const isDarkMode = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
  }, [isDarkMode]);
  const isAuthPage = activeTab === "login" || activeTab === "register";

  return (
    <MotionConfig reducedMotion="user">
    <div
      className={`min-h-[100svh] w-full overflow-x-clip flex flex-col font-sans selection:bg-blue-600 selection:text-white transition-colors duration-300 ${
        isDarkMode ? "dark bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"
      }`}
    >
      {/* Barre de progression globale en haut de l'écran (chargement des données & soumission d'épreuves) */}
      <GlobalProgressBar
        active={isLoading || isRefreshingData || isContributionSubmitting}
        variant={
          isContributionSubmitting
            ? "submit"
            : isRefreshingData
            ? "refresh"
            : "load"
        }
        label={
          isContributionSubmitting
            ? "Transmission de votre épreuve en cours (analyse & archivage)..."
            : isRefreshingData
            ? "Actualisation des ressources et épreuves..."
            : "Chargement initial des ressources ISJ..."
        }
      />

      {/* Top Navbar - Hidden on Auth pages */}
      {!isAuthPage && (
        <Navbar
          user={user}
          activeTab={activeTab}
          setActiveTab={handleNavigate}
          onLogout={handleLogout}
          favoritesCount={favorites.length}
          pendingModerationCount={contributions.filter((c) => c.statut === "En attente").length}
          currentTheme={theme}
          onChangeTheme={handleThemeChange}
        />
      )}

      {/* Main Container with Mobile Pull-to-Refresh */}
      <PullToRefreshWrapper
        onRefresh={() => loadData(true)}
        disabled={isAuthPage || isLoading || Boolean(previewDocument)}
        isRefreshingExternal={isRefreshingData}
      >
        <main className={`flex-1 ${isAuthPage ? "w-full p-0 flex flex-col justify-center" : "max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8"}`}>
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-4">
            <div className="w-11 h-11 border-4 border-blue-900 dark:border-blue-500 border-t-transparent rounded-full animate-spin" />
            <div className="text-center space-y-1">
              <p className="text-sm text-slate-800 dark:text-slate-200 font-bold">
                {t("common.loading")}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t("common.loadingSub")}
              </p>
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <PageTransition key={activeTab}>
            {activeTab === "home" && (
              <HomeView
                documents={documents}
                matieres={matieres}
                dataUnavailable={dataLoadError}
                onNavigate={handleNavigate}
                onViewDoc={(doc) => setPreviewDocument(doc)}
                onDownloadDoc={handleDownloadDocument}
                favoriteIds={favorites}
                onToggleFavorite={handleToggleFavorite}
                downloadingDocId={downloadingDocId}
              />
            )}

            {activeTab === "subjects" && (
              <SubjectsView
                matieres={matieres}
                onSelectMatiere={(matiereNom, semestre) =>
                  handleNavigate("exams", { matiere: matiereNom, semestre })
                }
              />
            )}

            {activeTab === "exams" && (
              <ExamsView
                documents={documents}
                onViewDoc={(doc) => setPreviewDocument(doc)}
                onDownloadDoc={handleDownloadDocument}
                favoriteIds={favorites}
                onToggleFavorite={handleToggleFavorite}
                downloadingDocId={downloadingDocId}
                initialFilters={examsFilters}
              />
            )}

            {activeTab === "favorites" && (
              <FavoritesView
                documents={documents}
                favoriteIds={favorites}
                onToggleFavorite={handleToggleFavorite}
                onViewDoc={(doc) => setPreviewDocument(doc)}
                onDownloadDoc={handleDownloadDocument}
                downloadingDocId={downloadingDocId}
                onNavigateToExams={() => handleNavigate("exams")}
              />
            )}

            {activeTab === "planning" && (
              <PlanningView
                user={user}
                documents={documents}
                matieres={matieres}
                onNavigateToExams={(filters) =>
                  handleNavigate("exams", typeof filters === "string" ? { matiere: filters } : filters)
                }
                onNavigateToLogin={() => setActiveTab("login")}
              />
            )}

            {activeTab === "contribute" && (
              <ContributeView
                user={user}
                onNavigateToLogin={() => setActiveTab("login")}
                userContributions={userContributions}
                onContributionSuccess={() => loadData(true)}
                onSubmittingChange={setIsContributionSubmitting}
              />
            )}

            {(activeTab === "admin-dashboard") && (user?.role === "Administrateur" || user?.role === "SuperAdministrateur") && (
              <AdminDashboardView
                stats={adminStats}
                statsUnavailable={!adminStats}
                documents={documents}
                hiddenDocuments={hiddenDocuments}
                matieres={matieres}
                contributions={contributions}
                onNavigateToModeration={() => setActiveTab("admin-documents")}
                onNavigateToAudit={
                  user?.role === "SuperAdministrateur"
                    ? () => setActiveTab("super-admin-audit")
                    : undefined
                }
                onPreviewDoc={(doc) => setPreviewDocument(doc)}
                onRefreshData={() => loadData(true)}
              />
            )}

            {(activeTab === "admin-documents") && (user?.role === "Administrateur" || user?.role === "SuperAdministrateur") && (
              <AdminDocumentsView
                contributions={contributions}
                documents={documents}
                hiddenDocuments={hiddenDocuments}
                isSuperAdmin={user?.role === "SuperAdministrateur"}
                onRefreshData={() => loadData(true)}
                onPreviewPdf={(doc) => setPreviewDocument(doc)}
                onNavigateToDashboard={() => setActiveTab("admin-dashboard")}
                onNavigateToAudit={
                  user?.role === "SuperAdministrateur"
                    ? () => setActiveTab("super-admin-audit")
                    : undefined
                }
              />
            )}

            {activeTab === "super-admin-audit" && user?.role === "SuperAdministrateur" && (
              <SuperAdminAuditView
                currentUser={user}
                onRefreshData={() => loadData(true)}
                documents={documents}
                contributions={contributions}
                onPreviewDoc={(doc) => setPreviewDocument(doc)}
                onNavigateToModeration={() => setActiveTab("admin-documents")}
                onNavigateToDashboard={() => setActiveTab("admin-dashboard")}
              />
            )}

            {activeTab === "activity-log" && (
              <UserActivityLogView
                currentUser={user}
              />
            )}

            {activeTab === "settings" && (
              <SettingsView
                user={user}
                currentTheme={theme}
                onChangeTheme={handleThemeChange}
                onUpdateUser={(updated) => {
                  setUser(updated);
                  saveClientAuthSession({ user: updated });
                }}
                onNavigateToRegister={() => setActiveTab("register")}
                onNavigateToLogin={() => setActiveTab("login")}
                onNavigateToFavorites={() => handleNavigate("favorites")}
                onNavigateToActivityLog={() => handleNavigate("activity-log")}
                onNavigateToPlanning={() => handleNavigate("planning")}
                onNavigateToContributions={() => handleNavigate("contribute")}
                onLogout={handleLogout}
                favoritesCount={favorites.length}
                contributionsCount={userContributions.length}
              />
            )}

            {activeTab === "login" && (
              <LoginView
                onLoginSuccess={(loggedUser, token) => {
                  setUser(loggedUser);
                  saveClientAuthSession({ token, user: loggedUser });
                  if (typeof Notification !== "undefined" && Notification.permission === "default") {
                    Notification.requestPermission().catch(() => undefined);
                  }
                  loadData();
                  setActiveTab("home");
                  setAuthNotice(null);
                  setConsentReminderKey((k) => k + 1);
                }}
                onNavigateToRegister={() => {
                  setAuthNotice(null);
                  setActiveTab("register");
                }}
                redirectReason={authNotice}
              />
            )}

            {activeTab === "register" && (
              <RegisterView
                onRegisterSuccess={(registeredUser, token) => {
                  setUser(registeredUser);
                  saveClientAuthSession({ token, user: registeredUser });
                  if (typeof Notification !== "undefined" && Notification.permission === "default") {
                    Notification.requestPermission().catch(() => undefined);
                  }
                  loadData();
                  setActiveTab("home");
                  setAuthNotice(null);
                  setConsentReminderKey((k) => k + 1);
                }}
                onNavigateToLogin={() => setActiveTab("login")}
                redirectReason={authNotice}
              />
            )}
            </PageTransition>
          </AnimatePresence>
        )}
        </main>
      </PullToRefreshWrapper>

      {/* Footer - masqué sur les pages d'authentification pour une mise en page épurée sur mobile */}
      {!isAuthPage && <Footer onNavigate={handleNavigate} />}

      {/* PDF View Modal */}
      <PdfViewerModal
        document={previewDocument}
        onClose={() => setPreviewDocument(null)}
        onDownload={handleDownloadDocument}
        isDownloading={previewDocument?.id === downloadingDocId}
      />

      {/* Bannière de consentement aux cookies (1ère visite) */}
      <CookieConsent reminderKey={consentReminderKey} />

      {/* Toast flottant de progression de téléchargement */}
      <DownloadStatusToast toast={downloadToast} onDismiss={() => setDownloadToast(null)} />
    </div>
    </MotionConfig>
  );
}

