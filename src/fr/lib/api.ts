import {
  User,
  UserRole,
  DocumentModel,
  ContributionModel,
  MatiereModel,
  DashboardStats,
  EpreuveType,
  Semestre,
  DocumentStatut,
  AuditLog,
  UserActivity,
  UserNotification,
} from "../types";

const AUTH_TOKEN_KEY = "revisio_fr_auth_token";
const DEVICE_SESSION_KEY = "revisio_fr_device_session";
const REFRESH_TOKEN_KEY = "revisio_fr_refresh_token";
const DEVICE_ID_KEY = "revisio_fr_device_id";
const SESSION_ID_KEY = "revisio_fr_session_id";
const PERSISTENT_PREF_KEY = "revisio_fr_remember_device";
const CACHED_USER_KEY = "revisio_fr_cached_user_profile";

// Legacy FR keys (for seamless transition of existing Inge1 FR users)
const LEGACY_AUTH_TOKEN_KEY = "isj_auth_token";
const LEGACY_DEVICE_SESSION_KEY = "isj_device_session";
const LEGACY_REFRESH_TOKEN_KEY = "isj_refresh_token";
const LEGACY_DEVICE_ID_KEY = "isj_device_id";
const LEGACY_CACHED_USER_KEY = "isj_cached_user_profile";

const API_BASE = "/api/fr";

