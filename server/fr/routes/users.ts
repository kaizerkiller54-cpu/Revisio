import { Router } from "express";
import { z } from "zod";
import { randomBytes } from "crypto";
import { prisma } from "../prisma/client";
import { asyncHandler } from "../utils/asyncHandler";
import { badRequest, forbidden, notFound } from "../utils/errors";
import { mapUser, mapDocument, mapContribution, mapActivity } from "../utils/mappers";
import { authenticateJWT } from "../middlewares/authenticate";
import { requireRole } from "../middlewares/authorize";
import { validate } from "../middlewares/validate";
import {
  createSupabaseUser,
  deleteSupabaseUser,
  normalizePhoneNumber,
  signInSupabase,
  updateSupabaseEmail,
  updateSupabasePassword,
  updateSupabasePhone,
} from "../services/auth.service";
import { logAdminAction } from "../services/audit.service";
import { logUserActivity } from "../services/activity.service";
import { createNotification } from "../services/notification.service";
import { supabaseAdmin } from "../services/supabase";

const router = Router();

const uuidParam = z.object({ id: z.string().uuid("Identifiant invalide.") });

const nullableCameroonPhoneSchema = z.preprocess((val) => {
  if (val === null) return null;
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed === "+237") return null;
  return normalizePhoneNumber(trimmed);
}, z.string().regex(/^\+237[0-9]{9}$/, "Numéro de téléphone invalide : saisissez les 9 chiffres après +237 (ex : 655123456).").optional().nullable());

const profileSchema = z.object({
  nom: z.string().min(1).max(80).optional(),
  prenom: z.string().min(1).max(80).optional(),
  email: z.string().email().max(200).optional(),
  telephone: nullableCameroonPhoneSchema,
  currentMotDePasse: z.string().min(1).max(128).optional(),
  nouveauMotDePasse: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(128)
    .regex(/[a-zA-Z]/, "Le mot de passe doit contenir au moins une lettre.")
    .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre.").optional(),
});

const createUserSchema = z.object({
  nom: z.string().min(1).max(80),
  prenom: z.string().min(1).max(80),
  email: z.string().email().max(200),
  role: z.enum(["Etudiant", "Administrateur", "SuperAdministrateur"]).optional(),
  telephone: nullableCameroonPhoneSchema,
  motDePasse: z.string().min(8).max(128).regex(/[a-zA-Z]/).regex(/[0-9]/).optional(),
});

const updateRoleSchema = z.object({
  role: z.enum(["Etudiant", "Administrateur", "SuperAdministrateur"]),
});

// Synchronise et lit les favoris de l'utilisateur dans la table fr.favoris
async function getUserFavoriteDocumentIdsFr(userId: string): Promise<string[]> {
  const rows = await (prisma as any).favori.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  if (rows.length > 0) {
    return rows.map((r: any) => r.documentId);
  }

  // Rétro-compatibilité FR : migration transparente des favoris depuis user_metadata vers fr.favoris
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (!error && data?.user) {
      const raw = data.user.user_metadata?.favorites_fr ?? data.user.user_metadata?.favorites;
      if (Array.isArray(raw) && raw.length > 0) {
        const validIds = raw.filter((id: any) => typeof id === "string" && id.length > 0);
        for (const docId of validIds) {
          await (prisma as any).favori.create({
            data: { userId, documentId: docId },
          }).catch(() => undefined);
        }
        return validIds;
      }
    }
  } catch {
    // ignore
  }
  return [];
}

router.get(
  "/favorites",
  authenticateJWT,
  asyncHandler(async (req, res) => {
    const favs = await getUserFavoriteDocumentIdsFr(req.user!.id);
    res.json({ favorites: favs });
  })
);

const toggleFavoriteSchema = z.object({
  documentId: z.string().uuid("Identifiant de document invalide."),
});

