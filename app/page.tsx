import Image from "next/image";
import { Checks } from "@/components/Checks";
import { Clients } from "@/components/Clients";
import { Demo } from "@/components/Demo";
import { Fan } from "@/components/Fan";
import { Hero } from "@/components/Hero";
import { Icon, PATHS } from "@/components/Icons";
import { Landing } from "@/components/Landing";
import { Reveal } from "@/components/Reveal";
import { SitePlayer } from "@/components/SitePlayer";
import { Sky } from "@/components/Sky";
import { WebsiteForm } from "@/components/WebsiteForm";
import { toIndustry } from "@/lib/industries";
import { whatsappLink } from "@/lib/whatsapp";

const faqs = [
  ["Is it really free?", "Yes. The check, your downloadable PDF audit report, and the optional 30-minute consultation call cost nothing. You pay only if you ask us to fix something."],
  ["When do I see the full report?", "Right after the scan finishes — you can download the full automated PDF audit report immediately for free. If you want a walkthrough and a fix quote, you can also book an optional 30-minute call."],
  ["Do you need my website login?", "No. We only read pages any visitor can see, and we change nothing."],
  ["Will you tell me my exact Google position?", "On the call, we search for what you sell in your city and show you what appears. Results change by place and by day, so we don’t promise a position."],
  ["How much does it cost to fix?", "It depends on what we find. If you ask us to fix it, we send one clear price first, and you decide."],
  ["Is this legal or compliance advice?", "No. We point out wording and missing details worth checking. Your adviser makes the final call."],
  ["What if the check can’t read my website?", "Some websites block automatic checks. We’ll tell you on screen, and our team can review it by hand."],
];

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Read on the server, so an ad for real estate opens on real estate with no flicker.
  const industry = toIndustry((await searchParams).industry);
  return (
    <div className="page">
      <Landing initial={industry}>
        <main>
          <section className="frame">
            <div className="sky">
              <Sky className="sky-hero" preload />
              <header className="top">
                <Image src="/images/logo_light.png" alt="Invictus Global Tech Private Limited" width={160} height={54} loading="eager" />
                <nav aria-label="Page sections" className="nav">
                  <a href="#checks">What we check</a>
                  <a href="#clients">Clients</a>
                  <a href="#work">Our websites</a>
                  <a href="#how">How it works</a>
                  <a href="#questions">Questions</a>
                </nav>
                <a className="btn top-btn" href={whatsappLink()} aria-label="WhatsApp us">
                  <Icon d={PATHS.chat} size={20} stroke="#52E0AC" width={2.2} /><span className="wl">WhatsApp us</span>
                </a>
              </header>
              <Hero />
            </div>
          </section>

          <section id="clients"><Clients /></section>

          <section id="checks" className="s-checks">
            <Reveal className="wrap">
              <h2>What we look for, <em>page by page</em></h2>
              <Checks />
              <p className="small checks-note">The search result shown is an example. Your report shows your own pages.</p>
            </Reveal>
          </section>

          <section id="work" className="s-work">
            <Reveal className="wrap">
              <h2>Real websites, <em>on both screens</em></h2>
              <SitePlayer />
            </Reveal>
          </section>

          <section id="how" className="s-how">
            <Reveal className="wrap">
              <h2>Fix it with anyone, <em>or with us</em></h2>
              <Demo />
            </Reveal>
          </section>

          <section id="fix" className="s-fix">
            <Reveal className="wrap"><Fan /></Reveal>
          </section>

          <section id="questions" className="s-faq">
            <Reveal className="wrap faq">
              <h2><em>Questions</em></h2>
              <div>{faqs.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div>
            </Reveal>
          </section>
        </main>

        <section className="frame">
          <div className="closing">
            <Sky className="sky-close" />
            <div className="closing-text">
              <h2>See it the way <em>they do</em></h2>
              <WebsiteForm />
            </div>
            <footer className="foot">
              <span>Invictus Global Tech Pvt Ltd, T. Nagar, Chennai</span>
              <div>
                <a href="tel:+916369757054">+91 63697 57054</a>
                <a href="mailto:contact@invictusglobaltech.com">contact@invictusglobaltech.com</a>
                <a href="https://christmas.invictusglobaltech.com/hospital-website-christmas/privacy">Privacy</a>
              </div>
            </footer>
          </div>
        </section>
      </Landing>
    </div>
  );
}
