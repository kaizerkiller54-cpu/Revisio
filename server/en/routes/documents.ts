import express, { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma/client";
import { asyncHandler } from "../utils/asyncHandler";
import { badRequest, forbidden, notFound } from "../utils/errors";
import { mapDocument, semestreToDb, statutToDb } from "../utils/mappers";
import { authenticateJWT } from "../middlewares/authenticate";
import { requireRole } from "../middlewares/authorize";
import { validate } from "../middlewares/validate";
import { downloadRateLimiter, searchRateLimiter, suggestRateLimiter } from "../middlewares/rateLimit";
import { logUserActivity } from "../services/activity.service";
import { logAdminAction } from "../services/audit.service";
import {
  assertEnStorageAccess,
  deleteStorageFileByUrl,
  downloadPdfBufferWithFallback,
  resolvePdfUrl,
} from "../services/supabase";
import { stampPdf } from "../services/pdf-watermark.service";
import { searchDocuments, suggestDocuments } from "../services/search.service";

const router = Router();

const uuidParam = z.object({ id: z.string().uuid("Invalid identifier.") });

const listQuerySchema = z.object({
  search: z.string().max(200).optional(),
  matiere: z.string().max(120).optional(),
  semestre: z.string().max(20).optional(),
  typeEpreuve: z.string().max(10).optional(),
  anneeAcademique: z.string().max(20).optional(),
  statut: z.string().max(20).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
}).refine((query) => (query.page === undefined) === (query.pageSize === undefined), {
  message: "page and pageSize must be provided together.",
});

const suggestQuerySchema = z.object({
  q: z.string().min(2).max(200),
  limit: z.coerce.number().int().positive().max(10).optional(),
});

const visibilitySchema = z.object({ visible: z.boolean() });

const createSchema = z.object({
  titre: z.string().min(2, "Title is required.").max(200),
  matiere: z.string().min(2, "Subject is required.").max(120),
  semestre: z.enum(["Semestre 1", "Semestre 2"]),
  typeEpreuve: z.enum(["CC", "SN", "SR", "TD", "TP", "Cours"]),
  anneeAcademique: z.string().min(4, "Academic year is required.").max(20),
  fichierUrl: z
    .string()
    .min(1, "File is required.")
    .max(23_000_000, "File is too large (maximum 15 MB)."),
  fichierNom: z.string().min(1, "Filename is required.").max(255),
});

const updateSchema = z.object({
  titre: z.string().min(2).max(200).optional(),
  matiere: z.string().min(2).max(120).optional(),
  semestre: z.enum(["Semestre 1", "Semestre 2"]).optional(),
  typeEpreuve: z.enum(["CC", "SN", "SR", "TD", "TP", "Cours"]).optional(),
  anneeAcademique: z.string().min(4).max(20).optional(),
});

async function resolveMatiere(matiereNom: string, semestre: "Semestre 1" | "Semestre 2") {
  const trimmed = matiereNom.trim();
  let matiere = await prisma.matiere.findFirst({ where: { nom: trimmed } });
  if (!matiere) {
    matiere = await prisma.matiere.findFirst({
      where: { nom: { equals: trimmed, mode: "insensitive" } },
    });
  }
  if (!matiere) {
    matiere = await prisma.matiere.create({
      data: {
        nom: trimmed,
        code: `AUTO-EN-${Date.now()}`,
        semestre: semestreToDb(semestre),
      },
    });
  }
  return matiere;
}

router.get(
  "/",
  validate(listQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const { search, matiere, semestre, typeEpreuve, anneeAcademique, statut, page, pageSize } = req.query as z.infer<typeof listQuerySchema>;

    const where: Prisma.DocumentWhereInput = { visible: true };
    const isAdmin =
      req.user !== undefined &&
      (req.user.role === "Administrateur" || req.user.role === "SuperAdministrateur");
    where.statut = isAdmin && statut ? statutToDb(statut) : "Publie";

    if (search) {
      const q = search.toLowerCase();
      where.OR = [
        { titre: { contains: q, mode: "insensitive" } },
        { anneeAcademique: { contains: q, mode: "insensitive" } },
        { matiere: { nom: { contains: q, mode: "insensitive" } } },
      ];
    }
    if (matiere && matiere !== "Toutes" && matiere !== "All") {
      where.matiere = { nom: matiere };
    }
    if (semestre && semestre !== "Tous" && semestre !== "All") {
      where.semestre = semestreToDb(semestre);
    }
    if (typeEpreuve && typeEpreuve !== "Tous" && typeEpreuve !== "All") {
      where.typeEpreuve = typeEpreuve as "CC" | "SN" | "SR" | "TD" | "TP" | "Cours";
    }
    if (anneeAcademique && anneeAcademique !== "Toutes" && anneeAcademique !== "All") {
      where.anneeAcademique = anneeAcademique;
    }

    const orderBy = { createdAt: "desc" as const };

    if (page && pageSize) {
      const [rows, total] = await Promise.all([
        prisma.document.findMany({ where, include: { matiere: true }, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.document.count({ where }),
      ]);
      return res.json({ data: rows.map(mapDocument), total, page, pageSize });
    }

    const rows = await prisma.document.findMany({ where, include: { matiere: true }, orderBy, take: 500 });
    res.json(rows.map(mapDocument));
  })
);

router.get(
  "/search",
  searchRateLimiter,
  validate(listQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const query = req.query as z.infer<typeof listQuerySchema>;
    const isAdmin =
      req.user !== undefined &&
      (req.user.role === "Administrateur" || req.user.role === "SuperAdministrateur");
    const result = await searchDocuments({
      search: query.search,
      matiere: query.matiere,
      semestre: query.semestre,
      typeEpreuve: query.typeEpreuve,
      anneeAcademique: query.anneeAcademique,
      statut: isAdmin ? query.statut : undefined,
      page: query.page,
      pageSize: query.pageSize,
    });
    res.json(result);
  })
);

router.get(
  "/suggest",
  suggestRateLimiter,
  validate(suggestQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const { q, limit } = req.query as { q?: string; limit?: string };
    const suggestions = await suggestDocuments(String(q ?? ""), limit ? Number(limit) : undefined);
    res.json({ data: suggestions });
  })
);

