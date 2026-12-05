export type RevisioSpace = "fr" | "en";

export const SELECTED_SPACE_STORAGE_KEY = "revisio_selected_space";

export function getRememberedSpace(): RevisioSpace {
  try {
    const val = localStorage.getItem(SELECTED_SPACE_STORAGE_KEY);
    if (val === "en" || val === "fr") {
      return val;
    }
  } catch {}
  return "fr";
}

export function setRememberedSpace(space: RevisioSpace): void {
  try {
    localStorage.setItem(SELECTED_SPACE_STORAGE_KEY, space);
  } catch {}
}

/**
 * Checks whether the currently stored user profile in either space is a SuperAdministrateur.
 * Only SuperAdministrateur is allowed to access both Inge1 FR and Inge1 EN interfaces.
 */
export function isActiveSuperAdmin(): boolean {
  try {
    const keys = [
      "revisio_fr_cached_user_profile",
      "revisio_fr_cached_user",
      "revisio_en_cached_user_profile",
      "revisio_en_cached_user",
      "isj_cached_user_profile",
      "isj_cached_user",
    ];
    for (const k of keys) {
      const raw = localStorage.getItem(k) || sessionStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id && parsed.email && parsed.role === "SuperAdministrateur") {
        return true;
      }
    }
  } catch {}
  return false;
}

/**
 * Checks whether there is an active client session in the FR space (`revisio_fr_*`),
 * or if the current authenticated user is a SuperAdministrateur.
 */
export function hasActiveFrSession(): boolean {
  try {
    if (isActiveSuperAdmin()) return true;

    const token =
      localStorage.getItem("revisio_fr_auth_token") ||
      sessionStorage.getItem("revisio_fr_auth_token") ||
      localStorage.getItem("revisio_fr_device_session") ||
      sessionStorage.getItem("revisio_fr_device_session") ||
      localStorage.getItem("isj_auth_token") ||
      sessionStorage.getItem("isj_auth_token") ||
      localStorage.getItem("isj_device_session") ||
      sessionStorage.getItem("isj_device_session");
    if (token && !token.startsWith("en.")) return true;

    const cachedRaw =
      localStorage.getItem("revisio_fr_cached_user_profile") ||
      sessionStorage.getItem("revisio_fr_cached_user_profile") ||
      localStorage.getItem("revisio_fr_cached_user") ||
      sessionStorage.getItem("revisio_fr_cached_user") ||
      localStorage.getItem("isj_cached_user_profile") ||
      sessionStorage.getItem("isj_cached_user_profile") ||
      localStorage.getItem("isj_cached_user") ||
      sessionStorage.getItem("isj_cached_user");
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (parsed && parsed.id && parsed.email && parsed.space !== "en") {
        return true;
      }
    }
  } catch {}
  return false;
}

/**
 * Checks whether there is an active client session in the EN space (`revisio_en_*`),
 * or if the current authenticated user is a SuperAdministrateur.
 */
export function hasActiveEnSession(): boolean {
  try {
    if (isActiveSuperAdmin()) return true;

    const token =
      localStorage.getItem("revisio_en_auth_token") ||
      sessionStorage.getItem("revisio_en_auth_token") ||
      localStorage.getItem("revisio_en_device_session") ||
      sessionStorage.getItem("revisio_en_device_session");
    if (token && !token.startsWith("fr.")) return true;

    const cachedRaw =
      localStorage.getItem("revisio_en_cached_user_profile") ||
      sessionStorage.getItem("revisio_en_cached_user_profile") ||
      localStorage.getItem("revisio_en_cached_user") ||
      sessionStorage.getItem("revisio_en_cached_user");
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (parsed && parsed.id && parsed.email && parsed.space !== "fr") {
        return true;
      }
    }
  } catch {}
  return false;
}

/**
 * Returns the space in which the user currently has an active session, if any.
 */
export function getAuthenticatedSpace(): RevisioSpace | null {
  const frActive = hasActiveFrSession();
  const enActive = hasActiveEnSession();
  if (frActive && !enActive) return "fr";
  if (enActive && !frActive) return "en";
  if (frActive && enActive) {
    return getRememberedSpace();
  }
  return null;
}

/**
 * Saves an authenticated user + token + device session strictly into the target space's isolated storage keys.
 * If the user is a SuperAdministrateur, also synchronizes their SuperAdmin profile to the other space so they
 * can connect to and switch between both interfaces seamlessly.
 */
export function saveSpaceSession(
  space: RevisioSpace,
  payload: {
    token?: string | null;
    deviceSessionToken?: string | null;
    refreshToken?: string | null;
    deviceId?: string | null;
    sessionId?: string | null;
    user?: any;
    rememberMe?: boolean;
  }
): void {
  const tokenKey = `revisio_${space}_auth_token`;
  const deviceSessionKey = `revisio_${space}_device_session`;
  const refreshTokenKey = `revisio_${space}_refresh_token`;
  const deviceIdKey = `revisio_${space}_device_id`;
  const sessionIdKey = `revisio_${space}_session_id`;
  const rememberKey = `revisio_${space}_remember_device`;
  const userProfileKey = `revisio_${space}_cached_user_profile`;
  const userKey = `revisio_${space}_cached_user`;

  try {
    const remember = payload.rememberMe !== false;
    localStorage.setItem(rememberKey, remember ? "true" : "false");

    if (payload.token) {
      localStorage.setItem(tokenKey, payload.token);
      sessionStorage.setItem(tokenKey, payload.token);
    }
    const devToken = payload.deviceSessionToken || payload.refreshToken;
    if (devToken) {
      localStorage.setItem(deviceSessionKey, devToken);
      sessionStorage.setItem(deviceSessionKey, devToken);
      localStorage.setItem(refreshTokenKey, devToken);
      sessionStorage.setItem(refreshTokenKey, devToken);
    }
    if (payload.deviceId) {
      localStorage.setItem(deviceIdKey, payload.deviceId);
    }
    if (payload.sessionId) {
      localStorage.setItem(sessionIdKey, payload.sessionId);
      sessionStorage.setItem(sessionIdKey, payload.sessionId);
    }
    if (payload.user) {
      const serialized = JSON.stringify({ ...payload.user, space });
      localStorage.setItem(userProfileKey, serialized);
      sessionStorage.setItem(userProfileKey, serialized);
      localStorage.setItem(userKey, serialized);
      sessionStorage.setItem(userKey, serialized);

      if (payload.user.role === "SuperAdministrateur") {
        const otherSpace: RevisioSpace = space === "fr" ? "en" : "fr";
        const otherSerialized = JSON.stringify({ ...payload.user, space: otherSpace });
        localStorage.setItem(`revisio_${otherSpace}_cached_user_profile`, otherSerialized);
        sessionStorage.setItem(`revisio_${otherSpace}_cached_user_profile`, otherSerialized);
        localStorage.setItem(`revisio_${otherSpace}_cached_user`, otherSerialized);
        sessionStorage.setItem(`revisio_${otherSpace}_cached_user`, otherSerialized);
        if (payload.token && !localStorage.getItem(`revisio_${otherSpace}_auth_token`)) {
          localStorage.setItem(`revisio_${otherSpace}_auth_token`, payload.token);
          sessionStorage.setItem(`revisio_${otherSpace}_auth_token`, payload.token);
        }
      }
    }
  } catch {}
}
