export type SectionKind = "hero" | "features" | "proof" | "pricing" | "gallery" | "cta" | "locked-scene";
export interface SafeLink { href: string; label: string }
export interface SiteSection {
  id: string; kind: SectionKind; heading?: string; text?: string; links: SafeLink[];
  locked: boolean; required?: boolean; order: number;
  metadata?: Readonly<Record<string, string | number | boolean>>;
}
export interface TargetSiteAST {
  siteId: string; title: string; sections: SiteSection[]; primaryCtaId: string;
  source: "builtin" | "custom-html"; version: number;
}

const section = (id: string, kind: SectionKind, heading: string, text: string, order: number, links: SafeLink[] = [], extra: Partial<SiteSection> = {}): SiteSection => ({ id, kind, heading, text, order, links, locked: false, ...extra });
export const BUILTIN_TARGETS: Readonly<Record<"cloud-saas" | "online-store" | "motion-studio", TargetSiteAST>> = {
  "cloud-saas": { siteId: "cloud-saas", title: "Acme Edge Cloud", source: "builtin", version: 1, primaryCtaId: "saas-cta", sections: [
    section("saas-hero", "hero", "Ship closer to every customer", "A resilient edge platform for teams building globally available products.", 0, [{ href: "#saas-cta", label: "Start free" }]),
    section("saas-features", "features", "One platform, every region", "Deploy compute, storage, and observability across 38 regions.", 1),
    section("saas-proof", "proof", "Trusted by teams that move fast", "99.99% uptime • 4,000+ teams • SOC 2 Type II", 2),
    section("saas-pricing", "pricing", "Plans that scale with you", "Start free, then pay only for the capacity you use.", 3),
    section("saas-cta", "cta", "Build at the edge", "Create your free workspace in minutes.", 4, [{ href: "https://acme.example/signup", label: "Start free" }], { required: true }),
  ] },
  "online-store": { siteId: "online-store", title: "NordCraft Mechanical Store", source: "builtin", version: 1, primaryCtaId: "store-cta", sections: [
    section("store-hero", "hero", "Precision for the everyday", "Thoughtfully engineered mechanical keyboards, built to last.", 0, [{ href: "#store-gallery", label: "Explore keyboards" }]),
    section("store-gallery", "gallery", "Find your feel", "Aluminum, tactile switches, and carefully tuned acoustics.", 1),
    section("store-proof", "proof", "Made for long sessions", "4.9/5 from 1,280 verified makers. Free shipping over $100.", 2),
    section("store-pricing", "pricing", "NordCraft 84 — $189", "An 84-key wireless mechanical keyboard with a two-year warranty.", 3),
    section("store-cta", "cta", "Make it yours", "Choose a finish and switch type.", 4, [{ href: "/products/nordcraft-84", label: "Add to cart" }], { required: true }),
  ] },
  "motion-studio": { siteId: "motion-studio", title: "Kinetix 3D & Parallax Studio", source: "builtin", version: 1, primaryCtaId: "studio-cta", sections: [
    section("studio-hero", "hero", "Digital spaces with a pulse", "We craft immersive 3D experiences for ambitious brands.", 0, [{ href: "#studio-cta", label: "Start a project" }]),
    section("studio-scene", "locked-scene", "Kinetix live scene", "Interactive 3D product scene • GPU intensive", 1, [], { locked: true, metadata: { "data-dyno-lock": true, heavy: true } }),
    section("studio-proof", "proof", "Built to move people", "Award-winning launches for culture-shaping teams.", 2),
    section("studio-gallery", "gallery", "Selected work", "A collection of spatial stories, product worlds, and motion identities.", 3),
    section("studio-cta", "cta", "Make something unforgettable", "Tell us what you want the world to feel.", 4, [{ href: "https://kinetix.example/contact", label: "Start a project" }], { required: true }),
  ] },
};

export function isSafeHref(href: string): boolean {
  const value = href.trim();
  return value.startsWith("#") || (value.startsWith("/") && !value.startsWith("//")) || /^https:\/\//i.test(value);
}
const decodeEntities = (value: string) => value.replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'");
const plainText = (value: string) => decodeEntities(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());