router.get(
  "/hidden",
  authenticateJWT,
  requireRole("SuperAdministrateur"),
  asyncHandler(async (_req, res) => {
    const rows = await prisma.document.findMany({
      where: { visible: false },
      include: { matiere: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(rows.map(mapDocument));
  })
);

const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;

function isPdfBuffer(buffer: Buffer): boolean {
  const head = buffer.subarray(0, Math.min(buffer.length, 1024 + 5));
  return head.includes(Buffer.from("%PDF-"));
}

function buildAttachmentHeader(safeName: string): string {
  const asciiName = safeName.replace(/[^\x00-\x7F]/g, "_").replace(/["\\]/g, "_") || "exam_paper.pdf";
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;
}

router.get(
  "/:id/preview",
  authenticateJWT,
  downloadRateLimiter,
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id }, include: { matiere: true } });
    const canPreviewHidden = req.user?.role === "SuperAdministrateur" || req.user?.role === "Administrateur";
    if (!doc || ((!doc.visible || doc.statut !== "Publie") && !canPreviewHidden)) {
      throw notFound("Exam paper not found in the Inge1 EN space.");
    }
    assertEnStorageAccess(doc.fichierUrl);
    const buffer = await downloadPdfBufferWithFallback({
      urls: [doc.fichierUrl],
      title: doc.titre,
      fileName: doc.fichierNom,
      matiere: (doc as any).matiere?.nom,
      typeEpreuve: doc.typeEpreuve,
      anneeAcademique: doc.anneeAcademique,
    });
    if (!isPdfBuffer(buffer) || buffer.length > MAX_DOWNLOAD_BYTES) throw notFound("Exam PDF file not found.");
    const stamped = Buffer.from(await stampPdf(buffer));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Content-Length", String(stamped.length));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(stamped);
  })
);

const recentUserDocumentDownloads = new Map<string, number>();
const DOWNLOAD_COUNT_COOLDOWN_MS = 5 * 60 * 1000;

