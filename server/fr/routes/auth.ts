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
  resolveSuperAdminProfileForFr,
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
}, z.string().regex(/^\+[0-9]{8,15}$/, "Numéro de téléphone invalide : saisissez les 9 chiffres après +237 (ex : 655123456).").optional());

const cleanEmailSchema = z.preprocess((val) => {
  if (typeof val !== "string") return val;
  return val.replace(/[\u200B-\u200D\uFEFF\s]/g, "").toLowerCase();
}, z.string().email("Adresse e-mail invalide.").max(200));

const registerSchema = z.object({
  nom: z.string().trim().min(1, "Veuillez renseigner votre nom.").max(80, "Le nom est trop long."),
  prenom: z.string().trim().min(1, "Veuillez renseigner votre prénom.").max(80, "Le prénom est trop long."),
  email: cleanEmailSchema,
  telephone: optionalCameroonPhoneSchema,
  motDePasse: z.string().min(6, "Le mot de passe doit contenir au moins 6 caractères.").max(128),
  role: z.string().optional(),
  deviceId: z.string().max(128).optional(),
  rememberMe: z.boolean().optional(),
  masterKey: z.string().max(256).optional(),
}).passthrough();

const loginSchema = z.object({
  email: cleanEmailSchema,
  motDePasse: z.string().min(1, "Le mot de passe est requis.").max(128),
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
    email: z.string().email("Adresse e-mail invalide.").max(200).optional(),
    telephone: z.string().min(8, "Numéro de téléphone invalide.").max(30).optional(),
  })
  .refine((data) => Boolean(data.email?.trim() || data.telephone?.trim()), {
    message: "Veuillez renseigner votre adresse e-mail ou votre numéro de téléphone.",
  });

const verifyResetCodeSchema = z
  .object({
    email: z.string().email("Adresse e-mail invalide.").max(200).optional(),
    telephone: z.string().min(8, "Numéro de téléphone invalide.").max(30).optional(),
    code: z.string().min(6, "Le code doit contenir au moins 6 chiffres.").max(12),
  })
  .refine((data) => Boolean(data.email?.trim() || data.telephone?.trim()), {
    message: "Veuillez renseigner votre adresse e-mail ou votre numéro de téléphone.",
  });

const resetPasswordSchema = z
  .object({
    email: z.string().email("Adresse e-mail invalide.").max(200).optional(),
    telephone: z.string().min(8, "Numéro de téléphone invalide.").max(30).optional(),
    code: z.string().min(6, "Jeton ou code de vérification requis.").max(1024),
    nouveauMotDePasse: z
      .string()
      .min(6, "Le mot de passe doit contenir au moins 6 caractères.")
      .max(128),
  })
  .refine((data) => Boolean(data.email?.trim() || data.telephone?.trim()), {
    message: "Veuillez renseigner votre adresse e-mail ou votre numéro de téléphone.",
  });

