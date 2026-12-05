import { Router } from "express";
import { z } from "zod";
import { timingSafeEqual } from "crypto";
import { prisma } from "../prisma/client";
import { asyncHandler } from "../utils/asyncHandler";
import { AppError, badRequest, forbidden, unauthorized } from "../utils/errors";
import { mapUser } from "../utils/mappers";
import { authenticateJWT } from "../middlewares/authenticate";
import { validate } from "../middlewares/validate";
import { authRateLimiter, refreshRateLimiter } from "../middlewares/rateLimit";
import { logUserActivity } from "../services/activity.service";
import {
  createSupabaseUser,
  deleteSupabaseUser,
  findSupabaseUserByEmail,
  normalizePhoneNumber,
  refreshSupabaseSession,
  requestPasswordResetCode,
  requestPasswordResetSmsCode,
  resolveSuperAdminProfileForEn,
  revokeSupabaseSession,
  signInSupabase,
  verifyAccessToken,
  verifyAccessTokenAllowExpired,
  verifyPasswordResetCodeOnly,
  verifyResetCodeAndUpdatePassword,
} from "../services/auth.service";
import {
  attachSessionCookiesAndHeaders,
  clearSessionCookies,
  createOrReplaceDeviceSession,
  extractAccessTokenFromRequest,
  extractDeviceSessionTokenFromRequest,
  listActiveUserDeviceSessions,
  resolveDeviceId,
  revokeAllUserSessions,
  revokeCurrentDeviceSession,
  revokeDeviceSessionById,
  verifyAndRotateDeviceSessionToken,
} from "../services/session.service";
import { tryGetSuperAdminMasterKey } from "../config/superadmin";

const router = Router();

function masterKeyMatches(candidate: string | undefined, expected: string | null | undefined): boolean {
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const optionalCameroonPhoneSchema = z.preprocess((val) => {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed === "+237" || trimmed === "237") return undefined;
  const normalized = normalizePhoneNumber(trimmed);
  if (!normalized || normalized.replace(/\D/g, "").length < 8) return undefined;
  return normalized;
}, z.string().regex(/^\+[0-9]{8,15}$/, "Invalid phone number: enter the 9 digits after +237 (e.g. 655123456).").optional());

const cleanEmailSchema = z.preprocess((val) => {
  if (typeof val !== "string") return val;
  return val.replace(/[\u200B-\u200D\uFEFF\s]/g, "").toLowerCase();
}, z.string().email("Invalid email address.").max(200));

const registerSchema = z.object({
  nom: z.string().trim().min(1, "Please enter your last name.").max(80, "Last name is too long."),
  prenom: z.string().trim().min(1, "Please enter your first name.").max(80, "First name is too long."),
  email: cleanEmailSchema,
  telephone: optionalCameroonPhoneSchema,
  motDePasse: z.string().min(6, "Password must contain at least 6 characters.").max(128),
  role: z.string().optional(),
  deviceId: z.string().max(128).optional(),
  rememberMe: z.boolean().optional(),
  masterKey: z.string().max(256).optional(),
}).passthrough();

const loginSchema = z.object({
  email: cleanEmailSchema,
  motDePasse: z.string().min(1, "Password is required.").max(128),
  masterKey: z.string().max(256).optional(),
  deviceId: z.string().max(128).optional(),
  rememberMe: z.boolean().optional(),
}).passthrough();

const refreshSchema = z.object({
  refreshToken: z.string().max(1024).optional(),
  deviceSessionToken: z.string().max(1024).optional(),
  deviceId: z.string().max(128).optional(),
}).passthrough();

const forgotPasswordSchema = z
  .object({
    email: z.string().email("Invalid email address.").max(200).optional(),
    telephone: z.string().min(8, "Invalid phone number.").max(30).optional(),
  })
  .refine((data) => Boolean(data.email?.trim() || data.telephone?.trim()), {
    message: "Please enter your email address or phone number.",
  });

const verifyResetCodeSchema = z
  .object({
    email: z.string().email("Invalid email address.").max(200).optional(),
    telephone: z.string().min(8, "Invalid phone number.").max(30).optional(),
    code: z.string().min(6, "Code must contain at least 6 digits.").max(12),
  })
  .refine((data) => Boolean(data.email?.trim() || data.telephone?.trim()), {
    message: "Please enter your email address or phone number.",
  });

