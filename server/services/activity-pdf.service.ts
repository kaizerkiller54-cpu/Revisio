import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";

export interface ActivityPdfRecord {
  id: string;
  userId: string;
  userNom: string;
  userEmail: string;
  userRole: string;
  actionType: string;
  description: string;
  targetId?: string | null;
  targetTitle?: string | null;
  timestamp: Date | string;
}

export interface ActivityPdfExportOptions {
  records: ActivityPdfRecord[];
  exportedBy: {
    nom: string;
    prenom: string;
    email: string;
  };
  filters?: {
    category?: string;
    search?: string;
  };
}

/**
 * Nettoie une chaîne de caractères pour qu'elle soit compatible avec l'encodage WinAnsi (ISO-8859-1 / Windows-1252) de pdf-lib StandardFonts.
 */
function sanitizeWinAnsi(input: string | null | undefined): string {
  if (!input) return "";
  return String(input)
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    // Conserve les caractères imprimables ASCII et Latin-1 (accents français inclus : é, è, ê, à, ç, ô, etc.)
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, "");
}

function formatFrDateTime(val: Date | string): { dateStr: string; timeStr: string } {
  try {
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) return { dateStr: "-", timeStr: "" };
    const day = String(d.getDate()).padStart(2, "0");
    const monthNames = [
      "janv.",
      "févr.",
      "mars",
      "avr.",
      "mai",
      "juin",
      "juil.",
      "août",
      "sept.",
      "oct.",
      "nov.",
      "déc.",
    ];
    const month = monthNames[d.getMonth()] || "";
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const mins = String(d.getMinutes()).padStart(2, "0");
    const secs = String(d.getSeconds()).padStart(2, "0");
    return {
      dateStr: sanitizeWinAnsi(`${day} ${month} ${year}`),
      timeStr: sanitizeWinAnsi(`${hours}:${mins}:${secs}`),
    };
  } catch {
    return { dateStr: "-", timeStr: "" };
  }
}

function getActionMeta(actionType: string): {
  label: string;
  bg: [number, number, number];
  fg: [number, number, number];
} {
  switch (actionType) {
    case "DOWNLOAD_DOCUMENT":
      return {
        label: "Téléchargement",
        bg: [0.91, 0.98, 0.94],
        fg: [0.06, 0.46, 0.28],
      };
    case "SUBMIT_CONTRIBUTION":
      return {
        label: "Soumission",
        bg: [0.91, 0.95, 1.0],
        fg: [0.11, 0.34, 0.78],
      };
    case "APPROVE_CONTRIBUTION":
      return {
        label: "Approbation",
        bg: [0.9, 0.97, 0.96],
        fg: [0.06, 0.45, 0.42],
      };
    case "REJECT_CONTRIBUTION":
      return {
        label: "Refus Admin",
        bg: [1.0, 0.93, 0.94],
        fg: [0.72, 0.12, 0.22],
      };
    case "CREATE_DOCUMENT":
      return {
        label: "Publication",
        bg: [0.93, 0.94, 1.0],
        fg: [0.22, 0.25, 0.72],
      };
    case "UPDATE_DOCUMENT":
      return {
        label: "Modification",
        bg: [0.99, 0.96, 0.89],
        fg: [0.68, 0.42, 0.05],
      };
    case "DELETE_DOCUMENT":
    case "DELETE_USER":
      return {
        label: "Suppression",
        bg: [1.0, 0.93, 0.94],
        fg: [0.72, 0.12, 0.22],
      };
    case "CHANGE_USER_ROLE":
    case "CREATE_USER":
      return {
        label: "Gestion Rôle",
        bg: [0.94, 0.93, 1.0],
        fg: [0.36, 0.2, 0.72],
      };
    case "REGISTER":
      return {
        label: "Inscription",
        bg: [0.91, 0.96, 0.99],
        fg: [0.07, 0.42, 0.65],
      };
    case "LOGIN":
      return {
        label: "Connexion",
        bg: [0.95, 0.96, 0.98],
        fg: [0.25, 0.32, 0.45],
      };
    case "LOGOUT":
      return {
        label: "Déconnexion",
        bg: [0.98, 0.95, 0.92],
        fg: [0.62, 0.34, 0.1],
      };
    default:
      return {
        label: sanitizeWinAnsi(actionType).slice(0, 16) || "Action",
        bg: [0.95, 0.96, 0.97],
        fg: [0.28, 0.33, 0.41],
      };
  }
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines = 3
): string[] {
  const clean = sanitizeWinAnsi(text).trim();
  if (!clean) return ["-"];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    const width = font.widthOfTextAtSize(candidate, fontSize);
    if (width <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) {
        lines.push(currentLine);
        if (lines.length >= maxLines) {
          const lastIdx = lines.length - 1;
          lines[lastIdx] = truncateText(lines[lastIdx] + " " + word, font, fontSize, maxWidth);
          return lines;
        }
        currentLine = word;
      } else {
        lines.push(truncateText(word, font, fontSize, maxWidth));
        if (lines.length >= maxLines) return lines;
        currentLine = "";
      }
    }
  }

  if (currentLine) {
    lines.push(truncateText(currentLine, font, fontSize, maxWidth));
  }

  return lines.slice(0, maxLines);
}

