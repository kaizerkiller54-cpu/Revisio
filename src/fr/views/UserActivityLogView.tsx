import React, { useState, useEffect } from "react";
import { UserActivity, User } from "../types";
import { getUserActivitiesApi, downloadGlobalActivitiesPdfApi } from "../lib/api";
import {
  History,
  Search,
  Download,
  Upload,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  LogIn,
  LogOut,
  RefreshCw,
  FileText,
  Filter,
  User as UserIcon,
  FileSpreadsheet,
  FileDown,
  Loader2,
  Clock,
  Layers,
  ShieldAlert,
} from "lucide-react";

interface UserActivityLogViewProps {
  currentUser: User | null;
}

export const UserActivityLogView: React.FC<UserActivityLogViewProps> = ({
  currentUser,
}) => {
  const [activities, setActivities] = useState<UserActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionCategory, setActionCategory] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ download: 0, submit: 0, moderation: 0 });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isSuperAdmin = currentUser?.role === "SuperAdministrateur";

  const CATEGORY_ACTION_TYPES: Record<string, string[] | undefined> = {
    download: ["DOWNLOAD_DOCUMENT"],
    submit: ["SUBMIT_CONTRIBUTION"],
    moderation: ["APPROVE_CONTRIBUTION", "REJECT_CONTRIBUTION", "CREATE_DOCUMENT", "DELETE_DOCUMENT"],
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const params = new URLSearchParams();
      const types = CATEGORY_ACTION_TYPES[actionCategory];
      if (types) params.set("actionTypes", types.join(","));
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      params.set("page", page.toString());
      params.set("pageSize", "50");

      const res = await getUserActivitiesApi(params.toString());
      setActivities(res.data);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setCounts(res.counts ?? { download: 0, submit: 0, moderation: 0 });
    } catch (err: any) {
      console.error("Erreur lors du chargement des activités:", err);
      setErrorMessage(
        err?.message ||
          "Votre session a expiré ou n'a pas pu être vérifiée. Veuillez actualiser ou vous reconnecter."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [page, actionCategory, searchQuery, currentUser?.id]);

  useEffect(() => {
    const onPullRefresh = () => {
      loadData();
    };
    window.addEventListener("revisio:pull-to-refresh", onPullRefresh);
    return () => window.removeEventListener("revisio:pull-to-refresh", onPullRefresh);
  }, [page, actionCategory, searchQuery, currentUser?.id]);

  // Filter logic (client-side only for display purposes since API filters)
  // No need for user filter since API handles it

  const moderationCount = counts.moderation;

  const handleExportCSV = () => {
    const headers = ["ID", "Type d'Action", "Description", "Titre Cible", "Horodatage"];
    const rows = activities.map((a) => [
      a.id,
      `"${a.actionType}"`,
      `"${a.description.replace(/"/g, '""')}"`,
      `"${(a.targetTitle || "").replace(/"/g, '""')}"`,
      `"${a.timestamp}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `mon_journal_activites_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportGlobalPDF = async () => {
    if (!isSuperAdmin || isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfFeedback(null);
    try {
      const params = new URLSearchParams();
      const types = CATEGORY_ACTION_TYPES[actionCategory];
      if (types) params.set("actionTypes", types.join(","));
      if (actionCategory && actionCategory !== "all") params.set("category", actionCategory);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const { blob, filename } = await downloadGlobalActivitiesPdfApi(params.toString());
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      setPdfFeedback({
        type: "success",
        text: `Rapport PDF téléchargé (${filename})`,
      });
      setTimeout(() => setPdfFeedback(null), 4500);
    } catch (err: any) {
      setPdfFeedback({
        type: "error",
        text: err?.message || "Impossible de générer le rapport PDF du journal global.",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const renderActionBadge = (actionType: string) => {
    switch (actionType) {
      case "DOWNLOAD_DOCUMENT":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center space-x-1">
            <Download className="w-3 h-3 text-emerald-600" />
            <span>Téléchargement</span>
          </span>
        );
      case "SUBMIT_CONTRIBUTION":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-900 border border-blue-200 inline-flex items-center space-x-1">
            <Upload className="w-3 h-3 text-blue-600" />
            <span>Soumission Épreuve</span>
          </span>
        );
      case "APPROVE_CONTRIBUTION":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-teal-100 text-teal-900 border border-teal-200 inline-flex items-center space-x-1">
            <CheckCircle2 className="w-3 h-3 text-teal-700" />
            <span>Approbation Admin</span>
          </span>
        );
      case "REJECT_CONTRIBUTION":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-900 border border-rose-200 inline-flex items-center space-x-1">
            <XCircle className="w-3 h-3 text-rose-600" />
            <span>Refus Admin</span>
          </span>
        );
      case "CHANGE_USER_ROLE":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800 border border-sky-200 inline-flex items-center space-x-1">
            <ShieldCheck className="w-3 h-3 text-sky-600" />
            <span>Élévation de Rôle</span>
          </span>
        );
      case "LOGIN":
      case "REGISTER":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-900 border border-sky-200 inline-flex items-center space-x-1">
            <LogIn className="w-3 h-3 text-sky-600" />
            <span>Connexion</span>
          </span>
        );
      case "LOGOUT":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-orange-100 text-orange-800 border border-orange-200 inline-flex items-center space-x-1">
            <LogOut className="w-3 h-3 text-orange-600" />
            <span>Déconnexion</span>
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-800 border border-slate-200 inline-flex items-center space-x-1">
            <FileText className="w-3 h-3 text-slate-600" />
            <span>{actionType}</span>
          </span>
        );
    }
  };

  const formatTimestamp = (ts: string) => {
    try {
      const d = new Date(ts);
      return d.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return ts;
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Title & Intro */}
      <div
        className={`${isSuperAdmin ? "bg-slate-900" : "bg-blue-900"} rounded-3xl p-5 sm:p-8 shadow-xl border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-5 sm:gap-6 relative overflow-hidden`}
      >
        <div className="space-y-2 max-w-2xl relative z-10">
          <div className="inline-flex items-center space-x-2 bg-blue-500/20 text-blue-300 border border-blue-500/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
            <History className="w-3.5 h-3.5" />
            <span>Journal d'Activité Personnel</span>
          </div>
          <h1 className="text-lg sm:text-2xl md:text-3xl font-black tracking-tight text-white">
            {isSuperAdmin ? "Historique Global des Actions (SuperAdmin)" : "Mon Historique d'Actions"}
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            {isSuperAdmin
              ? "Vue omnipotente : toutes les interactions de la plateforme (étudiants, enseignants, administrateurs)."
              : "Ce journal recense uniquement VOS actions personnelles : téléchargements, dépôts d'épreuves, connexions, etc."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0 relative z-10">
          <button
            onClick={loadData}
            disabled={loading}
            className="min-h-[40px] px-3.5 sm:px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-2xl text-xs font-bold transition-all flex items-center space-x-2 shadow-sm cursor-pointer active:scale-95"
          >
            <RefreshCw className={`w-4 h-4 text-blue-400 ${loading ? "animate-spin" : ""}`} />
            <span>Actualiser</span>
          </button>

          {isSuperAdmin && (
            <button
              onClick={handleExportGlobalPDF}
              disabled={isExportingPdf || loading}
              title="Télécharger le rapport PDF complet de toutes les actions enregistrées (SuperAdmin uniquement)"
              className="min-h-[40px] px-3.5 sm:px-4 py-2 bg-white hover:bg-blue-50 text-slate-900 border border-white/80 rounded-2xl text-xs font-extrabold transition-all shadow-lg flex items-center space-x-2 cursor-pointer active:scale-95 disabled:opacity-60"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  <span>Génération PDF...</span>
                </>
              ) : (
                <>
                  <FileDown className="w-4 h-4 text-blue-600" />
                  <span>Télécharger PDF</span>
                </>
              )}
            </button>
          )}

          <button
            onClick={handleExportCSV}
            className="min-h-[40px] px-3.5 sm:px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl text-xs font-extrabold transition-all shadow-lg flex items-center space-x-2 cursor-pointer active:scale-95"
          >
            <FileSpreadsheet className="w-4 h-4 text-blue-100" />
            <span>Exporter CSV</span>
          </button>
        </div>

        <div className="absolute -bottom-10 -right-10 w-60 h-60 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
      </div>

      {pdfFeedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 animate-fadeIn ${
            pdfFeedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {pdfFeedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{pdfFeedback.text}</span>
          </div>
          <button
            onClick={() => setPdfFeedback(null)}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-bold px-1.5"
          >
            ✕
          </button>
        </div>
      )}

      {/* Summary Stats Grid - Only show relevant counts for current user */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div
          onClick={() => setActionCategory("all")}
          className={`p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
            actionCategory === "all"
              ? "bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500 shadow-lg scale-[1.01]"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600"
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold opacity-85">Total</span>
            <Layers className="w-4 h-4 opacity-75" />
          </div>
          <p className="text-lg sm:text-2xl md:text-3xl font-black">{total}</p>
          <p className="text-[10px] opacity-75 mt-1">Actions enregistrées</p>
        </div>

        <div
          onClick={() => setActionCategory("download")}
          className={`p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
            actionCategory === "download"
              ? "bg-emerald-600 text-white border-emerald-600 shadow-lg scale-[1.01]"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-300 dark:hover:border-emerald-700"
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className={`text-xs font-extrabold ${actionCategory === "download" ? "text-white" : "text-emerald-800 dark:text-emerald-400"}`}>
              Téléchargements
            </span>
            <Download className={`w-4 h-4 ${actionCategory === "download" ? "text-white" : "text-emerald-600 dark:text-emerald-400"}`} />
          </div>
          <p className={`text-lg sm:text-2xl md:text-3xl font-black ${actionCategory === "download" ? "text-white" : "text-emerald-950 dark:text-white"}`}>
            {counts.download}
          </p>
          <p className={`text-[10px] mt-1 ${actionCategory === "download" ? "text-white/85" : "text-slate-500 dark:text-slate-400"}`}>
            Vos consultations PDF
          </p>
        </div>

        <div
          onClick={() => setActionCategory("submit")}
          className={`p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
            actionCategory === "submit"
              ? "bg-blue-600 text-white border-blue-600 shadow-lg scale-[1.01]"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-blue-300 dark:hover:border-blue-700"
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className={`text-xs font-extrabold ${actionCategory === "submit" ? "text-white" : "text-blue-800 dark:text-blue-400"}`}>
              Soumissions
            </span>
            <Upload className={`w-4 h-4 ${actionCategory === "submit" ? "text-white" : "text-blue-600 dark:text-blue-400"}`} />
          </div>
          <p className={`text-lg sm:text-2xl md:text-3xl font-black ${actionCategory === "submit" ? "text-white" : "text-blue-950 dark:text-white"}`}>
            {counts.submit}
          </p>
          <p className={`text-[10px] mt-1 ${actionCategory === "submit" ? "text-white/85" : "text-slate-500 dark:text-slate-400"}`}>
            Vos dépôts d'épreuves
          </p>
        </div>

        {isSuperAdmin && (
          <div
            onClick={() => setActionCategory("moderation")}
            className={`p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
              actionCategory === "moderation"
                ? "bg-amber-600 text-white border-amber-600 shadow-lg scale-[1.01]"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-amber-300 dark:hover:border-amber-700"
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className={`text-xs font-extrabold ${actionCategory === "moderation" ? "text-white" : "text-amber-800 dark:text-amber-400"}`}>
                Modérations
              </span>
              <CheckCircle2 className={`w-4 h-4 ${actionCategory === "moderation" ? "text-white" : "text-amber-600 dark:text-amber-400"}`} />
            </div>
            <p className={`text-lg sm:text-2xl md:text-3xl font-black ${actionCategory === "moderation" ? "text-white" : "text-amber-950 dark:text-white"}`}>
              {moderationCount}
            </p>
            <p className={`text-[10px] mt-1 ${actionCategory === "moderation" ? "text-white/85" : "text-slate-500 dark:text-slate-400"}`}>
              Validations admin
            </p>
          </div>
        )}
      </div>

      {/* Main Container */}
      <div className="w-full min-w-0 max-w-full overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-3.5 sm:p-6 shadow-sm space-y-6">
        {/* Filters and Controls */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3.5 sm:gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          {/* Search Field */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Rechercher action, épreuve..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="w-full pl-10 pr-8 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            />
            {searchQuery && (
              <button
                onClick={() => { setSearchQuery(""); setPage(1); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            )}
          </div>

          {/* Category Tabs & User Filter (SuperAdmin only) */}
          <div className="flex flex-col md:flex-row md:flex-wrap items-stretch md:items-center gap-2 w-full md:w-auto min-w-0 max-w-full">
            {isSuperAdmin && (
              <div className="flex items-center space-x-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-2xl text-xs">
                <UserIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span className="text-slate-600 dark:text-slate-300 font-medium">Vue : Globale (SuperAdmin)</span>
              </div>
            )}

            {/* Category Buttons */}
            <div className="flex w-full md:w-auto max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain no-scrollbar bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl text-[11px] sm:text-xs">
              <button
                onClick={() => { setActionCategory("all"); setPage(1); }}
                className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all ${
                  actionCategory === "all"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Toutes ({total})
              </button>
              <button
                onClick={() => { setActionCategory("download"); setPage(1); }}
                className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all ${
                  actionCategory === "download"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span className="sm:hidden">PDF</span><span className="hidden sm:inline">Téléchargements</span>
              </button>
              <button
                onClick={() => { setActionCategory("submit"); setPage(1); }}
                className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all ${
                  actionCategory === "submit"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span className="sm:hidden">Dépôts</span><span className="hidden sm:inline">Soumissions</span>
              </button>
              {isSuperAdmin && (
                <button
                  onClick={() => { setActionCategory("moderation"); setPage(1); }}
                  className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all ${
                    actionCategory === "moderation"
                      ? "bg-amber-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <span className="sm:hidden">Modér.</span><span className="hidden sm:inline">Modération</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Timeline Log Feed */}
        {loading ? (
          <div className="py-12 text-center space-y-3">
            <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
            <p className="text-xs font-bold text-slate-600 dark:text-slate-400">Chargement de votre journal d'activité...</p>
          </div>
        ) : errorMessage ? (
          <div className="py-14 px-4 text-center space-y-3 bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-2xl">
            <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="text-sm font-extrabold text-rose-900 dark:text-rose-200">Impossible de charger le journal</h3>
            <p className="text-xs text-rose-700 dark:text-rose-300 max-w-md mx-auto">{errorMessage}</p>
            <div className="pt-1">
              <button
                onClick={loadData}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm inline-flex items-center space-x-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
            </div>
          </div>
        ) : activities.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <History className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">Aucune activité</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {searchQuery || actionCategory !== "all"
                ? "Aucun événement ne correspond à vos filtres."
                : "Vous n'avez encore effectué aucune action sur la plateforme."}
            </p>
          </div>
        ) : (
          <div className="relative pl-6 sm:pl-8 space-y-4 sm:space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-700">
            {activities.map((act) => {
              const isSelf = currentUser?.id === act.userId;

              return (
                <div key={act.id} className="relative group">
                  {/* Timeline Node Dot */}
                  <div className="absolute -left-6 sm:-left-8 top-1.5 w-6 h-6 rounded-full bg-white dark:bg-slate-900 border-2 border-blue-600 flex items-center justify-center text-blue-600 shadow-sm group-hover:scale-110 transition-transform">
                    <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                  </div>

                  {/* Activity Card */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 hover:bg-blue-50/40 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-600/50 rounded-2xl p-3.5 sm:p-4 transition-all space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center text-xs shrink-0">
                          {act.userNom ? act.userNom.charAt(0) : "U"}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                            <span className="truncate max-w-[200px]">{act.userNom}</span>
                            {isSelf && !isSuperAdmin && (
                              <span className="text-[9px] bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 px-1.5 py-0.2 rounded font-black">
                                Vous
                              </span>
                            )}
                            {isSuperAdmin && (
                              <span className="text-[10px] text-slate-400 font-normal inline-block max-w-[220px] truncate align-bottom">
                                ({act.userEmail})
                              </span>
                            )}
                          </p>
                          <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400">
                            {act.userRole}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 justify-start sm:justify-end">
                        {renderActionBadge(act.actionType)}
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                          {formatTimestamp(act.timestamp)}
                        </span>
                      </div>
                    </div>

                    {/* Description Text */}
                    <p className="text-xs text-slate-800 dark:text-slate-200 font-medium leading-relaxed pl-1">
                      {act.description}
                    </p>

                    {/* Target detail callout if present */}
                    {act.targetTitle && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl text-xs flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span className="font-bold text-slate-800 dark:text-slate-100 min-w-0 truncate">{act.targetTitle}</span>
                        </div>
                        {act.targetId && (
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            ID: {act.targetId}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center space-x-2 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="min-h-[40px] px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Précédent
            </button>
            <span className="px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              Page {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="min-h-[40px] px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Suivant
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
