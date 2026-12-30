// Fetches the reaper.gg creator race for XXREV and writes public/reaper.json, which the website reads.
// Usernames are masked here, so full names never reach the public repo.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const API = process.env.REAPER_API_URL || "https://reaper.gg/api/race/creator/XXREV";
const OUT = process.env.LB_DIR || "public";
const fail = m => { console.error("ERROR: " + m); process.exit(1); };

let res, body;
try {
  res = await fetch(API, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(30000) });
  body = await res.json();
} catch (e) {
  fail(res ? `API did not return JSON (HTTP ${res.status})` : "Could not reach the API: " + (e.cause?.code || e.name));
}
if (!res.ok || !Array.isArray(body?.standings) || isNaN(Date.parse(body.startsAt)) || isNaN(Date.parse(body.endsAt))) fail(`Unexpected response (HTTP ${res.status})`);

function mask(name) {
  const c = [...String(name ?? "").trim()];
  if (!c.length || c.join("").toLowerCase() === "hidden user") return "Hidden user";
  if (c.length <= 4) return c[0] + "***";
  if (c.length <= 7) return c.slice(0, 2).join("") + "***";
  return c.slice(0, 2).join("") + "***" + c.slice(-3).join("");
}

const data = {
  status: String(body.status ?? ""),
  startsAt: body.startsAt,
  endsAt: body.endsAt,
  prizePool: Number(body.prizePool) || 0,
  places: Number(body.places) || 10,
  // Prize for each place, 1st first, as reaper.gg has it set.
  prizes: Array.from({ length: Number(body.places) || 10 }, (_, i) => Number(body.standings.find(p => Number(p.place) === i + 1)?.prize) || 0),
  // Empty places (no wagers yet) are left out.
  players: body.standings.filter(p => Number(p.wagered) > 0)
    .sort((a, b) => a.place - b.place)
    .map(p => ({ place: Number(p.place), name: mask(p.username), wagered: Number(p.wagered) })),
};

const text = JSON.stringify(data, null, 1) + "\n";
await mkdir(join(OUT, "snapshots"), { recursive: true });
const main = join(OUT, "reaper.json");
if ((await readFile(main, "utf8").catch(() => "")) === text) { console.log("Unchanged"); process.exit(0); }
await writeFile(main, text);
// One file per race, so final standings are kept after the next race starts.
await writeFile(join(OUT, "snapshots", `reaper-${data.startsAt.slice(0, 10)}.json`), text);
console.log(`Updated (${data.players.length} players)`);
