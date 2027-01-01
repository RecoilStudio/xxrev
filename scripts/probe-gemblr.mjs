// One-off test of the referred-users address. Saves status codes and field names only, never values.
import { writeFile, mkdir } from "node:fs/promises";

const KEY = process.env.GEMBLR_API_KEY || "";
const URL_ = "https://api.gemblr.com/affiliates/api/referred-users";
const out = [`Key secret present: ${KEY ? "yes" : "no"}`];
const shape = (v, d = 0) => d > 4 ? "..." :
  Array.isArray(v) ? (v.length ? [shape(v[0], d + 1), `x${v.length}`] : []) :
  v && typeof v === "object" ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, shape(x, d + 1)])) :
  typeof v;

for (const [label, h] of [["x-api-key", { "x-api-key": KEY }], ["bearer", { authorization: `Bearer ${KEY}` }]]) {
  try {
    const r = await fetch(URL_, { headers: { accept: "application/json", ...h }, redirect: "manual", signal: AbortSignal.timeout(20000) });
    let j; try { j = await r.json(); } catch {}
    out.push(`${r.status} [${label}] ${j === undefined ? "not JSON" : JSON.stringify(shape(j))}`);
    if (!r.ok && j) out.push(`    says: ${String(j.code).slice(0, 60)} / ${String(j.message).slice(0, 200)}`);
    if (r.ok) break;
  } catch (e) { out.push(`ERR [${label}] ${e.cause?.code || e.name}`); }
}

const report = out.join("\n").split(KEY || "\0").join("***") + "\n";
await mkdir("probe", { recursive: true });
await writeFile("probe/report.txt", report);
console.log(report);
