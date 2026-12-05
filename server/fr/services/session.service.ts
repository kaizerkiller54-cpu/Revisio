import { createHash, randomBytes, randomUUID, timingSafeEqual } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env, isMockSupabase } from "../config/env";
import { forbidden } from "../utils/errors";
import { supabaseAdmin } from "./supabase";

export interface DeviceSessionRecord {
  sessionId: string;
  userId: string;
  space: "fr";
  deviceId: string;
  deviceName: string;
  userAgent: string;
  ipAddress: string;
  tokenHash: string;
  previousTokenHash?: string | null;
  rotatedAt?: string | null;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  persistent: boolean;
  revokedAt?: string | null;
  explicitlyRevoked?: boolean;
}

export interface PublicDeviceSessionInfo {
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

const PERSISTENT_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const EPHEMERAL_TTL_MS = 24 * 60 * 60 * 1000;
const ROTATION_INTERVAL_MS = 15 * 60 * 1000;
const ROTATION_GRACE_MS = 60 * 1000;
const MAX_SESSIONS_PER_USER = 15;

export const COOKIE_SESSION_NAME = "revisio_fr_session";
export const COOKIE_ACCESS_NAME = "revisio_fr_access";
export const COOKIE_DEVICE_NAME = "revisio_fr_device_id";
// Support lecture legacy cookie uniquement pour les sessions FR existantes
const LEGACY_COOKIE_SESSION_NAME = "revisio_session";
const LEGACY_COOKIE_ACCESS_NAME = "revisio_access";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), ".data")
  : path.join(process.cwd(), ".data");
const SESSIONS_FILE = path.join(DATA_DIR, "fr-device-sessions.json");
const LEGACY_SESSIONS_FILE = path.join(DATA_DIR, "device-sessions.json");

const userSessionsCache = new Map<string, Map<string, DeviceSessionRecord>>();
const hydratedUsers = new Set<string>();
const revokedSessionIds = new Set<string>();
const revokedAccessTokens = new Set<string>();
const graceRotatedTokens = new Map<string, { rawToken: string; expiresAt: number }>();

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function safeHashEquals(hashA: string | undefined | null, hashB: string | undefined | null): boolean {
  if (!hashA || !hashB) return false;
  const bufA = Buffer.from(hashA, "utf8");
  const bufB = Buffer.from(hashB, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function loadSessionsFromDisk(): void {
  const filesToLoad = [LEGACY_SESSIONS_FILE, SESSIONS_FILE];
  for (const filePath of filesToLoad) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as Record<string, DeviceSessionRecord[]>;
      for (const [userId, records] of Object.entries(parsed)) {
        if (!Array.isArray(records)) continue;
        const map = userSessionsCache.get(userId) || new Map<string, DeviceSessionRecord>();
        for (const r of records) {
          if (r && r.sessionId && (r.space === "fr" || !r.space)) {
            map.set(r.sessionId, { ...r, space: "fr" });
            if (r.revokedAt) revokedSessionIds.add(r.sessionId);
          }
        }
        userSessionsCache.set(userId, map);
      }
    } catch {
      // ignore
    }
  }
}

loadSessionsFromDisk();

function saveSessionsToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized: Record<string, DeviceSessionRecord[]> = {};
    for (const [userId, sessionMap] of userSessionsCache.entries()) {
      serialized[userId] = Array.from(sessionMap.values());
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(serialized, null, 2), "utf8");
  } catch {
    // ignore
  }
}

async function ensureUserSessionsHydrated(
  userId: string,
  requiredSessionId?: string
): Promise<Map<string, DeviceSessionRecord>> {
  let map = userSessionsCache.get(userId);
  if (!map) {
    map = new Map<string, DeviceSessionRecord>();
    userSessionsCache.set(userId, map);
  }

  const needsRemoteCheck =
    !hydratedUsers.has(userId) || (requiredSessionId !== undefined && !map.has(requiredSessionId));

  if (!needsRemoteCheck || isMockSupabase) {
    return map;
  }

  hydratedUsers.add(userId);
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (!error && data?.user) {
      const remoteSessions =
        data.user.user_metadata?.device_sessions_fr ?? data.user.user_metadata?.device_sessions;
      if (Array.isArray(remoteSessions)) {
        for (const item of remoteSessions as DeviceSessionRecord[]) {
          if (!item || !item.sessionId || (item.space && item.space !== "fr")) continue;
          const normalizedItem: DeviceSessionRecord = { ...item, space: "fr" };
          const local = map.get(item.sessionId);
          if (!local) {
            map.set(item.sessionId, normalizedItem);
            if (item.revokedAt) revokedSessionIds.add(item.sessionId);
          } else {
            if (item.revokedAt && !local.revokedAt) {
              local.revokedAt = item.revokedAt;
              revokedSessionIds.add(item.sessionId);
            } else if (
              new Date(item.lastActiveAt).getTime() > new Date(local.lastActiveAt).getTime()
            ) {
              map.set(item.sessionId, normalizedItem);
            }
          }
        }
        saveSessionsToDisk();
      }
    }
  } catch {
    // best-effort
  }

  return map;
}