const resetPasswordSchema = z
  .object({
    email: z.string().email("Invalid email address.").max(200).optional(),
    telephone: z.string().min(8, "Invalid phone number.").max(30).optional(),
    code: z.string().min(6, "Verification token or code is required.").max(1024),
    nouveauMotDePasse: z
      .string()
      .min(6, "Password must contain at least 6 characters.")
      .max(128),
  })
  .refine((data) => Boolean(data.email?.trim() || data.telephone?.trim()), {
    message: "Please enter your email address or phone number.",
  });

async function findUserByEmailOrPhoneInEn(email?: string, telephone?: string) {
  if (telephone && telephone.trim()) {
    const normalizedTarget = normalizePhoneNumber(telephone.trim());
    if (!normalizedTarget || normalizedTarget.length < 9) {
      throw badRequest("Invalid phone number format (e.g. +2376XXXXXXXX).");
    }

    const usersWithPhone = await prisma.user.findMany({
      where: { telephone: { not: null } },
    });
    const matched = usersWithPhone.find(
      (u) => u.telephone && normalizePhoneNumber(u.telephone) === normalizedTarget
    );
    if (!matched) {
      throw badRequest(
        "Ce compte n'existe pas dans l'espace Inge1 EN. Vérifiez l'espace sélectionné ou créez un compte. / This account does not exist in the Inge1 EN space. Please check the selected space or create an account.",
        undefined,
        "AUTH_ACCOUNT_NOT_IN_SPACE"
      );
    }
    return { user: matched, normalizedPhone: normalizedTarget, viaSms: true };
  }

  const trimmedEmail = (email ?? "").trim().toLowerCase();
  let user = await prisma.user.findUnique({ where: { email: trimmedEmail } });
  if (!user || user.role === "SuperAdministrateur") {
    const superAdmin = await resolveSuperAdminProfileForEn({ email: trimmedEmail });
    if (superAdmin) user = superAdmin;
  }
  if (!user) {
    throw badRequest(
      "Ce compte n'existe pas dans l'espace Inge1 EN. Vérifiez l'espace sélectionné ou créez un compte. / This account does not exist in the Inge1 EN space. Please check the selected space or create an account.",
      undefined,
      "AUTH_ACCOUNT_NOT_IN_SPACE"
    );
  }
  return {
    user,
    normalizedPhone: user.telephone ? normalizePhoneNumber(user.telephone) : undefined,
    viaSms: false,
  };
}

router.post(
  "/forgot-password",
  authRateLimiter,
  validate(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email, telephone } = req.body as { email?: string; telephone?: string };
    const { user, normalizedPhone, viaSms } = await findUserByEmailOrPhoneInEn(email, telephone);

    if (viaSms && normalizedPhone) {
      const { sentBySms } = await requestPasswordResetSmsCode(
        normalizedPhone,
        user.id,
        user.email
      );
      if (!sentBySms) {
        throw badRequest(
          "SMS delivery is not active yet. Please select the 'By Email' option."
        );
      }
      return res.json({
        message: `A password reset code has been sent via SMS to ${normalizedPhone}.`,
        telephone: normalizedPhone,
      });
    }

    await requestPasswordResetCode(user.email, user.id);

    res.json({
      message: `A verification code has been sent to ${user.email}.`,
    });
  })
);

router.post(
  "/verify-reset-code",
  authRateLimiter,
  validate(verifyResetCodeSchema),
  asyncHandler(async (req, res) => {
    const { email, telephone, code } = req.body as {
      email?: string;
      telephone?: string;
      code: string;
    };
    const { user, normalizedPhone } = await findUserByEmailOrPhoneInEn(email, telephone);
    const { resetToken } = await verifyPasswordResetCodeOnly(
      user.email,
      code,
      normalizedPhone
    );

    res.json({
      valid: true,
      resetToken,
      email: user.email,
      telephone: normalizedPhone,
      message:
        "Code verified successfully! Please now set and confirm your new password.",
    });
  })
);

