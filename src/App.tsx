import React, { useState, useEffect, useCallback } from "react";
import { EntryGateway } from "./entry/EntryGateway";
import {
  RevisioSpace,
  getRememberedSpace,
  setRememberedSpace,
  hasActiveFrSession,
  hasActiveEnSession,
} from "./entry/spaceStorage";
import FrSpaceApp from "./fr/App";
import EnSpaceApp from "./en/App";

type RouteTarget =
  | { kind: "entry"; mode: "login" | "register" }
  | { kind: "fr" }
  | { kind: "en" };

function resolveRouteFromPathname(pathname: string): RouteTarget {
  const clean = pathname.toLowerCase();

  const frActive = hasActiveFrSession();
  const enActive = hasActiveEnSession();

  // Strict cross-space guard for non-SuperAdmins:
  // A student or admin authenticated in FR who attempts to open /en is redirected to /fr.
  // A student or admin authenticated in EN who attempts to open /fr is redirected to /en.
  // Only SuperAdministrateur has both frActive and enActive = true and can open both /fr and /en.
  if (clean === "/fr" || clean.startsWith("/fr/")) {
    if (enActive && !frActive) {
      window.history.replaceState(null, "", "/en");
      return { kind: "en" };
    }
    if (!frActive) {
      setRememberedSpace("fr");
      return { kind: "entry", mode: "login" };
    }
    setRememberedSpace("fr");
    return { kind: "fr" };
  }

  if (clean === "/en" || clean.startsWith("/en/")) {
    if (frActive && !enActive) {
      window.history.replaceState(null, "", "/fr");
      return { kind: "fr" };
    }
    if (!enActive) {
      setRememberedSpace("en");
      return { kind: "entry", mode: "login" };
    }
    setRememberedSpace("en");
    return { kind: "en" };
  }

  // Root or /login or /register
  if (frActive && !enActive) {
    window.history.replaceState(null, "", "/fr");
    return { kind: "fr" };
  }
  if (enActive && !frActive) {
    window.history.replaceState(null, "", "/en");
    return { kind: "en" };
  }
  if (frActive && enActive) {
    const preferred = getRememberedSpace();
    window.history.replaceState(null, "", `/${preferred}`);
    return { kind: preferred };
  }

  return {
    kind: "entry",
    mode: clean.includes("register") ? "register" : "login",
  };
}

export default function App() {
  const [route, setRoute] = useState<RouteTarget>(() =>
    resolveRouteFromPathname(window.location.pathname)
  );

  useEffect(() => {
    const handlePopState = () => {
      setRoute(resolveRouteFromPathname(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const handleAuthenticated = useCallback((space: RevisioSpace) => {
    setRememberedSpace(space);
    const targetPath = `/${space}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, "", targetPath);
    }
    setRoute({ kind: space });
  }, []);

  const handleExitToEntry = useCallback(
    (space: RevisioSpace, mode: "login" | "register" = "login") => {
      setRememberedSpace(space);
      const targetPath = mode === "register" ? "/register" : "/login";
      window.history.pushState(null, "", targetPath);
      setRoute({ kind: "entry", mode });
    },
    []
  );

  if (route.kind === "fr") {
    return (
      <FrSpaceApp
        onExitToEntry={(mode) => handleExitToEntry("fr", mode || "login")}
      />
    );
  }

  if (route.kind === "en") {
    return (
      <EnSpaceApp
        onExitToEntry={(mode) => handleExitToEntry("en", mode || "login")}
      />
    );
  }

  return (
    <EntryGateway
      initialMode={route.mode}
      initialSpace={getRememberedSpace()}
      onAuthenticated={handleAuthenticated}
    />
  );
}