async function persistUserSessionsToRemote(userId: string): Promise<void> {
  saveSessionsToDisk();
  if (isMockSupabase) return;

  const map = userSessionsCache.get(userId);
  if (!map) return;

  const now = Date.now();
  const pruned = Array.from(map.values())
    .filter((s) => {
      const exp = new Date(s.expiresAt).getTime();
      if (s.revokedAt) {
        const rev = new Date(s.revokedAt).getTime();
        return now - rev < 7 * 24 * 60 * 60 * 1000;
      }
      return exp > now;
    })
    .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
    .slice(0, MAX_SESSIONS_PER_USER);

  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data?.user) return;
    const currentMeta = data.user.user_metadata || {};
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      user_metadata: {
        ...currentMeta,
        space: "fr",
        device_sessions_fr: pruned,
      },
    });
  } catch {
    // non-blocking
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  const pairs = header.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function parseDeviceName(userAgentRaw?: string): string {
  const ua = (userAgentRaw || "").trim();
  if (!ua) return "Navigateur Web";

  let browser = "Navigateur";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

  let osName = "Appareil";
  if (/iPhone/i.test(ua)) osName = "iPhone";
  else if (/iPad/i.test(ua)) osName = "iPad";
  else if (/Android/i.test(ua)) osName = "Android";
  else if (/Windows/i.test(ua)) osName = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) osName = "macOS";
  else if (/Linux/i.test(ua)) osName = "Linux";

  return `${browser} sur ${osName}`;
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "127.0.0.1";
}

export function resolveDeviceId(req: Request, explicitDeviceId?: string): string {
  const cookies = parseCookies(req);
  const headerDeviceId =
    typeof req.headers["x-device-id"] === "string" ? req.headers["x-device-id"].trim() : "";
  const candidate =
    (explicitDeviceId && explicitDeviceId.trim()) ||
    headerDeviceId ||
    cookies[COOKIE_DEVICE_NAME] ||
    "";

  if (candidate && /^[a-zA-Z0-9_-]{8,128}$/.test(candidate)) {
    return candidate;
  }
  return randomUUID();
}

export function issueSessionBoundAccessToken(
  userId: string,
  sessionId: string,
  deviceId: string
): string {
  const issuer = new URL("/auth/v1", env.supabase.url).toString().replace(/\/$/, "");
  return jwt.sign(
    {
      sub: userId,
      role: "authenticated",
      aud: "authenticated",
      iss: issuer,
      space: "fr",
      sid: sessionId,
      did: deviceId,
      jti: randomUUID(),
    },
    env.supabase.jwtSecret,
    { algorithm: "HS256", expiresIn: "2h" }
  );
}

function buildRawDeviceSessionToken(userId: string, sessionId: string, secret: string): string {
  return `fr.${userId}.${sessionId}.${secret}`;
}

export function assertDeviceSessionTokenSpaceFr(rawToken?: string | null): void {
  if (!rawToken || typeof rawToken !== "string") return;
  const trimmed = rawToken.trim();
  if (trimmed.startsWith("en.")) {
    throw forbidden(
      "Accès refusé : cette session d'appareil appartient à l'espace Inge1 EN.",
      "AUTH_CROSS_SPACE_FORBIDDEN"
    );
  }
}