router.get(
  "/:id/download",
  authenticateJWT,
  downloadRateLimiter,
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id }, include: { matiere: true } });
    const canDownloadHidden = req.user?.role === "SuperAdministrateur" || req.user?.role === "Administrateur";
    if (!doc || ((!doc.visible || doc.statut !== "Publie") && !canDownloadHidden)) {
      throw notFound("Exam paper not found in the Inge1 EN space.");
    }
    assertEnStorageAccess(doc.fichierUrl);

    const fileName = doc.fichierNom || `${doc.titre}.pdf`;
    const safeName = fileName.replace(/[^\w.\-éèêëàâîïôûùçÉÈÊËÀÂÎÏÔÛÙÇ]+/g, "_").slice(0, 180) || "exam_paper.pdf";

    const buffer = await downloadPdfBufferWithFallback({
      urls: [doc.fichierUrl],
      title: doc.titre,
      fileName: doc.fichierNom,
      matiere: (doc as any).matiere?.nom,
      typeEpreuve: doc.typeEpreuve,
      anneeAcademique: doc.anneeAcademique,
    });

    if (!isPdfBuffer(buffer) || buffer.length > MAX_DOWNLOAD_BYTES) {
      throw notFound("Exam PDF file not found.");
    }

    const outBuffer = Buffer.from(await stampPdf(buffer));

    const userId = req.user!.id;
    const dedupKey = `${userId}::${doc.id}`;
    const nowMs = Date.now();
    const lastMemoryDownload = recentUserDocumentDownloads.get(dedupKey);
    let shouldCountDownload =
      lastMemoryDownload === undefined || nowMs - lastMemoryDownload >= DOWNLOAD_COUNT_COOLDOWN_MS;

    if (shouldCountDownload) {
      const recentCutoff = new Date(nowMs - DOWNLOAD_COUNT_COOLDOWN_MS);
      const existingRecentLog = await prisma.userActivity
        .findFirst({
          where: {
            userId,
            targetId: doc.id,
            actionType: "DOWNLOAD_DOCUMENT",
            timestamp: { gte: recentCutoff },
          },
        })
        .catch(() => null);

      if (existingRecentLog) {
        shouldCountDownload = false;
      }
    }

    let currentDownloadsCount = doc.telechargementsCount || 0;

    if (shouldCountDownload) {
      recentUserDocumentDownloads.set(dedupKey, nowMs);
      const updated = await prisma.document.update({
        where: { id: doc.id },
        data: { telechargementsCount: { increment: 1 } },
      });
      currentDownloadsCount = updated.telechargementsCount;

      const matiereLabel = (doc as any).matiere?.nom || doc.matiereId;
      await logUserActivity({
        userId,
        userNom: `${req.user!.prenom} ${req.user!.nom}`,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        actionType: "DOWNLOAD_DOCUMENT",
        description: `Downloaded exam paper '${doc.titre}' (${matiereLabel}).`,
        targetId: doc.id,
        targetTitle: doc.titre,
      });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", buildAttachmentHeader(safeName));
    res.setHeader("Content-Length", String(outBuffer.length));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Document-Downloads-Count", String(currentDownloadsCount));
    res.send(outBuffer);
  })
);

router.get(
  "/:id",
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id }, include: { matiere: true } });
    if (!doc || doc.statut !== "Publie" || !doc.visible) {
      throw notFound("Exam paper not found.");
    }
    res.json(mapDocument(doc));
  })
);

router.post(
  "/",
  authenticateJWT,
  requireRole("Administrateur", "SuperAdministrateur"),
  express.json({ limit: "22mb" }),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const { titre, matiere, semestre, typeEpreuve, anneeAcademique, fichierUrl, fichierNom } = req.body;
    const matiereRow = await resolveMatiere(matiere, semestre);
    const fichierStorageUrl = await resolvePdfUrl(fichierUrl, fichierNom);

    const doc = await prisma.document.create({
      data: {
        titre: titre.trim(),
        matiereId: matiereRow.id,
        semestre: semestreToDb(semestre),
        typeEpreuve,
        anneeAcademique,
        fichierUrl: fichierStorageUrl,
        fichierNom,
        statut: "Publie",
        visible: anneeAcademique !== "2026-2027",
        datePublication: new Date(),
      },
    });

    if (doc.visible) {
      await prisma.userNotification.create({
        data: {
          userId: "ALL",
          titre: "New exam paper available",
          message: `${doc.titre} — ${matiereRow.nom}, ${doc.typeEpreuve} (${doc.anneeAcademique}).`,
          type: "info",
          linkTab: "exams",
        },
      });
    }

    await logAdminAction({
      adminId: req.user!.id,
      adminNom: `${req.user!.prenom} ${req.user!.nom}`,
      adminEmail: req.user!.email,
      action: "CREATE_DOCUMENT",
      details: doc.visible
        ? `Created and published exam paper '${doc.titre}' (${matiere} ${anneeAcademique}).`
        : `Added exam paper '${doc.titre}' (${matiere} ${anneeAcademique}), hidden until published by a super administrator.`,
      targetId: doc.id,
      targetName: doc.titre,
    });

    res.status(201).json({
      message: doc.visible
        ? "Document created and published successfully."
        : "Exam paper added and hidden until published by a super administrator.",
      document: mapDocument({ ...doc, matiere: matiereRow }),
    });
  })
);

