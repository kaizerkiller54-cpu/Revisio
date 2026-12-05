import express, { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma/client";
import { asyncHandler } from "../utils/asyncHandler";
import { badRequest, notFound } from "../utils/errors";
import { mapContribution, mapDocument, semestreToDb, statutToDb } from "../utils/mappers";
import { authenticateJWT } from "../middlewares/authenticate";
import { requireRole } from "../middlewares/authorize";
import { validate } from "../middlewares/validate";
import { uploadPdf } from "../config/upload";
import {
  assertEnStorageAccess,
  deleteStorageFileByUrl,
  downloadPdfBufferWithFallback,
  resolvePdfUrl,
  uploadPdfBuffer,
} from "../services/supabase";
import { logUserActivity } from "../services/activity.service";
import { logAdminAction } from "../services/audit.service";
import { createNotification } from "../services/notification.service";
import { stampPdf } from "../services/pdf-watermark.service";

const router = Router();

const uuidParam = z.object({ id: z.string().uuid("Invalid identifier.") });
const MAX_PREVIEW_BYTES = 25 * 1024 * 1024;

function buildAttachmentHeader(safeName: string): string {
  const asciiName = safeName.replace(/[^\x00-\x7F]/g, "_").replace(/["\\]/g, "_") || "exam_paper.pdf";
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;
}

const submitSchema = z.object({
  anneeAcademique: z.string().max(20).optional(),
  matiere: z.string().max(120).optional(),
  semestre: z.enum(["Semestre 1", "Semestre 2"]).optional(),
  typeEpreuve: z.enum(["CC", "SN", "SR", "TD", "TP", "Cours"]).optional(),
  titre: z.string().max(200).optional(),
  commentaire: z.string().max(2000).optional(),
  fichierUrl: z
    .string()
    .max(23_000_000, "File is too large (maximum 15 MB).")
    .optional(),
  fichierNom: z.string().max(255).optional(),
});

const approveSchema = z.object({
  titre: z.string().min(2, "Title is required.").max(200),
  matiere: z.string().min(2, "Subject is required.").max(120),
  semestre: z.enum(["Semestre 1", "Semestre 2"]),
  typeEpreuve: z.enum(["CC", "SN", "SR", "TD", "TP", "Cours"]),
  anneeAcademique: z.string().min(4, "Academic year is required.").max(20),
});

async function loadAndStampContributionPdf(req: express.Request) {
  const contribution = await prisma.contribution.findUnique({
    where: { id: req.params.id },
    include: { document: true },
  });
  if (
    !contribution ||
    (contribution.utilisateurId !== req.user!.id &&
      !["Administrateur", "SuperAdministrateur"].includes(req.user!.role))
  ) {
    throw notFound("Contribution not found.");
  }
  if (
    contribution.document?.visible === false &&
    !["Administrateur", "SuperAdministrateur"].includes(req.user!.role)
  ) {
    throw notFound("Hidden exam paper.");
  }
  assertEnStorageAccess(contribution.fichierUrl);

  const buffer = await downloadPdfBufferWithFallback({
    urls: [contribution.fichierUrl, contribution.document?.fichierUrl],
    title: contribution.titre || contribution.fichierNom,
    fileName: contribution.fichierNom,
    matiere: contribution.matiere,
    typeEpreuve: contribution.typeEpreuve,
    anneeAcademique: contribution.anneeAcademique,
  });

  if (buffer.length > MAX_PREVIEW_BYTES || !buffer.subarray(0, 1029).includes(Buffer.from("%PDF-"))) {
    throw notFound("File not found.");
  }
  const stamped = Buffer.from(await stampPdf(buffer));
  const rawName = contribution.fichierNom || `${contribution.titre || "exam_paper"}.pdf`;
  const safeName =
    rawName.replace(/[^\w.\-éèêëàâîïôûùçÉÈÊËÀÂÎÏÔÛÙÇ]+/g, "_").slice(0, 180) || "exam_paper.pdf";
  return { stamped, safeName };
}

router.get(
  "/:id/preview",
  authenticateJWT,
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const { stamped } = await loadAndStampContributionPdf(req);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Content-Length", String(stamped.length));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(stamped);
  })
);

router.get(
  "/:id/download",
  authenticateJWT,
  validate(uuidParam, "params"),
  asyncHandler(async (req, res) => {
    const { stamped, safeName } = await loadAndStampContributionPdf(req);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", buildAttachmentHeader(safeName));
    res.setHeader("Content-Length", String(stamped.length));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(stamped);
  })
);

router.get(
  "/my",
  authenticateJWT,
  asyncHandler(async (req, res) => {
    const rows = await prisma.contribution.findMany({
      where: { utilisateurId: req.user!.id },
      orderBy: { dateEnvoi: "desc" },
    });
    res.json(rows.map(mapContribution));
  })
);

router.post(
  "/",
  authenticateJWT,
  express.json({ limit: "22mb" }),
  uploadPdf.single("fichier"),
  validate(submitSchema),
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, string>;
    const user = req.user!;

    let fichierUrl = body.fichierUrl;
    let fichierNom = body.fichierNom || "Submitted_Exam.pdf";
    if (req.file) {
      fichierUrl = await uploadPdfBuffer(req.file.buffer, req.file.originalname);
      fichierNom = req.file.originalname;
    } else if (fichierUrl) {
      fichierUrl = await resolvePdfUrl(fichierUrl, fichierNom);
    }
    if (!fichierUrl) {
      throw badRequest("Please attach a PDF file of the exam paper.");
    }

    const contribution = await prisma.contribution.create({
      data: {
        utilisateurId: user.id,
        utilisateurNom: `${user.prenom} ${user.nom}`,
        utilisateurEmail: user.email,
        anneeAcademique: body.anneeAcademique || "2025-2026",
        matiere: body.matiere || "Mathematical Analysis 1",
        semestre: body.semestre ? semestreToDb(body.semestre) : "Semestre_1",
        typeEpreuve: (body.typeEpreuve as "CC" | "SN" | "SR" | "TD" | "TP" | "Cours") || "SN",
        titre: body.titre || null,
        commentaire: body.commentaire?.trim() || null,
        fichierUrl,
        fichierNom,
        statut: "En_attente",
      },
    });

    await logUserActivity({
      userId: user.id,
      userNom: contribution.utilisateurNom,
      userEmail: contribution.utilisateurEmail,
      userRole: user.role,
      actionType: "SUBMIT_CONTRIBUTION",
      description: `Submitted exam paper '${contribution.titre || contribution.fichierNom}' (${contribution.matiere} ${contribution.anneeAcademique}) for moderation.`,
      targetId: contribution.id,
      targetTitle: contribution.titre || contribution.fichierNom,
    });

    await createNotification(
      user.id,
      "Exam paper submitted successfully",
      `Your exam paper '${contribution.titre || contribution.fichierNom}' (${contribution.matiere}) has been received and is pending moderation.`,
      "info"
    );
    await createNotification(
      "ADMINS",
      "New exam paper pending moderation",
      `${contribution.utilisateurNom} submitted '${contribution.titre || contribution.fichierNom}' for ${contribution.matiere}.`,
      "warning",
      "admin-documents"
    );

    res.status(201).json({
      message: "Your exam paper has been submitted successfully! It is currently under review by the administration.",
      contribution: mapContribution(contribution),
    });
  })
);

