import React, { useState, useEffect } from "react";
import { User, AuditLog, UserRole, AuditActionType, DocumentModel, ContributionModel } from "../types";
import { getAuditLogsApi, getUsersApi, updateUserRoleApi, createAdminUserApi, deleteUserApi } from "../lib/api";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { UserDetailModal } from "../components/UserDetailModal";
import { AdminSubNav } from "../components/AdminSubNav";
import {
  ShieldAlert,
  ShieldCheck,
  History,
  Users,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Trash2,
  Edit3,
  UserPlus,
  ArrowRightLeft,
  Calendar,
  Download,
  Shield,
  Clock,
  User as UserIcon,
  AlertCircle,
  Eye,
} from "lucide-react";

interface SuperAdminAuditViewProps {
  currentUser: User | null;
  onRefreshData?: () => void;
  documents?: DocumentModel[];
  contributions?: ContributionModel[];
  onPreviewDoc?: (doc: DocumentModel) => void;
  onNavigateToModeration?: () => void;
  onNavigateToDashboard?: () => void;
}

export const SuperAdminAuditView: React.FC<SuperAdminAuditViewProps> = ({
  currentUser,
  onRefreshData,
  documents = [],
  contributions = [],
  onPreviewDoc,
  onNavigateToModeration,
  onNavigateToDashboard,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<"logs" | "users">("logs");
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters state
  const [selectedAdminFilter, setSelectedAdminFilter] = useState<string>("all");
  const [selectedActionFilter, setSelectedActionFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Role modification modal state
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [targetRole, setTargetRole] = useState<UserRole>("Administrateur");
  const [isUpdatingRole, setIsUpdatingRole] = useState<boolean>(false);

  // Add Admin modal state
  const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState<boolean>(false);
  const [newNom, setNewNom] = useState<string>("");
  const [newPrenom, setNewPrenom] = useState<string>("");
  const [newEmail, setNewEmail] = useState<string>("");
  const [newTelephone, setNewTelephone] = useState<string>("");
  const [newRole, setNewRole] = useState<UserRole>("Administrateur");
  const [isCreatingAdmin, setIsCreatingAdmin] = useState<boolean>(false);

  // Delete User modal state
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState<boolean>(false);

  // User management tab specific filters & privilege elevation modal state
  const [userRoleFilter, setUserRoleFilter] = useState<string>("all");
  const [userSearchQuery, setUserSearchQuery] = useState<string>("");
  const [elevatingUser, setElevatingUser] = useState<User | null>(null);
  const [isElevating, setIsElevating] = useState<boolean>(false);
  const [selectedUserForDetails, setSelectedUserForDetails] = useState<User | null>(null);

  const fetchAuditData = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [logs, usersList] = await Promise.all([
        getAuditLogsApi({
          adminId: selectedAdminFilter !== "all" ? selectedAdminFilter : undefined,
          action: selectedActionFilter !== "all" ? selectedActionFilter : undefined,
          search: searchQuery.trim() || undefined,
        }),
        getUsersApi(),
      ]);
      setAuditLogs(logs);
      setUsers(usersList);
    } catch (err: any) {
      setErrorMsg(err.message || "Erreur lors du chargement des données d'audit.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditData();
  }, [selectedAdminFilter, selectedActionFilter]);

  useEffect(() => {
    const onPullRefresh = () => {
      fetchAuditData();
    };
    window.addEventListener("revisio:pull-to-refresh", onPullRefresh);
    return () => window.removeEventListener("revisio:pull-to-refresh", onPullRefresh);
  }, [selectedAdminFilter, selectedActionFilter, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAuditData();
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNom.trim() || !newPrenom.trim() || !newEmail.trim()) {
      setErrorMsg("Veuillez remplir le nom, le prénom et l'adresse e-mail.");
      return;
    }

    setIsCreatingAdmin(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await createAdminUserApi({
        nom: newNom,
        prenom: newPrenom,
        email: newEmail,
        role: newRole,
        telephone: newTelephone.trim() || null,
      });
      setSuccessMsg(`L'administrateur/compte ${res.user.prenom} ${res.user.nom} (${res.user.email}) a été créé avec succès.`);
      setIsAddAdminModalOpen(false);
      setNewNom("");
      setNewPrenom("");
      setNewEmail("");
      setNewTelephone("");
      setNewRole("Administrateur");
      fetchAuditData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      setErrorMsg(err.message || "Impossible de créer l'administrateur.");
    } finally {
      setIsCreatingAdmin(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingUser) return;
    setIsDeletingUser(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await deleteUserApi(deletingUser.id);
      setSuccessMsg(`Le compte ${deletingUser.prenom} ${deletingUser.nom} (${deletingUser.email}) a été supprimé avec succès.`);
      setDeletingUser(null);
      fetchAuditData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      setErrorMsg(err.message || "Impossible de supprimer le compte.");
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleConfirmElevateToAdmin = async () => {
    if (!elevatingUser) return;
    setIsElevating(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      await updateUserRoleApi(elevatingUser.id, "Administrateur");
      setSuccessMsg(`🎉 Élévation de privilèges réussie ! ${elevatingUser.prenom} ${elevatingUser.nom} est désormais Administrateur ISJ.`);
      setElevatingUser(null);
      fetchAuditData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      setErrorMsg(err.message || "Échec lors de l'élévation des privilèges.");
    } finally {
      setIsElevating(false);
    }
  };

  const handleConfirmRoleChange = async () => {
    if (!editingUser) return;
    setIsUpdatingRole(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await updateUserRoleApi(editingUser.id, targetRole);
      setSuccessMsg(`Le rôle de ${editingUser.prenom} ${editingUser.nom} a été mis à jour avec succès vers '${targetRole}'.`);
      setEditingUser(null);
      fetchAuditData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      setErrorMsg(err.message || "Échec de la mise à jour du rôle.");
    } finally {
      setIsUpdatingRole(false);
    }
  };

  const handleExportLogs = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(auditLogs, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `audit_logs_isj_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const getActionBadge = (action: AuditActionType) => {
    switch (action) {
      case "APPROVE_CONTRIBUTION":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Approbation</span>
          </span>
        );
      case "REJECT_CONTRIBUTION":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <XCircle className="w-3.5 h-3.5 text-amber-600" />
            <span>Refus</span>
          </span>
        );
      case "DELETE_DOCUMENT":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
            <span>Suppression</span>
          </span>
        );
      case "UPDATE_DOCUMENT":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
            <Edit3 className="w-3.5 h-3.5 text-sky-600" />
            <span>Modification</span>
          </span>
        );
      case "CHANGE_USER_ROLE":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
            <ArrowRightLeft className="w-3.5 h-3.5 text-sky-500" />
            <span>Gestion Rôle</span>
          </span>
        );
      case "CREATE_USER":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <UserPlus className="w-3.5 h-3.5 text-emerald-600" />
            <span>Création Admin</span>
          </span>
        );
      case "DELETE_USER":
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
            <span>Suppression Admin</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            <span>{action}</span>
          </span>
        );
    }
  };

  const adminsList = users.filter((u) => u.role === "Administrateur" || u.role === "SuperAdministrateur");

  const pendingModerationCount = contributions.filter((c) => c.statut === "En attente").length;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Barre de navigation inter-modules Administration */}
      <AdminSubNav
        activeModule="super-admin-audit"
        isSuperAdmin={true}
        pendingCount={pendingModerationCount}
        publishedCount={documents.length}
        isRefreshing={isLoading}
        onNavigateModule={(mod) => {
          if (mod === "admin-dashboard" && onNavigateToDashboard) onNavigateToDashboard();
          if (mod === "admin-documents" && onNavigateToModeration) onNavigateToModeration();
        }}
        onRefresh={() => {
          fetchAuditData();
          if (onRefreshData) onRefreshData();
        }}
      />

      {/* Page Header */}
      <div className="bg-gradient-to-r from-sky-800 via-blue-950 to-slate-900 text-white rounded-3xl p-4 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-64 h-64 bg-sky-400/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center space-x-2 bg-sky-400/20 text-sky-200 border border-sky-400/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4 text-sky-300" />
              <span>Module Super Administrateur</span>
            </div>
            <h1 className="text-lg sm:text-2xl md:text-3xl font-black tracking-tight">
              Journal d'Audit & Traçabilité des Admins
            </h1>
            <p className="text-xs sm:text-sm text-sky-200 max-w-2xl leading-relaxed">
              Consultez en temps réel l'historique complet des actions effectuées par l'ensemble des administrateurs. Contrôlez les accès et gérez les privilèges.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
            <button
              onClick={handleExportLogs}
              className="w-full sm:w-auto justify-center min-h-[42px] px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-2xl text-xs font-bold text-white transition-all flex items-center space-x-2 backdrop-blur-sm shadow-sm active:scale-95 cursor-pointer"
            >
              <Download className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Exporter Journal (JSON)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Global Stats bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs flex items-center gap-2.5 sm:gap-4">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-100 dark:border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">
              Admins Actifs
            </p>
            <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">{adminsList.length}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs flex items-center gap-2.5 sm:gap-4">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/30 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <History className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">
              Actions Tracées
            </p>
            <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">{auditLogs.length}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs flex items-center gap-2.5 sm:gap-4">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-100 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">
              Approbations
            </p>
            <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {auditLogs.filter((l) => l.action === "APPROVE_CONTRIBUTION").length}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs flex items-center gap-2.5 sm:gap-4">
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-100 dark:border-amber-500/30 text-amber-800 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">
              Comptes Totaux
            </p>
            <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">{users.length}</p>
          </div>
        </div>
      </div>

      {/* Messages */}
      {errorMsg && (
        <div className="p-4 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 rounded-2xl text-xs font-semibold flex items-center space-x-3">
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 rounded-2xl text-xs font-semibold flex items-center space-x-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Soft Segmented Sub-Tabs Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70">
        <button
          type="button"
          onClick={() => setActiveSubTab("logs")}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all select-none touch-manipulation active:scale-96 cursor-pointer ${
            activeSubTab === "logs"
              ? "bg-white dark:bg-slate-900 text-blue-900 dark:text-sky-300 shadow-xs font-extrabold"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span className="truncate">Historique des Actions Admins</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
            {auditLogs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("users")}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all select-none touch-manipulation active:scale-96 cursor-pointer ${
            activeSubTab === "users"
              ? "bg-white dark:bg-slate-900 text-blue-900 dark:text-sky-300 shadow-xs font-extrabold"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="truncate">Gestion des Comptes & Rôles</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
            {users.length}
          </span>
        </button>
      </div>

      {/* SubTab 1: AUDIT LOGS */}
      {activeSubTab === "logs" && (
        <div className="space-y-6">
          {/* Filters controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-3 sm:space-y-4">
            <div className="flex flex-col md:flex-row gap-3 sm:gap-4 justify-between items-stretch md:items-center">
              {/* Search input */}
              <form onSubmit={handleSearchSubmit} className="w-full md:w-80 relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par admin, épreuve..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-4 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-800"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </form>

              {/* Filter Selects */}
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 w-full md:w-auto text-xs">
                {/* Admin Select */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5 w-full sm:w-auto">
                  <div className="flex items-center space-x-1.5">
                    <UserIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-500 shrink-0" />
                    <span className="font-bold text-slate-700 dark:text-slate-300">Admin :</span>
                  </div>
                  <select
                    value={selectedAdminFilter}
                    onChange={(e) => setSelectedAdminFilter(e.target.value)}
                    className="w-full sm:w-auto bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="all">Tous les Administrateurs</option>
                    {adminsList.map((adm) => (
                      <option key={adm.id} value={adm.id}>
                        {adm.prenom} {adm.nom} ({adm.role})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Action Type Select */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5 w-full sm:w-auto">
                  <div className="flex items-center space-x-1.5">
                    <Filter className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-500 shrink-0" />
                    <span className="font-bold text-slate-700 dark:text-slate-300">Action :</span>
                  </div>
                  <select
                    value={selectedActionFilter}
                    onChange={(e) => setSelectedActionFilter(e.target.value)}
                    className="w-full sm:w-auto bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="all">Toutes les actions</option>
                    <option value="APPROVE_CONTRIBUTION">Approbation & Publication</option>
                    <option value="REJECT_CONTRIBUTION">Refus de contribution</option>
                    <option value="DELETE_DOCUMENT">Suppression d'épreuve</option>
                    <option value="UPDATE_DOCUMENT">Modification de fiche</option>
                    <option value="CHANGE_USER_ROLE">Gestion de Rôle</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Audit Logs Table / Feed */}
          {isLoading ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              Chargement du journal d'audit...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
              <History className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-slate-700 dark:text-slate-200 font-bold text-sm">Aucune action enregistrée pour ces critères.</p>
              <p className="text-slate-400 text-xs">Essayez de réinitialiser vos filtres de recherche.</p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
              {/* Mobile Audit Card Feed */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((log) => {
                  const logDate = new Date(log.date);
                  const formattedDate = logDate.toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  });

                  return (
                    <div key={log.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-bold flex items-center justify-center shrink-0 text-xs border border-sky-200 dark:border-sky-500/30">
                            {log.adminNom.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{log.adminNom}</p>
                            <p className="text-[10px] text-slate-400 break-all">{log.adminEmail}</p>
                          </div>
                        </div>
                        <div className="shrink-0">{getActionBadge(log.action)}</div>
                      </div>

                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                        {log.details}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                        {log.targetName ? (
                          <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-bold text-[10px] max-w-full truncate">
                            {log.targetName}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono text-[10px]">—</span>
                        )}
                        <div className="flex items-center space-x-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{formattedDate}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Audit Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-300 uppercase tracking-wider font-bold border-b border-slate-200 dark:border-slate-800 text-[10px]">
                      <th className="py-3 px-4">Administrateur</th>
                      <th className="py-3 px-4">Type d'Action</th>
                      <th className="py-3 px-4">Détail de l'opération</th>
                      <th className="py-3 px-4">Élément Ciblé</th>
                      <th className="py-3 px-4 text-right">Date & Heure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((log) => {
                      const logDate = new Date(log.date);
                      const formattedDate = logDate.toLocaleDateString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      });

                      return (
                        <tr key={log.id} className="hover:bg-sky-50/30 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center space-x-2.5">
                              <div className="w-7 h-7 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-bold flex items-center justify-center shrink-0 text-[11px] border border-sky-200 dark:border-sky-500/30">
                                {log.adminNom.charAt(0)}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 dark:text-white leading-tight">{log.adminNom}</p>
                                <p className="text-[10px] text-slate-400">{log.adminEmail}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 shrink-0 whitespace-nowrap">
                            {getActionBadge(log.action)}
                          </td>

                          <td className="py-3.5 px-4 font-medium text-slate-800 dark:text-slate-200 leading-relaxed max-w-md">
                            {log.details}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {log.targetName ? (
                              <span className="px-2 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-bold text-[10px] inline-block max-w-[180px] truncate">
                                {log.targetName}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-mono text-[10px]">—</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            <div className="flex items-center justify-end space-x-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              <span>{formattedDate}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SubTab 2: USERS & ADMIN MANAGEMENT */}
      {activeSubTab === "users" && (() => {
        const studentsCount = users.filter((u) => u.role === "Etudiant").length;
        const adminsCount = users.filter((u) => u.role === "Administrateur").length;
        const superAdminsCount = users.filter((u) => u.role === "SuperAdministrateur").length;

        const filteredUsersList = users.filter((u) => {
          const matchesRole = userRoleFilter === "all" || u.role === userRoleFilter;
          const query = userSearchQuery.toLowerCase().trim();
          const matchesSearch =
            !query ||
            u.nom.toLowerCase().includes(query) ||
            u.prenom.toLowerCase().includes(query) ||
            u.email.toLowerCase().includes(query) ||
            u.id.toLowerCase().includes(query);
          return matchesRole && matchesSearch;
        });

        return (
          <div className="space-y-6">
            {/* Quick Stats bar for Users */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              <div
                onClick={() => setUserRoleFilter("all")}
                className={`p-3 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                  userRoleFilter === "all"
                    ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-md"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] sm:text-xs font-bold opacity-85">Tous les comptes</span>
                  <Users className="w-4 h-4 opacity-70 shrink-0" />
                </div>
                <p className="text-lg sm:text-2xl font-black tabular-nums">{users.length}</p>
                <p className="text-[10px] opacity-75 mt-1 leading-snug">Inscrits dans le système</p>
              </div>

              <div
                onClick={() => setUserRoleFilter("Etudiant")}
                className={`p-3 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                  userRoleFilter === "Etudiant"
                    ? "bg-blue-600 text-white border-blue-600 shadow-md"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-blue-300 dark:hover:border-blue-700"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-[11px] sm:text-xs font-extrabold ${userRoleFilter === "Etudiant" ? "text-white" : "text-blue-700 dark:text-blue-400"}`}>
                    Étudiants
                  </span>
                  <UserIcon className={`w-4 h-4 shrink-0 ${userRoleFilter === "Etudiant" ? "text-blue-100" : "text-blue-600 dark:text-blue-400"}`} />
                </div>
                <p className={`text-lg sm:text-2xl font-black tabular-nums ${userRoleFilter === "Etudiant" ? "text-white" : "text-blue-950 dark:text-white"}`}>{studentsCount}</p>
                <p className={`text-[10px] mt-1 leading-snug ${userRoleFilter === "Etudiant" ? "text-blue-100" : "text-slate-500 dark:text-slate-400"}`}>Éligibles pour élévation</p>
              </div>

              <div
                onClick={() => setUserRoleFilter("Administrateur")}
                className={`p-3 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                  userRoleFilter === "Administrateur"
                    ? "bg-amber-600 text-white border-amber-600 shadow-md"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-amber-300 dark:hover:border-amber-700"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-[11px] sm:text-xs font-extrabold ${userRoleFilter === "Administrateur" ? "text-white" : "text-amber-800 dark:text-amber-400"}`}>
                    Administrateurs
                  </span>
                  <Shield className={`w-4 h-4 shrink-0 ${userRoleFilter === "Administrateur" ? "text-amber-100" : "text-amber-600 dark:text-amber-400"}`} />
                </div>
                <p className={`text-lg sm:text-2xl font-black tabular-nums ${userRoleFilter === "Administrateur" ? "text-white" : "text-amber-950 dark:text-white"}`}>{adminsCount}</p>
                <p className={`text-[10px] mt-1 leading-snug ${userRoleFilter === "Administrateur" ? "text-amber-100" : "text-slate-500 dark:text-slate-400"}`}>Modération & gestion sujets</p>
              </div>

              <div
                onClick={() => setUserRoleFilter("SuperAdministrateur")}
                className={`p-3 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                  userRoleFilter === "SuperAdministrateur"
                    ? "bg-sky-800 text-white border-sky-800 shadow-md"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-sky-300 dark:hover:border-sky-700"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-[11px] sm:text-xs font-extrabold ${userRoleFilter === "SuperAdministrateur" ? "text-white" : "text-sky-800 dark:text-sky-400"}`}>
                    SuperAdmin
                  </span>
                  <ShieldAlert className={`w-4 h-4 shrink-0 ${userRoleFilter === "SuperAdministrateur" ? "text-sky-100" : "text-sky-600 dark:text-sky-400"}`} />
                </div>
                <p className={`text-lg sm:text-2xl font-black tabular-nums ${userRoleFilter === "SuperAdministrateur" ? "text-white" : "text-sky-900 dark:text-white"}`}>{superAdminsCount}</p>
                <p className={`text-[10px] mt-1 leading-snug ${userRoleFilter === "SuperAdministrateur" ? "text-sky-100" : "text-slate-500 dark:text-slate-400"}`}>Supervision & Audit</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center space-x-2">
                    <span>Gestion des Utilisateurs & Élévation de Privilèges</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Consultez la liste des étudiants et promouvez-les administrateurs en 1 clic.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNewNom("");
                    setNewPrenom("");
                    setNewEmail("");
                    setNewRole("Administrateur");
                    setIsAddAdminModalOpen(true);
                  }}
                  className="w-full sm:w-auto justify-center min-h-[42px] px-4 py-2.5 bg-sky-800 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center space-x-2 shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-sky-200" />
                  <span>Ajouter un Administrateur</span>
                </button>
              </div>

              {/* User search & filter controls */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-2">
                {/* Search Bar */}
                <div className="relative w-full md:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Rechercher étudiant, admin, e-mail..."
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                  {userSearchQuery && (
                    <button
                      onClick={() => setUserSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Role Tabs */}
                <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar w-full md:w-auto pb-1 md:pb-0">
                  <button
                    onClick={() => setUserRoleFilter("all")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      userRoleFilter === "all"
                        ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    Tous ({users.length})
                  </button>
                  <button
                    onClick={() => setUserRoleFilter("Etudiant")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer ${
                      userRoleFilter === "Etudiant"
                        ? "bg-blue-600 text-white"
                        : "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-200/60 dark:border-blue-500/30"
                    }`}
                  >
                    <span>Étudiants ({studentsCount})</span>
                  </button>
                  <button
                    onClick={() => setUserRoleFilter("Administrateur")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer ${
                      userRoleFilter === "Administrateur"
                        ? "bg-amber-600 text-white"
                        : "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200/60 dark:border-amber-500/30"
                    }`}
                  >
                    <span>Admins ({adminsCount})</span>
                  </button>
                  <button
                    onClick={() => setUserRoleFilter("SuperAdministrateur")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer ${
                      userRoleFilter === "SuperAdministrateur"
                        ? "bg-sky-800 text-white"
                        : "bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/25 border border-sky-200/60 dark:border-sky-500/30"
                    }`}
                  >
                    <span>SuperAdmins ({superAdminsCount})</span>
                  </button>
                </div>
              </div>

              {/* Users List / Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {/* Mobile User Cards */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredUsersList.length === 0 ? (
                    <div className="py-8 px-4 text-center text-slate-400 text-xs">
                      Aucun utilisateur ne correspond à votre recherche ou filtre.
                    </div>
                  ) : (
                    filteredUsersList.map((u) => {
                      const dateFormatted = new Date(u.dateCreation).toLocaleDateString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      });
                      const isSelf = currentUser?.id === u.id;
                      const isStudent = u.role === "Etudiant";

                      return (
                        <div
                          key={u.id}
                          onClick={() => setSelectedUserForDetails(u)}
                          className="p-3.5 space-y-3 hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center space-x-2.5 min-w-0">
                              <div className={`w-9 h-9 rounded-full font-bold flex items-center justify-center text-xs shrink-0 ${
                                isStudent
                                  ? "bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300"
                                  : u.role === "Administrateur"
                                  ? "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300"
                                  : "bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300"
                              }`}>
                                {u.prenom.charAt(0)}{u.nom.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center flex-wrap gap-1">
                                  <span className="truncate">{u.prenom} {u.nom}</span>
                                  {isSelf && (
                                    <span className="text-[9px] bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 px-1.5 py-0.5 rounded font-extrabold">
                                      Vous
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 break-all">{u.email}</p>
                              </div>
                            </div>

                            <div className="shrink-0">
                              {u.role === "SuperAdministrateur" ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 inline-flex items-center gap-1">
                                  <ShieldAlert className="w-3 h-3" />
                                  <span>SuperAdmin</span>
                                </span>
                              ) : u.role === "Administrateur" ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 inline-flex items-center gap-1">
                                  <Shield className="w-3 h-3" />
                                  <span>Admin</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 inline-flex items-center gap-1">
                                  <UserIcon className="w-3 h-3" />
                                  <span>Étudiant</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                            <span>Créé le {dateFormatted}</span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setSelectedUserForDetails(u)}
                              className="min-h-[40px] px-2.5 py-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/15 dark:hover:bg-blue-500/25 border border-blue-200 dark:border-blue-500/30 text-blue-800 dark:text-blue-300 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Détails</span>
                            </button>

                            {isStudent ? (
                              <button
                                type="button"
                                onClick={() => setElevatingUser(u)}
                                className="min-h-[40px] px-2.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-white" />
                                <span>Élévation Admin</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUser(u);
                                  setTargetRole(u.role);
                                }}
                                className="min-h-[40px] px-2.5 py-2 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                <span>Rôle</span>
                              </button>
                            )}

                            {isStudent && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUser(u);
                                  setTargetRole(u.role);
                                }}
                                className="min-h-[40px] px-2.5 py-2 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                <span>Rôle</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDeletingUser(u)}
                              disabled={isSelf}
                              className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                                !isStudent ? "col-span-2" : ""
                              } ${
                                isSelf
                                  ? "bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-60"
                                  : "bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 cursor-pointer"
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Supprimer</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Users Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wider">
                        <th className="py-3 px-4">Utilisateur</th>
                        <th className="py-3 px-4">Adresse E-mail</th>
                        <th className="py-3 px-4">Rôle Actuel</th>
                        <th className="py-3 px-4">Date de Création</th>
                        <th className="py-3 px-4 text-right">Actions / Élévation de Privilèges</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredUsersList.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                            Aucun utilisateur ne correspond à votre recherche ou filtre.
                          </td>
                        </tr>
                      ) : (
                        filteredUsersList.map((u) => {
                          const dateFormatted = new Date(u.dateCreation).toLocaleDateString("fr-FR", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          });

                          const isSelf = currentUser?.id === u.id;
                          const isStudent = u.role === "Etudiant";

                          return (
                            <tr
                              key={u.id}
                              onClick={() => setSelectedUserForDetails(u)}
                              className="hover:bg-blue-50/50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                            >
                              <td className="py-3.5 px-4">
                                <div className="flex items-center space-x-2.5">
                                  <div className={`w-8 h-8 rounded-full font-bold flex items-center justify-center text-xs ${
                                    isStudent
                                      ? "bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300"
                                      : u.role === "Administrateur"
                                      ? "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300"
                                      : "bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300"
                                  }`}>
                                    {u.prenom.charAt(0)}{u.nom.charAt(0)}
                                  </div>
                                  <div>
                                    <p className="font-bold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors flex items-center space-x-1">
                                      <span>{u.prenom} {u.nom}</span>
                                      {isSelf && (
                                        <span className="text-[9px] bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 px-1.5 py-0.5 rounded font-extrabold ml-1">
                                          Vous
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[10px] font-mono text-slate-400">ID: {u.id}</p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 font-mono text-slate-700 dark:text-slate-300">{u.email}</td>

                              <td className="py-3.5 px-4">
                                {u.role === "SuperAdministrateur" ? (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 flex items-center space-x-1 w-fit">
                                    <ShieldAlert className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                                    <span>SuperAdministrateur</span>
                                  </span>
                                ) : u.role === "Administrateur" ? (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 flex items-center space-x-1 w-fit">
                                    <Shield className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                                    <span>Administrateur</span>
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 inline-flex items-center space-x-1">
                                    <UserIcon className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                    <span>Étudiant</span>
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-mono text-[11px]">{dateFormatted}</td>

                              <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end space-x-2">
                                  <button
                                    onClick={() => setSelectedUserForDetails(u)}
                                    className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/15 dark:hover:bg-blue-500/25 border border-blue-200 dark:border-blue-500/30 text-blue-800 dark:text-blue-300 rounded-lg text-xs font-bold transition-colors inline-flex items-center space-x-1 cursor-pointer"
                                    title="Voir les dernières connexions, favoris et contributions"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Détails</span>
                                  </button>

                                  {/* Quick Privilege Elevation Button for Students */}
                                  {isStudent && (
                                    <button
                                      onClick={() => setElevatingUser(u)}
                                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-black transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer"
                                      title="Promouvoir cet étudiant en Administrateur"
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5 text-white" />
                                      <span>Élévation Admin</span>
                                    </button>
                                  )}

                                  <button
                                    onClick={() => {
                                      setEditingUser(u);
                                      setTargetRole(u.role);
                                    }}
                                    className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 border border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300 rounded-lg text-xs font-bold transition-colors inline-flex items-center space-x-1 cursor-pointer"
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5" />
                                    <span>Rôle</span>
                                  </button>

                                  <button
                                    onClick={() => setDeletingUser(u)}
                                    disabled={isSelf}
                                    title={isSelf ? "Vous ne pouvez pas supprimer votre propre compte connecté" : "Supprimer cet utilisateur/administrateur"}
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors inline-flex items-center space-x-1 ${
                                      isSelf
                                        ? "bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-60"
                                        : "bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 cursor-pointer"
                                    }`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Supprimer</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal 1: Add Administrator */}
      {isAddAdminModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5 animate-fadeIn my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="flex items-center space-x-3 border-b border-slate-100 dark:border-slate-800 pb-3.5 sm:pb-4">
              <div className="w-10 h-10 rounded-2xl bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center border border-sky-200 dark:border-sky-500/30 shrink-0 font-bold">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">Ajouter un Administrateur</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Création directe d'un nouveau compte administratif ISJ.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAdmin} className="space-y-3.5 sm:space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Prénom :</label>
                <input
                  type="text"
                  required
                  placeholder="ex: Dr. Kamga"
                  value={newPrenom}
                  onChange={(e) => setNewPrenom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400 text-base sm:text-xs text-slate-900 dark:text-white font-medium"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Nom de famille :</label>
                <input
                  type="text"
                  required
                  placeholder="ex: NKONGO"
                  value={newNom}
                  onChange={(e) => setNewNom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400 text-base sm:text-xs text-slate-900 dark:text-white font-medium uppercase"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Adresse E-mail Institutionnelle :</label>
                <input
                  type="email"
                  required
                  placeholder="ex: kamga@isj.cm"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400 text-base sm:text-xs text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Numéro de téléphone :</label>
                <input
                  type="tel"
                  placeholder="+237 ----------- (9 chiffres)"
                  value={newTelephone}
                  onChange={(e) => setNewTelephone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400 text-base sm:text-xs text-slate-900 dark:text-white font-medium"
                />
                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                  Format camerounais : +237 suivi de 9 chiffres (ex: +237655123456).
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">Attribution du Rôle :</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400 text-base sm:text-xs text-slate-900 dark:text-white font-bold bg-white dark:bg-slate-800"
                >
                  <option value="Administrateur">Administrateur (Modération, validation épreuves)</option>
                  <option value="SuperAdministrateur">SuperAdministrateur (Audit, gestion globale admins)</option>
                  <option value="Etudiant">Étudiant (Accès standard)</option>
                </select>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddAdminModalOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isCreatingAdmin}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] justify-center px-5 py-2.5 rounded-xl bg-sky-800 hover:bg-sky-700 text-white font-bold text-xs shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer"
                >
                  {isCreatingAdmin ? (
                    <>
                      <LoadingSpinner className="text-white" />
                      <span>Création...</span>
                    </>
                  ) : (
                    <span>Créer le compte Admin</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Delete User Confirmation */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5 animate-fadeIn my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="flex items-center space-x-3 border-b border-slate-100 dark:border-slate-800 pb-3.5 sm:pb-4">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 flex items-center justify-center border border-rose-200 dark:border-rose-500/30 shrink-0 font-bold">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">Supprimer le Compte</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cette action enregistrera une suppression dans le journal d'audit.
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300 bg-rose-50/60 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/30 p-4 rounded-2xl">
              <p>
                Êtes-vous absolument sûr de vouloir supprimer le compte de :
              </p>
              <div className="font-bold text-slate-900 dark:text-white text-sm">
                {deletingUser.prenom} {deletingUser.nom}
              </div>
              <div className="font-mono text-slate-600 dark:text-slate-300 text-xs break-all">
                {deletingUser.email} — Rôle actuel : <strong className="text-sky-800 dark:text-sky-300">{deletingUser.role}</strong>
              </div>
              <p className="text-[11px] text-rose-800 dark:text-rose-300 font-semibold pt-1">
                ⚠️ L'accès de cet utilisateur sera immédiatement révoqué.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={handleConfirmDeleteUser}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] justify-center px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer"
              >
                {isDeletingUser ? "Suppression..." : "Confirmer la suppression"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Change Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5 animate-fadeIn my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center border border-sky-200 dark:border-sky-500/30 shrink-0 font-bold">
                <ArrowRightLeft className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">Modifier le Rôle Utilisateur</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                  Compte: <strong className="text-slate-800 dark:text-slate-200">{editingUser.prenom} {editingUser.nom}</strong> ({editingUser.email})
                </p>
              </div>
            </div>

            <div className="space-y-2.5 sm:space-y-3 text-xs">
              <label className="block font-bold text-slate-900 dark:text-white">Sélectionner le nouveau rôle :</label>

              <div
                onClick={() => setTargetRole("Etudiant")}
                className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                  targetRole === "Etudiant"
                    ? "bg-blue-50 dark:bg-blue-500/20 border-blue-600 dark:border-blue-400 text-blue-950 dark:text-white font-bold"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">Étudiant</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Accès standard à la recherche et au téléchargement d'épreuves.</p>
                </div>
                {targetRole === "Etudiant" && <CheckCircle2 className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />}
              </div>

              <div
                onClick={() => setTargetRole("Administrateur")}
                className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                  targetRole === "Administrateur"
                    ? "bg-amber-50 dark:bg-amber-500/20 border-amber-600 dark:border-amber-400 text-amber-950 dark:text-white font-bold"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">Administrateur</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Pouvoir d'approber, modérer et publier les épreuves d'examens.</p>
                </div>
                {targetRole === "Administrateur" && <CheckCircle2 className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />}
              </div>

              <div
                onClick={() => setTargetRole("SuperAdministrateur")}
                className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                  targetRole === "SuperAdministrateur"
                    ? "bg-sky-50 dark:bg-sky-500/20 border-sky-500 dark:border-sky-400 text-sky-900 dark:text-white font-bold"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">SuperAdministrateur</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Consulte le journal d'audit de toutes les actions et gère les rôles.</p>
                </div>
                {targetRole === "SuperAdministrateur" && <CheckCircle2 className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />}
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isUpdatingRole}
                onClick={handleConfirmRoleChange}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] justify-center px-5 py-2.5 rounded-xl bg-sky-800 hover:bg-sky-700 text-white font-bold text-xs shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer"
              >
                {isUpdatingRole ? "Mise à jour..." : "Confirmer le changement"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Privilege Elevation Modal for Student -> Admin */}
      {elevatingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5 animate-fadeIn my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="flex items-center space-x-3 border-b border-slate-100 dark:border-slate-800 pb-3.5 sm:pb-4">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center border border-amber-200 dark:border-amber-500/30 shrink-0 font-bold">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">Élévation de Privilèges</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nomination au poste d'Administrateur ISJ
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 rounded-2xl">
              <p className="text-slate-700 dark:text-slate-300">
                Vous allez élever les privilèges de l'étudiant suivant au statut d'<strong>Administrateur</strong> :
              </p>
              <div className="font-black text-slate-900 dark:text-white text-sm bg-white dark:bg-slate-800 p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 shadow-sm">
                <p className="text-amber-950 dark:text-amber-200 font-black">{elevatingUser.prenom} {elevatingUser.nom}</p>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 font-normal break-all">{elevatingUser.email}</p>
              </div>

              <div className="space-y-1.5 pt-2 text-[11px] text-amber-900 dark:text-amber-300">
                <p className="font-bold">Privilèges accordés :</p>
                <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300 pl-1">
                  <li>Accès au Tableau de Bord d'Administration.</li>
                  <li>Modération, validation et publication des sujets soumis par d'autres étudiants.</li>
                  <li>Gestion de la base d'épreuves et ajout de matières de cours.</li>
                </ul>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setElevatingUser(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isElevating}
                onClick={handleConfirmElevateToAdmin}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] justify-center px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs shadow-md transition-all flex items-center space-x-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-white" />
                <span>{isElevating ? "Élévation..." : "Promouvoir en Administrateur"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed User Activity Modal (Logins, Favorites, Pending Contributions) */}
      <UserDetailModal
        user={selectedUserForDetails}
        onClose={() => setSelectedUserForDetails(null)}
        allDocuments={documents}
        allContributions={contributions}
        onPreviewDoc={onPreviewDoc}
        onNavigateToModeration={onNavigateToModeration}
      />
    </div>
  );
};