export function getOrCreateDeviceId(): string {
  try {
    let deviceId =
      localStorage.getItem(DEVICE_ID_KEY) ||
      localStorage.getItem(LEGACY_DEVICE_ID_KEY);
    if (!deviceId || deviceId.length < 8) {
      deviceId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `fr-dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    }
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
    return deviceId;
  } catch {
    return "fr-web-device-default";
  }
}

export function getStoredCachedUser(): User | null {
  try {
    const raw =
      localStorage.getItem(CACHED_USER_KEY) ||
      sessionStorage.getItem(CACHED_USER_KEY) ||
      localStorage.getItem("revisio_fr_cached_user") ||
      sessionStorage.getItem("revisio_fr_cached_user") ||
      localStorage.getItem(LEGACY_CACHED_USER_KEY) ||
      sessionStorage.getItem(LEGACY_CACHED_USER_KEY) ||
      localStorage.getItem("isj_cached_user") ||
      sessionStorage.getItem("isj_cached_user");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.id && parsed.email) {
        if (parsed.space && parsed.space !== "fr" && parsed.role !== "SuperAdministrateur") {
          return null;
        }
        return { ...parsed, space: "fr" } as User;
      }
    }

    // Seul le SuperAdministrateur a le droit d'accéder aux deux interfaces
    const enRaw =
      localStorage.getItem("revisio_en_cached_user_profile") ||
      sessionStorage.getItem("revisio_en_cached_user_profile") ||
      localStorage.getItem("revisio_en_cached_user") ||
      sessionStorage.getItem("revisio_en_cached_user");
    if (enRaw) {
      const enParsed = JSON.parse(enRaw);
      if (
        enParsed &&
        typeof enParsed === "object" &&
        enParsed.id &&
        enParsed.email &&
        enParsed.role === "SuperAdministrateur"
      ) {
        return { ...enParsed, space: "fr" } as User;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredAccessToken(): string | null {
  try {
    const token =
      localStorage.getItem(AUTH_TOKEN_KEY) ||
      sessionStorage.getItem(AUTH_TOKEN_KEY) ||
      localStorage.getItem(LEGACY_AUTH_TOKEN_KEY) ||
      sessionStorage.getItem(LEGACY_AUTH_TOKEN_KEY) ||
      null;
    if (token && !token.startsWith("en.")) return token;

    const cachedUser = getStoredCachedUser();
    if (cachedUser?.role === "SuperAdministrateur") {
      const enToken =
        localStorage.getItem("revisio_en_auth_token") ||
        sessionStorage.getItem("revisio_en_auth_token") ||
        null;
      if (enToken) return enToken;
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredDeviceSessionToken(): string | null {
  try {
    const token =
      localStorage.getItem(DEVICE_SESSION_KEY) ||
      sessionStorage.getItem(DEVICE_SESSION_KEY) ||
      localStorage.getItem(REFRESH_TOKEN_KEY) ||
      sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
      localStorage.getItem(LEGACY_DEVICE_SESSION_KEY) ||
      sessionStorage.getItem(LEGACY_DEVICE_SESSION_KEY) ||
      localStorage.getItem(LEGACY_REFRESH_TOKEN_KEY) ||
      sessionStorage.getItem(LEGACY_REFRESH_TOKEN_KEY) ||
      null;
    if (token && token.startsWith("en.")) return null;
    return token;
  } catch {
    return null;
  }
}

export function hasStoredSessionCandidate(): boolean {
  return Boolean(
    getStoredAccessToken() ||
      getStoredDeviceSessionToken() ||
      getStoredCachedUser()
  );
}

export function saveClientAuthSession(params: {
  token?: string;
  deviceSessionToken?: string;
  refreshToken?: string;
  deviceId?: string;
  sessionId?: string;
  user?: User | null;
  rememberMe?: boolean;
}): void {
  try {
    const remember =
      params.rememberMe !== undefined
        ? params.rememberMe
        : localStorage.getItem(PERSISTENT_PREF_KEY) !== "false";

    localStorage.setItem(PERSISTENT_PREF_KEY, remember ? "true" : "false");
    const primaryStore = remember ? localStorage : sessionStorage;
    const secondaryStore = remember ? sessionStorage : localStorage;

    if (params.deviceId) {
      localStorage.setItem(DEVICE_ID_KEY, params.deviceId);
    }
    if (params.sessionId) {
      primaryStore.setItem(SESSION_ID_KEY, params.sessionId);
    }
    if (params.token) {
      primaryStore.setItem(AUTH_TOKEN_KEY, params.token);
      secondaryStore.removeItem(AUTH_TOKEN_KEY);
    }
    const sessionToken = params.deviceSessionToken || params.refreshToken;
    if (sessionToken) {
      primaryStore.setItem(DEVICE_SESSION_KEY, sessionToken);
      primaryStore.setItem(REFRESH_TOKEN_KEY, sessionToken);
      secondaryStore.removeItem(DEVICE_SESSION_KEY);
      secondaryStore.removeItem(REFRESH_TOKEN_KEY);
    }
    if (params.user && params.user.id) {
      const serializedUser = JSON.stringify({ ...params.user, space: "fr" });
      primaryStore.setItem(CACHED_USER_KEY, serializedUser);
      primaryStore.setItem("revisio_fr_cached_user", serializedUser);
      secondaryStore.removeItem(CACHED_USER_KEY);
      secondaryStore.removeItem("revisio_fr_cached_user");

      if ((params.user.role as string) === "SuperAdministrateur") {
        const enSerialized = JSON.stringify({ ...params.user, space: "en" });
        primaryStore.setItem("revisio_en_cached_user_profile", enSerialized);
        primaryStore.setItem("revisio_en_cached_user", enSerialized);
        if (params.token && !localStorage.getItem("revisio_en_auth_token")) {
          primaryStore.setItem("revisio_en_auth_token", params.token);
        }
      }
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearClientAuthSession(): void {
  try {
    const keys = [
      AUTH_TOKEN_KEY,
      DEVICE_SESSION_KEY,
      REFRESH_TOKEN_KEY,
      SESSION_ID_KEY,
      CACHED_USER_KEY,
      "revisio_fr_cached_user",
      LEGACY_AUTH_TOKEN_KEY,
      LEGACY_DEVICE_SESSION_KEY,
      LEGACY_REFRESH_TOKEN_KEY,
      LEGACY_CACHED_USER_KEY,
      "isj_cached_user",
      "revisio_en_auth_token",
      "revisio_en_device_session",
      "revisio_en_refresh_token",
      "revisio_en_session_id",
      "revisio_en_cached_user_profile",
      "revisio_en_cached_user",
    ];
    for (const k of keys) {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

function syncRotatedTokensFromHeaders(res: Response): void {
  try {
    const revoked = res.headers.get("X-Session-Revoked");
    if (revoked === "true") {
      clearClientAuthSession();
      return;
    }
    const renewedAccess = res.headers.get("X-Renewed-Access-Token");
    const rotatedSession = res.headers.get("X-Rotated-Device-Session");
    const deviceId = res.headers.get("X-Device-Id");
    const sessionId = res.headers.get("X-Session-Id");

    if (renewedAccess || rotatedSession || deviceId || sessionId) {
      saveClientAuthSession({
        token: renewedAccess || undefined,
        deviceSessionToken: rotatedSession || undefined,
        deviceId: deviceId || undefined,
        sessionId: sessionId || undefined,
      });
    }
  } catch {
    // Ignore header inspection errors
  }
}

export const getAuthHeader = (): Record<string, string> => {
  const headers: Record<string, string> = {
    "X-Device-Id": getOrCreateDeviceId(),
    "X-Revisio-Space": "fr",
  };
  const token = getStoredAccessToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const deviceSession = getStoredDeviceSessionToken();
  if (deviceSession) {
    headers["X-Device-Session"] = deviceSession;
  }
  return headers;
};

let inFlightSessionRefresh: Promise<User | null> | null = null;

async function ensureRefreshedSessionOnce(): Promise<User | null> {
  if (!inFlightSessionRefresh) {
    inFlightSessionRefresh = refreshSessionApi().finally(() => {
      inFlightSessionRefresh = null;
    });
  }
  return inFlightSessionRefresh;
}

export async function fetchWithAuthRetry(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const buildInit = (): RequestInit => ({
    ...init,
    credentials: "include",
    headers: {
      ...(init?.headers || {}),
      ...getAuthHeader(),
    },
  });

  let res = await fetch(input, buildInit());
  syncRotatedTokensFromHeaders(res);

  if (res.status === 401 && hasStoredSessionCandidate()) {
    const refreshed = await ensureRefreshedSessionOnce();
    if (refreshed) {
      res = await fetch(input, buildInit());
      syncRotatedTokensFromHeaders(res);
    }
  }

  return res;
}

async function parseJsonResponse<T = any>(
  res: Response,
  defaultErrorMessage = "Erreur de communication avec le serveur"
): Promise<T> {
  syncRotatedTokensFromHeaders(res);

  const contentType = res.headers.get("content-type") || "";
  let data: any = null;

  if (contentType.includes("application/json")) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } else {
    const rawText = await res.text().catch(() => "");
    const cleanText = rawText.replace(/<[^>]*>?/gm, "").trim();
    if (!res.ok) {
      throw new Error(cleanText || `${defaultErrorMessage} (Code HTTP ${res.status})`);
    }
    if (cleanText) {
      throw new Error(`Réponse inattendue du serveur (${res.status}). Veuillez réessayer.`);
    }
  }

  if (!res.ok) {
    let detailedMsg = data?.message;
    if (data?.details && typeof data.details === "object") {
      const fieldErrors = data.details.fieldErrors;
      const formErrors = data.details.formErrors;
      const firstFieldErr =
        fieldErrors && typeof fieldErrors === "object"
          ? Object.values(fieldErrors)
              .flat()
              .find((m): m is string => typeof m === "string" && m.length > 0)
          : undefined;
      const firstFormErr =
        Array.isArray(formErrors)
          ? formErrors.find((m): m is string => typeof m === "string" && m.length > 0)
          : undefined;
      if (firstFieldErr) {
        detailedMsg = firstFieldErr;
      } else if (firstFormErr && (!detailedMsg || detailedMsg === "Données invalides.")) {
        detailedMsg = firstFormErr;
      }
    }
    throw new Error(detailedMsg || `${defaultErrorMessage} (Code HTTP ${res.status})`);
  }

  if (data === null || data === undefined) {
    throw new Error("Réponse serveur vide. Veuillez recharger la page et réessayer.");
  }

  return data as T;
}

export async function loginApi(
  email: string,
  motDePasse: string,
  masterKey?: string,
  rememberMe = true
) {
  const deviceId = getOrCreateDeviceId();
  const payload: Record<string, any> = {
    email: email.trim().toLowerCase(),
    motDePasse,
  };
  if (masterKey) payload.masterKey = masterKey;

  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-Device-Id": deviceId,
      "X-Revisio-Space": "fr",
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{
    token: string;
    refreshToken?: string;
    deviceSessionToken?: string;
    deviceId?: string;
    sessionId?: string;
    user: User;
    message?: string;
  }>(res, "Échec de connexion.");
  if (!data || typeof data !== "object" || !data.user || !data.token) {
    throw new Error(data?.message || "Données de connexion incomplètes reçues du serveur.");
  }
  saveClientAuthSession({
    token: data.token,
    deviceSessionToken: data.deviceSessionToken || data.refreshToken,
    deviceId: data.deviceId || deviceId,
    sessionId: data.sessionId,
    user: data.user,
    rememberMe,
  });
  return data;
}

export async function forgotPasswordApi(payload: {
  email?: string;
  telephone?: string;
}): Promise<{ message: string; telephone?: string }> {
  const res = await fetch(`${API_BASE}/auth/forgot-password`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Revisio-Space": "fr" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, "Impossible d'envoyer le code de vérification.");
}

export async function resetPasswordApi(payload: {
  email?: string;
  telephone?: string;
  code: string;
  nouveauMotDePasse: string;
}): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/auth/reset-password`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Revisio-Space": "fr" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, "Impossible de réinitialiser le mot de passe.");
}

export async function verifyResetCodeApi(payload: {
  email?: string;
  telephone?: string;
  code: string;
}): Promise<{
  valid: boolean;
  resetToken: string;
  email?: string;
  telephone?: string;
  message: string;
}> {
  const res = await fetch(`${API_BASE}/auth/verify-reset-code`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Revisio-Space": "fr" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, "Code de vérification invalide ou expiré.");
}

export async function registerApi(
  nom: string,
  prenom: string,
  email: string,
  motDePasse: string,
  _role: string,
  _masterKey?: string,
  telephone?: string,
  rememberMe = true
) {
  const deviceId = getOrCreateDeviceId();
  const payload: Record<string, any> = {
    nom: nom.trim(),
    prenom: prenom.trim(),
    email: email.trim().toLowerCase(),
    motDePasse,
    role: "Etudiant",
  };
  if (telephone && telephone.trim()) {
    payload.telephone = telephone.trim();
  }

  const res = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-Device-Id": deviceId,
      "X-Revisio-Space": "fr",
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{
    token: string;
    refreshToken?: string;
    deviceSessionToken?: string;
    deviceId?: string;
    sessionId?: string;
    user: User;
    message?: string;
  }>(res, "Échec de l'inscription.");
  if (!data || typeof data !== "object" || !data.user || !data.token) {
    throw new Error(data?.message || "Compte créé mais session invalide reçues du serveur.");
  }
  saveClientAuthSession({
    token: data.token,
    deviceSessionToken: data.deviceSessionToken || data.refreshToken,
    deviceId: data.deviceId || deviceId,
    sessionId: data.sessionId,
    user: data.user,
    rememberMe,
  });
  return data;
}

export async function refreshSessionApi(): Promise<User | null> {
  try {
    const deviceSessionToken = getStoredDeviceSessionToken();
    const deviceId = getOrCreateDeviceId();
    const cachedUser = getStoredCachedUser();
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeader(),
      },
      body: JSON.stringify({
        deviceSessionToken: deviceSessionToken || undefined,
        refreshToken: deviceSessionToken || undefined,
        deviceId,
        userId: cachedUser?.id || undefined,
      }),
    });
    syncRotatedTokensFromHeaders(res);
    if (!res.ok) {
      return getStoredCachedUser();
    }
    const data = await parseJsonResponse<{
      token: string;
      refreshToken?: string;
      deviceSessionToken?: string;
      deviceId?: string;
      sessionId?: string;
      user: User;
    }>(res, "Session expirée");

    if (data?.user && data?.token) {
      saveClientAuthSession({
        token: data.token,
        deviceSessionToken: data.deviceSessionToken || data.refreshToken,
        deviceId: data.deviceId || deviceId,
        sessionId: data.sessionId,
        user: data.user,
      });
      return data.user;
    }
    return getStoredCachedUser();
  } catch {
    return getStoredCachedUser();
  }
}

