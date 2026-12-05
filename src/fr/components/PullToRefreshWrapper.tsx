import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, CheckCircle2, RefreshCw } from "lucide-react";

const PULL_THRESHOLD = 72;
const MAX_PULL = 128;

function triggerHaptic(pattern: number | number[] = 12) {
  try {
    const raw =
      localStorage.getItem("revisio_fr_user_preferences_v1") ||
      localStorage.getItem("revisio_user_preferences_v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.hapticFeedbackEnabled === false) return;
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported environments
  }
}

interface PullToRefreshWrapperProps {
  onRefresh: () => Promise<void> | void;
  disabled?: boolean;
  isRefreshingExternal?: boolean;
  children: React.ReactNode;
}

export const PullToRefreshWrapper: React.FC<PullToRefreshWrapperProps> = ({
  onRefresh,
  disabled = false,
  isRefreshingExternal = false,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const isPullingRef = useRef<boolean>(false);
  const thresholdReachedRef = useRef<boolean>(false);

  const [pullDistance, setPullDistance] = useState<number>(0);
  const [status, setStatus] = useState<"idle" | "pulling" | "ready" | "refreshing" | "done">("idle");

  useEffect(() => {
    const el = containerRef.current;
    if (!el || disabled) return;

    const isAtTopOfPage = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      return scrollTop <= 2;
    };

    const hasInnerScrollableParentScrolled = (target: EventTarget | null): boolean => {
      let node = target as HTMLElement | null;
      while (node && node !== el && node !== document.body) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if ((overflowY === "auto" || overflowY === "scroll") && node.scrollTop > 0) {
          return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (disabled || status === "refreshing" || isRefreshingExternal) return;
      // Activate on mobile / tablet touch screens (< 1024px)
      if (window.innerWidth >= 1024) return;
      if (e.touches.length !== 1) return;
      if (!isAtTopOfPage() || hasInnerScrollableParentScrolled(e.target)) {
        startYRef.current = null;
        return;
      }

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      isPullingRef.current = false;
      thresholdReachedRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || startXRef.current === null) return;
      if (disabled || status === "refreshing") return;

      const currentY = e.touches[0].clientY;
      const currentX = e.touches[0].clientX;
      const deltaY = currentY - startYRef.current;
      const deltaX = Math.abs(currentX - startXRef.current);

      // Ignore horizontal swipes (e.g. horizontal carousels or filter pills)
      if (!isPullingRef.current && deltaX > Math.abs(deltaY)) {
        startYRef.current = null;
        return;
      }

      if (deltaY <= 0 || !isAtTopOfPage()) {
        if (isPullingRef.current) {
          isPullingRef.current = false;
          setPullDistance(0);
          setStatus("idle");
        }
        return;
      }

      // Apply rubber-band resistance after deadzone
      const deadZone = 10;
      if (deltaY < deadZone) return;

      isPullingRef.current = true;
      if (e.cancelable) {
        e.preventDefault();
      }

      const effectiveDelta = deltaY - deadZone;
      const damped = Math.min(MAX_PULL, Math.round(Math.pow(effectiveDelta, 0.82) * 1.65));
      setPullDistance(damped);

      const isReady = damped >= PULL_THRESHOLD;
      if (isReady && !thresholdReachedRef.current) {
        thresholdReachedRef.current = true;
        triggerHaptic(14);
      } else if (!isReady && thresholdReachedRef.current) {
        thresholdReachedRef.current = false;
      }

      setStatus(isReady ? "ready" : "pulling");
    };

    const handleTouchEnd = async () => {
      if (!isPullingRef.current) {
        startYRef.current = null;
        startXRef.current = null;
        return;
      }

      isPullingRef.current = false;
      startYRef.current = null;
      startXRef.current = null;

      if (thresholdReachedRef.current && !disabled) {
        thresholdReachedRef.current = false;
        setStatus("refreshing");
        setPullDistance(58);
        triggerHaptic([12, 30, 12]);

        try {
          await Promise.resolve(onRefresh());
          window.dispatchEvent(new CustomEvent("revisio:pull-to-refresh"));
        } finally {
          setStatus("done");
          setTimeout(() => {
            setPullDistance(0);
            setStatus("idle");
          }, 420);
        }
      } else {
        setPullDistance(0);
        setStatus("idle");
      }
    };

    el.addEventListener("touchstart", handleTouchStart, { passive: true });
    el.addEventListener("touchmove", handleTouchMove, { passive: false });
    el.addEventListener("touchend", handleTouchEnd, { passive: true });
    el.addEventListener("touchcancel", handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener("touchstart", handleTouchStart);
      el.removeEventListener("touchmove", handleTouchMove);
      el.removeEventListener("touchend", handleTouchEnd);
      el.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [disabled, status, isRefreshingExternal, onRefresh]);

  const progress = Math.min(1, pullDistance / PULL_THRESHOLD);
  const showIndicator = pullDistance > 4 || status === "refreshing" || status === "done";

  return (
    <div ref={containerRef} className="relative flex-1 flex flex-col w-full">
      {/* Floating Mobile Pull-to-Refresh Indicator */}
      <div
        aria-live="polite"
        className="lg:hidden pointer-events-none fixed left-0 right-0 z-40 flex justify-center transition-transform duration-200 ease-out"
        style={{
          top: "4.25rem",
          transform: showIndicator
            ? `translateY(${Math.min(pullDistance * 0.45, 36)}px) scale(${0.85 + progress * 0.15})`
            : "translateY(-48px) scale(0.8)",
          opacity: showIndicator ? Math.max(0.25, Math.min(1, progress * 1.25)) : 0,
        }}
      >
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/90 shadow-lg text-xs font-bold text-slate-800 dark:text-slate-100">
          {status === "refreshing" ? (
            <>
              <RefreshCw className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
              <span>Actualisation des épreuves...</span>
            </>
          ) : status === "done" ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-emerald-700 dark:text-emerald-300">Catalogue à jour</span>
            </>
          ) : status === "ready" ? (
            <>
              <ArrowDown className="w-4 h-4 text-blue-600 dark:text-blue-400 rotate-180 transition-transform duration-200 shrink-0" />
              <span className="text-blue-700 dark:text-blue-300">Relâcher pour actualiser</span>
            </>
          ) : (
            <>
              <ArrowDown
                className="w-4 h-4 text-slate-500 dark:text-slate-400 transition-transform duration-150 shrink-0"
                style={{ transform: `rotate(${Math.round(progress * 180)}deg)` }}
              />
              <span className="text-slate-600 dark:text-slate-300">Tirer pour actualiser</span>
            </>
          )}
        </div>
      </div>

      {/* Main Content Area with subtle rubber-band offset */}
      <div
        className="flex-1 flex flex-col w-full transition-transform duration-200 ease-out"
        style={{
          transform:
            pullDistance > 0
              ? `translateY(${Math.round(pullDistance * 0.42)}px)`
              : "translateY(0px)",
          transitionDuration: isPullingRef.current ? "0ms" : "220ms",
        }}
      >
        {children}
      </div>
    </div>
  );
};
