import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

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
  generatedByNom: string;
  generatedByEmail: string;
  filterLabel?: string;
}

export interface ActivityPdfReportInput {
  records: ActivityPdfRecord[];
  exportedBy?: {
    nom?: string;
    prenom?: string;
    email?: string;
  };
  filters?: {
    category?: string;
    search?: string;
  };
}

function sanitizePdfText(input: string): string {
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDateEn(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "-";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export async function generateGlobalActivityPdfReport(
  recordsOrInput: ActivityPdfRecord[] | ActivityPdfReportInput,
  maybeOptions?: ActivityPdfExportOptions
): Promise<Buffer> {
  const records = Array.isArray(recordsOrInput)
    ? recordsOrInput
    : recordsOrInput.records;
  const options: ActivityPdfExportOptions = Array.isArray(recordsOrInput)
    ? maybeOptions ?? { generatedByNom: "SuperAdmin", generatedByEmail: "" }
    : {
        generatedByNom:
          [recordsOrInput.exportedBy?.prenom, recordsOrInput.exportedBy?.nom]
            .filter(Boolean)
            .join(" ") || "SuperAdmin",
        generatedByEmail: recordsOrInput.exportedBy?.email || "",
        filterLabel: recordsOrInput.filters?.search || recordsOrInput.filters?.category,
      };
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 portrait
  const pageHeight = 841.89;
  const marginX = 36;

  // Soft institutional palette (Inge1 EN)
  const colorHeaderBg = rgb(0.11, 0.15, 0.34);
  const colorCardBg = rgb(0.96, 0.97, 0.99);
  const colorRowAlt = rgb(0.975, 0.982, 0.995);
  const colorBorder = rgb(0.88, 0.91, 0.95);
  const colorTextPrimary = rgb(0.12, 0.16, 0.24);
  const colorTextMuted = rgb(0.42, 0.47, 0.56);
  const colorWhite = rgb(1, 1, 1);

  const totalActions = records.length;
  const totalDownloads = records.filter((r) => r.actionType === "DOWNLOAD").length;
  const totalSubmissions = records.filter(
    (r) => r.actionType === "CONTRIBUTION_SUBMIT"
  ).length;
  const totalModerations = records.filter(
    (r) =>
      r.actionType === "CONTRIBUTION_APPROVE" ||
      r.actionType === "CONTRIBUTION_REJECT" ||
      r.actionType === "ADMIN_PUBLISH" ||
      r.actionType === "ADMIN_DELETE"
  ).length;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - 36;

  // Header Banner
  page.drawRectangle({
    x: marginX,
    y: cursorY - 74,
    width: pageWidth - marginX * 2,
    height: 74,
    color: colorHeaderBg,
  });

  page.drawText(
    sanitizePdfText("REVISIO ISJ - ANGLOPHONE SPACE (Inge1 EN)"),
    {
      x: marginX + 18,
      y: cursorY - 26,
      size: 13,
      font: fontBold,
      color: colorWhite,
    }
  );

  page.drawText(
    sanitizePdfText("Global Activity Log Report (SuperAdmin Governance)"),
    {
      x: marginX + 18,
      y: cursorY - 44,
      size: 10,
      font: fontRegular,
      color: rgb(0.82, 0.88, 0.98),
    }
  );

  page.drawText(
    sanitizePdfText(
      `Generated on ${formatDateEn(new Date())} by ${options.generatedByNom} (${
        options.generatedByEmail
      })`
    ),
    {
      x: marginX + 18,
      y: cursorY - 61,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.72, 0.8, 0.94),
    }
  );

  cursorY -= 92;

  // Summary KPI Cards
  const kpis = [
    { label: "Total Actions (EN)", value: String(totalActions) },
    { label: "Downloads", value: String(totalDownloads) },
    { label: "Submissions", value: String(totalSubmissions) },
    { label: "Moderations", value: String(totalModerations) },
  ];
  const cardGap = 10;
  const cardWidth =
    (pageWidth - marginX * 2 - cardGap * (kpis.length - 1)) / kpis.length;

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (cardWidth + cardGap);
    page.drawRectangle({
      x,
      y: cursorY - 46,
      width: cardWidth,
      height: 46,
      color: colorCardBg,
      borderColor: colorBorder,
      borderWidth: 1,
    });
    page.drawText(sanitizePdfText(kpi.label), {
      x: x + 10,
      y: cursorY - 17,
      size: 8,
      font: fontBold,
      color: colorTextMuted,
    });
    page.drawText(sanitizePdfText(kpi.value), {
      x: x + 10,
      y: cursorY - 36,
      size: 14,
      font: fontBold,
      color: colorTextPrimary,
    });
  });

  cursorY -= 64;

  const drawTableHeader = () => {
    page.drawRectangle({
      x: marginX,
      y: cursorY - 22,
      width: pageWidth - marginX * 2,
      height: 22,
      color: rgb(0.91, 0.93, 0.97),
    });
    page.drawText("TIMESTAMP", {
      x: marginX + 8,
      y: cursorY - 15,
      size: 7.5,
      font: fontBold,
      color: colorTextPrimary,
    });
    page.drawText("USER (Inge1 EN)", {
      x: marginX + 95,
      y: cursorY - 15,
      size: 7.5,
      font: fontBold,
      color: colorTextPrimary,
    });
    page.drawText("ACTION", {
      x: marginX + 215,
      y: cursorY - 15,
      size: 7.5,
      font: fontBold,
      color: colorTextPrimary,
    });
    page.drawText("DESCRIPTION & TARGET", {
      x: marginX + 305,
      y: cursorY - 15,
      size: 7.5,
      font: fontBold,
      color: colorTextPrimary,
    });
    cursorY -= 24;
  };

  drawTableHeader();

  for (let i = 0; i < records.length; i++) {
    if (cursorY < 60) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - 40;
      drawTableHeader();
    }

    const rec = records[i];
    const rowHeight = 22;

    if (i % 2 === 1) {
      page.drawRectangle({
        x: marginX,
        y: cursorY - rowHeight,
        width: pageWidth - marginX * 2,
        height: rowHeight,
        color: colorRowAlt,
      });
    }

    page.drawText(sanitizePdfText(formatDateEn(rec.timestamp)), {
      x: marginX + 8,
      y: cursorY - 14,
      size: 7.5,
      font: fontRegular,
      color: colorTextMuted,
    });

    page.drawText(
      sanitizePdfText(`${rec.userNom || "User"} (${rec.userRole})`).slice(0, 24),
      {
        x: marginX + 95,
        y: cursorY - 14,
        size: 7.5,
        font: fontBold,
        color: colorTextPrimary,
      }
    );

    page.drawText(sanitizePdfText(rec.actionType).slice(0, 18), {
      x: marginX + 215,
      y: cursorY - 14,
      size: 7,
      font: fontBold,
      color: rgb(0.15, 0.32, 0.68),
    });

    const details = rec.targetTitle
      ? `${rec.description} - ${rec.targetTitle}`
      : rec.description;

    page.drawText(sanitizePdfText(details).slice(0, 48), {
      x: marginX + 305,
      y: cursorY - 14,
      size: 7.5,
      font: fontRegular,
      color: colorTextPrimary,
    });

    cursorY -= rowHeight;
  }

  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    p.drawText(
      sanitizePdfText(
        `Revisio ISJ • Inge1 EN Space • Page ${idx + 1} / ${pages.length}`
      ),
      {
        x: marginX,
        y: 20,
        size: 7.5,
        font: fontRegular,
        color: colorTextMuted,
      }
    );
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