router.get(
  "/",
  authenticateJWT,
  requireRole("Administrateur", "SuperAdministrateur"),
  asyncHandler(async (req, res) => {
    const { statut } = req.query;
    const where = statut ? { statut: statutToDb(statut as string) } : {};
    const rows = await prisma.contribution.findMany({
      where,
      orderBy: { dateEnvoi: "desc" },
    });
    res.json(rows.map(mapContribution));
  })
);

const approveHandler = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body as z.infer<typeof approveSchema>;

  const contribution = await prisma.contribution.findUnique({ where: { id } });
  if (!contribution) {
    throw notFound("Contribution not found.");
  }
  if (contribution.statut !== "En_attente") {
    throw badRequest("This contribution has already been processed.");
  }

  const semestre = semestreToDb(body.semestre);

  let matiere = await prisma.matiere.findFirst({ where: { nom: body.matiere } });
  if (!matiere) {
    matiere = await prisma.matiere.create({
      data: { nom: body.matiere, code: `AUTO-EN-${Date.now()}`, semestre },
    });
  }

  const [updated, doc] = await prisma.$transaction([
    prisma.contribution.update({ where: { id }, data: { statut: "Publie" } }),
    prisma.document.create({
      data: {
        titre: body.titre.trim(),
        matiereId: matiere.id,
        semestre,
        typeEpreuve: body.typeEpreuve,
        anneeAcademique: body.anneeAcademique,
        fichierUrl: contribution.fichierUrl,
        fichierNom: contribution.fichierNom,
        statut: "Publie",
        visible: body.anneeAcademique !== "2026-2027",
        datePublication: new Date(),
        contributionId: contribution.id,
      },
      include: { matiere: true },
    }),
  ]);

  if (doc.visible) {
    await prisma.userNotification.create({
      data: {
        userId: "ALL",
        titre: "New exam paper available",
        message: `${doc.titre} — ${body.matiere}, ${doc.typeEpreuve} (${body.anneeAcademique}).`,
        type: "info",
        linkTab: "exams",
      },
    });
  }

  await logAdminAction({
    adminId: req.user!.id,
    adminNom: `${req.user!.prenom} ${req.user!.nom}`,
    adminEmail: req.user!.email,
    action: "APPROVE_CONTRIBUTION",
    details: doc.visible
      ? `Approved and published exam paper '${doc.titre}' (${body.matiere} - ${body.typeEpreuve} ${body.anneeAcademique}) submitted by ${contribution.utilisateurNom}.`
      : `Approved exam paper '${doc.titre}' (${body.matiere} - ${body.typeEpreuve} ${body.anneeAcademique}) submitted by ${contribution.utilisateurNom}; hidden until published by a super administrator.`,
    targetId: doc.id,
    targetName: doc.titre,
  });

  await createNotification(
    contribution.utilisateurId,
    doc.visible ? "Exam paper approved and published" : "Exam paper approved — upcoming publication",
    doc.visible
      ? `Congratulations! Your exam paper '${doc.titre}' for ${body.matiere} has been approved by the administration and is now available online.`
      : `Congratulations! Your exam paper '${doc.titre}' for ${body.matiere} has been approved. It will be visible once published by a super administrator.`,
    "success",
    "exams"
  );

  res.json({
    message: doc.visible
      ? "Document approved and published successfully on the platform!"
      : "2026-2027 exam paper approved and hidden until published by a super administrator.",
    document: mapDocument(doc),
    contribution: mapContribution(updated),
  });
});

