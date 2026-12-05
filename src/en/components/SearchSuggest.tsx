import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, FileText, Loader2, ArrowRight } from "lucide-react";
import { SearchSuggestion, suggestDocumentsApi } from "../lib/api";
import { useDebounce } from "../hooks/useDebounce";

interface SearchSuggestProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: (val: string) => void;
  onPick?: (s: SearchSuggestion) => void;
  placeholder?: string;
  inputClassName?: string;
  containerClassName?: string;
  autoFocus?: boolean;
}

export const SearchSuggest: React.FC<SearchSuggestProps> = ({
  value,
  onChange,
  onSubmit,
  onPick,
  placeholder = "Rechercher une épreuve, une matière, une année...",
  inputClassName = "",
  containerClassName = "",
  autoFocus = false,
}) => {
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebounce(value, 180);

  const updateDropdownPosition = () => {
    const el = containerRef.current;
    if (!el) return;
    // Anchor to the parent search bar container if available so the dropdown spans nicely
    const anchor = el.closest("form")?.querySelector("div") || el;
    const rect = anchor.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const width = Math.min(rect.width, viewportWidth - 16);
    const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
    setDropdownRect({
      top: rect.bottom + 8,
      left,
      width,
    });
  };

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setLoading(false);
      setOpen(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    updateDropdownPosition();
    setOpen(true);
    suggestDocumentsApi(q)
      .then((res) => {
        if (cancelled) return;
        setSuggestions(res);
        setLoading(false);
        setActiveIndex(-1);
      })
      .catch(() => {
        if (cancelled) return;
        setSuggestions([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  useEffect(() => {
    if (!open) return;
    updateDropdownPosition();
    const onScrollOrResize = () => updateDropdownPosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!dropdownRef.current || !dropdownRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      updateDropdownPosition();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % Math.max(suggestions.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        const picked = suggestions[activeIndex];
        onChange(picked.titre);
        setOpen(false);
        onPick?.(picked);
      } else {
        onSubmit(value);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const highlight = (text: string, query: string) => {
    if (!query.trim()) return text;
    const q = query.trim();
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <span className="bg-amber-200/80 dark:bg-amber-400/30 px-0.5 rounded font-bold text-slate-900 dark:text-amber-100">
          {text.slice(idx, idx + q.length)}
        </span>
        {text.slice(idx + q.length)}
      </>
    );
  };

  const showDropdown = open && value.trim().length >= 2 && dropdownRect !== null;

  return (
    <div ref={containerRef} className={`relative ${containerClassName}`}>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
          <Search className="w-4 h-4" />
        </div>
        <input
          type="text"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => {
            onChange(e.target.value);
            updateDropdownPosition();
            setOpen(true);
          }}
          onFocus={() => {
            if (value.trim().length >= 2) {
              updateDropdownPosition();
              setOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={inputClassName}
        />
        {loading && (
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-blue-500">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        )}
      </div>

      {showDropdown &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: `${dropdownRect.top}px`,
              left: `${dropdownRect.left}px`,
              width: `${dropdownRect.width}px`,
            }}
            className="z-[110] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-2xl shadow-2xl ring-1 ring-slate-950/10 overflow-hidden animate-fadeIn"
          >
            {suggestions.length > 0 ? (
              <>
                <div className="px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-widest text-slate-400 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span>Résultats instantanés</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 normal-case tracking-normal">
                    {suggestions.length} {suggestions.length > 1 ? "épreuves" : "épreuve"}
                  </span>
                </div>
                <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100/80 dark:divide-slate-800/60">
                  {suggestions.map((s, i) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onChange(s.titre);
                          setOpen(false);
                          onPick?.(s);
                        }}
                        onMouseEnter={() => setActiveIndex(i)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                          i === activeIndex
                            ? "bg-blue-50/90 dark:bg-blue-500/15"
                            : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                        }`}
                      >
                        <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/25 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white truncate">
                            {highlight(s.titre, value)}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {s.matiere} • {s.typeEpreuve} • {s.anneeAcademique}
                          </span>
                        </span>
                        <ArrowRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              !loading && (
                <div className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
                  Aucun résultat pour{" "}
                  <strong className="text-slate-800 dark:text-slate-200">"{value}"</strong>
                </div>
              )
            )}
          </div>,
          document.body
        )}
    </div>
  );
};