router.post(
  "/reset-password",
  authRateLimiter,
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email, telephone, code, nouveauMotDePasse } = req.body as {
      email?: string;
      telephone?: string;
      code: string;
      nouveauMotDePasse: string;
    };
    const { user, normalizedPhone, viaSms } = await findUserByEmailOrPhoneInEn(email, telephone);

    await verifyResetCodeAndUpdatePassword(
      user.email,
      code,
      nouveauMotDePasse,
      normalizedPhone
    );

    await logUserActivity({
      userId: user.id,
      userNom: `${user.prenom} ${user.nom}`,
      userEmail: user.email,
      userRole: user.role,
      actionType: "LOGIN",
      description: viaSms
        ? "Reset their password via SMS code (Inge1 EN)."
        : "Reset their password via email code (Inge1 EN).",
    });

    res.json({
      message:
        "Your password has been reset successfully! You can now sign in.",
    });
  })
);

router.post(
  "/register",
  authRateLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { nom, prenom, email, telephone, motDePasse, deviceId, rememberMe } = req.body;
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedTelephone = telephone?.trim() || null;

    const existing = await prisma.user.findUnique({ where: { email: trimmedEmail } });
    const existingAuth = await findSupabaseUserByEmail(trimmedEmail);

    // Global uniqueness rule: 1 email = 1 account in only one space
    if (existing || existingAuth) {
      throw new AppError(
        409,
        "Cette adresse e-mail est déjà utilisée. / This email address is already in use.",
        undefined,
        "AUTH_EMAIL_ALREADY_USED"
      );
    }

    const authId = await createSupabaseUser(trimmedEmail, motDePasse, {
      phone: trimmedTelephone ?? undefined,
      space: "en",
    });

    let user: any;
    try {
      user = await prisma.user.create({
        data: {
          id: authId,
          nom: nom.trim().toUpperCase(),
          prenom: prenom.trim(),
          email: trimmedEmail,
          telephone: trimmedTelephone,
          role: "Etudiant",
        },
      });
    } catch (dbErr) {
      await deleteSupabaseUser(authId).catch(() => undefined);
      throw dbErr;
    }

    await signInSupabase(trimmedEmail, motDePasse).catch(() => null);

    const deviceSession = await createOrReplaceDeviceSession(req, user.id, {
      deviceId,
      persistent: rememberMe !== false,
    });

    attachSessionCookiesAndHeaders(req, res, {
      accessToken: deviceSession.accessToken,
      deviceSessionToken: deviceSession.deviceSessionToken,
      deviceId: deviceSession.deviceId,
      sessionId: deviceSession.sessionId,
      persistent: deviceSession.persistent,
    });

    await logUserActivity({
      userId: user.id,
      userNom: `${user.prenom} ${user.nom}`,
      userEmail: user.email,
      userRole: user.role,
      actionType: "REGISTER",
      description: `Created ${user.role} account for ${user.prenom} ${user.nom} in the Inge1 EN space (${deviceSession.deviceName}).`,
    });

    res.status(201).json({
      token: deviceSession.accessToken,
      refreshToken: deviceSession.deviceSessionToken,
      deviceSessionToken: deviceSession.deviceSessionToken,
      deviceId: deviceSession.deviceId,
      sessionId: deviceSession.sessionId,
      expiresAt: deviceSession.expiresAt,
      space: "en",
      user: mapUser(user),
      message: `Registration successful! Your ${user.role} account (Inge1 EN) has been activated.`,
    });
  })
);

