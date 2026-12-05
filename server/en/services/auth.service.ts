import { createPublicKey, type JsonWebKey as CryptoJsonWebKey } from "crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { env, isMockSupabase } from "../config/env";
import { prisma as prismaEn } from "../prisma/client";
import { prisma as prismaFr } from "../../fr/prisma/client";
import { AppError, forbidden, unauthorized } from "../utils/errors";
import { supabaseAdmin, supabaseAuth } from "./supabase";

export interface JwtPayload {
  userId: string;
  role: string;
  space: "en";
  tokenType: "access" | "refresh";
  sessionId?: string;
  deviceId?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  nom: string;
  prenom: string;
  space: "en";
}

export interface SupabaseSession {
  userId: string;
  accessToken: string;
  refreshToken: string;
}

/**
 * Checks whether an account (by ID or email) has the SuperAdministrateur role
 * in either space (FR or EN). Only SuperAdministrateur is allowed to log in
 * to both interfaces and have full privileges in both.
 */
export async function resolveSuperAdminProfileForEn(params: {
  userId?: string;
  email?: string;
}): Promise<any | null> {
  const normalizedEmail = params.email?.trim().toLowerCase();
  const targetId = params.userId?.trim();

  let enUser: any = null;
  let frUser: any = null;

  if (targetId) {
    [enUser, frUser] = await Promise.all([
      prismaEn.user.findUnique({ where: { id: targetId } }).catch(() => null),
      prismaFr.user.findUnique({ where: { id: targetId } }).catch(() => null),
    ]);
  }
  if (!enUser && !frUser && normalizedEmail) {
    [enUser, frUser] = await Promise.all([
      prismaEn.user.findUnique({ where: { email: normalizedEmail } }).catch(() => null),
      prismaFr.user.findUnique({ where: { email: normalizedEmail } }).catch(() => null),
    ]);
  } else if (normalizedEmail) {
    if (!enUser) {
      enUser = await prismaEn.user.findUnique({ where: { email: normalizedEmail } }).catch(() => null);
    }
    if (!frUser) {
      frUser = await prismaFr.user.findUnique({ where: { email: normalizedEmail } }).catch(() => null);
    }
  }

  const isEnSuperAdmin = enUser?.role === "SuperAdministrateur";
  const isFrSuperAdmin = frUser?.role === "SuperAdministrateur";

  if (!isEnSuperAdmin && !isFrSuperAdmin) {
    return null;
  }

  const source = isEnSuperAdmin ? enUser : frUser;

  if (!enUser) {
    try {
      enUser = await prismaEn.user.create({
        data: {
          id: source.id,
          nom: source.nom,
          prenom: source.prenom,
          email: source.email,
          telephone: source.telephone ?? null,
          role: "SuperAdministrateur",
        },
      });
    } catch {
      enUser = await prismaEn.user.findUnique({ where: { email: source.email } }).catch(() => null);
    }
  } else if (enUser.role !== "SuperAdministrateur") {
    try {
      enUser = await prismaEn.user.update({
        where: { id: enUser.id },
        data: { role: "SuperAdministrateur" },
      });
    } catch {
      // ignore
    }
  }

  if (!frUser && enUser) {
    try {
      await prismaFr.user.create({
        data: {
          id: enUser.id,
          nom: enUser.nom,
          prenom: enUser.prenom,
          email: enUser.email,
          telephone: enUser.telephone ?? null,
          role: "SuperAdministrateur",
        },
      });
    } catch {
      // ignore
    }
  } else if (frUser && frUser.role !== "SuperAdministrateur") {
    try {
      await prismaFr.user.update({
        where: { id: frUser.id },
        data: { role: "SuperAdministrateur" },
      });
    } catch {
      // ignore
    }
  }

  return enUser;
}

let jwksPromise: Promise<Record<string, string>> | null = null;

