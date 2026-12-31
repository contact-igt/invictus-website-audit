// A short-lived ID that carries a visitor from the check to the booking page.
// It lives in a cookie the page's scripts can't read, so no details ever appear in the web address.
import { isOver, liveCall, typeOf } from "./crm";
import { read, write } from "./store";
import { readLead, type LeadRecord } from "./lead";

const NAME = "invictus_visit";
/** A hospital ads audit has a visit of its own, so it never mixes with a website check. */
const ADS = "invictus_ads";
const HOURS = 24;

export const visitCookie = (token: string, req: Request, name = NAME) => {
  const secure = req.headers.get("x-forwarded-proto") === "https" || req.url.startsWith("https:");
  return `${name}=${token}; Path=/; Max-Age=${HOURS * 3600}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
};
export const startVisit = (token: string, leadId: string) => write(`visit-${token}`, leadId, HOURS * 3600);
export const startPdfToken = (token: string, leadId: string) => write(`pdf-${token}`, leadId, HOURS * 3600);

export const adsCookie = (token: string, req: Request) => visitCookie(token, req, ADS);
export function visitToken(cookies: string | null, name = NAME): string {
  return cookies?.match(new RegExp(`(?:^|;\\s*)${name}=([\\w-]{20,40})(?:;|$)`))?.[1] ?? "";
}
export async function visitLead(token: string): Promise<LeadRecord | null> {
  const id = token ? await read<string>(`visit-${token}`) : null;
  return id ? readLead(id) : null;
}
export async function pdfLead(token: string): Promise<LeadRecord | null> {
  if (!/^[\w-]{20,40}$/.test(token)) return null;
  const id = await read<string>(`pdf-${token}`);
  return id ? readLead(id) : null;
}
/** The visitor's own ads audit, from their cookie. */
export async function adsLead(cookies: string | null): Promise<LeadRecord | null> {
  const r = await visitLead(visitToken(cookies, ADS));
  return r && typeOf(r) === "ads" ? r : null;
}
/** What the visitor may see of their own call. Empty parts are left out of the page. */
export type AdsCall = { start: string; end: string; meet: boolean; join?: string; who?: string; emailed: boolean; /** False once the call has started. */ canMove: boolean };
export function callFor(r: LeadRecord): AdsCall | null {
  const c = liveCall(r);
  if (!c || isOver(c)) return null;
  // Only the newest email about this call counts. An older one may hold an old time.
  const mail = c.mail?.filter((m) => m.to === "visitor").at(-1);
  return { start: c.start, end: c.end, meet: c.how === "meet", join: /^https:\/\//.test(c.join ?? "") ? c.join : undefined, who: c.who || undefined, emailed: (mail?.state === "sent" && mail.start === c.start) || (!!c.invite && c.google?.start === c.start), // our own email, or Google's invitation
    canMove: Date.parse(c.start) > Date.now() };
}
