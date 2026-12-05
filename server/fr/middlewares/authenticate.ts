import type { NextFunction, Request, Response } from "express";
import { prisma } from "../prisma/client";
import {
  resolveSuperAdminProfileForFr,
  verifyAccessToken,
  verifyAccessTokenAllowExpired,
  type JwtPayload,
} from "../services/auth.service";
import {
  attachSessionCookiesAndHeaders,
  createOrReplaceDeviceSession,
  extractAccessTokenFromRequest,
  extractDeviceSessionTokenFromRequest,
  isSessionActiveOnServer,
  verifyAndRotateDeviceSessionToken,
} from "../services/session.service";
import { AppError, forbidden, unauthorized } from "../utils/errors";

export async function authenticateJWT(req: Request, res: Response, next: NextFunction) {
  try {
    const rawAccessToken = extractAccessTokenFromRequest(req);
    const rawDeviceSessionToken = extractDeviceSessionTokenFromRequest(req);

    let payload: JwtPayload | null = null;
    let shouldUpgradeExpiredToken = false;

    if (rawAccessToken) {
      try {
        const verified = await verifyAccessToken(rawAccessToken);
        if (verified.space !== "fr") {
          return next(
            forbidden(
              "Accès refusé : ce jeton appartient à un autre espace.",
              "AUTH_CROSS_SPACE_FORBIDDEN"
            )
          );
        }
        const isActive = await isSessionActiveOnServer(
          verified.userId,
          verified.sessionId,
          rawAccessToken
        );
        if (isActive) {
          payload = verified;
        }
      } catch (err) {
        if (err instanceof AppError && err.statusCode === 403) {
          return next(err);
        }
        // Si le JWT a expiré mais que sa signature cryptographique et son espace ("fr") sont valides
        // et qu'il n'a pas été révoqué par une déconnexion, on autorise la reconduction transparente
        try {
          const verifiedExpired = await verifyAccessTokenAllowExpired(rawAccessToken);
          if (verifiedExpired.space !== "fr") {
            return next(
              forbidden(
                "Accès refusé : ce jeton appartient à un autre espace.",
                "AUTH_CROSS_SPACE_FORBIDDEN"
              )
            );
          }
          const isActive = await isSessionActiveOnServer(
            verifiedExpired.userId,
            verifiedExpired.sessionId,
            rawAccessToken
          );
          if (isActive) {
            payload = verifiedExpired;
            shouldUpgradeExpiredToken = true;
          }
        } catch (expiredErr) {
          if (expiredErr instanceof AppError && expiredErr.statusCode === 403) {
            return next(expiredErr);
          }
          payload = null;
        }
      }
    }

    if ((!payload || shouldUpgradeExpiredToken) && rawDeviceSessionToken) {
      const rotatedSession = await verifyAndRotateDeviceSessionToken(
        req,
        rawDeviceSessionToken,
        false
      );
      if (rotatedSession) {
        attachSessionCookiesAndHeaders(req, res, {
          accessToken: rotatedSession.accessToken,
          deviceSessionToken: rotatedSession.deviceSessionToken,
          deviceId: rotatedSession.deviceId,
          sessionId: rotatedSession.sessionId,
          persistent: rotatedSession.persistent,
        });
        payload = {
          userId: rotatedSession.userId,
          role: "authenticated",
          space: "fr",
          tokenType: "access",
          sessionId: rotatedSession.sessionId,
          deviceId: rotatedSession.deviceId,
        };
        shouldUpgradeExpiredToken = false;
      }
    }

    if (payload && shouldUpgradeExpiredToken) {
      const renewed = await createOrReplaceDeviceSession(req, payload.userId, {
        deviceId: payload.deviceId,
        persistent: true,
      });
      attachSessionCookiesAndHeaders(req, res, {
        accessToken: renewed.accessToken,
        deviceSessionToken: renewed.deviceSessionToken,
        deviceId: renewed.deviceId,
        sessionId: renewed.sessionId,
        persistent: renewed.persistent,
      });
      payload = {
        userId: payload.userId,
        role: "authenticated",
        space: "fr",
        tokenType: "access",
        sessionId: renewed.sessionId,
        deviceId: renewed.deviceId,
      };
    }

    if (!payload) {
      return next(unauthorized("Session expirée ou non authentifiée.", "AUTH_SESSION_EXPIRED"));
    }

    // Vérifie que l'utilisateur existe dans `fr.users` (ou est un SuperAdministrateur autorisé sur les deux espaces)
    let user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.role === "SuperAdministrateur") {
      const resolvedSuperAdmin = await resolveSuperAdminProfileForFr({ userId: payload.userId });
      if (resolvedSuperAdmin) {
        user = resolvedSuperAdmin;
      }
    }
    if (!user) {
      return next(
        forbidden(
          "Ce compte n'existe pas dans l'espace Inge1 FR. Vérifiez l'espace sélectionné ou créez un compte.",
          "AUTH_ACCOUNT_NOT_IN_SPACE"
        )
      );
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      nom: user.nom,
      prenom: user.prenom,
      space: "fr",
    };
    req.tokenPayload = payload;
    next();
  } catch (err) {
    next(err);
  }
}