async function getJwksPems(): Promise<Record<string, string>> {
  if (!jwksPromise) {
    jwksPromise = (async () => {
      const res = await fetch(`${env.supabase.url}/auth/v1/.well-known/jwks.json`);
      if (!res.ok) throw new Error(`Unable to retrieve JWKS key (${res.status}).`);
      const data = (await res.json()) as { keys: Array<{ kid?: string }> };
      const pems: Record<string, string> = {};
      for (const key of data.keys) {
        const kid = key.kid ?? "default";
        pems[kid] = createPublicKey({ key: key as unknown as CryptoJsonWebKey, format: "jwk" }).export({
          type: "spki",
          format: "pem",
        }) as string;
      }
      return pems;
    })();
  }
  return jwksPromise;
}

export async function verifyAccessToken(
  token: string,
  options?: { ignoreExpiration?: boolean }
): Promise<JwtPayload> {
  let decodedPayload: any;
  try {
    const issuer = new URL("/auth/v1", env.supabase.url).toString().replace(/\/$/, "");
    const header = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()) as {
      alg?: string;
      kid?: string;
    };

    const verifyOpts = {
      issuer,
      ignoreExpiration: Boolean(options?.ignoreExpiration),
    };

    if (header.alg === "HS256") {
      decodedPayload = jwt.verify(token, env.supabase.jwtSecret, {
        ...verifyOpts,
        algorithms: ["HS256"],
      });
    } else {
      const pems = await getJwksPems();
      const key = header.kid ? pems[header.kid] : Object.values(pems)[0];
      if (!key) throw new Error("JWKS key not found");
      decodedPayload = jwt.verify(token, key, {
        ...verifyOpts,
        algorithms: ["ES256"],
      });
    }
  } catch {
    throw new AppError(401, "Session expired or invalid.", undefined, "AUTH_SESSION_EXPIRED");
  }

  const audiences = Array.isArray(decodedPayload?.aud) ? decodedPayload.aud : [decodedPayload?.aud];
  if (!decodedPayload?.sub || decodedPayload.role !== "authenticated" || !audiences.includes("authenticated")) {
    throw new AppError(401, "Invalid session claims.", undefined, "AUTH_INVALID_TOKEN");
  }

  // Strict check of the space claim ("space" must be "en" unless user is SuperAdministrateur)
  const tokenSpace =
    decodedPayload.space ||
    decodedPayload.user_metadata?.space ||
    decodedPayload.app_metadata?.space;

  if (tokenSpace !== "en") {
    const superAdmin = await resolveSuperAdminProfileForEn({ userId: decodedPayload.sub });
    if (!superAdmin) {
      throw forbidden(
        "Access denied: this authentication token belongs to the Inge1 FR space and cannot be used in the Inge1 EN space.",
        "AUTH_CROSS_SPACE_FORBIDDEN"
      );
    }
    return {
      userId: superAdmin.id,
      role: decodedPayload.role,
      space: "en",
      tokenType: "access",
      sessionId: decodedPayload.sid,
      deviceId: decodedPayload.did,
    };
  }

  return {
    userId: decodedPayload.sub,
    role: decodedPayload.role,
    space: "en",
    tokenType: "access",
    sessionId: decodedPayload.sid,
    deviceId: decodedPayload.did,
  };
}

export async function verifyAccessTokenAllowExpired(token: string): Promise<JwtPayload> {
  return verifyAccessToken(token, { ignoreExpiration: true });
}