router.post(
  "/login",
  authRateLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, motDePasse, masterKey, deviceId, rememberMe } = req.body;
    const trimmedEmail = email.trim().toLowerCase();
    const currentMasterKey = tryGetSuperAdminMasterKey();

    if (currentMasterKey && masterKeyMatches(masterKey, currentMasterKey)) {
      const [existingProfile, existingSuperAdmin] = await Promise.all([
        prisma.user.findUnique({ where: { email: trimmedEmail } }),
        prisma.user.findFirst({ where: { role: "SuperAdministrateur" }, select: { id: true } }),
      ]);
      if (!existingProfile && !existingSuperAdmin) {
        const result = await bootstrapFirstSuperAdminEn(trimmedEmail, motDePasse);
        const deviceSession = await createOrReplaceDeviceSession(req, result.user.id, {
          deviceId,
          persistent: rememberMe !== false,
        });
        attachSessionCookiesAndHeaders(req, res, {
          accessToken: deviceSession.accessToken,
          deviceSessionToken: deviceSession.deviceSessionToken,
          deviceId: deviceSession.deviceId,
          sessionId: deviceSession.sessionId,
          persistent: deviceSession.persistent,
        });
        await logUserActivity({
          userId: result.user.id,
          userNom: `${result.user.prenom} ${result.user.nom}`,
          userEmail: result.user.email,
          userRole: result.user.role,
          actionType: "LOGIN",
          description: `Initialized the first Inge1 EN SuperAdministrator account (${deviceSession.deviceName}).`,
        });
        return res.json({
          token: deviceSession.accessToken,
          refreshToken: deviceSession.deviceSessionToken,
          deviceSessionToken: deviceSession.deviceSessionToken,
          deviceId: deviceSession.deviceId,
          sessionId: deviceSession.sessionId,
          expiresAt: deviceSession.expiresAt,
          space: "en",
          user: mapUser(result.user),
          message: "Inge1 EN SuperAdministrator account initialized successfully.",
        });
      }
    }

    // 1. MANDATORY check that the account exists in its own schema (en.users),
    // EXCEPT for SuperAdministrateur who has the right to connect to both interfaces.
    let existingEnUser = await prisma.user.findUnique({ where: { email: trimmedEmail } });
    if (!existingEnUser || existingEnUser.role === "SuperAdministrateur") {
      const superAdmin = await resolveSuperAdminProfileForEn({ email: trimmedEmail });
      if (superAdmin) existingEnUser = superAdmin;
    }
    if (!existingEnUser) {
      throw forbidden(
        "Ce compte n'existe pas dans l'espace Inge1 EN. Vérifiez l'espace sélectionné ou créez un compte. / This account does not exist in the Inge1 EN space. Please check the selected space or create an account.",
        "AUTH_ACCOUNT_NOT_IN_SPACE"
      );
    }

    let session: any;
    try {
      session = await signInSupabase(trimmedEmail, motDePasse);
    } catch {
      const authUser = await findSupabaseUserByEmail(trimmedEmail);
      if (!authUser) {
        try {
          await createSupabaseUser(trimmedEmail, motDePasse.trim(), {
            phone: existingEnUser.telephone ?? undefined,
            reuseExistingAuthUser: true,
            customId: existingEnUser.id,
            space: "en",
          });
          session = await signInSupabase(trimmedEmail, motDePasse.trim());
        } catch {
          throw unauthorized("Incorrect email or password.", "AUTH_INVALID_CREDENTIALS");
        }
      } else {
        throw unauthorized("Incorrect email or password.", "AUTH_INVALID_CREDENTIALS");
      }
    }

    let user = existingEnUser;
    if (session?.userId && user.id !== session.userId) {
      try {
        user = await prisma.user.update({
          where: { email: trimmedEmail },
          data: { id: session.userId },
        });
      } catch {
        // keep existingEnUser
      }
    }
    if (user.role === "SuperAdministrateur") {
      await resolveSuperAdminProfileForEn({ userId: user.id, email: user.email });
    }

    const deviceSession = await createOrReplaceDeviceSession(req, user.id, {
      deviceId,
      persistent: rememberMe !== false,
    });

    attachSessionCookiesAndHeaders(req, res, {
      accessToken: deviceSession.accessToken,
      deviceSessionToken: deviceSession.deviceSessionToken,
      deviceId: deviceSession.deviceId,
      sessionId: deviceSession.sessionId,
      persistent: deviceSession.persistent,
    });

    await logUserActivity({
      userId: user.id,
      userNom: `${user.prenom} ${user.nom}`,
      userEmail: user.email,
      userRole: user.role,
      actionType: "LOGIN",
      description: `Signed in to the Inge1 EN space (${deviceSession.deviceName}).`,
    });

    res.json({
      token: deviceSession.accessToken,
      refreshToken: deviceSession.deviceSessionToken,
      deviceSessionToken: deviceSession.deviceSessionToken,
      deviceId: deviceSession.deviceId,
      sessionId: deviceSession.sessionId,
      expiresAt: deviceSession.expiresAt,
      space: "en",
      user: mapUser(user),
      message: `Welcome ${user.prenom} ${user.nom}!`,
    });
  })
);

