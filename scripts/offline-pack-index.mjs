import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolveWorkoutPhoto } from "../public/exercise-cards.js";

const data = path => JSON.parse(readFileSync(new URL("../public/data/" + path, import.meta.url), "utf8"));
const { cards } = data("exercise-cards.json");
const { cards: workouts } = data("catalog-v2.json");
const images = new Map();
function add(path, forceCore = false, optional = false) {
  if (path == null) return;
  if (typeof path !== "string" || !/^\/assets\/(?:exercise-photos|exercise-expansion|workouts|workout-pilots|trainers)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:webp|avif)$/.test(path)) throw Error("Invalid offline photo path: " + path);
  if (images.has(path)) {if(forceCore)images.get(path).core=true;return;}
  const data = readFileSync(new URL("../public" + path, import.meta.url));
  if (!data.length) throw Error("Empty offline photo: " + path);
  images.set(path, {
    path,
    bytes: data.length,
    sha256: createHash("sha256").update(data).digest("hex"),
    // Keep the approved library's existing offline behavior. New full-size images
    // and thumbnails need an explicit pack download, not the initial install.
    core: forceCore || !optional && !path.startsWith("/assets/exercise-expansion/"),
  });
}
for (const card of cards) {
  add(card.illustration?.src);
  add(card.illustration?.thumb);
  for (const variant of Object.values(card.illustrationVariants ?? {})) {
    add(variant.src,true);
    add(variant.thumb,true);
    for (const phase of variant.additionalPhotos ?? []) {
      add(phase.src,true);
      add(phase.thumb,true);
    }
  }
  for (const photo of card.additionalPhotos ?? []) {
    add(photo.src);
    add(photo.thumb);
  }
}
for (const workout of workouts) {
  const resolved = resolveWorkoutPhoto(cards, workouts, workout);
  if (!resolved?.src) throw Error("Workout has no approved offline image: " + workout.id);
  add(resolved.src);
  add(resolved.thumb);
}
for (const workout of data("catalog-expansion-v1.json").cards) {
  add(workout.cover.src, false, true);
  add(workout.cover.thumb, true);
}
for (const trainer of ["diana", "ivan"]) add("/assets/trainers/" + trainer + ".webp");
const list = [...images.values()].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
const manifest = {schemaVersion:1, exercises:cards.length, workouts:workouts.length, images:list};
const body = JSON.stringify(manifest, null, 2) + "\n";
const file = new URL("../public/data/offline-pack.json", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== body) throw Error("Offline pack index stale; regenerate with node scripts/offline-pack-index.mjs");
} else writeFileSync(file, body);
const bytes = xs => xs.reduce((n, x) => n + x.bytes, 0);
const core = list.filter(x => x.core);
console.log(`PASS offline pack: ${list.length} images / ${bytes(list)} bytes; ${core.length} core / ${bytes(core)} bytes`);
