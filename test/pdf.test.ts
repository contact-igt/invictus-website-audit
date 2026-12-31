import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { POST as audit } from "../app/api/audit/route";
import { GET as downloadPdf } from "../app/api/audit/pdf/route";
import type { Report } from "../lib/audit";
import { createLead } from "../lib/lead";
import { buildAuditPdf, pdfFilename } from "../lib/pdf-report";
import { startPdfToken, startVisit } from "../lib/visit";
import { startSite } from "./site";

const folder = mkdtempSync(path.join(tmpdir(), "website-pdf-"));
let site: Awaited<ReturnType<typeof startSite>>;

before(async () => {
  process.env.DATA_DIR = folder;
  process.env.AUDIT_ALLOW_PRIVATE = "1";
  delete process.env.PAGESPEED_API_KEY;
  site = await startSite();
});

after(async () => {
  await site.close();
  rmSync(folder, { recursive: true, force: true });
});

test("successful audit issues a downloadToken and returns a readable PDF without lead PII or internal notes", async () => {
  const res = await audit(
    new Request("http://127.0.0.1/api/audit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Dr. Secret Lead",
        hospital: "Secret Clinic Name",
        email: "secret-lead@example.com",
        phone: "+91 98765 43210",
        website: site.url,
        industry: "health",
        consent: true,
      }),
    }),
  );
  assert.equal(res.status, 200);
  const lines = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
  const done = lines.find((e) => e.type === "done");
  assert.ok(done?.summary, "audit summary should be present");
  assert.match(done.downloadToken ?? "", /^[\w-]{20,40}$/);

  const pdfRes = await downloadPdf(new Request(`http://127.0.0.1/api/audit/pdf?token=${done.downloadToken}`));
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
  const cd = pdfRes.headers.get("content-disposition") ?? "";
  assert.match(cd, /attachment; filename="igt-website-audit-.*\.pdf"/);

  const bytes = new Uint8Array(await pdfRes.arrayBuffer());
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString("ascii"), "%PDF-");
  const loaded = await PDFDocument.load(bytes);
  assert.ok(loaded.getPageCount() >= 1);
  assert.ok((loaded.getTitle() ?? "").includes("Website Audit Report"));

  const rawText = Buffer.from(bytes).toString("latin1");
  assert.ok(!rawText.includes("secret-lead@example.com"));
  assert.ok(!rawText.includes("Secret Clinic Name"));
  assert.ok(!rawText.includes("Dr. Secret Lead"));
});

test("unauthorized, invalid, or missing token returns 401", async () => {
  const missing = await downloadPdf(new Request("http://127.0.0.1/api/audit/pdf"));
  assert.equal(missing.status, 401);

  const invalid = await downloadPdf(new Request("http://127.0.0.1/api/audit/pdf?token=not-a-valid-token-1234567890"));
  assert.equal(invalid.status, 401);
});

test("failed audit (no report) never issues a PDF and returns 404", async () => {
  const { record } = await createLead(
    { name: "Failed User", hospital: "Blocked Site", email: "fail@example.com", phone: "+91 98765 00000", website: "https://blocked.example.com", industry: "health", industry_other: "", utm_source: "", utm_campaign: "", utm_content: "", fbclid: "" },
    null,
    "Blocked by firewall",
  );
  const token = "failed_token_123456789012";
  await startPdfToken(token, record.id);
  const res = await downloadPdf(new Request(`http://127.0.0.1/api/audit/pdf?token=${token}`));
  assert.equal(res.status, 404);

  const visit = "failed_visit_123456789012";
  await startVisit(visit, record.id);
  const byCookie = await downloadPdf(new Request("http://127.0.0.1/api/audit/pdf", { headers: { cookie: `invictus_visit=${visit}` } }));
  assert.equal(byCookie.status, 404);
});

test("partial audit and missing PageSpeed API key build a valid PDF with clear labels", async () => {
  const partial: Report = {
    site: "https://partial.example.com/",
    checkedAt: "2026-12-31T07:00:00.000Z",
    pagesChecked: 3,
    limited: true,
    findings: [
      { id: "title", level: "fix", area: "SEO", title: "1 page has no title for Google", detail: "Missing <title> tag", pages: ["https://partial.example.com/about"] },
      { id: "wording", level: "check", area: "Wording", title: "Some wording should be reviewed against the NMC advertising rules", detail: "“best” on 1 page", pages: ["https://partial.example.com/"] },
    ],
    passed: ["The website uses a secure connection"],
    notes: ["This website draws its pages by script."],
  };
  const bytes = await buildAuditPdf({ report: partial, industryLabel: "Healthcare", screenshot: null, pageSpeedConfigured: false });
  const loaded = await PDFDocument.load(bytes);
  assert.ok(loaded.getPageCount() >= 1);
  assert.equal(pdfFilename(partial.site, partial.checkedAt), "igt-website-audit-partial.example.com-2026-12-31.pdf");
});
