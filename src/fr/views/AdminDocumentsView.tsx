import React, { useState } from "react";
import { DocumentModel, ContributionModel, Semestre, EpreuveType } from "../types";
import {
  approveContributionApi,
  rejectContributionApi,
  deleteDocumentApi,
  updateDocumentApi,
  setDocumentVisibilityApi,
} from "../lib/api";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { AdminSubNav } from "../components/AdminSubNav";
import {
  FileCheck,
  CheckCircle2,
  Eye,
  Trash2,
  Edit,
  Clock,
  FileText,
  Check,
  X
} from "lucide-react";

interface AdminDocumentsViewProps {
  contributions: ContributionModel[];
  documents: DocumentModel[];
  hiddenDocuments: DocumentModel[];
  isSuperAdmin: boolean;
  onRefreshData: () => void;
  onPreviewPdf: (doc: DocumentModel) => void;
  onNavigateToDashboard?: () => void;
  onNavigateToAudit?: () => void;
}

export const AdminDocumentsView: React.FC<AdminDocumentsViewProps> = ({
  contributions,
  documents,
  hiddenDocuments,
  isSuperAdmin,
  onRefreshData,
  onPreviewPdf,
  onNavigateToDashboard,
  onNavigateToAudit,
}) => {
  const [activeTab, setActiveTab] = useState<"pending" | "published" | "hidden">("pending");
  const [selectedContrib, setSelectedContrib] = useState<ContributionModel | null>(null);

  // Approval Form fields for admin
  const [titre, setTitre] = useState("");
  const [matiere, setMatiere] = useState("Analyse Mathématique I");
  const [semestre, setSemestre] = useState<Semestre>("Semestre 1");
  const [typeEpreuve, setTypeEpreuve] = useState<EpreuveType>("SN");
  const [anneeAcademique, setAnneeAcademique] = useState("2026-2027");
  const [isApproveLoading, setIsApproveLoading] = useState(false);

  // Edit Published Doc Modal State
  const [editingDoc, setEditingDoc] = useState<DocumentModel | null>(null);

  const pendingList = contributions.filter((c) => c.statut === "En attente");
  const shownDocuments = activeTab === "hidden" ? hiddenDocuments : documents;

  const matieresList = [
    // Semestre 1
    "Communication",
    "Algèbre linéaire",
    "Analyse 1",
    "Électrocinétique",
    "Anglais",
    "Mesures Physiques",
    "Mécanique",
    "Mécatronique",
    // Semestre 2
    "Réflexion humaine",
    "Géométrie",
    "Analyse 2",
    "Électro/magnéto",
    "Chimie",
    "Algorithmique",
    "IDFOT",
  ];

  const handleOpenApproveModal = (contrib: ContributionModel) => {
    setSelectedContrib(contrib);
    const baseTitle = contrib.titre
      ? contrib.titre
      : contrib.commentaire
      ? contrib.commentaire
      : `Épreuve ${contrib.fichierNom.replace(".pdf", "")}`;
    setTitre(baseTitle);
    if (contrib.matiere) setMatiere(contrib.matiere);
    if (contrib.semestre) setSemestre(contrib.semestre);
    if (contrib.typeEpreuve) setTypeEpreuve(contrib.typeEpreuve);
    if (contrib.anneeAcademique) setAnneeAcademique(contrib.anneeAcademique);
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContrib) return;
    setIsApproveLoading(true);

    try {
      await approveContributionApi(selectedContrib.id, {
        titre,
        matiere,
        semestre,
        typeEpreuve,
        anneeAcademique,
      });

      setSelectedContrib(null);
      onRefreshData();
    } catch (err: any) {
      alert(err.message || "Erreur lors de l'approbation.");
    } finally {
      setIsApproveLoading(false);
    }
  };

  const handleReject = async (id: string) => {
    if (window.confirm("Voulez-vous vraiment refuser cette contribution ?")) {
      try {
        await rejectContributionApi(id);
        onRefreshData();
      } catch (err: any) {
        alert(err.message || "Erreur lors du refus.");
      }
    }
  };

  const handleDeleteDocument = async (id: string) => {
    if (window.confirm("Êtes-vous sûr de vouloir supprimer définitivement ce document de la plateforme ?")) {
      try {
        await deleteDocumentApi(id);
        onRefreshData();
      } catch (err: any) {
        alert(err.message || "Erreur lors de la suppression.");
      }
    }
  };

  const handleSetVisibility = async (doc: DocumentModel, visible: boolean) => {
    if (!window.confirm(visible
      ? `Rendre « ${doc.titre} » visible et téléchargeable pour tous les utilisateurs ?`
      : `Masquer « ${doc.titre} » aux étudiants et aux administrateurs ?`
    )) return;
    try {
      await setDocumentVisibilityApi(doc.id, visible);
      onRefreshData();
    } catch (err: any) {
      alert(err.message || "Erreur lors du changement de visibilité.");
    }
  };

  const handleSaveDocEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;

    try {
      await updateDocumentApi(editingDoc.id, {
        titre: editingDoc.titre,
        matiere: editingDoc.matiere,
        semestre: editingDoc.semestre,
        typeEpreuve: editingDoc.typeEpreuve,
        anneeAcademique: editingDoc.anneeAcademique,
      });

      setEditingDoc(null);
      onRefreshData();
    } catch (err: any) {
      alert(err.message || "Erreur lors de la mise à jour.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Barre de navigation inter-modules Administration */}
      <AdminSubNav
        activeModule="admin-documents"
        isSuperAdmin={isSuperAdmin}
        pendingCount={pendingList.length}
        publishedCount={documents.length}
        onNavigateModule={(mod) => {
          if (mod === "admin-dashboard" && onNavigateToDashboard) onNavigateToDashboard();
          if (mod === "super-admin-audit" && onNavigateToAudit) onNavigateToAudit();
        }}
        onRefresh={onRefreshData}
      />

      {/* Header & Soft Segmented Status Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5 tracking-tight">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/25 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FileCheck className="w-5 h-5" />
            </div>
            <span>Gestion et Modération des Épreuves</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Validez les épreuves soumises par les étudiants et administrez le fonds documentaire officiel.
          </p>
        </div>

        {/* Soft Segmented Tab Switcher */}
        <div
          className={`grid ${
            isSuperAdmin ? "grid-cols-3" : "grid-cols-2"
          } items-stretch gap-1 bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/70 w-full lg:w-auto sm:inline-flex sm:items-center self-stretch lg:self-auto`}
        >
          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className={`min-w-0 px-1.5 sm:px-4 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-[11px] sm:text-xs font-bold transition-all duration-150 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 leading-tight select-none touch-manipulation active:scale-95 cursor-pointer ${
              activeTab === "pending"
                ? "bg-blue-900 dark:bg-blue-600 text-white shadow-2xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <div className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span
                className={`sm:hidden px-1.5 py-0.5 rounded-full text-[9px] font-extrabold tabular-nums leading-none shrink-0 ${
                  activeTab === "pending"
                    ? "bg-amber-400 text-slate-950"
                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                }`}
              >
                {pendingList.length}
              </span>
            </div>
            <span className="truncate max-w-full">En attente</span>
            <span
              className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums leading-none shrink-0 ${
                activeTab === "pending"
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              {pendingList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("published")}
            className={`min-w-0 px-1.5 sm:px-4 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-[11px] sm:text-xs font-bold transition-all duration-150 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 leading-tight select-none touch-manipulation active:scale-95 cursor-pointer ${
              activeTab === "published"
                ? "bg-blue-900 dark:bg-blue-600 text-white shadow-2xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <div className="flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span
                className={`sm:hidden px-1.5 py-0.5 rounded-full text-[9px] font-extrabold tabular-nums leading-none shrink-0 ${
                  activeTab === "published"
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                }`}
              >
                {documents.length}
              </span>
            </div>
            <span className="truncate max-w-full">Publiés</span>
            <span
              className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums leading-none shrink-0 ${
                activeTab === "published"
                  ? "bg-white/20 text-white"
                  : "bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              {documents.length}
            </span>
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab("hidden")}
              className={`min-w-0 px-1.5 sm:px-4 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-[11px] sm:text-xs font-bold transition-all duration-150 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 leading-tight select-none touch-manipulation active:scale-95 cursor-pointer ${
                activeTab === "hidden"
                  ? "bg-amber-600 text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <div className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span
                  className={`sm:hidden px-1.5 py-0.5 rounded-full text-[9px] font-extrabold tabular-nums leading-none shrink-0 ${
                    activeTab === "hidden"
                      ? "bg-white/25 text-white"
                      : "bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {hiddenDocuments.length}
                </span>
              </div>
              <span className="truncate max-w-full">Masquées</span>
              <span
                className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums leading-none shrink-0 ${
                  activeTab === "hidden"
                    ? "bg-white/25 text-white"
                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                }`}
              >
                {hiddenDocuments.length}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: PENDING CONTRIBUTIONS */}
      {activeTab === "pending" && (
        <div className="space-y-4">
          {pendingList.length === 0 ? (
            <div className="text-center py-14 sm:py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-2 shadow-sm">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h3 className="text-slate-900 dark:text-white font-bold text-base sm:text-lg">Aucune contribution en attente</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toutes les épreuves soumises par les étudiants ont été modérées.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingList.map((contrib) => (
                <div
                  key={contrib.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-2 max-w-2xl min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                        Soumission Étudiant
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {new Date(contrib.dateEnvoi).toLocaleDateString("fr-FR")}
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                      <FileText className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
                      <span className="min-w-0 break-all">{contrib.fichierNom}</span>
                    </h3>

                    {contrib.commentaire && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                        "{contrib.commentaire}"
                      </p>
                    )}

                    <div className="text-xs text-slate-500 dark:text-slate-400 break-words">
                      Proposé par : <strong className="text-slate-900 dark:text-white font-bold">{contrib.utilisateurNom}</strong> ({contrib.utilisateurEmail})
                    </div>
                  </div>

                  {/* Actions for Pending */}
                  <div className="flex flex-wrap items-center gap-2 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-200 dark:border-slate-800 shrink-0">
                    <button
                      onClick={() =>
                        onPreviewPdf({
                          id: contrib.id,
                          titre: contrib.fichierNom,
                          matiere: "En attente",
                          semestre: "Semestre 1",
                          typeEpreuve: "SN",
                          anneeAcademique: "2026-2027",
                          fichierUrl: contrib.fichierUrl,
                          fichierNom: contrib.fichierNom,
                          statut: "En attente",
                          dateAjout: contrib.dateEnvoi,
                          telechargementsCount: 0,
                          isContributionPreview: true,
                        })
                      }
                      className="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                      <span>Voir PDF</span>
                    </button>

                    <button
                      onClick={() => handleOpenApproveModal(contrib)}
                      className="flex-1 sm:flex-none min-h-[40px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Accepter & Classifier</span>
                    </button>

                    <button
                      onClick={() => handleReject(contrib.id)}
                      className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 bg-red-50 hover:bg-red-100 dark:bg-red-500/15 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Refuser</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PUBLISHED DOCUMENTS MANAGER */}
      {(activeTab === "published" || (activeTab === "hidden" && isSuperAdmin)) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          {activeTab === "hidden" && (
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/30 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              Ces épreuves sont masquées pour tous les utilisateurs. Seul un super administrateur peut changer leur visibilité.
            </div>
          )}
          {shownDocuments.length === 0 ? (
            <div className="p-8 sm:p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {activeTab === "hidden" ? "Aucune épreuve masquée." : "Aucune épreuve publiée."}
            </div>
          ) : (
          <>
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {shownDocuments.map((doc) => (
              <article key={doc.id} className="p-4 space-y-3.5">
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-sm leading-snug text-slate-900 dark:text-white break-words">{doc.titre}</h3>
                    <span className={`shrink-0 px-2 py-1 rounded-full text-[10px] font-bold ${activeTab === "hidden" ? "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300" : "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"}`}>
                      {activeTab === "hidden" ? "Masquée" : "Publiée"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-blue-700 dark:text-blue-400 font-semibold break-words">{doc.matiere} <span className="text-slate-400">·</span> {doc.semestre}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 px-2 py-2">
                    <span className="block text-[9px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Type</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{doc.typeEpreuve}</span>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 px-2 py-2">
                    <span className="block text-[9px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Année</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{doc.anneeAcademique}</span>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 px-2 py-2">
                    <span className="block text-[9px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Téléch.</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{doc.telechargementsCount || 0}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => onPreviewPdf(doc)} className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">
                    <Eye className="w-4 h-4" /> Prévisualiser
                  </button>
                  {activeTab === "hidden" ? (
                    <button onClick={() => handleSetVisibility(doc, true)} className="min-h-[40px] flex items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-xs font-bold cursor-pointer">
                      Démasquer
                    </button>
                  ) : (
                    <>
                      {isSuperAdmin && <button onClick={() => handleSetVisibility(doc, false)} className="min-h-[40px] rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 text-xs font-bold cursor-pointer">Masquer</button>}
                      <button onClick={() => setEditingDoc(doc)} className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer">
                        <Edit className="w-4 h-4" /> Modifier
                      </button>
                      <button onClick={() => handleDeleteDocument(doc.id)} className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 text-xs font-bold cursor-pointer">
                        <Trash2 className="w-4 h-4" /> Supprimer
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="p-4">Titre de l'épreuve</th>
                  <th className="p-4">Matière</th>
                  <th className="p-4">Semestre</th>
                  <th className="p-4">Type</th>
                  <th className="p-4">Année</th>
                  <th className="p-4 text-center">Téléchargements</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shownDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="p-4 font-bold text-slate-900 dark:text-white max-w-xs truncate">
                      {doc.titre}
                    </td>
                    <td className="p-4 text-blue-700 dark:text-blue-400 font-bold">{doc.matiere}</td>
                    <td className="p-4">{doc.semestre}</td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        {doc.typeEpreuve}
                      </span>
                    </td>
                    <td className="p-4 font-medium">{doc.anneeAcademique}</td>
                    <td className="p-4 text-center font-mono font-bold text-slate-900 dark:text-white">
                      {doc.telechargementsCount || 0}
                    </td>
                    <td className="p-4 text-right space-x-2">
                      <button
                        onClick={() => onPreviewPdf(doc)}
                        title="Voir PDF"
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-blue-900 dark:hover:text-blue-400 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {activeTab === "hidden" ? (
                        <button
                          onClick={() => handleSetVisibility(doc, true)}
                          title="Publier pour tous les utilisateurs"
                          className="px-3 py-2 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 bg-amber-50 dark:bg-amber-500/15 rounded-xl font-bold cursor-pointer"
                        >
                          Démasquer
                        </button>
                      ) : (
                        <>
                          {isSuperAdmin && (
                            <button
                              onClick={() => handleSetVisibility(doc, false)}
                              title="Masquer aux utilisateurs"
                              className="px-3 py-2 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 bg-amber-50 dark:bg-amber-500/15 rounded-xl font-bold cursor-pointer"
                            >
                              Masquer
                            </button>
                          )}
                          <button
                            onClick={() => setEditingDoc(doc)}
                            title="Modifier classification"
                            className="p-2 text-slate-600 dark:text-slate-300 hover:text-blue-900 dark:hover:text-blue-400 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteDocument(doc.id)}
                            title="Supprimer"
                            className="p-2 text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
          )}
        </div>
      )}

      {/* APPROVAL & CLASSIFICATION MODAL */}
      {selectedContrib && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center overflow-y-auto p-3 sm:p-4">
          <div className="my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-lg p-4 sm:p-6 shadow-2xl relative animate-fadeIn">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
              <h3 className="text-slate-900 dark:text-white font-extrabold text-base flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                <span>Validation et Classification</span>
              </h3>
              <button
                onClick={() => setSelectedContrib(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-2 rounded-xl cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmApprove} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">
                  Titre public de l'épreuve <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={titre}
                  onChange={(e) => setTitre(e.target.value)}
                  placeholder="Ex: Épreuve d'Analyse Mathématique 1 - Session Normale 2024"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">
                  Matière <span className="text-red-500">*</span>
                </label>
                <select
                  value={matiere}
                  onChange={(e) => setMatiere(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {matieresList.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">
                    Semestre <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={semestre}
                    onChange={(e) => setSemestre(e.target.value as Semestre)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Semestre 1">Semestre 1</option>
                    <option value="Semestre 2">Semestre 2</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">
                    Type d'Épreuve <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={typeEpreuve}
                    onChange={(e) => setTypeEpreuve(e.target.value as EpreuveType)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="CC">CC (Contrôle Continu)</option>
                    <option value="SN">SN (Session Normale)</option>
                    <option value="SR">SR (Session Rattrapage)</option>
                    <option value="TD">TD (Travaux Dirigés)</option>
                    <option value="TP">TP (Travaux Pratiques)</option>
                    <option value="Cours">Cours</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">
                  Année Académique <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={anneeAcademique}
                  onChange={(e) => setAnneeAcademique(e.target.value)}
                  placeholder="Ex: 2026-2027"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {anneeAcademique === "2026-2027" && (
                  <p className="mt-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    L'épreuve sera validée mais restera masquée. Seul un super administrateur pourra la publier.
                  </p>
                )}
              </div>

              <div className="pt-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedContrib(null)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-full font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isApproveLoading}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-full shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isApproveLoading ? (
                    <>
                      <LoadingSpinner className="text-white" />
                      <span>Publication...</span>
                    </>
                  ) : (
                    <span>{anneeAcademique === "2026-2027" ? "Valider et masquer" : "Approuver et publier"}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PUBLISHED DOC MODAL */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center overflow-y-auto p-3 sm:p-4">
          <div className="my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-lg p-4 sm:p-6 shadow-2xl relative animate-fadeIn">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
              <h3 className="text-slate-900 dark:text-white font-extrabold text-base">Modifier l'épreuve</h3>
              <button
                onClick={() => setEditingDoc(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-2 rounded-xl cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDocEdit} className="space-y-4 pt-4 text-xs">
              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">Titre</label>
                <input
                  type="text"
                  value={editingDoc.titre}
                  onChange={(e) => setEditingDoc({ ...editingDoc, titre: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">Matière</label>
                <select
                  value={editingDoc.matiere}
                  onChange={(e) => setEditingDoc({ ...editingDoc, matiere: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white"
                >
                  {matieresList.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">Semestre</label>
                  <select
                    value={editingDoc.semestre}
                    onChange={(e) =>
                      setEditingDoc({ ...editingDoc, semestre: e.target.value as Semestre })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white"
                  >
                    <option value="Semestre 1">Semestre 1</option>
                    <option value="Semestre 2">Semestre 2</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">Type d'Épreuve</label>
                  <select
                    value={editingDoc.typeEpreuve}
                    onChange={(e) =>
                      setEditingDoc({ ...editingDoc, typeEpreuve: e.target.value as EpreuveType })
                    }
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white"
                  >
                    <option value="CC">CC</option>
                    <option value="SN">SN</option>
                    <option value="SR">SR</option>
                    <option value="TD">TD</option>
                    <option value="TP">TP</option>
                    <option value="Cours">Cours</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 mb-1">Année Académique</label>
                <input
                  type="text"
                  value={editingDoc.anneeAcademique}
                  onChange={(e) => setEditingDoc({ ...editingDoc, anneeAcademique: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-base sm:text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-full font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-5 py-2 bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 text-white font-bold rounded-full shadow-sm cursor-pointer"
                >
                  Enregistrer les modifications
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
