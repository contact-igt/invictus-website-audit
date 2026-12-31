import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Finding, Report } from "./audit";
import { pictureBytes } from "./page-picture";
import { wordsFor } from "./report-words";

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 44;
const CONTENT_W = A4[0] - MARGIN * 2;

const C = {
  ink: rgb(11 / 255, 31 / 255, 26 / 255),
  deep: rgb(0, 122 / 255, 88 / 255),
  mint: rgb(221 / 255, 243 / 255, 234 / 255),
  amber: rgb(255 / 255, 185 / 255, 48 / 255),
  cream: rgb(255 / 255, 240 / 255, 204 / 255),
  quiet: rgb(76 / 255, 95 / 255, 89 / 255),
  line: rgb(220 / 255, 228 / 255, 224 / 255),
  bg: rgb(247 / 255, 250 / 255, 248 / 255),
  white: rgb(1, 1, 1),
};

/** Converts Unicode text to WinAnsi-safe ASCII/Latin-1 for StandardFonts. */
function safe(text: string): string {
  return text
    .replace(/₹/g, "Rs. ")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function pdfFilename(site: string, checkedAt: string): string {
  let host = "website";
  try {
    host = new URL(site).hostname.replace(/^www\./, "").replace(/[^a-z0-9.-]/gi, "-");
  } catch {}
  const date = (checkedAt || new Date().toISOString()).slice(0, 10);
  return `igt-website-audit-${host}-${date}.pdf`;
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = safe(text).split(" ").filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      if (font.widthOfTextAtSize(w, size) <= maxWidth) {
        line = w;
      } else {
        let chunk = "";
        for (const ch of w) {
          if (font.widthOfTextAtSize(chunk + ch, size) <= maxWidth) chunk += ch;
          else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        line = chunk;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

export type AuditPdfInput = {
  report: Report;
  industryLabel: string;
  screenshot?: string | null;
  pageSpeedConfigured: boolean;
};

export async function buildAuditPdf({ report, industryLabel, screenshot, pageSpeedConfigured }: AuditPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Website Audit Report - ${report.site}`);
  doc.setAuthor("Invictus Global Tech Pvt Ltd");
  doc.setSubject("Automated Website Audit Report");

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - MARGIN;

  const drawFooter = (p: PDFPage, num: number, total: number) => {
    p.drawLine({ start: { x: MARGIN, y: 34 }, end: { x: A4[0] - MARGIN, y: 34 }, thickness: 0.75, color: C.line });
    p.drawText(safe("Invictus Global Tech Pvt Ltd | +91 63697 57054 | contact@invictusglobaltech.com"), {
      x: MARGIN, y: 20, size: 8, font: regular, color: C.quiet,
    });
    const label = `Page ${num} of ${total}`;
    p.drawText(label, { x: A4[0] - MARGIN - regular.widthOfTextAtSize(label, 8), y: 20, size: 8, font: regular, color: C.quiet });
  };

  const ensure = (needed: number) => {
    if (y - needed < 54) {
      page = doc.addPage(A4);
      y = A4[1] - MARGIN;
    }
  };

  const drawLines = (lines: string[], x: number, font: PDFFont, size: number, color: typeof C.ink, lh = size * 1.38) => {
    for (const l of lines) {
      ensure(lh);
      page.drawText(l, { x, y, size, font, color });
      y -= lh;
    }
  };

  const sectionTitle = (title: string) => {
    ensure(34);
    y -= 6;
    page.drawText(safe(title), { x: MARGIN, y, size: 13.5, font: bold, color: C.ink });
    y -= 7;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: A4[0] - MARGIN, y }, thickness: 1, color: C.line });
    y -= 14;
  };

  // Header Banner
  page.drawRectangle({ x: 0, y: A4[1] - 88, width: A4[0], height: 88, color: C.ink });
  page.drawRectangle({ x: 0, y: A4[1] - 92, width: A4[0], height: 4, color: C.deep });
  page.drawText("INVICTUS GLOBAL TECH", { x: MARGIN, y: A4[1] - 34, size: 10, font: bold, color: C.mint });
  page.drawText("Website Audit Report", { x: MARGIN, y: A4[1] - 58, size: 20, font: bold, color: C.white });
  const dateText = safe(new Date(report.checkedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }));
  page.drawText(`Audited: ${dateText}`, {
    x: A4[0] - MARGIN - regular.widthOfTextAtSize(`Audited: ${dateText}`, 9.5), y: A4[1] - 56, size: 9.5, font: regular, color: C.mint,
  });
  y = A4[1] - 114;

  // Metadata Box
  const fixList = report.findings.filter((f) => f.level === "fix");
  const reviewList = report.findings.filter((f) => f.level === "check");
  const metaRows: [string, string][] = [
    ["Website URL", report.site],
    ["Industry", industryLabel],
    ["Pages Scanned", `${report.pagesChecked} ${report.pagesChecked === 1 ? "page" : "pages"}${report.limited ? " (Partial scan: JS-rendered or restricted)" : ""}`],
    ["Audit Date", dateText],
  ];
  const boxH = metaRows.length * 18 + 16;
  page.drawRectangle({ x: MARGIN, y: y - boxH, width: CONTENT_W, height: boxH, color: C.bg, borderColor: C.line, borderWidth: 1 });
  let my = y - 18;
  for (const [k, v] of metaRows) {
    page.drawText(safe(k), { x: MARGIN + 12, y: my, size: 9.5, font: bold, color: C.quiet });
    const valLines = wrap(v, regular, 9.5, CONTENT_W - 125);
    page.drawText(valLines[0] ?? "", { x: MARGIN + 115, y: my, size: 9.5, font: regular, color: C.ink });
    my -= 18;
  }
  y -= boxH + 16;

  // Executive Summary Cards
  const cardW = (CONTENT_W - 20) / 3;
  const stats: [string, string, typeof C.amber][] = [
    [String(fixList.length), "Fix Now Issues", C.amber],
    [String(reviewList.length), "Items to Review", C.cream],
    [String(report.passed.length), "Passed Checks", C.mint],
  ];
  ensure(66);
  stats.forEach(([num, label, bg], i) => {
    const cx = MARGIN + i * (cardW + 10);
    page.drawRectangle({ x: cx, y: y - 54, width: cardW, height: 54, color: bg });
    page.drawText(num, { x: cx + 14, y: y - 26, size: 20, font: bold, color: C.ink });
    page.drawText(label, { x: cx + 14, y: y - 43, size: 9.5, font: bold, color: C.ink });
  });
  y -= 72;

  const execText =
    `We scanned ${report.pagesChecked} public ${report.pagesChecked === 1 ? "page" : "pages"} on ${report.site} across SEO, broken links, mobile usability, speed, privacy/consent, blog freshness, and ${industryLabel.toLowerCase()} checks. ` +
    (report.findings.length
      ? `The automated scan identified ${fixList.length} Fix Now issue(s) and ${reviewList.length} item(s) to review.`
      : "No automated issues were detected on the scanned pages.");
  drawLines(wrap(execText, regular, 10, CONTENT_W), MARGIN, regular, 10, C.ink);
  y -= 8;

  // PageSpeed & Screenshot Status
  sectionTitle("Mobile Speed & Visual Snapshot");
  const speedFinding = report.findings.find((f) => f.id === "mobile-speed");
  const speedPassed = report.passed.find((p) => p.includes("mobile speed"));
  const speedLine = speedFinding
    ? `${speedFinding.title} (${speedFinding.detail})`
    : speedPassed
      ? speedPassed
      : pageSpeedConfigured
        ? "Mobile PageSpeed score: Unavailable (Google PageSpeed request timed out or returned no score)."
        : "Mobile PageSpeed score: Unavailable (PageSpeed API key is not configured for this environment).";
  drawLines(wrap(speedLine, regular, 10, CONTENT_W), MARGIN, regular, 10, C.ink);

  const pic = screenshot ? pictureBytes(screenshot) : null;
  if (pic) {
    try {
      const img = pic.type === "image/png" ? await doc.embedPng(pic.bytes) : await doc.embedJpg(pic.bytes);
      const maxW = 320;
      const scale = Math.min(maxW / img.width, 190 / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ensure(h + 24);
      y -= 6;
      page.drawImage(img, { x: MARGIN, y: y - h, width: w, height: h });
      y -= h + 12;
    } catch {
      drawLines(["Homepage screenshot: Unavailable (could not embed image)."], MARGIN, regular, 9.5, C.quiet);
    }
  } else {
    drawLines(["Homepage screenshot: Unavailable (PageSpeed screenshot not available)."], MARGIN, regular, 9.5, C.quiet);
  }

  // Findings Renderer
  const drawFinding = (f: Finding, idx: number) => {
    const isFix = f.level === "fix";
    const titleLines = wrap(`${idx + 1}. ${f.title}`, bold, 10.5, CONTENT_W - 84);
    const detailLines = wrap(`Evidence: ${f.detail}`, regular, 9.5, CONTENT_W - 16);
    const fixLines = wrap(`Recommended fix: ${wordsFor(f).fix}`, regular, 9.5, CONTENT_W - 16);
    const shownPages = f.pages.slice(0, 6);
    const extraPages = f.pages.length - shownPages.length;
    const pageLines = shownPages.flatMap((u) => wrap(`- ${u}`, regular, 8.5, CONTENT_W - 22));
    if (extraPages > 0) pageLines.push(`- ...and ${extraPages} more page(s)`);

    const blockH = titleLines.length * 14 + detailLines.length * 13 + fixLines.length * 13 + pageLines.length * 11 + 26;
    ensure(Math.min(blockH, 160));

    // Badge
    const badge = isFix ? "FIX NOW" : "REVIEW";
    page.drawRectangle({ x: A4[0] - MARGIN - 64, y: y - 12, width: 64, height: 16, color: isFix ? C.amber : C.cream });
    page.drawText(badge, { x: A4[0] - MARGIN - 54, y: y - 7.5, size: 8, font: bold, color: C.ink });

    page.drawText(safe(f.area.toUpperCase()), { x: MARGIN, y: y - 6, size: 8, font: bold, color: C.deep });
    y -= 18;
    drawLines(titleLines, MARGIN, bold, 10.5, C.ink, 14);
    drawLines(detailLines, MARGIN + 8, regular, 9.5, C.quiet, 13);
    drawLines(fixLines, MARGIN + 8, regular, 9.5, C.ink, 13);
    if (pageLines.length) {
      ensure(14);
      page.drawText("Affected URLs:", { x: MARGIN + 8, y, size: 8.5, font: bold, color: C.quiet });
      y -= 11;
      drawLines(pageLines, MARGIN + 12, regular, 8.5, C.quiet, 11);
    }
    y -= 6;
    ensure(8);
    page.drawLine({ start: { x: MARGIN, y }, end: { x: A4[0] - MARGIN, y }, thickness: 0.5, color: C.line });
    y -= 10;
  };

  if (fixList.length) {
    sectionTitle(`Fix Now (${fixList.length})`);
    fixList.forEach((f, i) => drawFinding(f, i));
  }
  if (reviewList.length) {
    sectionTitle(`Items to Review (${reviewList.length})`);
    reviewList.forEach((f, i) => drawFinding(f, i));
  }
  if (report.passed.length) {
    sectionTitle(`Passed Checks (${report.passed.length})`);
    for (const p of report.passed) {
      drawLines(wrap(`[OK] ${p}`, regular, 9.5, CONTENT_W - 8), MARGIN + 4, regular, 9.5, C.ink, 13);
    }
    y -= 6;
  }
  if (report.notes.length) {
    sectionTitle("Scan Coverage Notes");
    for (const n of report.notes) {
      drawLines(wrap(`- ${n}`, regular, 9.5, CONTENT_W - 8), MARGIN + 4, regular, 9.5, C.quiet, 13);
    }
    y -= 6;
  }

  // Disclaimer & IGT Contact
  sectionTitle("About This Report & Contact");
  drawLines(
    wrap(
      "Disclaimer: This report is an automated technical and content assessment based on publicly accessible pages at the time of scanning. It does not constitute legal advice or an official NMC, regulatory, or compliance certification.",
      regular, 9, CONTENT_W,
    ),
    MARGIN, regular, 9, C.quiet, 12.5,
  );
  y -= 6;
  drawLines(
    wrap(
      "Invictus Global Tech Pvt Ltd, T. Nagar, Chennai | Phone/WhatsApp: +91 63697 57054 | Email: contact@invictusglobaltech.com | Web: https://freeaudit.invictusglobaltech.com",
      bold, 9, CONTENT_W,
    ),
    MARGIN, bold, 9, C.ink, 12.5,
  );

  const pages = doc.getPages();
  pages.forEach((p, idx) => drawFooter(p, idx + 1, pages.length));
  return doc.save();
}