export async function signInSupabase(email: string, password: string): Promise<SupabaseSession> {
  const normalized = email.trim().toLowerCase();
  const trimmedPassword = password.trim();

  let { data, error } = await supabaseAuth.auth.signInWithPassword({
    email: normalized,
    password,
  });

  if (error && password !== trimmedPassword && trimmedPassword.length > 0) {
    const retry = await supabaseAuth.auth.signInWithPassword({
      email: normalized,
      password: trimmedPassword,
    });
    if (!retry.error && retry.data.session && retry.data.user) {
      data = retry.data;
      error = null;
    }
  }

  if (error && /email.*not.*confirm/i.test(error.message)) {
    const existingAuthUser = await findSupabaseUserByEmail(normalized);
    if (existingAuthUser) {
      await supabaseAdmin.auth.admin.updateUserById(existingAuthUser.id, { email_confirm: true });
      const retry = await supabaseAuth.auth.signInWithPassword({
        email: normalized,
        password: trimmedPassword || password,
      });
      if (!retry.error && retry.data.session && retry.data.user) {
        data = retry.data;
        error = null;
      }
    }
  }

  if (error || !data?.session || !data?.user) {
    if (error && /rate limit|too many requests/i.test(error.message)) {
      throw new AppError(
        429,
        "Too many sign-in attempts with the authentication service. Please wait one minute.",
        undefined,
        "AUTH_RATE_LIMITED"
      );
    }
    throw unauthorized("Incorrect email or password.", "AUTH_INVALID_CREDENTIALS");
  }

  return {
    userId: data.user.id,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  };
}

interface SupabaseAuthRegistryEntry {
  id: string;
  email: string;
  space: "fr" | "en";
  createdAt: string;
}

const AUTH_REGISTRY_FILE = path.join(
  process.env.VERCEL ? path.join(os.tmpdir(), ".data") : path.join(process.cwd(), ".data"),
  "supabase-auth-users.json"
);