/** Token-based ingestion that emits only typed text and validated link data. */
export function parseCustomHtmlToAST(html: string, options: { siteId?: string; title?: string } = {}): { ast: TargetSiteAST; warnings: string[]; errors: string[] } {
  const warnings: string[] = []; const errors: string[] = []; const sections: SiteSection[] = [];
  const source = String(html ?? "").slice(0, 1_000_000);
  const stripped = source.replace(/<(script|style|iframe|object|embed|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ").replace(/<(script|style|iframe|object|embed|noscript)\b[^>]*\/?>/gi, " ");
  if (source.length >= 1_000_000) warnings.push("Input was truncated at 1 MB.");
  if (/<(script|style|iframe|object|embed)\b/i.test(source)) warnings.push("Executable or embedded content was removed.");
  const blockRe = /<(section|main|header|footer|article|div|form|canvas|video)\b([^>]*)>([\s\S]*?)<\/\1\s*>|<(canvas|video|form)\b([^>]*)\/?\s*>/gi;
  let match: RegExpExecArray | null; let autoOrder = 0;
  while ((match = blockRe.exec(stripped))) {
    const tag = (match[1] ?? match[4]).toLowerCase(); const attrs = match[2] ?? match[5] ?? ""; const body = match[3] ?? "";
    const attr = (name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(attrs)?.slice(1).find(Boolean) ?? "";
    const id = attr("id"); const marker = `${attr("class")} ${attr("aria-label")} ${attr("data-section")} ${id}`.toLowerCase();
    const locked = /\bdata-dyno-lock\b/i.test(attrs) || /^(form|canvas|video)$/.test(tag);
    let kind: SectionKind | undefined;
    if (locked) kind = "locked-scene";
    else if (/(hero|banner|masthead)/.test(marker) || tag === "header") kind = "hero";
    else if (/(feature|benefit)/.test(marker)) kind = "features";
    else if (/(proof|testimonial|review|trust|customer)/.test(marker)) kind = "proof";
    else if (/(pricing|price|plan)/.test(marker)) kind = "pricing";
    else if (/(gallery|portfolio|product)/.test(marker)) kind = "gallery";
    else if (/(cta|call-to-action|contact|signup|sign-up)/.test(marker) || tag === "form") kind = "cta";
    const text = plainText(body); const heading = plainText(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/i.exec(body)?.[1] ?? "");
    if (!kind && text) { warnings.push(`Skipped unrecognized ${tag} content.`); continue; }
    if (!kind) continue;
    const links: SafeLink[] = []; const linkRe = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi; let link: RegExpExecArray | null;
    while ((link = linkRe.exec(body))) {
      const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(link[1])?.slice(1).find(Boolean) ?? "";
      if (isSafeHref(decodeEntities(href))) links.push({ href: decodeEntities(href), label: plainText(link[2]) || "Learn more" });
      else if (href) warnings.push(`Unsafe link removed from ${id || `section-${autoOrder + 1}`}.`);
    }
    if (/\bon\w+\s*=|\bstyle\s*=/i.test(attrs + body)) warnings.push("Event handlers and inline styles were discarded.");
    sections.push({ id: id && /^[A-Za-z][\w.-]*$/.test(id) ? id : `custom-${kind}-${autoOrder + 1}`, kind, ...(heading ? { heading } : {}), ...(text ? { text } : {}), links, locked, order: autoOrder++, ...(kind === "cta" ? { required: false } : {}), ...(locked ? { metadata: { "data-dyno-lock": true } } : {}) });
  }
  if (sections.length === 0) errors.push("No recognized semantic sections were found.");
  if (!sections.some(s => s.kind === "hero")) warnings.push("No hero section was found.");
  let cta = sections.find(s => s.kind === "cta");
  if (!cta) { cta = section("custom-cta", "cta", "Get started", "", sections.length, [{ href: "#", label: "Get started" }], { required: true }); sections.push(cta); warnings.push("A safe fallback primary CTA was added."); }
  else cta.required = true;
  const seen = new Set<string>(); for (const item of sections) { if (seen.has(item.id)) { item.id = `${item.id}-${item.order + 1}`; warnings.push("Duplicate section ID was renamed."); } seen.add(item.id); }
  return { ast: { siteId: options.siteId ?? "custom-site", title: options.title ?? "Custom Website", sections, primaryCtaId: cta.id, source: "custom-html", version: 1 }, warnings, errors };
}