const rejectHandler = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const contribution = await prisma.contribution.findUnique({ where: { id } });
  if (!contribution) {
    throw notFound("Contribution not found.");
  }
  if (contribution.statut !== "En_attente") {
    throw badRequest("This contribution has already been processed.");
  }

  const updated = await prisma.contribution.update({
    where: { id },
    data: { statut: "Refuse" },
  });
  await deleteStorageFileByUrl(contribution.fichierUrl ?? "");

  await logAdminAction({
    adminId: req.user!.id,
    adminNom: `${req.user!.prenom} ${req.user!.nom}`,
    adminEmail: req.user!.email,
    action: "REJECT_CONTRIBUTION",
    details: `Rejected contribution '${contribution.titre || contribution.fichierNom}' submitted by ${contribution.utilisateurNom}.`,
    targetId: contribution.id,
    targetName: contribution.fichierNom,
  });

  await createNotification(
    contribution.utilisateurId,
    "Submission not accepted",
    `Your submission '${contribution.titre || contribution.fichierNom}' for ${contribution.matiere} was not approved by the administration.`,
    "error"
  );

  res.json({ message: "Contribution rejected.", contribution: mapContribution(updated) });
});

router.put("/:id/approve", authenticateJWT, requireRole("Administrateur", "SuperAdministrateur"), validate(uuidParam, "params"), validate(approveSchema), approveHandler);
router.post("/:id/approve", authenticateJWT, requireRole("Administrateur", "SuperAdministrateur"), validate(uuidParam, "params"), validate(approveSchema), approveHandler);
router.put("/:id/reject", authenticateJWT, requireRole("Administrateur", "SuperAdministrateur"), validate(uuidParam, "params"), rejectHandler);
router.post("/:id/reject", authenticateJWT, requireRole("Administrateur", "SuperAdministrateur"), validate(uuidParam, "params"), rejectHandler);

export default router;