export async function getMeApi(): Promise<User | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      credentials: "include",
      headers: { ...getAuthHeader() },
    });
    syncRotatedTokensFromHeaders(res);

    if (res.ok) {
      const data = await parseJsonResponse<{
        user: User;
        token?: string;
        deviceSessionToken?: string;
        deviceId?: string;
        sessionId?: string;
      }>(res, "Erreur session");
      if (data?.user) {
        saveClientAuthSession({
          token: data.token,
          deviceSessionToken: data.deviceSessionToken,
          deviceId: data.deviceId,
          sessionId: data.sessionId,
          user: data.user,
        });
        return data.user as User;
      }
    }

    if (res.status === 401 && hasStoredSessionCandidate()) {
      const refreshedUser = await refreshSessionApi();
      if (refreshedUser) return refreshedUser;
    }

    return getStoredCachedUser();
  } catch {
    return getStoredCachedUser();
  }
}

export async function logoutApi(): Promise<void> {
  try {
    await fetch(`${API_BASE}/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: { ...getAuthHeader() },
    });
  } catch {
    // La déconnexion locale prime
  } finally {
    clearClientAuthSession();
  }
}

export interface ActiveDeviceSessionInfo {
  sessionId: string;
  deviceId: string;
  deviceName: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  persistent: boolean;
  isCurrentDevice: boolean;
}

export async function getActiveDeviceSessionsApi(): Promise<ActiveDeviceSessionInfo[]> {
  try {
    const res = await fetch(`${API_BASE}/auth/sessions`, {
      credentials: "include",
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) return [];
    const data = await parseJsonResponse<{ sessions: ActiveDeviceSessionInfo[] }>(
      res,
      "Impossible de charger les sessions."
    );
    return Array.isArray(data?.sessions) ? data.sessions : [];
  } catch {
    return [];
  }
}

export async function revokeDeviceSessionApi(sessionId: string): Promise<{
  revokedSessionId: string;
  revokedCurrentDevice: boolean;
  message: string;
}> {
  const res = await fetch(`${API_BASE}/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    credentials: "include",
    headers: { ...getAuthHeader() },
  });
  return parseJsonResponse(res, "Impossible de déconnecter cet appareil.");
}