router.post(
  "/refresh",
  refreshRateLimiter,
  validate(refreshSchema),
  asyncHandler(async (req, res) => {
    const candidateToken =
      req.body?.deviceSessionToken ||
      req.body?.refreshToken ||
      extractDeviceSessionTokenFromRequest(req);

    if (candidateToken) {
      const rotated = await verifyAndRotateDeviceSessionToken(req, candidateToken, true);
      if (rotated) {
        let user = await prisma.user.findUnique({ where: { id: rotated.userId } });
        if (!user || user.role === "SuperAdministrateur") {
          const superAdmin = await resolveSuperAdminProfileForEn({ userId: rotated.userId });
          if (superAdmin) user = superAdmin;
        }
        if (!user) {
          clearSessionCookies(req, res);
          throw forbidden(
            "This account does not exist in the Inge1 EN space.",
            "AUTH_ACCOUNT_NOT_IN_SPACE"
          );
        }

        attachSessionCookiesAndHeaders(req, res, {
          accessToken: rotated.accessToken,
          deviceSessionToken: rotated.deviceSessionToken,
          deviceId: rotated.deviceId,
          sessionId: rotated.sessionId,
          persistent: rotated.persistent,
        });

        return res.json({
          token: rotated.accessToken,
          refreshToken: rotated.deviceSessionToken,
          deviceSessionToken: rotated.deviceSessionToken,
          deviceId: rotated.deviceId,
          sessionId: rotated.sessionId,
          space: "en",
          user: mapUser(user),
        });
      }

      try {
        const supaSession = await refreshSupabaseSession(candidateToken);
        let user = await prisma.user.findUnique({ where: { id: supaSession.userId } });
        if (!user || user.role === "SuperAdministrateur") {
          const superAdmin = await resolveSuperAdminProfileForEn({ userId: supaSession.userId });
          if (superAdmin) user = superAdmin;
        }
        if (!user) {
          clearSessionCookies(req, res);
          throw forbidden("This account does not exist in the Inge1 EN space.", "AUTH_ACCOUNT_NOT_IN_SPACE");
        }
        const upgraded = await createOrReplaceDeviceSession(req, user.id, {
          deviceId: req.body?.deviceId,
          persistent: true,
        });
        attachSessionCookiesAndHeaders(req, res, {
          accessToken: upgraded.accessToken,
          deviceSessionToken: upgraded.deviceSessionToken,
          deviceId: upgraded.deviceId,
          sessionId: upgraded.sessionId,
          persistent: upgraded.persistent,
        });
        return res.json({
          token: upgraded.accessToken,
          refreshToken: upgraded.deviceSessionToken,
          deviceSessionToken: upgraded.deviceSessionToken,
          deviceId: upgraded.deviceId,
          sessionId: upgraded.sessionId,
          space: "en",
          user: mapUser(user),
        });
      } catch (err) {
        if (err instanceof AppError && err.statusCode === 403) {
          clearSessionCookies(req, res);
          throw err;
        }
      }
    }

    // Fallback 1: Signed access token (even if expired) belonging to the EN space (or SuperAdministrateur)
    const rawAccess = extractAccessTokenFromRequest(req);
    if (rawAccess) {
      try {
        const verified = await verifyAccessTokenAllowExpired(rawAccess);
        let user = await prisma.user.findUnique({ where: { id: verified.userId } });
        if (!user || user.role === "SuperAdministrateur") {
          const superAdmin = await resolveSuperAdminProfileForEn({ userId: verified.userId });
          if (superAdmin) user = superAdmin;
        }
        if (!user) {
          clearSessionCookies(req, res);
          throw forbidden("This account does not exist in the Inge1 EN space.", "AUTH_ACCOUNT_NOT_IN_SPACE");
        }
        const upgraded = await createOrReplaceDeviceSession(req, user.id, {
          deviceId: req.body?.deviceId || verified.deviceId,
          persistent: true,
        });
        attachSessionCookiesAndHeaders(req, res, {
          accessToken: upgraded.accessToken,
          deviceSessionToken: upgraded.deviceSessionToken,
          deviceId: upgraded.deviceId,
          sessionId: upgraded.sessionId,
          persistent: upgraded.persistent,
        });
        return res.json({
          token: upgraded.accessToken,
          refreshToken: upgraded.deviceSessionToken,
          deviceSessionToken: upgraded.deviceSessionToken,
          deviceId: upgraded.deviceId,
          sessionId: upgraded.sessionId,
          space: "en",
          user: mapUser(user),
        });
      } catch (err) {
        if (err instanceof AppError && err.statusCode === 403) {
          clearSessionCookies(req, res);
          throw err;
        }
      }
    }

    // Fallback 2: Locally cached device profile (verified in en.users or SuperAdministrateur)
    const fallbackUserId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
    if (fallbackUserId) {
      let user = await prisma.user.findUnique({ where: { id: fallbackUserId } });
      if (!user || user.role === "SuperAdministrateur") {
        const superAdmin = await resolveSuperAdminProfileForEn({ userId: fallbackUserId });
        if (superAdmin) user = superAdmin;
      }
      if (!user) {
        clearSessionCookies(req, res);
        throw forbidden("This account does not exist in the Inge1 EN space.", "AUTH_ACCOUNT_NOT_IN_SPACE");
      }
      const upgraded = await createOrReplaceDeviceSession(req, user.id, {
        deviceId: req.body?.deviceId,
        persistent: true,
      });
      attachSessionCookiesAndHeaders(req, res, {
        accessToken: upgraded.accessToken,
        deviceSessionToken: upgraded.deviceSessionToken,
        deviceId: upgraded.deviceId,
        sessionId: upgraded.sessionId,
        persistent: upgraded.persistent,
      });
      return res.json({
        token: upgraded.accessToken,
        refreshToken: upgraded.deviceSessionToken,
        deviceSessionToken: upgraded.deviceSessionToken,
        deviceId: upgraded.deviceId,
        sessionId: upgraded.sessionId,
        space: "en",
        user: mapUser(user),
      });
    }

    clearSessionCookies(req, res);
    throw unauthorized("Session expired or revoked. Please sign in again.", "AUTH_SESSION_EXPIRED");
  })
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    let userId: string | undefined;
    let sessionId: string | undefined;

    const rawAccess = extractAccessTokenFromRequest(req);
    if (rawAccess) {
      try {
        const verified = await verifyAccessToken(rawAccess);
        userId = verified.userId;
        sessionId = verified.sessionId;
      } catch {
        // ignore
      }
      await revokeSupabaseSession(rawAccess);
    }

    await revokeCurrentDeviceSession(req, userId, sessionId);
    clearSessionCookies(req, res, true);

    if (userId) {
      const user = await prisma.user.findUnique({ where: { id: userId } }).catch(() => null);
      if (user) {
        await logUserActivity({
          userId: user.id,
          userNom: `${user.prenom} ${user.nom}`,
          userEmail: user.email,
          userRole: user.role,
          actionType: "LOGOUT",
          description: "Signed out of the Inge1 EN space on this device.",
        }).catch(() => undefined);
      }
    }

    res.json({ message: "Signed out successfully on this device." });
  })
);

