import { NextResponse } from "next/server";
import { auditSite, normaliseSite, type Area, type Finding, type Report, type Stage } from "@/lib/audit";
import { readAds, readDetails, text } from "@/lib/details";
import { assertPublicUrl } from "@/lib/fetch-safe";
import { INDUSTRIES } from "@/lib/industries";
import { createLead } from "@/lib/lead";
import { ipOf, limiter } from "@/lib/limit";
import { newId } from "@/lib/store";
import { startPdfToken, startVisit, visitCookie } from "@/lib/visit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** What the visitor's browser is given: up to three problems, and only a count of the rest. */
export type Summary = { host: string; pages: number; fix: number; review: number; shown: { area: Area; title: string; where: string }[]; passed: string[]; partly: boolean };
/** The answer arrives as one JSON object per line: progress while the check runs, then the result. */
export type CheckEvent = { type: "page"; pages: number; max: number } | { type: "stage"; stage: Stage } | { type: "done"; summary: Summary | null; saved: boolean; downloadToken?: string };

const tooMany = limiter(5, 60);
const bad = (error: string, status = 400, field?: string) => NextResponse.json({ error, field }, { status });

const pathOf = (href: string) => {
  try {
    const p = decodeURI(new URL(href).pathname);
    return p === "/" ? "Homepage" : p;
  } catch {
    return href;
  }
};
const where = (f: Finding) => {
  const [first, second, ...rest] = f.pages.map(pathOf);
  if (!first) return "";
  if (!second) return first;
  return rest.length || first === "Homepage" ? `${first} and ${rest.length + 1} more` : `${first}, ${second}`;
};
export function summarise(r: Report): Summary {
  const fix = r.findings.filter((f) => f.level === "fix");
  return {
    host: new URL(r.site).host, pages: r.pagesChecked, fix: fix.length, review: r.findings.length - fix.length,
    shown: fix.slice(0, 3).map((f) => ({ area: f.area, title: f.title, where: where(f) })),
    passed: r.findings.length ? [] : r.passed, partly: r.limited,
  };
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = Object(await req.json());
  } catch {
    return bad("Please fill in the form again.");
  }
  if (text(body.company_fax, 50)) return bad("Please fill in the form again."); // hidden field, only bots fill it

  const read = readDetails(body);
  if ("problem" in read) return bad(read.problem.text, 400, read.problem.field);
  const lead = { ...read.details, ...readAds(body) };
  try {
    lead.website = normaliseSite(lead.website);
    assertPublicUrl(new URL(lead.website));
  } catch {
    return bad(`Enter your website address, such as ${INDUSTRIES[lead.industry].exampleSite}.`, 400, "website");
  }
  if (tooMany(ipOf(req.headers))) return bad("You've run several checks this hour. Please message us on WhatsApp instead.", 429);

  // The visit starts only once the lead exists, but its cookie has to go out with the first line.
  const visit = newId();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // If the visitor leaves, sending fails but the check goes on, so the lead is still saved.
      const send = (event: CheckEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {}
      };
      let report: Report | null = null;
      let problem: string | undefined;
      try {
        report = await auditSite(lead.website, {
          industry: lead.industry,
          onPage: (pages, max) => send({ type: "page", pages, max }),
          onStage: (stage) => send({ type: "stage", stage }),
        });
      } catch (e) {
        problem = e instanceof Error ? e.message : "unknown reason";
      }
      const { record, saved, kept } = await createLead(lead, report, problem);
      let downloadToken: string | undefined;
      if (kept) {
        await startVisit(visit, record.id);
        if (report) {
          downloadToken = newId();
          await startPdfToken(downloadToken, record.id);
        }
      }
      send({ type: "done", summary: report ? summarise(report) : null, saved, downloadToken });
      try {
        controller.close();
      } catch {}
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no", "set-cookie": visitCookie(visit, req) } });
}
