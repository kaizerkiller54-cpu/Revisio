import React from "react";
import { useTranslation } from "react-i18next";
import { i18nEn } from "../i18n";
import { DocumentModel, MatiereModel } from "../types";
import { DocumentCard } from "../components/DocumentCard";
import { BackgroundCarousel } from "../components/BackgroundCarousel";
import { SearchSuggest } from "../components/SearchSuggest";
import { Reveal } from "../components/motion";
import {
  BookOpen,
  GraduationCap,
  Upload,
  FileText,
  ArrowRight,
  ShieldCheck,
  Layers,
  Clock,
  Download
} from "lucide-react";

interface HomeViewProps {
  documents: DocumentModel[];
  matieres: MatiereModel[];
  dataUnavailable?: boolean;
  onNavigate: (tab: string, filterState?: any) => void;
  onViewDoc: (doc: DocumentModel) => void;
  onDownloadDoc: (doc: DocumentModel) => void;
  favoriteIds?: string[];
  onToggleFavorite?: (doc: DocumentModel) => void;
  downloadingDocId?: string | null;
}

export const HomeView: React.FC<HomeViewProps> = ({
  documents,
  matieres,
  dataUnavailable = false,
  onNavigate,
  onViewDoc,
  onDownloadDoc,
  favoriteIds = [],
  onToggleFavorite,
  downloadingDocId = null,
}) => {
  const { t } = useTranslation(undefined, { i18n: i18nEn });
  const [searchTerm, setSearchTerm] = React.useState("");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate("exams", { search: searchTerm });
  };

  const recentDocs = documents.slice(0, 6);
  const totalDownloads = documents.reduce((acc, d) => acc + (d.telechargementsCount || 0), 0);

  const s1Matieres = matieres.filter((m) => m.semestre === "Semestre 1");
  const s2Matieres = matieres.filter((m) => m.semestre === "Semestre 2");

  return (
      <div className="space-y-8 sm:space-y-10 pb-12">
      {dataUnavailable && (
        <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
          The document repository could not be loaded right now. Displayed counters may not reflect the latest exam papers. Please try again shortly.
        </div>
      )}
      {/* Hero Section - Scrolling Background Carousel */}
      <Reveal y={10}>
      <section className="relative rounded-3xl shadow-lg">
        <BackgroundCarousel
          className="text-white rounded-3xl"
          overlayClassName="bg-gradient-to-b from-slate-950/30 via-slate-950/15 to-slate-950/35"
        >
          <div className="relative max-w-3xl space-y-4 sm:space-y-6 p-5 sm:p-10 lg:p-12">
            <div className="inline-flex items-center space-x-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-white/10 text-white text-[11px] sm:text-xs font-semibold backdrop-blur max-w-full overflow-hidden">
              <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate min-w-0">
                {t("home.heroBadge", "Saint Jean University Institute • First-Year Engineering (Inge1 EN)")}
              </span>
            </div>

            <h1 className="text-[1.35rem] sm:text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15] drop-shadow-lg text-balance">
              {t("home.heroTitle", "Academic Past Exam Papers Platform")}
            </h1>

            <p className="text-blue-50 text-xs sm:text-base leading-relaxed max-w-2xl line-clamp-4 sm:line-clamp-none">
              {t(
                "home.heroSubtitle",
                "Browse and download Continuous Assessment (CC), Normal Session (SN), Catch-up Session (SR), Tutorials (TD), Practical Labs (TP) and Lecture Notes to optimize your revision."
              )}
            </p>

            <form onSubmit={handleSearchSubmit} className="pt-1 sm:pt-2">
              <div className="flex flex-row items-center max-w-2xl bg-white dark:bg-slate-900 p-1 sm:p-1.5 rounded-2xl shadow-xl shadow-blue-950/25 border border-white/60 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 backdrop-blur-md ring-1 ring-black/5 transition-all focus-within:ring-2 focus-within:ring-blue-500/50">
                <div className="flex-1 min-w-0">
                  <SearchSuggest
                    value={searchTerm}
                    onChange={setSearchTerm}
                    onSubmit={() => onNavigate("exams", { search: searchTerm })}
                    onPick={(s) => onNavigate("exams", { search: s.titre })}
                    placeholder={t("home.searchPlaceholder", "Search an exam paper, a subject...")}
                    inputClassName="w-full min-w-0 h-10 sm:h-11 pl-9 pr-2 bg-transparent text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 text-base sm:text-sm font-medium focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 sm:h-11 px-3 sm:px-5 bg-gradient-to-r from-blue-700 to-blue-900 hover:from-blue-800 hover:to-blue-950 text-white font-bold text-xs sm:text-sm rounded-xl transition-all shadow-md hover:shadow-lg flex items-center justify-center space-x-1.5 shrink-0 active:scale-95 cursor-pointer"
                >
                  <span className="hidden sm:inline">{t("home.searchButton", "Search")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* Key Quick Tags */}
            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-blue-100">
              <span className="font-semibold text-white">{t("home.popularTags", "Popular subjects:")}</span>
              {["Mathematical Analysis 1", "Algorithms", "Electrokinetics", "Classical Mechanics", "Linear Algebra"].map((tag) => (
                <button
                  key={tag}
                  onClick={() => onNavigate("exams", { search: tag })}
                  className="bg-white/20 hover:bg-white/30 text-white px-3 py-1.5 rounded-full transition-all text-xs font-medium backdrop-blur-sm"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </BackgroundCarousel>
      </section>
      </Reveal>

      {/* Stats Counter Section */}
      <Reveal>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-2">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-900 dark:text-blue-300 flex items-center justify-center font-bold">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{dataUnavailable ? "—" : documents.length}</div>
            <div className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 uppercase font-medium">{t("home.statsArchived", "Archived Papers")}</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-2">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{dataUnavailable ? "—" : matieres.length}</div>
            <div className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 uppercase font-medium">{t("home.statsSubjects", "Year 1 Subjects")}</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-2">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{dataUnavailable ? "—" : totalDownloads}</div>
            <div className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 uppercase font-medium">{t("home.statsDownloads", "Downloads")}</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-2">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">100%</div>
            <div className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 uppercase font-medium">{t("home.statsCertified", "ISJ Verified")}</div>
          </div>
        </div>

      </section>
      </Reveal>

      {/* Navigation Tree Section */}
      <section className="space-y-6">
        <Reveal>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-4">
          <div>
            <h2 className="text-base sm:text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center space-x-2">
              <Layers className="w-5 h-5 sm:w-6 sm:h-6 text-blue-700 shrink-0" />
              <span>{t("home.subjectTreeTitle", "Subject Curriculum Tree")}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {t("home.subjectTreeSubtitle", "Explore subjects across the first and second semesters.")}
            </p>
          </div>
          <button
            onClick={() => onNavigate("subjects")}
            className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 flex items-center space-x-1"
          >
            <span>{t("home.viewAllSubjects", "View all subjects")}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Semester 1 */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center space-x-3">
                <span className="w-3 h-3 rounded-full bg-blue-600" />
                <h3 className="text-[15px] sm:text-lg font-bold text-slate-900 dark:text-white">Semester 1 (S1)</h3>
              </div>
              <span className="text-xs bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-500/30 px-3 py-1 rounded-full font-bold">
              {dataUnavailable ? "—" : s1Matieres.length} Subjects
              </span>
            </div>
            <div className="space-y-2.5">
              {s1Matieres.map((m, i) => (
                <Reveal key={m.id} delay={Math.min(i * 0.05, 0.3)} y={14}>
                <div
                  onClick={() => onNavigate("exams", { matiere: m.nom, semestre: "Semestre 1" })}
                  className="p-3 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50/50 dark:hover:bg-blue-500/10 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-200 transition-colors cursor-pointer flex items-center justify-between gap-2 group overflow-hidden"
                >
                  <div className="flex items-center space-x-2.5 min-w-0 flex-1 mr-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-mono shrink-0">
                      {m.code}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors truncate">
                      {m.nom}
                    </span>
                  </div>
                  <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-0.5 rounded-full font-medium shrink-0 ml-auto whitespace-nowrap">
                    <span className="sm:hidden">{m.countDocs} {m.countDocs > 1 ? "docs" : "doc"}</span>
                    <span className="hidden sm:inline">{m.countDocs} {m.countDocs > 1 ? "papers" : "paper"}</span>
                  </span>
                </div>
                </Reveal>
              ))}
            </div>
          </div>

          {/* Semester 2 */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center space-x-3">
                <span className="w-3 h-3 rounded-full bg-blue-600" />
                <h3 className="text-[15px] sm:text-lg font-bold text-slate-900 dark:text-white">Semester 2 (S2)</h3>
              </div>
              <span className="text-xs bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-500/30 px-3 py-1 rounded-full font-bold">
              {dataUnavailable ? "—" : s2Matieres.length} Subjects
              </span>
            </div>
            <div className="space-y-2.5">
              {s2Matieres.map((m, i) => (
                <Reveal key={m.id} delay={Math.min(i * 0.05, 0.3)} y={14}>
                <div
                  onClick={() => onNavigate("exams", { matiere: m.nom, semestre: "Semestre 2" })}
                  className="p-3 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50/50 dark:hover:bg-blue-500/10 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-200 transition-colors cursor-pointer flex items-center justify-between gap-2 group overflow-hidden"
                >
                  <div className="flex items-center space-x-2.5 min-w-0 flex-1 mr-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-mono shrink-0">
                      {m.code}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors truncate">
                      {m.nom}
                    </span>
                  </div>
                  <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-0.5 rounded-full font-medium shrink-0 ml-auto whitespace-nowrap">
                    <span className="sm:hidden">{m.countDocs} {m.countDocs > 1 ? "docs" : "doc"}</span>
                    <span className="hidden sm:inline">{m.countDocs} {m.countDocs > 1 ? "papers" : "paper"}</span>
                  </span>
                </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Recent Exams Section */}
      <section className="space-y-6">
        <Reveal>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-4">
          <div>
            <h2 className="text-base sm:text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center space-x-2">
              <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-blue-700 shrink-0" />
              <span>{t("home.recentExamsTitle", "Recently Published Papers")}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {t("home.recentExamsSubtitle", "Recent documents reviewed and approved by the ISJ administration.")}
            </p>
          </div>
          <button
            onClick={() => onNavigate("exams")}
            className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 flex items-center space-x-1"
          >
            <span>{t("home.viewAllExams", "Browse all")}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {recentDocs.map((doc, i) => (
            <Reveal key={doc.id} delay={Math.min(i * 0.06, 0.36)}>
              <DocumentCard
                document={doc}
                onView={onViewDoc}
                onDownload={onDownloadDoc}
                isFavorite={favoriteIds.includes(doc.id)}
                onToggleFavorite={onToggleFavorite}
                isDownloading={downloadingDocId === doc.id}
              />
            </Reveal>
          ))}
        </div>
      </section>

      {/* Contribute Banner */}
      <Reveal>
      <section className="bg-blue-900 text-white rounded-3xl p-5 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-6 shadow-lg">
        <div className="space-y-1.5 sm:space-y-2">
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-blue-200">
            {t("home.contributeBannerTag", "Academic Mutual Aid")}
          </span>
          <h3 className="text-base sm:text-xl md:text-2xl font-bold leading-snug">
            {t("home.contributeBannerTitle", "Do you have a recent exam paper?")}
          </h3>
          <p className="text-xs sm:text-sm text-blue-100 max-w-xl leading-relaxed">
            {t(
              "home.contributeBannerSubtitle",
              "Share your CA, Normal Session, Catch-up or Lecture Notes with the ISJ student community. Every submission is reviewed before publication."
            )}
          </p>
        </div>
        <button
          onClick={() => onNavigate("contribute")}
          className="w-full sm:w-auto justify-center px-5 sm:px-6 py-2.5 sm:py-3 bg-white text-blue-900 font-bold text-xs sm:text-sm rounded-full transition-all shadow hover:bg-blue-50 shrink-0 flex items-center space-x-2"
        >
          <Upload className="w-4 h-4" />
          <span>{t("home.contributeBannerButton", "Share an exam paper")}</span>
        </button>
      </section>
      </Reveal>
    </div>
  );
};
