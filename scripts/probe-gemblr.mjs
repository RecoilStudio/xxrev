// One-off discovery of where Gemblr race data lives. Saves URLs, status codes and field names only:
// no values, so no usernames or keys end up in this public repo. The key is only sent to api.gemblr.com.
import { writeFile, mkdir } from "node:fs/promises";

const KEY = process.env.GEMBLR_API_KEY || "";
const ID = "296", SITE = "https://gemblr.com", API = "https://api.gemblr.com";
const out = [`Key secret present: ${KEY ? "yes" : "no"}`];

const shape = (v, d = 0) => d > 3 ? "..." :
  Array.isArray(v) ? (v.length ? [shape(v[0], d + 1), `x${v.length}`] : []) :
  v && typeof v === "object" ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, shape(x, d + 1)])) :
  typeof v;

async function get(url, headers = {}, label = "no key") {
  try {
    const r = await fetch(url, { headers: { accept: "application/json, text/html", ...headers }, redirect: "manual", signal: AbortSignal.timeout(15000) });
    const type = (r.headers.get("content-type") || "").split(";")[0];
    const text = await r.text();
    let json; try { json = JSON.parse(text); } catch {}
    out.push(`${r.status} ${url} [${label}] ${type}${json !== undefined ? " " + JSON.stringify(shape(json)) : ""}`);
    return { ok: r.ok, text, json };
  } catch (e) { out.push(`ERR ${url} [${label}] ${e.cause?.code || e.name}`); return { ok: false, text: "" }; }
}

// 1. The public race page and its scripts: look for the addresses the page itself calls.
const page = await get(`${SITE}/races/${ID}`);
const scripts = [...new Set([...page.text.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map(m => new URL(m[1], SITE).href))]
  .filter(u => { const h = new URL(u).hostname; return h === "gemblr.com" || h.endsWith(".gemblr.com"); }).slice(0, 40);
const found = new Set();
for (const u of scripts) {
  try {
    const js = await (await fetch(u, { signal: AbortSignal.timeout(20000) })).text();
    for (const m of js.matchAll(/["'`]((?:https:\/\/[a-z.]*gemblr\.com)?\/[A-Za-z0-9_\-\/${}.:]*(?:race|leaderboard|affiliate)[A-Za-z0-9_\-\/${}.:?=&]*)["'`]/gi)) found.add(m[1]);
  } catch {}
}
out.push(`Scripts read: ${scripts.length}`, "Paths mentioned in the site's code:", ...[...found].slice(0, 80).map(p => "  " + p));

// Data embedded in the race page itself (field names only).
for (const m of page.text.matchAll(/<script[^>]*type="application\/(?:ld\+)?json"[^>]*>([\s\S]*?)<\/script>/g)) {
  try { out.push("Embedded data: " + JSON.stringify(shape(JSON.parse(m[1])))); } catch {}
}
out.push(`Page size: ${page.text.length}`);

// 2. Likely addresses for this race.
const paths = [`/leaderboards/${ID}`, `/leaderboards/${ID}/standings`, `/races/${ID}`, `/api/races/${ID}`, `/v1/races/${ID}`, `/race/${ID}`, `/affiliate/races/${ID}`, `/affiliate/leaderboard?limit=10`];
for (const p of paths) {
  const r = await get(API + p);
  if (r.ok && r.json !== undefined) continue;
  if (!KEY) continue;
  for (const [label, h] of [["x-api-key", { "x-api-key": KEY }], ["bearer", { authorization: `Bearer ${KEY}` }]]) await get(API + p, h, label);
}

const report = out.join("\n").split(KEY || "\0").join("***") + "\n";
await mkdir("probe", { recursive: true });
await writeFile("probe/report.txt", report);
console.log(report);
