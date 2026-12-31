"use client";
import { useEffect, useRef, useState } from "react";
import type { CheckEvent, Summary } from "@/app/api/audit/route";
import type { Area, Stage } from "@/lib/audit";
import { industryName } from "@/lib/industries";
import { whatsappLink } from "@/lib/whatsapp";
import { askedOnWhatsapp, DetailsForm, trackLead, type Problem } from "./DetailsForm";
import { Icon, PATHS } from "./Icons";
import { useLanding } from "./Landing";

type Running = { step: "running"; site: string; pages: number; max: number; stage: Stage | null };
type Done = { step: "done"; site: string; business: string; industry: string; summary: Summary | null; saved: boolean; downloadToken?: string };
type State = { step: "form" } | Running | Done;

const STAGES: [Stage, string][] = [["contact", "Contact buttons"], ["google", "Google visibility"], ["seo", "SEO and speed"], ["wording", "Wording"], ["blog", "Blog"], ["mobile", "Mobile"], ["privacy", "Privacy"]];
const AREA_ICON: Record<Area, string> = {
  Contact: PATHS.chat, Links: PATHS.link, Facts: PATHS.pencil, "Google visibility": PATHS.search, SEO: PATHS.search, Pictures: PATHS.picture,
  Speed: PATHS.clock, Wording: PATHS.pencil, Details: PATHS.page, Blog: PATHS.page, Mobile: PATHS.phone, Privacy: PATHS.lock,
};
const hostOf = (site: string) => site.trim().replace(/^https?:\/\//i, "").replace(/[/?#].*$/, "");

/** Reads the server's progress lines and returns the last one, which holds the result. */
async function follow(res: Response, onEvent: (e: CheckEvent) => void): Promise<Extract<CheckEvent, { type: "done" }>> {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop()!;
    for (const line of lines) {
      const event = JSON.parse(line) as CheckEvent;
      if (event.type === "done") return event;
      onEvent(event);
    }
  }
  throw new TypeError("The connection closed early");
}