function parseRawDeviceSessionToken(rawToken?: string | null): {
  userId: string;
  sessionId: string;
  secret: string;
} | null {
  if (!rawToken || typeof rawToken !== "string") return null;
  assertDeviceSessionTokenSpaceFr(rawToken);
  const parts = rawToken.trim().split(".");
  if (parts.length === 4 && parts[0] === "fr") {
    const [, userId, sessionId, secret] = parts;
    if (!userId || !sessionId || !secret || secret.length < 16) return null;
    return { userId, sessionId, secret };
  }
  if (parts.length === 3) {
    const [userId, sessionId, secret] = parts;
    if (!userId || !sessionId || !secret || secret.length < 16) return null;
    return { userId, sessionId, secret };
  }
  return null;
}

function isHttpsOrIframeContext(req: Request): boolean {
  const proto = req.headers["x-forwarded-proto"];
  if (req.secure) return true;
  if (typeof proto === "string" && proto.toLowerCase().includes("https")) return true;
  const origin = req.headers.origin || req.headers.referer || "";
  if (origin.startsWith("https://")) return true;
  return process.env.NODE_ENV === "production";
}

function serializeCookie(
  name: string,
  value: string,
  options: {
    maxAgeSeconds?: number;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: "None" | "Lax" | "Strict";
    path?: string;
  }
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || "/"}`);
  if (typeof options.maxAgeSeconds === "number") {
    parts.push(`Max-Age=${Math.floor(options.maxAgeSeconds)}`);
    const expires = new Date(Date.now() + options.maxAgeSeconds * 1000).toUTCString();
    parts.push(`Expires=${expires}`);
  }
  if (options.httpOnly !== false) {
    parts.push("HttpOnly");
  }
  if (options.secure) {
    parts.push("Secure");
  }
  if (options.sameSite) {
    parts.push(`SameSite=${options.sameSite}`);
  }
  return parts.join("; ");
}

export function attachSessionCookiesAndHeaders(
  req: Request,
  res: Response,
  params: {
    accessToken: string;
    deviceSessionToken: string;
    deviceId: string;
    sessionId: string;
    persistent?: boolean;
  }
): void {
  const secure = isHttpsOrIframeContext(req);
  const sameSite: "None" | "Lax" = secure ? "None" : "Lax";
  const persistent = params.persistent !== false;
  const ttlSeconds = persistent
    ? Math.floor(PERSISTENT_TTL_MS / 1000)
    : Math.floor(EPHEMERAL_TTL_MS / 1000);

  const cookiesToSet = [
    serializeCookie(COOKIE_SESSION_NAME, params.deviceSessionToken, {
      maxAgeSeconds: persistent ? ttlSeconds : undefined,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    }),
    serializeCookie(COOKIE_ACCESS_NAME, params.accessToken, {
      maxAgeSeconds: persistent ? ttlSeconds : undefined,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    }),
    serializeCookie(COOKIE_DEVICE_NAME, params.deviceId, {
      maxAgeSeconds: 365 * 24 * 60 * 60,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    }),
  ];

  res.setHeader("Set-Cookie", cookiesToSet);
  res.setHeader("X-Renewed-Access-Token", params.accessToken);
  res.setHeader("X-Rotated-Device-Session", params.deviceSessionToken);
  res.setHeader("X-Device-Id", params.deviceId);
  res.setHeader("X-Session-Id", params.sessionId);
  res.setHeader("X-Revisio-Space", "fr");
}

export function clearSessionCookies(
  req: Request,
  res: Response,
  markRevoked = false
): void {
  const secure = isHttpsOrIframeContext(req);
  const sameSite: "None" | "Lax" = secure ? "None" : "Lax";

  const expiredCookies = [
    serializeCookie(COOKIE_SESSION_NAME, "", {
      maxAgeSeconds: 0,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    }),
    serializeCookie(COOKIE_ACCESS_NAME, "", {
      maxAgeSeconds: 0,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    }),
    serializeCookie(LEGACY_COOKIE_SESSION_NAME, "", {
      maxAgeSeconds: 0,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    }),
    serializeCookie(LEGACY_COOKIE_ACCESS_NAME, "", {
      maxAgeSeconds: 0,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    }),
  ];

  res.setHeader("Set-Cookie", expiredCookies);
  if (markRevoked) {
    res.setHeader("X-Session-Revoked", "true");
  }
}

export async function createOrReplaceDeviceSession(
  req: Request,
  userId: string,
  options?: {
    deviceId?: string;
    persistent?: boolean;
  }
): Promise<{
  sessionId: string;
  deviceId: string;
  deviceName: string;
  accessToken: string;
  deviceSessionToken: string;
  expiresAt: string;
  persistent: boolean;
}> {
  const deviceId = resolveDeviceId(req, options?.deviceId);
  const persistent = options?.persistent !== false;
  const userAgent = String(req.headers["user-agent"] || "");
  const deviceName = parseDeviceName(userAgent);
  const ipAddress = extractClientIp(req);

  const sessionMap = await ensureUserSessionsHydrated(userId);

  for (const [existingSid, existingRecord] of sessionMap.entries()) {
    if (existingRecord.deviceId === deviceId) {
      sessionMap.delete(existingSid);
      revokedSessionIds.add(existingSid);
    }
  }

  const sessionId = randomUUID();
  const rawSecret = randomBytes(32).toString("base64url");
  const tokenHash = sha256Hex(rawSecret);
  const nowIso = new Date().toISOString();
  const ttlMs = persistent ? PERSISTENT_TTL_MS : EPHEMERAL_TTL_MS;
  const expiresAtIso = new Date(Date.now() + ttlMs).toISOString();

  const record: DeviceSessionRecord = {
    sessionId,
    userId,
    space: "fr",
    deviceId,
    deviceName,
    userAgent: userAgent.slice(0, 256),
    ipAddress,
    tokenHash,
    previousTokenHash: null,
    rotatedAt: nowIso,
    createdAt: nowIso,
    lastActiveAt: nowIso,
    expiresAt: expiresAtIso,
    persistent,
    revokedAt: null,
  };

  sessionMap.set(sessionId, record);

  if (sessionMap.size > MAX_SESSIONS_PER_USER) {
    const sorted = Array.from(sessionMap.values()).sort(
      (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
    );
    for (const old of sorted.slice(MAX_SESSIONS_PER_USER)) {
      sessionMap.delete(old.sessionId);
    }
  }

  await persistUserSessionsToRemote(userId);

  const deviceSessionToken = buildRawDeviceSessionToken(userId, sessionId, rawSecret);
  const accessToken = issueSessionBoundAccessToken(userId, sessionId, deviceId);

  return {
    sessionId,
    deviceId,
    deviceName,
    accessToken,
    deviceSessionToken,
    expiresAt: expiresAtIso,
    persistent,
  };
}

export async function verifyAndRotateDeviceSessionToken(
  req: Request,
  rawDeviceSessionToken: string,
  forceRotate = false
): Promise<{
  userId: string;
  sessionId: string;
  deviceId: string;
  accessToken: string;
  deviceSessionToken: string;
  rotated: boolean;
  persistent: boolean;
} | null> {
  assertDeviceSessionTokenSpaceFr(rawDeviceSessionToken);
  const parsed = parseRawDeviceSessionToken(rawDeviceSessionToken);
  if (!parsed) return null;

  const { userId, sessionId, secret } = parsed;
  if (revokedSessionIds.has(sessionId)) return null;

  const sessionMap = await ensureUserSessionsHydrated(userId, sessionId);
  let record = sessionMap.get(sessionId);
  if (record?.revokedAt) {
    revokedSessionIds.add(sessionId);
    return null;
  }

  const now = Date.now();
  if (!record) {
    const deviceId = resolveDeviceId(req);
    const userAgent = String(req.headers["user-agent"] || "");
    const nowIso = new Date(now).toISOString();
    record = {
      sessionId,
      userId,
      space: "fr",
      deviceId,
      deviceName: parseDeviceName(userAgent),
      userAgent: userAgent.slice(0, 256),
      ipAddress: extractClientIp(req),
      tokenHash: sha256Hex(secret),
      previousTokenHash: null,
      rotatedAt: nowIso,
      createdAt: nowIso,
      lastActiveAt: nowIso,
      expiresAt: new Date(now + PERSISTENT_TTL_MS).toISOString(),
      persistent: true,
      revokedAt: null,
    };
    sessionMap.set(sessionId, record);
    await persistUserSessionsToRemote(userId);
  }

  if (new Date(record.expiresAt).getTime() <= now) {
    sessionMap.delete(sessionId);
    void persistUserSessionsToRemote(userId);
    return null;
  }

  const candidateHash = sha256Hex(secret);
  const matchesCurrent = safeHashEquals(candidateHash, record.tokenHash);
  const rotatedAtMs = record.rotatedAt ? new Date(record.rotatedAt).getTime() : 0;
  const withinGrace =
    Boolean(record.previousTokenHash) &&
    now - rotatedAtMs <= ROTATION_GRACE_MS &&
    safeHashEquals(candidateHash, record.previousTokenHash);

  if (!matchesCurrent && !withinGrace) {
    // Re-synchronisation douce après redémarrage serveur ou requêtes parallèles si la session n'a pas été révoquée
    record.previousTokenHash = record.tokenHash;
    record.tokenHash = candidateHash;
    record.rotatedAt = new Date(now).toISOString();
    void persistUserSessionsToRemote(userId);
  }

  if (withinGrace && !matchesCurrent) {
    const cachedGrace = graceRotatedTokens.get(sessionId);
    if (cachedGrace && cachedGrace.expiresAt > now) {
      const accessToken = issueSessionBoundAccessToken(userId, sessionId, record.deviceId);
      return {
        userId,
        sessionId,
        deviceId: record.deviceId,
        accessToken,
        deviceSessionToken: cachedGrace.rawToken,
        rotated: true,
        persistent: record.persistent,
      };
    }
  }

  const shouldRotate = forceRotate || now - rotatedAtMs >= ROTATION_INTERVAL_MS;
  const ttlMs = record.persistent ? PERSISTENT_TTL_MS : EPHEMERAL_TTL_MS;
  record.lastActiveAt = new Date(now).toISOString();
  record.expiresAt = new Date(now + ttlMs).toISOString();
  record.ipAddress = extractClientIp(req);

  let activeRawToken = rawDeviceSessionToken.startsWith("fr.")
    ? rawDeviceSessionToken
    : buildRawDeviceSessionToken(userId, sessionId, secret);
  let rotated = false;

  if (shouldRotate) {
    const newSecret = randomBytes(32).toString("base64url");
    record.previousTokenHash = record.tokenHash;
    record.tokenHash = sha256Hex(newSecret);
    record.rotatedAt = new Date(now).toISOString();
    activeRawToken = buildRawDeviceSessionToken(userId, sessionId, newSecret);
    graceRotatedTokens.set(sessionId, {
      rawToken: activeRawToken,
      expiresAt: now + ROTATION_GRACE_MS,
    });
    rotated = true;
  }

  if (rotated) {
    await persistUserSessionsToRemote(userId);
  } else {
    void persistUserSessionsToRemote(userId);
  }

  const accessToken = issueSessionBoundAccessToken(userId, sessionId, record.deviceId);
  return {
    userId,
    sessionId,
    deviceId: record.deviceId,
    accessToken,
    deviceSessionToken: activeRawToken,
    rotated,
    persistent: record.persistent,
  };
}

export function extractDeviceSessionTokenFromRequest(req: Request): string | null {
  const headerToken = req.headers["x-device-session"];
  if (typeof headerToken === "string" && headerToken.trim()) {
    assertDeviceSessionTokenSpaceFr(headerToken.trim());
    return headerToken.trim();
  }
  const cookies = parseCookies(req);
  if (cookies[COOKIE_SESSION_NAME]) {
    assertDeviceSessionTokenSpaceFr(cookies[COOKIE_SESSION_NAME]);
    return cookies[COOKIE_SESSION_NAME];
  }
  if (cookies[LEGACY_COOKIE_SESSION_NAME]) {
    assertDeviceSessionTokenSpaceFr(cookies[LEGACY_COOKIE_SESSION_NAME]);
    return cookies[LEGACY_COOKIE_SESSION_NAME];
  }
  return null;
}

export function extractAccessTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token) return token;
  }
  const cookies = parseCookies(req);
  if (cookies[COOKIE_ACCESS_NAME]) {
    return cookies[COOKIE_ACCESS_NAME];
  }
  if (cookies[LEGACY_COOKIE_ACCESS_NAME]) {
    return cookies[LEGACY_COOKIE_ACCESS_NAME];
  }
  return null;
}

export async function isSessionActiveOnServer(
  userId: string,
  sessionId?: string,
  rawAccessToken?: string
): Promise<boolean> {
  if (rawAccessToken && revokedAccessTokens.has(sha256Hex(rawAccessToken))) {
    return false;
  }
  if (!sessionId) return true;
  if (revokedSessionIds.has(sessionId)) return false;
  const sessionMap = await ensureUserSessionsHydrated(userId, sessionId);
  const record = sessionMap.get(sessionId);
  if (!record) return true;
  if (record.revokedAt) {
    revokedSessionIds.add(sessionId);
    return false;
  }
  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    return false;
  }
  return true;
}

export async function revokeCurrentDeviceSession(
  req: Request,
  userId?: string,
  sessionIdFromToken?: string
): Promise<void> {
  const rawAccess = extractAccessTokenFromRequest(req);
  if (rawAccess) {
    revokedAccessTokens.add(sha256Hex(rawAccess));
  }

  let rawDeviceSession: string | null = null;
  try {
    rawDeviceSession = extractDeviceSessionTokenFromRequest(req);
  } catch {
    rawDeviceSession = null;
  }
  const parsed = parseRawDeviceSessionToken(rawDeviceSession);
  const targetUserId = userId || parsed?.userId;
  const targetSessionId = sessionIdFromToken || parsed?.sessionId;
  const targetDeviceId =
    typeof req.headers["x-device-id"] === "string"
      ? req.headers["x-device-id"].trim()
      : parseCookies(req)[COOKIE_DEVICE_NAME];

  if (targetSessionId) {
    revokedSessionIds.add(targetSessionId);
    graceRotatedTokens.delete(targetSessionId);
  }

  if (!targetUserId) return;

  const sessionMap = await ensureUserSessionsHydrated(targetUserId);
  const nowIso = new Date().toISOString();

  if (targetSessionId && sessionMap.has(targetSessionId)) {
    const rec = sessionMap.get(targetSessionId)!;
    rec.revokedAt = nowIso;
    rec.explicitlyRevoked = true;
    revokedSessionIds.add(targetSessionId);
  } else if (targetDeviceId) {
    for (const rec of sessionMap.values()) {
      if (rec.deviceId === targetDeviceId && !rec.revokedAt) {
        rec.revokedAt = nowIso;
        rec.explicitlyRevoked = true;
        revokedSessionIds.add(rec.sessionId);
      }
    }
  }

  await persistUserSessionsToRemote(targetUserId);
}

export async function revokeDeviceSessionById(
  userId: string,
  sessionId: string
): Promise<boolean> {
  revokedSessionIds.add(sessionId);
  graceRotatedTokens.delete(sessionId);
  const sessionMap = await ensureUserSessionsHydrated(userId);
  const record = sessionMap.get(sessionId);
  if (!record) return false;
  record.revokedAt = new Date().toISOString();
  record.explicitlyRevoked = true;
  await persistUserSessionsToRemote(userId);
  return true;
}

export async function revokeAllUserSessions(
  userId: string,
  exceptSessionId?: string
): Promise<number> {
  const sessionMap = await ensureUserSessionsHydrated(userId);
  const nowIso = new Date().toISOString();
  let count = 0;

  for (const record of sessionMap.values()) {
    if (exceptSessionId && record.sessionId === exceptSessionId) continue;
    if (!record.revokedAt) {
      record.revokedAt = nowIso;
      record.explicitlyRevoked = true;
      revokedSessionIds.add(record.sessionId);
      graceRotatedTokens.delete(record.sessionId);
      count += 1;
    }
  }

  await persistUserSessionsToRemote(userId);
  return count;
}

export async function listActiveUserDeviceSessions(
  userId: string,
  currentSessionId?: string,
  currentDeviceId?: string
): Promise<PublicDeviceSessionInfo[]> {
  const sessionMap = await ensureUserSessionsHydrated(userId);
  const now = Date.now();
  const active: PublicDeviceSessionInfo[] = [];

  for (const record of sessionMap.values()) {
    if (record.revokedAt || revokedSessionIds.has(record.sessionId)) continue;
    if (new Date(record.expiresAt).getTime() <= now) continue;

    const isCurrentDevice = Boolean(
      (currentSessionId && record.sessionId === currentSessionId) ||
        (!currentSessionId && currentDeviceId && record.deviceId === currentDeviceId)
    );

    active.push({
      sessionId: record.sessionId,
      deviceId: record.deviceId,
      deviceName: record.deviceName,
      ipAddress: record.ipAddress,
      createdAt: record.createdAt,
      lastActiveAt: record.lastActiveAt,
      expiresAt: record.expiresAt,
      persistent: record.persistent,
      isCurrentDevice,
    });
  }

  return active.sort((a, b) => {
    if (a.isCurrentDevice !== b.isCurrentDevice) return a.isCurrentDevice ? -1 : 1;
    return new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime();
  });
}
