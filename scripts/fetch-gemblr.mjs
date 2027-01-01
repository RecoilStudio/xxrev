// Fetches XXREV's Gemblr leaderboard and writes public/gemblr.json (top 10, usernames masked).
// Run from the repo folder: node scripts/fetch-gemblr.mjs   with GEMBLR_API_KEY set. Needs Node 18 or newer.
import { readFile, writeFile } from "node:fs/promises";

const KEY = (process.env.GEMBLR_API_KEY || "").trim();
const BASE = process.env.GEMBLR_API_BASE || "https://api.gemblr.com";
const WANT = process.env.LB_NAME;   // only needed if the key has more than one board
const fail = m => { console.error("ERROR: " + m); process.exitCode = 1; };

function mask(name) {
  const c = [...String(name ?? "").trim()];
  if (!c.length || c.join("").toLowerCase() === "hidden user") return "Hidden user";
  if (c.length <= 4) return c[0] + "***";
  if (c.length <= 7) return c.slice(0, 2).join("") + "***";
  return c.slice(0, 2).join("") + "***" + c.slice(-3).join("");
}

async function main() {
  if (!KEY) return fail("GEMBLR_API_KEY is not set");
  const res = await fetch(BASE + "/users/me/leaderboards", {
    headers: { accept: "application/json", authorization: `Bearer ${KEY}` },
    signal: AbortSignal.timeout(30000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) return fail(`HTTP ${res.status} ${body?.code || ""} ${body?.message || ""} ${body?.country ? "(your country: " + body.country + ")" : ""}`);
  if (!Array.isArray(body)) return fail("Unexpected response");
  console.log("Boards on this key:", body.map(b => `${b.name} (ends ${b.endsAt})`).join(", ") || "none");
  const board = WANT ? body.find(b => b.name === WANT) : body.length === 1 ? body[0] : null;
  if (!board) return fail(body.length ? "Set LB_NAME to the board you want" : "No leaderboard is linked to this key's campaigns");

  const top = [...board.standings].sort((a, b) => a.position - b.position).slice(0, 10);
  const players = top
    .map(p => ({ place: p.position, name: mask(p.username), wagered: p.wageredUsd }));
  const data = {
    name: board.name,
    endsAt: board.endsAt,
    prizes: top.map(p => p.prizeUsd ?? 0),
    players,
  };
  // Only rewrite when something changed, so an idle board doesn't make a commit every run.
  const old = JSON.parse(await readFile("public/gemblr.json", "utf8").catch(() => "{}"));
  const { asOf, ...before } = old;
  if (JSON.stringify(before) === JSON.stringify(data)) return console.log("Unchanged");
  await writeFile("public/gemblr.json", JSON.stringify({ ...data, asOf: new Date().toISOString() }, null, 1) + "\n");
  console.table(players);
}
main().catch(e => fail("Could not reach the API: " + (e.cause?.code || e.name)));