/** Step 2, the running check and the first findings, in a panel over the page. Closing it keeps everything. */
export function CheckPanel({ opened }: { opened: number }) {
  const { industry, typed, website } = useLanding();
  const [state, setState] = useState<State>({ step: "form" });
  const [problem, setProblem] = useState<Problem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const latest = useRef({ state, website, problem });
  latest.current = { state, website, problem };

  useEffect(() => {
    if (!opened) return;
    const { state, website } = latest.current;
    // A different website starts a new check. The same one shows its results again.
    if (state.step === "done" && hostOf(state.site) !== hostOf(website)) setState({ step: "form" });
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [opened]);
  useEffect(() => {
    if (state.step !== "form" && dialog.current?.open) {
      heading.current?.focus({ preventScroll: true });
      dialog.current.firstElementChild!.scrollTop = 0;
    }
  }, [state.step]);
  // Opens with the cursor in the first box, unless there is a message to read.
  useEffect(() => {
    if (opened && state.step === "form" && !latest.current.problem) document.getElementById("lead-name")?.focus();
  }, [opened, state.step]);

  async function send(body: Record<string, unknown>) {
    setState({ step: "running", site: website, pages: 0, max: 0, stage: null });
    try {
      const res = await fetch("/api/audit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok || !res.body) {
        const said = await res.json().catch(() => null);
        setProblem({ text: said?.error || "The check didn’t go through. Please try again, or message us on WhatsApp.", field: said?.field === "website" ? undefined : said?.field });
        return setState({ step: "form" });
      }
      const result = await follow(res, (event) =>
        setState((s) => (s.step !== "running" ? s : event.type === "page" ? { ...s, pages: event.pages, max: event.max } : event.type === "stage" ? { ...s, stage: event.stage } : s)),
      );
      if (result.saved) trackLead();
      setState({ step: "done", site: website, business: String(body.hospital), industry: industryName(body.industry as typeof industry, String(body.industry_other ?? "")), summary: result.summary, saved: result.saved, downloadToken: result.downloadToken });
    } catch {
      setProblem({ text: "The check didn’t go through. Please try again, or message us on WhatsApp." });
      setState({ step: "form" });
    }
  }

  return (
    <dialog ref={dialog} className="panel" aria-labelledby="panel-title" onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
      <div className="panel-in">
        <button type="button" className="panel-x" aria-label="Close" onClick={() => dialog.current?.close()}><Icon d={PATHS.close} width={2.4} /></button>
        {/* Stays on the page while the check runs, so nothing typed is lost. */}
        <div hidden={state.step !== "form"}>
          <DetailsForm
            title={<><h2 id={state.step === "form" ? "panel-title" : undefined}>Where can we reach you?</h2><p className="panel-site">{hostOf(website)}</p></>}
            website={website} industry={industry} typed={typed} button="Start my free check" problem={problem} setProblem={setProblem} onSend={send}
          />
        </div>
        {state.step === "running" ? <RunningView s={state} heading={heading} /> : null}
        {state.step === "done" ? <Results s={state} heading={heading} /> : null}
      </div>
    </dialog>
  );
}

type Heading = { heading: React.RefObject<HTMLHeadingElement | null> };

function RunningView({ s, heading }: { s: Running } & Heading) {
  const at = s.stage ? STAGES.findIndex(([k]) => k === s.stage) : -1;
  const reading = at < 0;
  return (
    <div className="panel-body">
      <h2 id="panel-title" ref={heading} tabIndex={-1}>Checking {hostOf(s.site)}</h2>
      <p className="quiet">{!s.pages ? "Checking your pages" : reading ? `Page ${s.pages} of up to ${s.max}` : `${s.pages} ${s.pages === 1 ? "page" : "pages"} read`}</p>
      <div className="meter" role="progressbar" aria-label="Pages read" aria-valuemin={0} aria-valuemax={s.max || 40} aria-valuenow={s.pages}>
        <div style={{ width: reading ? `${s.max ? (100 * s.pages) / s.max : 0}%` : "100%" }} />
      </div>
      <ul className="stages">
        {STAGES.map(([k, label], i) => (
          <li key={k} className={i < at ? "did" : i === at ? "now" : "todo"}>
            <span className="dot">{i < at ? <Icon d={PATHS.tick} size={18} width={2.6} /> : null}</span>
            {label}
            <span className="sr">{i < at ? ", done" : i === at ? ", checking" : ", waiting"}</span>
          </li>
        ))}
      </ul>
      <p className="small">Up to a minute. Please keep this page open.</p>
    </div>
  );
}

const things = (n: number) => (n === 1 ? "thing" : "things");
/** "2 more to fix and 5 to review, on the call" */
function restOf({ fix, review, shown }: Summary): string {
  const more = fix - shown.length;
  if (more) return `${more} more to fix${review ? ` and ${review} to review` : ""}, on the call`;
  return review ? `${review}${shown.length ? " more" : ""} ${things(review)} to review, on the call` : "";
}

function Results({ s, heading }: { s: Done } & Heading) {
  const { summary: r } = s;
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const title = !r ? "We couldn’t read this website" : r.fix ? `${r.fix} to fix now, ${r.review} to review` : r.review ? `${r.review} to review` : "No problems found";
  const message = `Hello Invictus, I ran the website check for ${s.business} (${hostOf(s.site)}, ${s.industry}). Please tell me more about the results.`;
  const rest = r ? restOf(r) : "";

  async function downloadPdf() {
    if (downloading || !s.downloadToken) return;
    setDownloading(true);
    setPdfError("");
    try {
      const res = await fetch(`/api/audit/pdf?token=${encodeURIComponent(s.downloadToken)}`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setPdfError(err?.error || "Could not download the PDF report. Please try again.");
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") ?? "";
      const match = cd.match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] || `igt-website-audit-${hostOf(s.site)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setPdfError("Could not download the PDF report. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="panel-body">
      <h2 id="panel-title" ref={heading} tabIndex={-1}>{title}</h2>
      <p className="quiet found-on">{r ? `${r.pages} ${r.pages === 1 ? "page" : "pages"} checked on ${r.host}` : "Some websites block automatic checks. Our team can review it by hand."}</p>
      {r?.partly ? <p className="small">This website draws its pages by script, so the automatic check could read only part of it.</p> : null}
      {r ? (
        <ul className="found">
          {r.shown.map((f, i) => (
            <li key={i}>
              <Icon d={AREA_ICON[f.area]} size={28} stroke="#007A58" />
              <div><p>{f.title}</p>{f.where ? <small>{f.where}</small> : null}</div>
              <span className="tag fix">Fix now</span>
            </li>
          ))}
          {rest ? <li className="found-rest"><Icon d={PATHS.lock} size={28} stroke="#4C5F59" /><p>{rest}</p></li> : null}
          {r.passed.map((p) => <li key={p} className="found-ok"><Icon d={PATHS.tick} size={28} stroke="#007A58" width={2.6} /><p>{p}</p></li>)}
        </ul>
      ) : null}
      <div className="next">
        <h3>{!r ? "Let’s look at it together" : r.fix + r.review ? "Your full report is ready" : "Want a person to look too?"}</h3>
        <p>
          {!r ? "On a free 30-minute call we go through your website by hand and show you what we find."
            : r.fix + r.review ? "Download your full automated PDF report for free, or book an optional 30-minute call for a walkthrough and one clear price to fix it."
            : "Download your full automated PDF report for free. You can also book an optional 30-minute call for a human review of spelling, facts, and design."}
        </p>
        {r && s.downloadToken ? (
          <button type="button" className="btn panel-btn outline" onClick={downloadPdf} disabled={downloading}>
            {downloading ? "Preparing PDF..." : "Download Audit Report (PDF)"}
          </button>
        ) : null}
        {pdfError ? <p className="notice" role="alert"><Icon d={PATHS.warn} />{pdfError}</p> : null}
        <a className="btn panel-btn green" href="/book">Book my report call</a>
        {s.saved ? null : <p className="notice"><Icon d={PATHS.warn} />Please also send us the WhatsApp message below, so our team gets your details.</p>}
        <a className="ask" href={whatsappLink(message)} target="_blank" rel="noopener" onClick={askedOnWhatsapp}>Ask on WhatsApp instead</a>
      </div>
    </div>
  );
}