router.post(
  "/favorites/toggle",
  authenticateJWT,
  validate(toggleFavoriteSchema),
  asyncHandler(async (req, res) => {
    const { documentId } = req.body;
    const userId = req.user!.id;

    // Vérifie que le document existe dans l'espace FR
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) {
      throw notFound("Ce document n'existe pas dans l'espace Inge1 FR.");
    }

    const existingFavs = await getUserFavoriteDocumentIdsFr(userId);
    const isFav = existingFavs.includes(documentId);

    if (isFav) {
      await (prisma as any).favori.deleteMany({
        where: { userId, documentId },
      });
    } else {
      await (prisma as any).favori.create({
        data: { userId, documentId },
      });
    }

    const updatedFavs = isFav
      ? existingFavs.filter((id) => id !== documentId)
      : [...existingFavs, documentId];

    // Sauvegarde également dans user_metadata.favorites_fr pour persistance serverless
    try {
      const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
      if (data?.user) {
        const currentMeta = data.user.user_metadata || {};
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          user_metadata: {
            ...currentMeta,
            favorites_fr: updatedFavs,
            favorites: updatedFavs,
          },
        });
      }
    } catch {
      // ignore
    }

    await logUserActivity({
      userId,
      userNom: `${req.user!.prenom} ${req.user!.nom}`,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      actionType: isFav ? "FAVORITE_REMOVE" : "FAVORITE_ADD",
      description: isFav
        ? `A retiré l'épreuve '${doc.titre}' de ses favoris.`
        : `A ajouté l'épreuve '${doc.titre}' à ses favoris de révision.`,
      targetId: documentId,
      targetTitle: doc.titre,
    });

    res.json({
      favorites: updatedFavs,
      isFavorite: !isFav,
      message: !isFav ? "Épreuve ajoutée à vos favoris !" : "Épreuve retirée de vos favoris.",
    });
  })
);

router.put(
  "/profile",
  authenticateJWT,
  validate(profileSchema),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      throw notFound("Utilisateur non trouvé.");
    }
    const { nom, prenom, email, telephone, nouveauMotDePasse, currentMotDePasse } = req.body;

    let newEmail = user.email;
    if (email && email.trim().toLowerCase() !== user.email) {
      const existing = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
      if (existing) {
        throw badRequest("Cette adresse e-mail est déjà utilisée par un autre compte.");
      }
      newEmail = email.trim().toLowerCase();
    }

    const newTelephone = telephone !== undefined ? (telephone?.trim() || null) : user.telephone;

    const requiresReauthentication = newEmail !== user.email || !!nouveauMotDePasse;
    if (requiresReauthentication) {
      if (!currentMotDePasse) {
        throw badRequest("Confirmez votre mot de passe actuel pour modifier l'e-mail ou le mot de passe.");
      }
      await signInSupabase(user.email, currentMotDePasse);
    }

    if (newEmail !== user.email) {
      await updateSupabaseEmail(user.id, newEmail);
    }
    if (newTelephone !== user.telephone) {
      await updateSupabasePhone(user.id, newTelephone);
    }
    if (nouveauMotDePasse) {
      await updateSupabasePassword(user.id, nouveauMotDePasse.trim());
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        nom: nom?.trim().toUpperCase() ?? user.nom,
        prenom: prenom?.trim() ?? user.prenom,
        email: newEmail,
        telephone: newTelephone,
      },
    });

    res.json({ user: mapUser(updated), message: "Vos informations de profil ont été mises à jour avec succès !" });
  })
);

router.get(
  "/",
  authenticateJWT,
  requireRole("Administrateur", "SuperAdministrateur"),
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
    res.json(users.map(mapUser));
  })
);

router.get(
  "/:id/details",
  authenticateJWT,
  requireRole("Administrateur", "SuperAdministrateur"),
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      throw notFound("Utilisateur non trouvé dans l'espace Inge1 FR.");
    }

    const [supaUserRes, activities, userContribs, favoriteIds] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(target.id).catch(() => ({ data: { user: null }, error: null })),
      prisma.userActivity.findMany({
        where: { userId: target.id },
        orderBy: { timestamp: "desc" },
      }).catch(() => []),
      prisma.contribution.findMany({
        where: { utilisateurId: target.id },
        orderBy: { dateEnvoi: "desc" },
      }).catch(() => []),
      getUserFavoriteDocumentIdsFr(target.id),
    ]);

    const supaUser = supaUserRes?.data?.user ?? null;

    const loginActivities = activities
      .filter((a) => a.actionType === "LOGIN" || a.actionType === "REGISTER")
      .map(mapActivity);

    const lastSignInAt = supaUser?.last_sign_in_at || loginActivities[0]?.timestamp || null;
    const lastLogins = [...loginActivities];

    let favoriteDocuments: ReturnType<typeof mapDocument>[] = [];
    if (favoriteIds.length > 0) {
      const docs = await prisma.document
        .findMany({
          where: { id: { in: favoriteIds } },
          include: { matiere: true },
        })
        .catch(() => []);
      favoriteDocuments = docs.map(mapDocument);
    }

    const mappedContribs = userContribs.map(mapContribution);
    const pendingContributions = mappedContribs.filter((c) => c.statut === "En attente");

    res.json({
      user: mapUser(target),
      lastSignInAt,
      lastLogins: lastLogins.slice(0, 10),
      favoriteIds,
      favoriteDocuments,
      pendingContributions,
      allContributions: mappedContribs,
      recentActivities: activities.slice(0, 12).map(mapActivity),
    });
  })
);