function readAuthRegistry(): SupabaseAuthRegistryEntry[] {
  try {
    if (!fs.existsSync(AUTH_REGISTRY_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(AUTH_REGISTRY_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAuthRegistry(entries: SupabaseAuthRegistryEntry[]): void {
  try {
    const dir = path.dirname(AUTH_REGISTRY_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(AUTH_REGISTRY_FILE, JSON.stringify(entries, null, 2), "utf8");
  } catch {
    // ignore
  }
}

function registerInAuthRegistry(entry: SupabaseAuthRegistryEntry): void {
  const list = readAuthRegistry().filter(
    (u) => u.email.toLowerCase() !== entry.email.toLowerCase() && u.id !== entry.id
  );
  list.push(entry);
  writeAuthRegistry(list);
}

function removeFromAuthRegistryById(userId: string): void {
  const list = readAuthRegistry().filter((u) => u.id !== userId);
  writeAuthRegistry(list);
}

export async function findSupabaseUserByEmail(
  email: string
): Promise<{ id: string; email?: string | null; space?: string } | null> {
  const normalized = email.trim().toLowerCase();
  const localMatch = readAuthRegistry().find((u) => u.email.toLowerCase() === normalized);
  if (localMatch) {
    return { id: localMatch.id, email: localMatch.email, space: localMatch.space };
  }
  if (isMockSupabase) return null;

  let page = 1;
  const perPage = 200;
  while (page <= 20) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) return null;
    const users = (data?.users ?? []) as Array<{
      id: string;
      email?: string | null;
      user_metadata?: Record<string, any>;
      app_metadata?: Record<string, any>;
    }>;
    const user = users.find((u) => u.email?.toLowerCase() === normalized);
    if (user) {
      const space = user.app_metadata?.space || user.user_metadata?.space;
      return { id: user.id, email: user.email, space };
    }
    if (users.length < perPage || !(data as any)?.nextPage) {
      break;
    }
    page += 1;
  }
  return null;
}

export async function createSupabaseUser(
  email: string,
  password: string,
  options?: {
    phone?: string;
    reuseExistingAuthUser?: boolean;
    customId?: string;
    space?: "en";
  }
): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const trimmedPassword = password.trim();
  const normalizedPhone = options?.phone ? normalizePhoneNumber(options.phone) : undefined;
  const customId = options?.customId;

  const existingLocal = readAuthRegistry().find((u) => u.email.toLowerCase() === normalized);
  if (existingLocal) {
    throw new AppError(
      409,
      "Cette adresse e-mail est déjà utilisée. / This email address is already in use.",
      undefined,
      "AUTH_EMAIL_ALREADY_USED"
    );
  }

  const userMetadata: Record<string, any> = {
    space: "en",
    ...(normalizedPhone ? { telephone: normalizedPhone } : {}),
  };
  const appMetadata: Record<string, any> = {
    space: "en",
  };

  let { data, error } = await supabaseAdmin.auth.admin.createUser({
    id: customId || undefined,
    email: normalized,
    password: trimmedPassword,
    phone: normalizedPhone || undefined,
    phone_confirm: !!normalizedPhone,
    email_confirm: true,
    user_metadata: userMetadata,
    app_metadata: appMetadata,
  });

  if (error && normalizedPhone && /phone/i.test(error.message)) {
    const retryWithoutPhone = await supabaseAdmin.auth.admin.createUser({
      id: customId || undefined,
      email: normalized,
      password: trimmedPassword,
      email_confirm: true,
      user_metadata: userMetadata,
      app_metadata: appMetadata,
    });
    data = retryWithoutPhone.data;
    error = retryWithoutPhone.error;
  }

  if (error && customId && /duplicate key|already exists|id/i.test(error.message) && !/email/i.test(error.message)) {
    const retryWithoutCustomId = await supabaseAdmin.auth.admin.createUser({
      email: normalized,
      password: trimmedPassword,
      email_confirm: true,
      user_metadata: userMetadata,
      app_metadata: appMetadata,
    });
    data = retryWithoutCustomId.data;
    error = retryWithoutCustomId.error;
  }

  if (error) {
    if (/already (been )?registered|email.*exists/i.test(error.message) && !/phone/i.test(error.message)) {
      throw new AppError(
        409,
        "Cette adresse e-mail est déjà utilisée. / This email address is already in use.",
        undefined,
        "AUTH_EMAIL_ALREADY_USED"
      );
    }
    throw new AppError(400, `Unable to create account: ${error.message}`, undefined, "AUTH_CREATE_FAILED");
  }
  if (!data?.user) throw new AppError(500, "Account created but no ID was returned.");
  registerInAuthRegistry({
    id: data.user.id,
    email: normalized,
    space: "en",
    createdAt: new Date().toISOString(),
  });
  return data.user.id;
}

export async function refreshSupabaseSession(refreshToken: string): Promise<SupabaseSession> {
  const { data, error } = await supabaseAuth.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session || !data.user) {
    throw new AppError(401, "Refresh token is invalid or expired.", undefined, "AUTH_SESSION_EXPIRED");
  }
  return {
    userId: data.user.id,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  };
}

export async function revokeSupabaseSession(accessToken: string): Promise<void> {
  if (!accessToken || isMockSupabase) return;
  await fetch(`${env.supabase.url}/auth/v1/logout`, {
    method: "POST",
    headers: {
      apikey: env.supabase.anonKey,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
  }).catch(() => undefined);
}

export async function updateSupabaseEmail(userId: string, email: string) {
  if (isMockSupabase) return;
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { email });
  if (error) throw new AppError(400, `Unable to update email: ${error.message}`);
}

export async function updateSupabasePassword(userId: string, password: string) {
  if (isMockSupabase) return;
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
  if (error) throw new AppError(400, `Unable to update password: ${error.message}`);
}

export async function updateSupabasePhone(userId: string, phone: string | null) {
  if (isMockSupabase) return;
  const normalizedPhone = phone ? normalizePhoneNumber(phone) : undefined;
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    phone: normalizedPhone || undefined,
    phone_confirm: !!normalizedPhone,
  });
  if (error) {
    if (/phone/i.test(error.message)) {
      const existing = await supabaseAdmin.auth.admin.getUserById(userId).catch(() => null);
      const currentMeta = existing?.data?.user?.user_metadata || {};
      await supabaseAdmin.auth.admin
        .updateUserById(userId, {
          user_metadata: { ...currentMeta, telephone: normalizedPhone || null, space: "en" },
        })
        .catch(() => undefined);
      return;
    }
    throw new AppError(400, `Unable to update phone number: ${error.message}`);
  }
}