export async function logoutAllDevicesApi(keepCurrentDevice = true): Promise<{
  revokedCount: number;
  message: string;
}> {
  const res = await fetch(`${API_BASE}/auth/logout-all`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify({ keepCurrentDevice }),
  });
  return parseJsonResponse(res, "Impossible de déconnecter les autres appareils.");
}

export async function updateUserProfileApi(data: {
  nom?: string;
  prenom?: string;
  email?: string;
  telephone?: string | null;
  nouveauMotDePasse?: string;
  currentMotDePasse?: string;
}) {
  const res = await fetch(`${API_BASE}/users/profile`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify(data),
  });
  return parseJsonResponse(res, "Impossible de mettre à jour le profil.");
}

export async function sendContactMessageApi(contactData: {
  nom: string;
  email: string;
  sujet: string;
  message: string;
  categorie?: string;
}) {
  const res = await fetch(`${API_BASE}/contact`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Revisio-Space": "fr" },
    body: JSON.stringify(contactData),
  });
  return parseJsonResponse(res, "Impossible d'envoyer le message.");
}

export async function downloadFeedbackApi(): Promise<{ blob: Blob; filename: string } | null> {
  try {
    const res = await fetch(`${API_BASE}/contact/feedback`, {
      credentials: "include",
      headers: { ...getAuthHeader() },
    });
    syncRotatedTokensFromHeaders(res);
    if (!res.ok) return null;
    const blob = await res.blob();
    const disposition = res.headers.get("Content-Disposition") ?? "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    return { blob, filename: match?.[1] ?? "retours-utilisateurs-fr.json" };
  } catch {
    return null;
  }
}

