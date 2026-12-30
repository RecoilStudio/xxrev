// Writes the current top 10 with FULL usernames to a CSV for paying winners.
// The repo is public: never commit the output or print names to the log.
import { writeFile } from "node:fs/promises";

const fail = m => { console.error("ERROR: " + m); process.exit(1); };
const { GAMDOM_API_KEY: KEY, OUT_FILE, MONTH = "2026-12" } = process.env;
if (!KEY || !OUT_FILE) fail("GAMDOM_API_KEY and OUT_FILE are required");

const url = new URL(process.env.GAMDOM_API_URL || "https://gamdom.com/api/affiliates/leaderboard");
url.searchParams.set("apikey", KEY);
let body;
try {
  const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(30000) });
  body = await res.json();
  if (!res.ok || body.success !== true || !Array.isArray(body.data)) throw new Error();
} catch { fail("The Gamdom API call failed"); }   // no details, so nothing sensitive reaches the log

const prizes = [250, 175, 150, 125, 50, 50, 50, 50, 50, 50];
const rows = body.data.map(r => ({
  name: r.user_id === -1 || !String(r.username ?? "").trim() ? "Hidden user" : String(r.username).trim(),
  id: r.user_id,
  usd: (r.wager_data || []).filter(w => w.month === MONTH).reduce((a, w) => a + (Number(w.total_wager_usd) || 0), 0),
})).filter(r => r.usd > 0).sort((a, b) => b.usd - a.usd).slice(0, prizes.length);
if (!rows.length) fail("No wagers found for " + MONTH);

// Quote every cell and stop names being read as spreadsheet formulas.
const cell = v => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
const csv = [["Rank", "Username", "Gamdom user ID", "Wagered USD", "Prize USD", "Taken (UTC)"],
  ...rows.map((r, i) => [i + 1, r.name, r.id, r.usd.toFixed(2), prizes[i], new Date().toISOString()])];
await writeFile(OUT_FILE, csv.map(l => l.map(cell).join(",")).join("\r\n") + "\r\n");
console.log(`Exported ${rows.length} places`);