function truncateText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string {
  const clean = sanitizeWinAnsi(text);
  if (font.widthOfTextAtSize(clean, fontSize) <= maxWidth) return clean;
  let truncated = clean;
  while (truncated.length > 1 && font.widthOfTextAtSize(truncated + "...", fontSize) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return truncated + "...";
}

export async function generateGlobalActivityPdfReport(
  options: ActivityPdfExportOptions
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Journal Global des Activites - Revisio ISJ");
  pdf.setAuthor("Institut Universitaire Saint Jean - Revisio");
  pdf.setProducer("Revisio-ISJ SuperAdmin Audit Engine");

  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const PAGE_WIDTH = 595.28; // A4 Portrait
  const PAGE_HEIGHT = 841.89;
  const MARGIN_X = 34;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
  const BOTTOM_MARGIN = 48;

  // Palette Soft & Professionnelle
  const navyDark = rgb(0.07, 0.11, 0.21);
  const slate900 = rgb(0.09, 0.13, 0.22);
  const slate700 = rgb(0.24, 0.3, 0.4);
  const slate500 = rgb(0.42, 0.48, 0.57);
  const slate400 = rgb(0.58, 0.64, 0.72);
  const borderLight = rgb(0.89, 0.92, 0.96);
  const zebraBg = rgb(0.975, 0.982, 0.994);
  const tableHeaderBg = rgb(0.945, 0.96, 0.985);
  const white = rgb(1, 1, 1);

  const records = options.records || [];
  const totalCount = records.length;
  const downloadCount = records.filter((r) => r.actionType === "DOWNLOAD_DOCUMENT").length;
  const submitCount = records.filter((r) => r.actionType === "SUBMIT_CONTRIBUTION").length;
  const moderationCount = records.filter((r) =>
    ["APPROVE_CONTRIBUTION", "REJECT_CONTRIBUTION", "CREATE_DOCUMENT", "DELETE_DOCUMENT"].includes(
      r.actionType
    )
  ).length;

  const nowFormatted = formatFrDateTime(new Date());

  // Colonnes du tableau (Largeur totale = 527.28 pt)
  const COL_DATE_X = MARGIN_X + 8;
  const COL_DATE_W = 74;

  const COL_USER_X = COL_DATE_X + COL_DATE_W + 6;
  const COL_USER_W = 122;

  const COL_ACTION_X = COL_USER_X + COL_USER_W + 6;
  const COL_ACTION_W = 84;

  const COL_DESC_X = COL_ACTION_X + COL_ACTION_W + 8;
  const COL_DESC_W = CONTENT_WIDTH - (COL_DESC_X - MARGIN_X) - 8;

  const drawTableHeader = (page: PDFPage, topY: number): number => {
    const headerHeight = 22;
    const boxY = topY - headerHeight;

    page.drawRectangle({
      x: MARGIN_X,
      y: boxY,
      width: CONTENT_WIDTH,
      height: headerHeight,
      color: tableHeaderBg,
      borderColor: borderLight,
      borderWidth: 0.8,
    });

    const textY = boxY + 7;
    page.drawText("HORODATAGE", {
      x: COL_DATE_X,
      y: textY,
      size: 7,
      font: fontBold,
      color: slate700,
    });
    page.drawText("UTILISATEUR & RÔLE", {
      x: COL_USER_X,
      y: textY,
      size: 7,
      font: fontBold,
      color: slate700,
    });
    page.drawText("CATÉGORIE", {
      x: COL_ACTION_X,
      y: textY,
      size: 7,
      font: fontBold,
      color: slate700,
    });
    page.drawText("DÉTAILS DE L'ACTION & CIBLE", {
      x: COL_DESC_X,
      y: textY,
      size: 7,
      font: fontBold,
      color: slate700,
    });

    return boxY;
  };

  let currentPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - 32;

  // --- EN-TÊTE INSTITUTIONNEL SOFT (PAGE 1) ---
  const bannerHeight = 84;
  const bannerY = cursorY - bannerHeight;
  currentPage.drawRectangle({
    x: MARGIN_X,
    y: bannerY,
    width: CONTENT_WIDTH,
    height: bannerHeight,
    color: navyDark,
  });

  // Bandeau d'accentuation bleu doux en haut de la carte
  currentPage.drawRectangle({
    x: MARGIN_X,
    y: bannerY + bannerHeight - 4,
    width: CONTENT_WIDTH,
    height: 4,
    color: rgb(0.23, 0.51, 0.96),
  });

  currentPage.drawText("INSTITUT UNIVERSITAIRE SAINT JEAN  •  PLATEFORME REVISIO", {
    x: MARGIN_X + 18,
    y: bannerY + bannerHeight - 22,
    size: 7.5,
    font: fontBold,
    color: rgb(0.58, 0.77, 0.99),
  });

  currentPage.drawText("Journal Global d'Activité & Traçabilité", {
    x: MARGIN_X + 18,
    y: bannerY + bannerHeight - 42,
    size: 16,
    font: fontBold,
    color: white,
  });

  const exporterLabel = sanitizeWinAnsi(
    `Rapport officiel SuperAdministrateur généré le ${nowFormatted.dateStr} à ${nowFormatted.timeStr} par ${options.exportedBy.prenom} ${options.exportedBy.nom}`
  );
  currentPage.drawText(
    truncateText(exporterLabel, fontRegular, 8, CONTENT_WIDTH - 36),
    {
      x: MARGIN_X + 18,
      y: bannerY + 24,
      size: 8,
      font: fontRegular,
      color: rgb(0.8, 0.85, 0.93),
    }
  );

  const filterSummary = sanitizeWinAnsi(
    `Périmètre : Vue Globale Omnipotente${
      options.filters?.category && options.filters.category !== "all"
        ? `  •  Filtre catégorie : ${options.filters.category}`
        : "  •  Toutes les catégories"
    }${options.filters?.search ? `  •  Recherche : "${options.filters.search}"` : ""}`
  );
  currentPage.drawText(
    truncateText(filterSummary, fontRegular, 7.5, CONTENT_WIDTH - 36),
    {
      x: MARGIN_X + 18,
      y: bannerY + 11,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.62, 0.71, 0.84),
    }
  );

  cursorY = bannerY - 12;

  // --- CARTES DE SYNTHÈSE (4 KPI CARDS SOFT) ---
  const kpiHeight = 46;
  const kpiGap = 8;
  const kpiWidth = (CONTENT_WIDTH - kpiGap * 3) / 4;
  const kpiY = cursorY - kpiHeight;

  const kpiCards = [
    {
      title: "TOTAL ACTIONS",
      value: String(totalCount),
      subtitle: "Événements recensés",
      bg: rgb(0.95, 0.96, 0.98),
      accent: slate900,
    },
    {
      title: "TÉLÉCHARGEMENTS",
      value: String(downloadCount),
      subtitle: "Consultations PDF",
      bg: rgb(0.93, 0.98, 0.95),
      accent: rgb(0.05, 0.47, 0.28),
    },
    {
      title: "SOUMISSIONS",
      value: String(submitCount),
      subtitle: "Dépôts d'épreuves",
      bg: rgb(0.93, 0.96, 1.0),
      accent: rgb(0.11, 0.34, 0.78),
    },
    {
      title: "MODÉRATIONS",
      value: String(moderationCount),
      subtitle: "Validations & rejets",
      bg: rgb(0.99, 0.96, 0.91),
      accent: rgb(0.7, 0.38, 0.04),
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cardX = MARGIN_X + idx * (kpiWidth + kpiGap);
    currentPage.drawRectangle({
      x: cardX,
      y: kpiY,
      width: kpiWidth,
      height: kpiHeight,
      color: card.bg,
      borderColor: borderLight,
      borderWidth: 0.8,
    });
    currentPage.drawText(card.title, {
      x: cardX + 10,
      y: kpiY + kpiHeight - 13,
      size: 6.5,
      font: fontBold,
      color: slate500,
    });
    currentPage.drawText(card.value, {
      x: cardX + 10,
      y: kpiY + 15,
      size: 14,
      font: fontBold,
      color: card.accent,
    });
    currentPage.drawText(card.subtitle, {
      x: cardX + 10,
      y: kpiY + 5,
      size: 6.5,
      font: fontRegular,
      color: slate500,
    });
  });

  cursorY = kpiY - 14;
  cursorY = drawTableHeader(currentPage, cursorY);

  // --- LIGNES DU JOURNAL D'ACTIVITÉ ---
  if (records.length === 0) {
    const emptyH = 44;
    currentPage.drawRectangle({
      x: MARGIN_X,
      y: cursorY - emptyH,
      width: CONTENT_WIDTH,
      height: emptyH,
      color: white,
      borderColor: borderLight,
      borderWidth: 0.8,
    });
    currentPage.drawText("Aucune activité enregistrée pour les critères sélectionnés.", {
      x: MARGIN_X + 16,
      y: cursorY - 25,
      size: 9,
      font: fontRegular,
      color: slate500,
    });
  } else {
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const fullDescription = rec.targetTitle
        ? `${rec.description} [Cible : ${rec.targetTitle}]`
        : rec.description;

      const descLines = wrapTextLines(fullDescription, fontRegular, 7.8, COL_DESC_W, 3);
      const rowHeight = Math.max(28, descLines.length * 10 + 12);

      // Saut de page si l'espace restant est insuffisant
      if (cursorY - rowHeight < BOTTOM_MARGIN) {
        currentPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        cursorY = PAGE_HEIGHT - 34;

        // En-tête compact sur les pages suivantes
        currentPage.drawText(
          "Revisio ISJ  •  Journal Global des Activités (Suite)",
          {
            x: MARGIN_X,
            y: cursorY - 8,
            size: 8.5,
            font: fontBold,
            color: slate700,
          }
        );
        currentPage.drawText(
          sanitizeWinAnsi(`Export du ${nowFormatted.dateStr}`),
          {
            x: PAGE_WIDTH - MARGIN_X - 95,
            y: cursorY - 8,
            size: 7.5,
            font: fontRegular,
            color: slate500,
          }
        );
        cursorY -= 16;
        cursorY = drawTableHeader(currentPage, cursorY);
      }

      const rowBottomY = cursorY - rowHeight;

      // Fond alterné soft
      currentPage.drawRectangle({
        x: MARGIN_X,
        y: rowBottomY,
        width: CONTENT_WIDTH,
        height: rowHeight,
        color: i % 2 === 1 ? zebraBg : white,
        borderColor: borderLight,
        borderWidth: 0.5,
      });

      const topTextY = cursorY - 11;

      // 1. Horodatage
      const { dateStr, timeStr } = formatFrDateTime(rec.timestamp);
      currentPage.drawText(dateStr, {
        x: COL_DATE_X,
        y: topTextY,
        size: 7.5,
        font: fontBold,
        color: slate900,
      });
      if (timeStr) {
        currentPage.drawText(timeStr, {
          x: COL_DATE_X,
          y: topTextY - 9.5,
          size: 6.8,
          font: fontRegular,
          color: slate500,
        });
      }

      // 2. Utilisateur & Email / Rôle
      const cleanName = truncateText(rec.userNom || "Utilisateur ISJ", fontBold, 7.8, COL_USER_W);
      const cleanSub = truncateText(
        `${rec.userRole || "Etudiant"} • ${rec.userEmail || ""}`,
        fontRegular,
        6.6,
        COL_USER_W
      );
      currentPage.drawText(cleanName, {
        x: COL_USER_X,
        y: topTextY,
        size: 7.8,
        font: fontBold,
        color: slate900,
      });
      currentPage.drawText(cleanSub, {
        x: COL_USER_X,
        y: topTextY - 9.5,
        size: 6.6,
        font: fontRegular,
        color: slate500,
      });

      // 3. Badge Catégorie d'Action
      const meta = getActionMeta(rec.actionType);
      const badgeLabel = sanitizeWinAnsi(meta.label);
      const badgeTextWidth = fontBold.widthOfTextAtSize(badgeLabel, 6.8);
      const badgeW = Math.min(COL_ACTION_W - 4, badgeTextWidth + 12);
      const badgeH = 14;
      const badgeY = cursorY - 18;

      currentPage.drawRectangle({
        x: COL_ACTION_X,
        y: badgeY,
        width: badgeW,
        height: badgeH,
        color: rgb(meta.bg[0], meta.bg[1], meta.bg[2]),
      });
      currentPage.drawText(badgeLabel, {
        x: COL_ACTION_X + 6,
        y: badgeY + 4.2,
        size: 6.8,
        font: fontBold,
        color: rgb(meta.fg[0], meta.fg[1], meta.fg[2]),
      });

      // 4. Description multi-lignes
      descLines.forEach((line, lineIdx) => {
        currentPage.drawText(line, {
          x: COL_DESC_X,
          y: topTextY - lineIdx * 9.5,
          size: 7.8,
          font: fontRegular,
          color: slate700,
        });
      });

      cursorY = rowBottomY;
    }
  }

  // --- PIED DE PAGE NUMÉROTÉ SUR CHAQUE PAGE ---
  const pages = pdf.getPages();
  const totalPagesCount = pages.length;

  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 34 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 34 },
      thickness: 0.6,
      color: borderLight,
    });

    p.drawText(
      "Institut Universitaire Saint Jean • Revisio-ISJ — Document confidentiel réservé à la Direction (SuperAdmin)",
      {
        x: MARGIN_X,
        y: 22,
        size: 7,
        font: fontRegular,
        color: slate400,
      }
    );

    const pageLabel = `Page ${idx + 1} / ${totalPagesCount}`;
    const labelW = fontBold.widthOfTextAtSize(pageLabel, 7.5);
    p.drawText(pageLabel, {
      x: PAGE_WIDTH - MARGIN_X - labelW,
      y: 22,
      size: 7.5,
      font: fontBold,
      color: slate500,
    });
  });

  return pdf.save();
}