export async function getSubjectsApi(): Promise<MatiereModel[]> {
  const res = await fetch(`${API_BASE}/subjects`, {
    credentials: "include",
    headers: { "X-Revisio-Space": "fr" },
  });
  return parseJsonResponse<MatiereModel[]>(res, "Impossible de charger les matières.");
}

export async function getDocumentsApi(params?: {
  search?: string;
  matiere?: string;
  semestre?: string;
  typeEpreuve?: string;
  anneeAcademique?: string;
  statut?: string;
}): Promise<DocumentModel[]> {
  const url = new URL(`${API_BASE}/documents`, window.location.origin);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value && value !== "Tous" && value !== "Toutes") {
        url.searchParams.append(key, value);
      }
    });
  }
  const res = await fetch(url.toString(), {
    credentials: "include",
    headers: { "X-Revisio-Space": "fr" },
  });
  return parseJsonResponse<DocumentModel[]>(res, "Impossible de charger les épreuves.");
}

export async function getHiddenDocumentsApi(): Promise<DocumentModel[]> {
  const res = await fetch(`${API_BASE}/documents/hidden`, {
    credentials: "include",
    headers: { ...getAuthHeader() },
  });
  return parseJsonResponse<DocumentModel[]>(res, "Impossible de charger les épreuves masquées.");
}

export async function setDocumentVisibilityApi(id: string, visible: boolean) {
  const res = await fetch(`${API_BASE}/documents/${id}/visibility`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...getAuthHeader() },
    body: JSON.stringify({ visible }),
  });
  return parseJsonResponse(res, "Impossible de modifier la visibilité de cette épreuve.");
}

export interface DocumentSearchPage {
  data: DocumentModel[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SearchSuggestion {
  id: string;
  titre: string;
  matiere: string;
  typeEpreuve: string;
  semestre: string;
  anneeAcademique: string;
  fichierUrl: string;
  score: number;
}

const buildDocumentSearchUrl = (params: {
  search?: string;
  matiere?: string;
  semestre?: string;
  typeEpreuve?: string;
  anneeAcademique?: string;
  statut?: string;
  page?: number;
  pageSize?: number;
}) => {
  const url = new URL(`${API_BASE}/documents/search`, window.location.origin);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "" && value !== "Tous" && value !== "Toutes") {
        url.searchParams.append(key, String(value));
      }
    });
  }
  return url;
};

export async function searchDocumentsApi(params: {
  search?: string;
  matiere?: string;
  semestre?: string;
  typeEpreuve?: string;
  anneeAcademique?: string;
  statut?: string;
  page?: number;
  pageSize?: number;
} = {}): Promise<DocumentSearchPage> {
  const url = buildDocumentSearchUrl(params);
  const res = await fetch(url.toString(), {
    credentials: "include",
    headers: { "X-Revisio-Space": "fr" },
  });
  return parseJsonResponse<DocumentSearchPage>(res, "Impossible d'effectuer la recherche.");
}

