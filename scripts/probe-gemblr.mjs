// One-off discovery of where Gemblr race data lives. Saves URLs, status codes and field names only:
// no values, so no usernames or keys end up in this public repo. The key is only sent to api.gemblr.com.
import { writeFile, mkdir } from "node:fs/promises";

const KEY = process.env.GEMBLR_API_KEY || "";
const ID = "296", SITE = "https://gemblr.com", API = "https://api.gemblr.com";
const out = [`Key secret present: ${KEY ? "yes" : "no"}`];

const shape = (v, d = 0) => d > 6 ? "..." :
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
    if (!r.ok && json?.code) out.push(`    says: ${String(json.code).slice(0, 60)} / ${String(json.message).slice(0, 160)}`);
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

// Unpack the page's data block (values are stored as positions in one long list) and list field names.
const raw = page.text.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
if (raw) {
  const a = JSON.parse(raw), seen = new Map();
  const un = i => {
    if (i < 0) return null;
    if (seen.has(i)) return seen.get(i);
    const v = a[i];
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) {
      if (typeof v[0] === "string") {               // tagged value, e.g. Reactive, Date, Set
        if (v[0] === "Date") return v[1];
        return v.length === 2 && typeof v[1] === "number" ? un(v[1]) : null;
      }
      const r = []; seen.set(i, r); v.forEach(x => r.push(un(x))); return r;
    }
    const r = {}; seen.set(i, r); for (const [k, x] of Object.entries(v)) r[k] = un(x); return r;
  };
  const visited = new Set();
  const walk = (v, path) => {
    if (!v || typeof v !== "object" || visited.has(v) || path.split(".").length > 8) return;
    visited.add(v);
    if (/race|standing|leaderboard|prize|entr|participant/i.test(path) && !/\[\d+\]\./.test(path.replace("[0].", "")))
      out.push(`  ${path}: ${Array.isArray(v) ? `list of ${v.length}` : Object.keys(v).slice(0, 30).join(", ")}`);
    if (Array.isArray(v)) v.slice(0, 1).forEach(x => walk(x, path + "[0]"));
    else for (const [k, x] of Object.entries(v)) walk(x, path + "." + k);
  };
  const root = un(0);
  out.push("Top level: " + Object.keys(root).join(", "));
  for (const k of ["data", "state", "pinia", "_errors"]) if (root[k]) out.push(`${k}: ` + JSON.stringify(shape(root[k])).slice(0, 4000));
} else out.push("No page data block found");

for (const p of [`/leaderboards/${ID}`, `/leaderboards/${ID}/standings`]) {
  await get(API + p);
  if (!KEY) continue;
  for (const [label, h] of [["x-api-key", { "x-api-key": KEY }], ["bearer", { authorization: `Bearer ${KEY}` }]]) await get(API + p, h, label);
}

const report = out.join("\n").split(KEY || "\0").join("***") + "\n";
await mkdir("probe", { recursive: true });
await writeFile("probe/report.txt", report);
console.log(report);