export async function deleteSupabaseUser(userId: string) {
  removeFromAuthRegistryById(userId);
  if (isMockSupabase) return;
  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (error && !/not found/i.test(error.message)) {
    throw new AppError(400, `Unable to delete account: ${error.message}`);
  }
}

interface PendingResetCode {
  userId: string;
  email: string;
  phone?: string;
  code: string;
  expiresAt: number;
  attempts: number;
}

const pendingResetCodesEn = new Map<string, PendingResetCode>();

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  const onlyDigits = digits.replace(/\D/g, "");
  if (!onlyDigits) return "";
  if (onlyDigits.length === 9 && /^[26]/.test(onlyDigits)) {
    return `+237${onlyDigits}`;
  }
  if (onlyDigits.startsWith("237") && onlyDigits.length === 12) {
    return `+${onlyDigits}`;
  }
  return digits.startsWith("+") ? digits : `+${onlyDigits}`;
}

function buildDirectResetEmailHtmlEn(code: string): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; background-color: #0f172a; color: #f8fafc; border-radius: 16px; border: 1px solid #1e293b;">
      <h2 style="margin: 0 0 12px; color: #ffffff; font-size: 20px;">Password Reset • Revisio ISJ (Inge1 EN)</h2>
      <p style="color: #cbd5e1; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
        Here is your one-time verification code for the <strong>Inge1 EN</strong> space. Enter this code directly on the Revisio login page:
      </p>
      <div style="text-align: center; margin: 24px 0; padding: 18px; background-color: #1e293b; border: 2px solid #3b82f6; border-radius: 12px;">
        <span style="font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #60a5fa;">${code}</span>
      </div>
      <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin-top: 20px;">
        This code is valid for 15 minutes.
      </p>
    </div>
  `;
}

async function sendDirectCodeEmailEn(to: string, code: string): Promise<boolean> {
  const subject = `${code} is your Revisio ISJ (Inge1 EN) verification code`;
  const html = buildDirectResetEmailHtmlEn(code);
  const text = `Your Revisio ISJ (Inge1 EN) verification code is: ${code} (valid for 15 minutes).`;

  if (env.smtp.user && env.smtp.pass) {
    try {
      const transporter = nodemailer.createTransport({
        host: env.smtp.host,
        port: env.smtp.port,
        secure: env.smtp.port === 465,
        auth: { user: env.smtp.user, pass: env.smtp.pass },
      });
      await transporter.sendMail({
        from: env.smtp.from || env.smtp.user,
        to,
        subject,
        text,
        html,
      });
      return true;
    } catch {
      // fallback
    }
  }

  if (env.resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.smtp.from || "Revisio ISJ <onboarding@resend.dev>",
          to: [to],
          subject,
          html,
          text,
        }),
      });
      if (res.ok) return true;
    } catch {
      // fallback
    }
  }
  return false;
}

export async function requestPasswordResetCode(email: string, userId: string): Promise<{ sentByEmail: boolean }> {
  const normalized = email.trim().toLowerCase();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 15 * 60 * 1000;

  pendingResetCodesEn.set(normalized, {
    userId,
    email: normalized,
    code,
    expiresAt,
    attempts: 0,
  });

  const sentDirectly = await sendDirectCodeEmailEn(normalized, code);
  if (sentDirectly) return { sentByEmail: true };

  if (!isMockSupabase) {
    try {
      const issuer = new URL("/auth/v1", env.supabase.url).toString().replace(/\/$/, "");
      const tempToken = jwt.sign(
        { sub: userId, role: "authenticated", aud: "authenticated", iss: issuer, space: "en" },
        env.supabase.jwtSecret,
        { algorithm: "HS256", expiresIn: "15m" }
      );
      const reauthRes = await fetch(`${env.supabase.url}/auth/v1/reauthenticate`, {
        method: "GET",
        headers: { apikey: env.supabase.anonKey, Authorization: `Bearer ${tempToken}` },
      });
      if (reauthRes.ok) return { sentByEmail: true };
    } catch {
      // fallback
    }
  }

  console.log(`🔑 [Revisio EN] Password reset code for ${normalized}: ${code}`);
  return { sentByEmail: false };
}

export async function requestPasswordResetSmsCode(
  phone: string,
  userId: string,
  userEmail: string
): Promise<{ sentBySms: boolean }> {
  const normalizedPhone = normalizePhoneNumber(phone);
  const normalizedEmail = userEmail.trim().toLowerCase();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 15 * 60 * 1000;

  const record: PendingResetCode = {
    userId,
    email: normalizedEmail,
    phone: normalizedPhone,
    code,
    expiresAt,
    attempts: 0,
  };
  pendingResetCodesEn.set(normalizedEmail, record);
  pendingResetCodesEn.set(normalizedPhone, record);
  return { sentBySms: false };
}

export async function verifyPasswordResetCodeOnly(
  email: string,
  code: string,
  phone?: string | null
): Promise<{ userId: string; resetToken: string }> {
  const normalized = email.trim().toLowerCase();
  const normalizedPhone = phone ? normalizePhoneNumber(phone) : "";
  const cleanCode = code.trim().replace(/\s+/g, "");

  const issueResetToken = (uid: string) =>
    jwt.sign(
      {
        sub: uid,
        email: normalized,
        phone: normalizedPhone || undefined,
        space: "en",
        purpose: "password_reset_verified_en",
      },
      env.supabase.jwtSecret,
      { algorithm: "HS256", expiresIn: "10m" }
    );

  const localEntry =
    pendingResetCodesEn.get(normalized) ??
    (normalizedPhone ? pendingResetCodesEn.get(normalizedPhone) : undefined);

  if (localEntry) {
    if (Date.now() > localEntry.expiresAt) {
      pendingResetCodesEn.delete(normalized);
      if (normalizedPhone) pendingResetCodesEn.delete(normalizedPhone);
      throw new AppError(400, "This reset code has expired. Please request a new code.", undefined, "AUTH_RESET_CODE_EXPIRED");
    }
    localEntry.attempts += 1;
    if (localEntry.attempts > 5) {
      pendingResetCodesEn.delete(normalized);
      if (normalizedPhone) pendingResetCodesEn.delete(normalizedPhone);
      throw new AppError(429, "Too many incorrect attempts. Please request a new code.", undefined, "AUTH_RATE_LIMITED");
    }
    if (localEntry.code === cleanCode) {
      return { userId: localEntry.userId, resetToken: issueResetToken(localEntry.userId) };
    }
  }

  throw new AppError(400, "Invalid or expired verification code.", undefined, "AUTH_INVALID_RESET_CODE");
}

export async function verifyResetCodeAndUpdatePassword(
  email: string,
  codeOrResetToken: string,
  newPassword: string,
  phone?: string | null
): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const normalizedPhone = phone ? normalizePhoneNumber(phone) : "";
  const trimmedToken = codeOrResetToken.trim();

  if (trimmedToken.includes(".")) {
    try {
      const payload = jwt.verify(trimmedToken, env.supabase.jwtSecret, {
        algorithms: ["HS256"],
      }) as { sub?: string; email?: string; purpose?: string; space?: string };

      if (
        payload.purpose === "password_reset_verified_en" &&
        payload.space === "en" &&
        payload.sub &&
        payload.email?.toLowerCase() === normalized
      ) {
        pendingResetCodesEn.delete(normalized);
        if (normalizedPhone) pendingResetCodesEn.delete(normalizedPhone);
        await updateSupabasePassword(payload.sub, newPassword);
        return payload.sub;
      }
    } catch {
      throw new AppError(400, "Your password reset session has expired. Please start again.", undefined, "AUTH_RESET_CODE_EXPIRED");
    }
  }

  const verified = await verifyPasswordResetCodeOnly(normalized, trimmedToken, normalizedPhone);
  pendingResetCodesEn.delete(normalized);
  if (normalizedPhone) pendingResetCodesEn.delete(normalizedPhone);
  await updateSupabasePassword(verified.userId, newPassword);
  return verified.userId;
}