export async function suggestDocumentsApi(q: string, limit = 6): Promise<SearchSuggestion[]> {
  const url = new URL(`${API_BASE}/documents/suggest`, window.location.origin);
  url.searchParams.append("q", q);
  url.searchParams.append("limit", String(limit));
  const res = await fetch(url.toString(), {
    credentials: "include",
    headers: { "X-Revisio-Space": "fr" },
  });
  if (!res.ok) return [];
  const data = await parseJsonResponse<{ data: SearchSuggestion[] }>(res, "").catch(() => null);
  return data?.data ?? [];
}

export async function downloadDocumentFileApi(
  id: string,
  options?: { isContribution?: boolean }
): Promise<{ blob: Blob; filename: string; telechargementsCount?: number }> {
  const endpoint = options?.isContribution
    ? `${API_BASE}/contributions/${id}/download`
    : `${API_BASE}/documents/${id}/download`;

  const doFetch = () =>
    fetch(endpoint, {
      credentials: "include",
      headers: { ...getAuthHeader() },
    });

  let res = await doFetch();

  if (res.status === 401 && getStoredDeviceSessionToken()) {
    const refreshed = await refreshSessionApi();
    if (refreshed) {
      res = await doFetch();
    }
  }

  syncRotatedTokensFromHeaders(res);

  if (!res.ok) {
    let errMsg = "Impossible de récupérer le document. Veuillez vérifier votre connexion et réessayer.";
    try {
      const errJson = await res.json();
      if (errJson?.message) errMsg = errJson.message;
    } catch {
      // Ignore JSON parse error
    }
    throw new Error(errMsg);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match =
    /filename\*=UTF-8''([^;]+)/i.exec(disposition) ?? /filename="?([^";]+)"?/i.exec(disposition);
  const countHeader = res.headers.get("X-Document-Downloads-Count");
  const parsedCount = countHeader !== null ? Number(countHeader) : NaN;
  return {
    blob,
    filename: match ? decodeURIComponent(match[1]) : "epreuve.pdf",
    telechargementsCount: Number.isFinite(parsedCount) ? parsedCount : undefined,
  };
}

export async function getDocumentByIdApi(id: string): Promise<DocumentModel> {
  const res = await fetch(`${API_BASE}/documents/${id}`, {
    credentials: "include",
    headers: { "X-Revisio-Space": "fr" },
  });
  return parseJsonResponse<DocumentModel>(res, "Épreuve non trouvée.");
}

export async function submitContributionApi(payload: {
  utilisateurId?: string;
  utilisateurNom?: string;
  utilisateurEmail?: string;
  anneeAcademique?: string;
  matiere?: string;
  semestre?: Semestre;
  typeEpreuve?: EpreuveType;
  titre?: string;
  commentaire?: string;
  fichierUrl: string;
  fichierNom: string;
}) {
  const res = await fetch(`${API_BASE}/contributions`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, "Échec de l'envoi de la contribution.");
}

export async function getContributionsApi(statut?: DocumentStatut): Promise<ContributionModel[]> {
  const url = new URL(`${API_BASE}/contributions`, window.location.origin);
  if (statut) url.searchParams.append("statut", statut);
  const res = await fetch(url.toString(), {
    credentials: "include",
    headers: { ...getAuthHeader() },
  });
  return parseJsonResponse<ContributionModel[]>(res, "Impossible de charger les contributions.");
}

export async function approveContributionApi(
  id: string,
  data: {
    titre: string;
    matiere: string;
    semestre: Semestre;
    typeEpreuve: EpreuveType;
    anneeAcademique: string;
  }
) {
  const res = await fetch(`${API_BASE}/contributions/${id}/approve`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify(data),
  });
  return parseJsonResponse(res, "Impossible d'approuver le document.");
}

export async function rejectContributionApi(id: string) {
  const res = await fetch(`${API_BASE}/contributions/${id}/reject`, {
    method: "POST",
    credentials: "include",
    headers: { ...getAuthHeader() },
  });
  return parseJsonResponse(res, "Impossible de refuser le document.");
}

export async function deleteDocumentApi(id: string) {
  const res = await fetch(`${API_BASE}/documents/${id}`, {
    method: "DELETE",
    credentials: "include",
    headers: { ...getAuthHeader() },
  });
  return parseJsonResponse(res, "Impossible de supprimer le document.");
}

export async function updateDocumentApi(
  id: string,
  data: Partial<DocumentModel>
) {
  const res = await fetch(`${API_BASE}/documents/${id}`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify(data),
  });
  return parseJsonResponse(res, "Impossible de mettre à jour le document.");
}

