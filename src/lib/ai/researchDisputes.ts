/** A disagreement is a pair of attributed claims, not a fact-check verdict.
 * Both citations must come from separate web-search sources. */
export interface ResearchDispute {
  topic: string;
  first: { claim: string; sourceUrl: string; sourceTitle: string };
  second: { claim: string; sourceUrl: string; sourceTitle: string };
  explanation: string;
  status: "unresolved";
}

type Source = { url: string; title: string; origin: "web" | "aportada" };
type Finding = { fact: string; sourceUrl: string };

function key(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return "";
    url.hash = "";
    for (const param of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(param)) url.searchParams.delete(param);
    return `${url.hostname.toLowerCase()}${url.pathname.replace(/\/$/, "")}${url.search}`;
  } catch { return ""; }
}

/** No fabricated links, no owner-suggested-but-unvisited links, no single-source debates.
 * Model statements are still PROPOSALS: source URLs are provenance, not independent fact verification. */
export function verifiedDisputes(raw: unknown, sources: Source[], findings: Finding[]): ResearchDispute[] {
  if (!Array.isArray(raw)) return [];
  const web = new Map(sources.filter(s => s.origin === "web").map(s => [key(s.url), s]));
  const cited = new Set(findings.map(f => `${key(f.sourceUrl)}|${f.fact.toLowerCase().trim()}`));
  const seen = new Set<string>();
  const result: ResearchDispute[] = [];
  for (const r of raw) {
    const topic = String(r?.tema ?? "").trim();
    const explanation = String(r?.explicacion ?? "").trim();
    const left = r?.version_a, right = r?.version_b;
    const a = web.get(key(String(left?.source_url ?? "")));
    const b = web.get(key(String(right?.source_url ?? "")));
    const ca = String(left?.dato ?? "").replace(/\s+/g, " ").trim();
    const cb = String(right?.dato ?? "").replace(/\s+/g, " ").trim();
    if (!a || !b || key(a.url) === key(b.url) || !topic || topic.length > 100 ||
      explanation.length < 25 || explanation.length > 500 ||
      ca.length < 18 || cb.length < 18 || ca.length > 460 || cb.length > 460 || ca.toLowerCase() === cb.toLowerCase()) continue;
    // Both statements must also survive the existing evidence validation step.
    if (!cited.has(`${key(a.url)}|${ca.toLowerCase()}`) || !cited.has(`${key(b.url)}|${cb.toLowerCase()}`)) continue;
    const pair = [key(a.url), key(b.url)].sort().join("|") + "|" + topic.toLowerCase();
    if (seen.has(pair)) continue;
    seen.add(pair);
    result.push({ topic, first: { claim: ca, sourceUrl: a.url, sourceTitle: a.title }, second: { claim: cb, sourceUrl: b.url, sourceTitle: b.title }, explanation, status: "unresolved" });
    if (result.length >= 5) break;
  }
  return result;
}
