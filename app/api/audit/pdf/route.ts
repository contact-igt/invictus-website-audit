import { NextResponse } from "next/server";
import { industryName } from "@/lib/industries";
import { pagePicture } from "@/lib/page-picture";
import { buildAuditPdf, pdfFilename } from "@/lib/pdf-report";
import { pdfLead, visitLead, visitToken } from "@/lib/visit";

export const runtime = "nodejs";

async function quickScreenshot(site: string): Promise<string | null> {
  if (!process.env.PAGESPEED_API_KEY) return null;
  return Promise.race([
    pagePicture(site),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 6_000)),
  ]);
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token")?.trim() ?? "";
  const cookieToken = visitToken(req.headers.get("cookie"));

  const record = token ? await pdfLead(token) : cookieToken ? await visitLead(cookieToken) : null;
  if (!record) {
    return NextResponse.json({ error: "Unauthorized or expired report link. Please run a new website check." }, { status: 401 });
  }
  if (!record.report) {
    return NextResponse.json({ error: "No completed audit report is available for this scan." }, { status: 404 });
  }

  try {
    const screenshot = await quickScreenshot(record.report.site);
    const bytes = await buildAuditPdf({
      report: record.report,
      industryLabel: industryName(record.lead.industry, record.lead.industry_other),
      screenshot,
      pageSpeedConfigured: !!process.env.PAGESPEED_API_KEY,
    });
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${pdfFilename(record.report.site, record.report.checkedAt)}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not generate the PDF report right now. Please try again." }, { status: 500 });
  }
}