async function findUserByEmailOrPhoneInFr(email?: string, telephone?: string) {
  if (telephone && telephone.trim()) {
    const normalizedTarget = normalizePhoneNumber(telephone.trim());
    if (!normalizedTarget || normalizedTarget.length < 9) {
      throw badRequest("Format du numéro de téléphone invalide (ex: +2376XXXXXXXX).");
    }

    const usersWithPhone = await prisma.user.findMany({
      where: { telephone: { not: null } },
    });
    const matched = usersWithPhone.find(
      (u) => u.telephone && normalizePhoneNumber(u.telephone) === normalizedTarget
    );
    if (!matched) {
      throw badRequest(
        "Ce compte n'existe pas dans l'espace Inge1 FR. Vérifiez l'espace sélectionné ou créez un compte.",
        undefined,
        "AUTH_ACCOUNT_NOT_IN_SPACE"
      );
    }
    return { user: matched, normalizedPhone: normalizedTarget, viaSms: true };
  }

  const trimmedEmail = (email ?? "").trim().toLowerCase();
  let user = await prisma.user.findUnique({ where: { email: trimmedEmail } });
  if (!user || user.role === "SuperAdministrateur") {
    const superAdmin = await resolveSuperAdminProfileForFr({ email: trimmedEmail });
    if (superAdmin) user = superAdmin;
  }
  if (!user) {
    throw badRequest(
      "Ce compte n'existe pas dans l'espace Inge1 FR. Vérifiez l'espace sélectionné ou créez un compte.",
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
    const { user, normalizedPhone, viaSms } = await findUserByEmailOrPhoneInFr(email, telephone);

    if (viaSms && normalizedPhone) {
      const { sentBySms } = await requestPasswordResetSmsCode(
        normalizedPhone,
        user.id,
        user.email
      );
      if (!sentBySms) {
        throw badRequest(
          "L'envoi par SMS n'est pas encore actif. Veuillez choisir l'option 'Par E-mail'."
        );
      }
      return res.json({
        message: `Un code de réinitialisation par SMS a été envoyé au numéro ${normalizedPhone}.`,
        telephone: normalizedPhone,
      });
    }

    await requestPasswordResetCode(user.email, user.id);

    res.json({
      message: `Un code de vérification a été envoyé à l'adresse ${user.email}.`,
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
    const { user, normalizedPhone } = await findUserByEmailOrPhoneInFr(email, telephone);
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
        "Code vérifié avec succès ! Veuillez maintenant définir et confirmer votre nouveau mot de passe.",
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
    const { user, normalizedPhone, viaSms } = await findUserByEmailOrPhoneInFr(email, telephone);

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
        ? "A réinitialisé son mot de passe via code SMS (Inge1 FR)."
        : "A réinitialisé son mot de passe via code e-mail (Inge1 FR).",
    });

    res.json({
      message:
        "Votre mot de passe a été réinitialisé avec succès ! Vous pouvez maintenant vous connecter.",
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

    // Règle d'unicité globale : un e-mail = un compte dans un seul espace
    if (existing || existingAuth) {
      if (existing && !existingAuth) {
        // Compte pré-importé dans fr.users sans entrée Supabase Auth : activation autorisée uniquement dans fr
        const authId = await createSupabaseUser(trimmedEmail, motDePasse, {
          phone: trimmedTelephone ?? existing.telephone ?? undefined,
          reuseExistingAuthUser: true,
          customId: existing.id,
          space: "fr",
        });
        const user = await prisma.user.update({
          where: { email: trimmedEmail },
          data: {
            id: authId,
            nom: nom ? nom.trim().toUpperCase() : existing.nom,
            prenom: prenom ? prenom.trim() : existing.prenom,
            telephone: trimmedTelephone || existing.telephone,
          },
        });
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
        return res.status(201).json({
          token: deviceSession.accessToken,
          refreshToken: deviceSession.deviceSessionToken,
          deviceSessionToken: deviceSession.deviceSessionToken,
          deviceId: deviceSession.deviceId,
          sessionId: deviceSession.sessionId,
          expiresAt: deviceSession.expiresAt,
          space: "fr",
          user: mapUser(user),
          message: `Inscription réussie ! Votre compte ${user.role} (Inge1 FR) a été activé.`,
        });
      }
      throw new AppError(409, "Cette adresse e-mail est déjà utilisée.", undefined, "AUTH_EMAIL_ALREADY_USED");
    }

    const authId = await createSupabaseUser(trimmedEmail, motDePasse, {
      phone: trimmedTelephone ?? undefined,
      space: "fr",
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
      description: `Création du compte ${user.role} ${user.prenom} ${user.nom} dans l'espace Inge1 FR (${deviceSession.deviceName}).`,
    });

    res.status(201).json({
      token: deviceSession.accessToken,
      refreshToken: deviceSession.deviceSessionToken,
      deviceSessionToken: deviceSession.deviceSessionToken,
      deviceId: deviceSession.deviceId,
      sessionId: deviceSession.sessionId,
      expiresAt: deviceSession.expiresAt,
      space: "fr",
      user: mapUser(user),
      message: `Inscription réussie ! Votre compte ${user.role} (Inge1 FR) a été activé avec succès.`,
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
    const trimmedPassword = motDePasse.trim();
    const currentMasterKey = tryGetSuperAdminMasterKey();

    if (currentMasterKey && masterKeyMatches(masterKey, currentMasterKey)) {
      const [existingProfile, existingSuperAdmin] = await Promise.all([
        prisma.user.findUnique({ where: { email: trimmedEmail } }),
        prisma.user.findFirst({ where: { role: "SuperAdministrateur" }, select: { id: true } }),
      ]);
      if (!existingProfile && !existingSuperAdmin) {
        const result = await bootstrapFirstSuperAdminFr(trimmedEmail, motDePasse);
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
          description: `A initialisé le premier compte SuperAdministrateur Inge1 FR (${deviceSession.deviceName}).`,
        });
        return res.json({
          token: deviceSession.accessToken,
          refreshToken: deviceSession.deviceSessionToken,
          deviceSessionToken: deviceSession.deviceSessionToken,
          deviceId: deviceSession.deviceId,
          sessionId: deviceSession.sessionId,
          expiresAt: deviceSession.expiresAt,
          space: "fr",
          user: mapUser(result.user),
          message: "Compte SuperAdministrateur Inge1 FR initialisé avec succès.",
        });
      }
    }

    // 1. Vérification OBLIGATOIRE que le compte existe dans SA base (fr.users)
    // Seul un SuperAdministrateur a le droit de se connecter aux deux interfaces.
    let existingFrUser = await prisma.user.findUnique({ where: { email: trimmedEmail } });
    if (!existingFrUser || existingFrUser.role === "SuperAdministrateur") {
      const superAdmin = await resolveSuperAdminProfileForFr({ email: trimmedEmail });
      if (superAdmin) existingFrUser = superAdmin;
    }
    if (!existingFrUser) {
      throw forbidden(
        "Ce compte n'existe pas dans l'espace Inge1 FR. Vérifiez l'espace sélectionné ou créez un compte.",
        "AUTH_ACCOUNT_NOT_IN_SPACE"
      );
    }

    let session: any;
    try {
      session = await signInSupabase(trimmedEmail, motDePasse);
    } catch {
      const authUser = await findSupabaseUserByEmail(trimmedEmail);
      if (!authUser) {
        // Étudiant ou SuperAdmin historique dans fr.users sans entrée Auth
        try {
          await createSupabaseUser(trimmedEmail, trimmedPassword, {
            phone: existingFrUser.telephone ?? undefined,
            reuseExistingAuthUser: true,
            customId: existingFrUser.id,
            space: "fr",
          });
          session = await signInSupabase(trimmedEmail, trimmedPassword);
        } catch {
          throw unauthorized("Mot de passe incorrect. Veuillez vérifier votre saisie.", "AUTH_INVALID_CREDENTIALS");
        }
      } else {
        throw unauthorized("Mot de passe incorrect. Veuillez vérifier votre saisie.", "AUTH_INVALID_CREDENTIALS");
      }
    }

    let user = existingFrUser;
    if (session?.userId && user.id !== session.userId) {
      try {
        user = await prisma.user.update({
          where: { email: trimmedEmail },
          data: { id: session.userId },
        });
      } catch {
        // conserve existingFrUser
      }
    }
    if (user.role === "SuperAdministrateur") {
      await resolveSuperAdminProfileForFr({ userId: user.id, email: user.email });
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
      description: `S'est connecté à l'espace Inge1 FR (${deviceSession.deviceName}).`,
    });

    res.json({
      token: deviceSession.accessToken,
      refreshToken: deviceSession.deviceSessionToken,
      deviceSessionToken: deviceSession.deviceSessionToken,
      deviceId: deviceSession.deviceId,
      sessionId: deviceSession.sessionId,
      expiresAt: deviceSession.expiresAt,
      space: "fr",
      user: mapUser(user),
      message: `Bienvenue ${user.prenom} ${user.nom} !`,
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
          const superAdmin = await resolveSuperAdminProfileForFr({ userId: rotated.userId });
          if (superAdmin) user = superAdmin;
        }
        if (!user) {
          clearSessionCookies(req, res);
          throw forbidden(
            "Ce compte n'existe pas dans l'espace Inge1 FR.",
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
          space: "fr",
          user: mapUser(user),
        });
      }

      try {
        const supaSession = await refreshSupabaseSession(candidateToken);
        let user = await prisma.user.findUnique({ where: { id: supaSession.userId } });
        if (!user || user.role === "SuperAdministrateur") {
          const superAdmin = await resolveSuperAdminProfileForFr({ userId: supaSession.userId });
          if (superAdmin) user = superAdmin;
        }
        if (!user) {
          clearSessionCookies(req, res);
          throw forbidden("Ce compte n'existe pas dans l'espace Inge1 FR.", "AUTH_ACCOUNT_NOT_IN_SPACE");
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
          space: "fr",
          user: mapUser(user),
        });
      } catch (err) {
        if (err instanceof AppError && err.statusCode === 403) {
          clearSessionCookies(req, res);
          throw err;
        }
      }
    }

    // Fallback 1 : Jeton d'accès signé (même expiré) appartenant à l'espace FR (ou SuperAdministrateur)
    const rawAccess = extractAccessTokenFromRequest(req);
    if (rawAccess) {
      try {
        const verified = await verifyAccessTokenAllowExpired(rawAccess);
        let user = await prisma.user.findUnique({ where: { id: verified.userId } });
        if (!user || user.role === "SuperAdministrateur") {
          const superAdmin = await resolveSuperAdminProfileForFr({ userId: verified.userId });
          if (superAdmin) user = superAdmin;
        }
        if (!user) {
          clearSessionCookies(req, res);
          throw forbidden("Ce compte n'existe pas dans l'espace Inge1 FR.", "AUTH_ACCOUNT_NOT_IN_SPACE");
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
          space: "fr",
          user: mapUser(user),
        });
      } catch (err) {
        if (err instanceof AppError && err.statusCode === 403) {
          clearSessionCookies(req, res);
          throw err;
        }
      }
    }

    // Fallback 2 : Profil d'appareil mis en cache localement (vérifié dans fr.users ou SuperAdministrateur)
    const fallbackUserId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
    if (fallbackUserId) {
      let user = await prisma.user.findUnique({ where: { id: fallbackUserId } });
      if (!user || user.role === "SuperAdministrateur") {
        const superAdmin = await resolveSuperAdminProfileForFr({ userId: fallbackUserId });
        if (superAdmin) user = superAdmin;
      }
      if (!user) {
        clearSessionCookies(req, res);
        throw forbidden("Ce compte n'existe pas dans l'espace Inge1 FR.", "AUTH_ACCOUNT_NOT_IN_SPACE");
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
        space: "fr",
        user: mapUser(user),
      });
    }

    clearSessionCookies(req, res);
    throw unauthorized("Session expirée ou révoquée. Veuillez vous reconnecter.", "AUTH_SESSION_EXPIRED");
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
          description: "S'est déconnecté de l'espace Inge1 FR sur cet appareil.",
        }).catch(() => undefined);
      }
    }

    res.json({ message: "Déconnexion réussie sur cet appareil." });
  })
);