export async function getAuditLogsApi(params?: {
  adminId?: string;
  action?: string;
  search?: string;
}): Promise<AuditLog[]> {
  const query = new URLSearchParams();
  if (params?.adminId) query.set("adminId", params.adminId);
  if (params?.action) query.set("action", params.action);
  if (params?.search) query.set("search", params.search);

  const res = await fetchWithAuthRetry(`${API_BASE}/admin/audit-logs?${query.toString()}`);
  return parseJsonResponse<AuditLog[]>(res, "Impossible de récupérer le journal d'audit.");
}

export interface AdminUserDetails {
  user: User;
  lastSignInAt: string | null;
  lastLogins: UserActivity[];
  favoriteIds: string[];
  favoriteDocuments: DocumentModel[];
  pendingContributions: ContributionModel[];
  allContributions: ContributionModel[];
  recentActivities: UserActivity[];
}

export async function getUsersApi(): Promise<User[]> {
  const res = await fetchWithAuthRetry(`${API_BASE}/admin/users`);
  return parseJsonResponse<User[]>(res, "Impossible de récupérer la liste des utilisateurs.");
}

export async function getUserDetailsApi(userId: string): Promise<AdminUserDetails> {
  const res = await fetchWithAuthRetry(`${API_BASE}/admin/users/${userId}/details`);
  return parseJsonResponse<AdminUserDetails>(res, "Impossible de récupérer les détails de l'utilisateur.");
}

export async function createAdminUserApi(userData: {
  nom: string;
  prenom: string;
  email: string;
  role?: UserRole;
  telephone?: string | null;
}): Promise<{ message: string; user: User }> {
  const res = await fetchWithAuthRetry(`${API_BASE}/admin/users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(userData),
  });
  return parseJsonResponse(res, "Impossible de créer l'administrateur.");
}

export async function deleteUserApi(userId: string): Promise<{ message: string }> {
  const res = await fetchWithAuthRetry(`${API_BASE}/admin/users/${userId}`, {
    method: "DELETE",
  });
  return parseJsonResponse(res, "Impossible de supprimer le compte.");
}

export async function updateUserRoleApi(userId: string, role: UserRole): Promise<{ message: string; user: User }> {
  const res = await fetchWithAuthRetry(`${API_BASE}/admin/users/${userId}/role`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ role }),
  });
  return parseJsonResponse(res, "Impossible de modifier le rôle.");
}

export async function getAdminStatsApi(): Promise<DashboardStats> {
  const res = await fetchWithAuthRetry(`${API_BASE}/admin/stats`);
  return parseJsonResponse<DashboardStats>(res, "Impossible de charger les statistiques.");
}

export interface DailyAnalyticsPoint {
  dateIso: string;
  label: string;
  fullLabel: string;
  downloads: number;
  contributions: number;
  logins: number;
  uniqueUsers: number;
  connectedUsersList?: string[];
  downloadedDocsList?: string[];
  contributedDocsList?: string[];
}

export interface ContributionActivityEvent {
  id: string;
  userId: string;
  userNom: string;
  userEmail: string;
  userRole: string;
  actionType: string;
  description: string;
  targetId?: string;
  targetTitle?: string;
  matiere?: string;
  typeEpreuve?: string;
  statut?: string;
  timestamp: string;
}

export interface AdminDailyAnalyticsResponse {
  dailySeries: DailyAnalyticsPoint[];
  downloadEvents: UserActivity[];
  loginEvents: UserActivity[];
  contributionEvents: ContributionActivityEvent[];
}

export async function getAdminDailyAnalyticsApi(days = 30): Promise<AdminDailyAnalyticsResponse> {
  const res = await fetchWithAuthRetry(`${API_BASE}/admin/daily-analytics?days=${days}`);
  return parseJsonResponse<AdminDailyAnalyticsResponse>(
    res,
    "Impossible de charger l'évolution quotidienne."
  );
}

export interface UserActivityPage {
  data: UserActivity[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts?: { download: number; submit: number; moderation: number };
}

const EMPTY_ACTIVITY_PAGE: UserActivityPage = {
  data: [],
  total: 0,
  page: 1,
  pageSize: 50,
  totalPages: 0,
  counts: { download: 0, submit: 0, moderation: 0 },
};

export async function getUserActivitiesApi(queryString: string): Promise<UserActivityPage> {
  const res = await fetchWithAuthRetry(`${API_BASE}/activities?${queryString}`);
  const pageData = await parseJsonResponse<UserActivityPage>(
    res,
    "Impossible de charger le journal d'activité."
  );
  return pageData ? { ...EMPTY_ACTIVITY_PAGE, ...pageData } : EMPTY_ACTIVITY_PAGE;
}

export async function downloadGlobalActivitiesPdfApi(
  queryString = ""
): Promise<{ blob: Blob; filename: string }> {
  const url = queryString
    ? `${API_BASE}/activities/export-pdf?${queryString}`
    : `${API_BASE}/activities/export-pdf`;
  const res = await fetchWithAuthRetry(url);
  syncRotatedTokensFromHeaders(res);

  if (!res.ok) {
    let errMsg = "Impossible de générer le rapport PDF du journal global.";
    try {
      const errJson = await res.json();
      if (errJson?.message) errMsg = errJson.message;
    } catch {
      // Ignore JSON parse error
    }
    throw new Error(errMsg);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match =
    /filename\*=UTF-8''([^;]+)/i.exec(disposition) ?? /filename="?([^";]+)"?/i.exec(disposition);
  const dateStr = new Date().toISOString().slice(0, 10);
  return {
    blob,
    filename: match ? decodeURIComponent(match[1]) : `journal_global_activites_fr_${dateStr}.pdf`,
  };
}

export async function logUserActivityApi(activityData: {
  actionType: string;
  description: string;
  targetId?: string;
  targetTitle?: string;
  customUser?: { id: string; nom: string; prenom: string; email: string; role: string };
}): Promise<UserActivity | null> {
  try {
    const res = await fetch(`${API_BASE}/activities`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeader(),
      },
      body: JSON.stringify(activityData),
    });
    if (!res.ok) return null;
    return await parseJsonResponse<UserActivity>(res, "").catch(() => null);
  } catch {
    return null;
  }
}

export async function getUserNotificationsApi(currentUser?: User | null): Promise<UserNotification[]> {
  try {
    const headers: Record<string, string> = { ...getAuthHeader() };
    if (currentUser) {
      headers["x-user-id"] = currentUser.id;
      headers["x-user-role"] = currentUser.role;
    }

    const res = await fetch(`${API_BASE}/notifications`, { credentials: "include", headers });
    if (!res.ok) return [];
    return (await parseJsonResponse<UserNotification[]>(res, "").catch(() => null)) ?? [];
  } catch {
    return [];
  }
}

export async function markNotificationAsReadApi(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/notifications/${id}/read`, {
    method: "PUT",
    credentials: "include",
    headers: { ...getAuthHeader() },
  });
  syncRotatedTokensFromHeaders(res);
  if (!res.ok) throw new Error("Impossible de marquer la notification comme lue.");
}