router.put(
  "/:id/visibility",
  authenticateJWT,
  requireRole("SuperAdministrateur"),
  validate(uuidParam, "params"),
  validate(visibilitySchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.document.findUnique({ where: { id: req.params.id }, include: { matiere: true } });
    if (!existing) throw notFound("Exam paper not found.");
    const { visible } = req.body as z.infer<typeof visibilitySchema>;
    if (visible && existing.statut === "Refuse") throw badRequest("A rejected exam paper cannot be made visible.");

    const doc = await prisma.document.update({
      where: { id: existing.id },
      data: {
        visible,
        ...(visible && existing.statut !== "Publie"
          ? { statut: "Publie" as const, datePublication: new Date() }
          : {}),
      },
      include: { matiere: true },
    });
    if (visible && !existing.visible) {
      await prisma.userNotification.create({
        data: {
          userId: "ALL",
          titre: "New exam paper available",
          message: `${doc.titre} — ${doc.matiere.nom}, ${doc.typeEpreuve} (${doc.anneeAcademique}).`,
          type: "info",
          linkTab: "exams",
        },
      });
    }
    await logAdminAction({
      adminId: req.user!.id,
      adminNom: `${req.user!.prenom} ${req.user!.nom}`,
      adminEmail: req.user!.email,
      action: "UPDATE_DOCUMENT",
      details: `${visible ? "Published" : "Hidden"} exam paper '${doc.titre}' (${doc.matiere.nom} ${doc.anneeAcademique}).`,
      targetId: doc.id,
      targetName: doc.titre,
    });
    res.json({
      message: visible ? "Exam paper published and now visible." : "Exam paper hidden from users.",
      document: mapDocument(doc),
    });
  })
);

router.put(
  "/:id",
  authenticateJWT,
  requireRole("Administrateur", "SuperAdministrateur"),
  validate(uuidParam, "params"),
  validate(updateSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw notFound("Document not found.");
    }
    if (!existing.visible && req.user!.role !== "SuperAdministrateur") {
      throw forbidden("Only a super administrator can edit a hidden exam paper.");
    }
    const { titre, matiere, semestre, typeEpreuve, anneeAcademique } = req.body;

    let matiereId = existing.matiereId;
    if (matiere) {
      const matiereRow = await resolveMatiere(matiere, semestre ?? (existing.semestre === "Semestre_2" ? "Semestre 2" : "Semestre 1"));
      matiereId = matiereRow.id;
    }

    const doc = await prisma.document.update({
      where: { id: existing.id },
      data: {
        titre: titre ?? existing.titre,
        matiereId,
        semestre: semestre ? semestreToDb(semestre) : existing.semestre,
        typeEpreuve: typeEpreuve ?? existing.typeEpreuve,
        anneeAcademique: anneeAcademique ?? existing.anneeAcademique,
        ...(anneeAcademique === "2026-2027" && existing.anneeAcademique !== "2026-2027" && existing.visible
          ? { visible: false }
          : {}),
      },
      include: { matiere: true },
    });

    await logAdminAction({
      adminId: req.user!.id,
      adminNom: `${req.user!.prenom} ${req.user!.nom}`,
      adminEmail: req.user!.email,
      action: "UPDATE_DOCUMENT",
      details: `Updated exam paper '${doc.titre}' (${doc.matiere.nom} ${doc.anneeAcademique}).`,
      targetId: doc.id,
      targetName: doc.titre,
    });

    res.json({ message: "Information updated successfully.", document: mapDocument(doc) });
  })
);

router.delete(
  "/:id",
  authenticateJWT,
  requireRole("Administrateur", "SuperAdministrateur"),
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw notFound("Document not found.");
    }
    if (!existing.visible && req.user!.role !== "SuperAdministrateur") {
      throw forbidden("Only a super administrator can delete a hidden exam paper.");
    }

    await prisma.document.delete({ where: { id: existing.id } });
    await deleteStorageFileByUrl(existing.fichierUrl ?? "");

    await logAdminAction({
      adminId: req.user!.id,
      adminNom: `${req.user!.prenom} ${req.user!.nom}`,
      adminEmail: req.user!.email,
      action: "DELETE_DOCUMENT",
      details: `Deleted public exam paper '${existing.titre}'.`,
      targetId: existing.id,
      targetName: existing.titre,
    });

    res.json({ message: "Document deleted successfully." });
  })
);

export default router;