router.get(
  "/me",
  authenticateJWT,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      clearSessionCookies(req, res);
      throw forbidden("This account does not exist in the Inge1 EN space.", "AUTH_ACCOUNT_NOT_IN_SPACE");
    }

    const existingDeviceSession = extractDeviceSessionTokenFromRequest(req);
    let activeAccessToken = extractAccessTokenFromRequest(req) || undefined;
    let activeDeviceSessionToken = existingDeviceSession || undefined;
    let activeDeviceId = req.tokenPayload?.deviceId || resolveDeviceId(req);
    let activeSessionId = req.tokenPayload?.sessionId;

    if (!existingDeviceSession && !req.tokenPayload?.sessionId) {
      const created = await createOrReplaceDeviceSession(req, user.id, {
        deviceId: activeDeviceId,
        persistent: true,
      });
      attachSessionCookiesAndHeaders(req, res, {
        accessToken: created.accessToken,
        deviceSessionToken: created.deviceSessionToken,
        deviceId: created.deviceId,
        sessionId: created.sessionId,
        persistent: created.persistent,
      });
      activeAccessToken = created.accessToken;
      activeDeviceSessionToken = created.deviceSessionToken;
      activeDeviceId = created.deviceId;
      activeSessionId = created.sessionId;
    }

    const renewedAccess = res.getHeader("X-Renewed-Access-Token");
    const rotatedSession = res.getHeader("X-Rotated-Device-Session");

    res.json({
      space: "en",
      user: mapUser(user),
      token: typeof renewedAccess === "string" ? renewedAccess : activeAccessToken,
      deviceSessionToken:
        typeof rotatedSession === "string" ? rotatedSession : activeDeviceSessionToken,
      deviceId: activeDeviceId,
      sessionId: activeSessionId,
    });
  })
);