export async function markAllNotificationsAsReadApi(currentUser?: User | null): Promise<void> {
  const headers: Record<string, string> = { ...getAuthHeader() };
  if (currentUser) {
    headers["x-user-id"] = currentUser.id;
    headers["x-user-role"] = currentUser.role;
  }

  const res = await fetch(`${API_BASE}/notifications/read-all`, {
    method: "PUT",
    credentials: "include",
    headers,
  });
  syncRotatedTokensFromHeaders(res);
  if (!res.ok) throw new Error("Impossible de marquer toutes les notifications comme lues.");
}

export async function deleteNotificationApi(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/notifications/${id}`, {
    method: "DELETE",
    credentials: "include",
    headers: { ...getAuthHeader() },
  });
  syncRotatedTokensFromHeaders(res);
  if (!res.ok) throw new Error("Impossible de supprimer la notification.");
}

export async function clearAllNotificationsApi(currentUser?: User | null): Promise<void> {
  const headers: Record<string, string> = { ...getAuthHeader() };
  if (currentUser) {
    headers["x-user-id"] = currentUser.id;
    headers["x-user-role"] = currentUser.role;
  }

  const res = await fetch(`${API_BASE}/notifications`, {
    method: "DELETE",
    credentials: "include",
    headers,
  });
  syncRotatedTokensFromHeaders(res);
  if (!res.ok) throw new Error("Impossible d'effacer les notifications.");
}

export async function getUserFavoritesApi(): Promise<string[]> {
  if (!hasStoredSessionCandidate()) return [];
  try {
    const res = await fetch(`${API_BASE}/users/favorites`, {
      credentials: "include",
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) return [];
    const data = await parseJsonResponse<{ favorites?: string[] }>(res, "").catch(() => null);
    return Array.isArray(data?.favorites) ? data.favorites : [];
  } catch {
    return [];
  }
}

export async function toggleUserFavoriteApi(documentId: string): Promise<{ favorites: string[]; isFavorite: boolean }> {
  const res = await fetch(`${API_BASE}/users/favorites/toggle`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify({ documentId }),
  });
  return parseJsonResponse(res, "Impossible de modifier les favoris.");
}