router.post(
  "/",
  authenticateJWT,
  requireRole("SuperAdministrateur"),
  validate(createUserSchema),
  asyncHandler(async (req, res) => {
    const { nom, prenom, email, role, telephone, motDePasse } = req.body;
    const trimmedEmail = email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: trimmedEmail } });
    if (existing) {
      throw badRequest("Un utilisateur avec cet e-mail existe déjà dans l'espace Inge1 FR.", undefined, "AUTH_EMAIL_ALREADY_USED");
    }
    const assignedRole = role ?? "Administrateur";
    const trimmedTelephone = telephone?.trim() || null;
    const temporaryPassword = motDePasse?.trim() || `${randomBytes(18).toString("base64url")}aA1!`;
    const authId = await createSupabaseUser(trimmedEmail, temporaryPassword, {
      phone: trimmedTelephone ?? undefined,
      space: "fr",
    });
    const user = await prisma.user.create({
      data: {
        id: authId,
        nom: nom.trim().toUpperCase(),
        prenom: prenom.trim(),
        email: trimmedEmail,
        telephone: trimmedTelephone,
        role: assignedRole,
      },
    });

    await logAdminAction({
      adminId: req.user!.id,
      adminNom: `${req.user!.prenom} ${req.user!.nom}`,
      adminEmail: req.user!.email,
      action: "CREATE_USER",
      details: `A créé le compte '${user.prenom} ${user.nom}' (${user.email}) attribué au rôle '${user.role}'.`,
      targetId: user.id,
      targetName: `${user.prenom} ${user.nom}`,
    });

    res.status(201).json({
      message: motDePasse
        ? "Utilisateur créé avec succès."
        : "Utilisateur créé avec succès. Un mot de passe temporaire aléatoire lui a été attribué.",
      user: mapUser(user),
      ...(motDePasse ? {} : { temporaryPassword }),
    });
  })
);

router.put(
  "/:id/role",
  authenticateJWT,
  requireRole("SuperAdministrateur"),
  validate(uuidParam, "params"),
  validate(updateRoleSchema),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      throw notFound("Utilisateur non trouvé.");
    }
    if (target.id === req.user!.id) {
      throw forbidden("Vous ne pouvez pas modifier votre propre rôle.");
    }
    const { role } = req.body;
    const oldRole = target.role;
    const updated = await prisma.user.update({ where: { id: target.id }, data: { role } });

    await logAdminAction({
      adminId: req.user!.id,
      adminNom: `${req.user!.prenom} ${req.user!.nom}`,
      adminEmail: req.user!.email,
      action: "CHANGE_USER_ROLE",
      details: `A modifié le rôle de ${updated.prenom} ${updated.nom} (${updated.email}) de '${oldRole}' à '${role}'.`,
      targetId: updated.id,
      targetName: `${updated.prenom} ${updated.nom}`,
    });

    await createNotification(
      updated.id,
      "Élévation / Modification de Rôle",
      `Félicitations ! Vos privilèges système sur la plateforme ISJ Revisio (Inge1 FR) ont été mis à jour au statut '${role}'.`,
      role === "Administrateur" || role === "SuperAdministrateur" ? "success" : "info",
      role === "Administrateur" ? "admin-documents" : role === "SuperAdministrateur" ? "super-admin-audit" : undefined
    );

    res.json({ message: "Le rôle a été mis à jour avec succès.", user: mapUser(updated) });
  })
);

router.delete(
  "/:id",
  authenticateJWT,
  requireRole("SuperAdministrateur"),
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) {
      throw notFound("Utilisateur non trouvé.");
    }
    if (target.id === req.user!.id) {
      throw forbidden("Vous ne pouvez pas supprimer votre propre compte.");
    }
    await deleteSupabaseUser(target.id);
    await prisma.user.delete({ where: { id: target.id } });

    await logAdminAction({
      adminId: req.user!.id,
      adminNom: `${req.user!.prenom} ${req.user!.nom}`,
      adminEmail: req.user!.email,
      action: "DELETE_USER",
      details: `A supprimé le compte '${target.prenom} ${target.nom}' (${target.email}, rôle ${target.role}).`,
      targetId: target.id,
      targetName: `${target.prenom} ${target.nom}`,
    });

    res.json({ message: "Compte supprimé avec succès." });
  })
);

export default router;