router.get(
  "/sessions",
  authenticateJWT,
  asyncHandler(async (req, res) => {
    const currentSessionId = req.tokenPayload?.sessionId;
    const currentDeviceId = req.tokenPayload?.deviceId || resolveDeviceId(req);
    const sessions = await listActiveUserDeviceSessions(
      req.user!.id,
      currentSessionId,
      currentDeviceId
    );
    res.json({ sessions });
  })
);

router.delete(
  "/sessions/:sessionId",
  authenticateJWT,
  asyncHandler(async (req, res) => {
    const targetSessionId = String(req.params.sessionId || "").trim();
    if (!targetSessionId) {
      throw badRequest("Missing session identifier.");
    }
    await revokeDeviceSessionById(req.user!.id, targetSessionId);
    const isCurrent = req.tokenPayload?.sessionId === targetSessionId;
    if (isCurrent) {
      clearSessionCookies(req, res, true);
    }
    res.json({
      revokedSessionId: targetSessionId,
      revokedCurrentDevice: isCurrent,
      message: isCurrent
        ? "Current device session revoked."
        : "Selected device has been remotely signed out.",
    });
  })
);

router.post(
  "/logout-all",
  authenticateJWT,
  asyncHandler(async (req, res) => {
    const keepCurrent = req.body?.keepCurrentDevice !== false;
    const currentSessionId = keepCurrent ? req.tokenPayload?.sessionId : undefined;
    const revokedCount = await revokeAllUserSessions(req.user!.id, currentSessionId);
    if (!keepCurrent) {
      clearSessionCookies(req, res, true);
    }
    res.json({
      revokedCount,
      message: keepCurrent
        ? `${revokedCount} other device(s) signed out successfully.`
        : "All your sessions have been signed out.",
    });
  })
);

const bootstrapPasswordSchema = z.string().min(12).max(128)
  .regex(/[a-zA-Z]/)
  .regex(/[0-9]/)
  .regex(/[^a-zA-Z0-9\s]/);

async function bootstrapFirstSuperAdminEn(email: string, password: string) {
  if (!bootstrapPasswordSchema.safeParse(password).success) {
    throw badRequest(
      "The first SuperAdministrator password must contain at least 12 characters, one letter, one digit, and one special character."
    );
  }

  const user = await prisma.$transaction(async (tx) => {
    const existingSuperAdmin = await tx.user.findFirst({ where: { role: "SuperAdministrateur" }, select: { id: true } });
    const existingProfile = await tx.user.findUnique({ where: { email } });
    if (existingSuperAdmin || existingProfile) {
      throw unauthorized("SuperAdministrator EN initialization has already been completed.");
    }

    const existingAuthUser = await findSupabaseUserByEmail(email);
    if (existingAuthUser) {
      throw new AppError(409, "Cette adresse e-mail est déjà utilisée. / This email address is already in use.", undefined, "AUTH_EMAIL_ALREADY_USED");
    }

    const authId = await createSupabaseUser(email, password, { space: "en" });
    return tx.user.create({
      data: {
        id: authId,
        nom: "MANAGEMENT",
        prenom: "Super Admin ISJ (EN)",
        email,
        role: "SuperAdministrateur",
      },
    });
  });

  const session = await signInSupabase(email, password);
  return { user, session };
}

export default router;