router.get(
  "/me",
  authenticateJWT,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      clearSessionCookies(req, res);
      throw forbidden("Ce compte n'existe pas dans l'espace Inge1 FR.", "AUTH_ACCOUNT_NOT_IN_SPACE");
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
      space: "fr",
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
      throw badRequest("Identifiant de session manquant.");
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
        ? "Session de cet appareil révoquée."
        : "L'appareil sélectionné a été déconnecté à distance.",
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
        ? `${revokedCount} autre(s) appareil(s) déconnecté(s) avec succès.`
        : "Toutes vos sessions ont été déconnectées.",
    });
  })
);

const bootstrapPasswordSchema = z.string().min(12).max(128)
  .regex(/[a-zA-Z]/)
  .regex(/[0-9]/)
  .regex(/[^a-zA-Z0-9\s]/);

async function bootstrapFirstSuperAdminFr(email: string, password: string) {
  if (!bootstrapPasswordSchema.safeParse(password).success) {
    throw badRequest(
      "Le premier mot de passe SuperAdministrateur doit contenir au moins 12 caractères, une lettre, un chiffre et un caractère spécial."
    );
  }

  const user = await prisma.$transaction(async (tx) => {
    const existingSuperAdmin = await tx.user.findFirst({ where: { role: "SuperAdministrateur" }, select: { id: true } });
    const existingProfile = await tx.user.findUnique({ where: { email } });
    if (existingSuperAdmin || existingProfile) {
      throw unauthorized("Initialisation SuperAdministrateur FR déjà effectuée.");
    }

    const existingAuthUser = await findSupabaseUserByEmail(email);
    if (existingAuthUser) {
      throw new AppError(409, "Cette adresse e-mail est déjà utilisée.", undefined, "AUTH_EMAIL_ALREADY_USED");
    }

    const authId = await createSupabaseUser(email, password, { space: "fr" });
    return tx.user.create({
      data: {
        id: authId,
        nom: "DIRECTION",
        prenom: "Super Admin ISJ (FR)",
        email,
        role: "SuperAdministrateur",
      },
    });
  });

  const session = await signInSupabase(email, password);
  return { user, session };
}

export default router;
