import type { NextFunction, Request, Response } from "express";
import { prisma } from "../prisma/client";
import {
  resolveSuperAdminProfileForEn,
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
        if (verified.space !== "en") {
          return next(
            forbidden(
              "Access denied: this token belongs to another space.",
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
        // If the JWT expired but its cryptographic signature and space ("en") are valid
        // and it was not revoked by a logout, transparently renew the device session
        try {
          const verifiedExpired = await verifyAccessTokenAllowExpired(rawAccessToken);
          if (verifiedExpired.space !== "en") {
            return next(
              forbidden(
                "Access denied: this token belongs to another space.",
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
          space: "en",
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
        space: "en",
        tokenType: "access",
        sessionId: renewed.sessionId,
        deviceId: renewed.deviceId,
      };
    }

    if (!payload) {
      return next(unauthorized("Session expired or unauthenticated.", "AUTH_SESSION_EXPIRED"));
    }

    // Must verify that the user exists in `en.users` (or is a SuperAdministrateur authorized across both spaces)
    let user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.role === "SuperAdministrateur") {
      const resolvedSuperAdmin = await resolveSuperAdminProfileForEn({ userId: payload.userId });
      if (resolvedSuperAdmin) {
        user = resolvedSuperAdmin;
      }
    }
    if (!user) {
      return next(
        forbidden(
          "Ce compte n'existe pas dans l'espace Inge1 EN. Vérifiez l'espace sélectionné ou créez un compte. / This account does not exist in the Inge1 EN space. Please check the selected space or create an account.",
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
      space: "en",
    };
    req.tokenPayload = payload;
    next();
  } catch (err) {
    next(err);
  }
}
