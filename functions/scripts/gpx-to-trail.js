#!/usr/bin/env node
/**
 * Turns a real GPX recording into a trail's REAL data (distance, climb, route line, elevation chart).
 *
 *   node scripts/gpx-to-trail.js <file.gpx> <trailId> [--hours 4] [--difficulty moderate]
 *   example: node scripts/gpx-to-trail.js C:\gpx\maculot.gpx mt-maculot --hours 4 --difficulty moderate
 *
 * trailId must match the trail's id: mt-maculot, mt-batulao or taal-view (or a new id you add to the seed).
 * It writes  trail-data/<trailId>.json  and regenerates  mobile/src/data/realTrails.ts  so both the
 * mock-mode app and `npm run seed` use the real numbers. Run it once per trail.
 *
 * Where to get a GPX: record the trail yourself (Strava / AllTrails / Garmin / Gaia: export as GPX),
 * or download a route from hiking.waymarkedtrails.org (OpenStreetMap data, credit "© OpenStreetMap contributors").
 */
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const positional = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const [gpxPath, trailId] = positional;
if (!gpxPath || !trailId) {
  console.error("Usage: node scripts/gpx-to-trail.js <file.gpx> <trailId> [--hours 4] [--difficulty easy|moderate|hard]");
  process.exit(1);
}

/** Read every <trkpt>/<rtept>: latitude, longitude and (if present) elevation. */
function parseGpx(xml) {
  const pts = [];
  const re = /<(trkpt|rtept)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;
  let m;
  while ((m = re.exec(xml))) {
    const lat = /\blat="([^"]+)"/.exec(m[2]);
    const lon = /\blon="([^"]+)"/.exec(m[2]);
    if (!lat || !lon) continue;
    const ele = m[4] ? /<ele>\s*([^<\s]+)\s*<\/ele>/.exec(m[4]) : null;
    const p = { lat: Number(lat[1]), lng: Number(lon[1]), ele: ele ? Number(ele[1]) : null };
    if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) pts.push(p);
  }
  return pts;
}

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const xml = fs.readFileSync(gpxPath, "utf8");
let pts = parseGpx(xml);
if (pts.length < 2) {
  console.error("No track points found. Is this a GPX file with <trkpt> or <rtept> entries?");
  process.exit(1);
}

// Drop points that did not move (GPS standing still).
pts = pts.filter((p, i) => i === 0 || haversine(pts[i - 1], p) >= 1);

// Cumulative distance along the track.
const cum = [0];
for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine(pts[i - 1], pts[i]));
const totalM = cum[cum.length - 1];

// Elevation: smooth (moving average of 5) then count climbs with a 3 m dead-band, so GPS noise isn't counted as climbing.
const hasEle = pts.filter((p) => p.ele != null).length > pts.length * 0.8;
let gainM = null;
let profile = null;
if (hasEle) {
  const ele = pts.map((p, i) => (p.ele != null ? p.ele : i > 0 ? pts[i - 1].ele : 0));
  const sm = ele.map((_, i) => {
    const lo = Math.max(0, i - 2), hi = Math.min(ele.length - 1, i + 2);
    let s = 0;
    for (let j = lo; j <= hi; j++) s += ele[j];
    return s / (hi - lo + 1);
  });
  let ref = sm[0];
  gainM = 0;
  for (const e of sm) {
    if (e - ref >= 3) { gainM += e - ref; ref = e; }
    else if (ref - e >= 3) ref = e;
  }
  // 60 evenly spaced samples along the DISTANCE (not along the points).
  profile = Array.from({ length: 60 }, (_, k) => {
    const target = (totalM * k) / 59;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < target) i++;
    const span = cum[i] - cum[i - 1] || 1;
    const f = Math.min(1, Math.max(0, (target - cum[i - 1]) / span));
    return Math.round(sm[i - 1] + (sm[i] - sm[i - 1]) * f);
  });
} else {
  console.warn("WARNING: this GPX has no elevation data. Distance and route will be real; climb and the elevation chart stay as sample values.");
}

// Route line: at most 150 evenly spaced points, 5 decimals (about 1 m).
const step = Math.max(1, Math.ceil(pts.length / 150));
const route = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => ({ lat: +p.lat.toFixed(5), lng: +p.lng.toFixed(5) }));

const out = { route, distanceKm: Math.round(totalM / 100) / 10 };
if (gainM != null) { out.elevationGainM = Math.round(gainM); out.elevationProfile = profile; }
if (flag("hours")) out.durationHours = Number(flag("hours"));
if (flag("difficulty")) out.difficulty = flag("difficulty");

const dir = path.join(__dirname, "..", "..", "trail-data");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `${trailId}.json`), JSON.stringify(out));

// Regenerate the file the mobile app imports (mock mode) from every JSON in trail-data/.
const all = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) all[f.replace(/\.json$/, "")] = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
const ts = `import type { Trail } from "../types";

/**
 * REAL trail data, generated by functions/scripts/gpx-to-trail.js from GPX recordings. Do not edit by hand.
 * Anything listed here replaces the sample values of the trail with the same id.
 */
export const REAL_TRAILS: Record<string, Partial<Trail>> = ${JSON.stringify(all)};
`;
fs.writeFileSync(path.join(__dirname, "..", "..", "mobile", "src", "data", "realTrails.ts"), ts);

console.log(`${trailId}: ${out.distanceKm} km${gainM != null ? `, climb ${out.elevationGainM} m, high point ${Math.max(...profile)} m` : ""}, ${route.length} route points`);
console.log("Saved trail-data/" + trailId + ".json and mobile/src/data/realTrails.ts");
