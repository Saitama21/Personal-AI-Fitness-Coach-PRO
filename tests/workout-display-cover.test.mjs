import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolveWorkoutPhoto, resolveExercisePhoto } from "../public/exercise-cards.js";

test("Diana's two-pull cover is display-only; the old technique photo remains available offline", () => {
  const read = path => readFileSync(new URL("../public" + path, import.meta.url));
  const { cards } = JSON.parse(read("/data/exercise-cards.json"));
  const { cards: workouts } = JSON.parse(read("/data/catalog-v2.json"));
  const { images } = JSON.parse(read("/data/offline-pack.json"));
  const id = "diana-gym-back-vertical-angle", path = `/assets/workouts/${id}`;
  const legacy = `${path}.webp`, updated = `${path}-two-pulls.webp`;
  const workout = workouts.find(w => w.id === id);
  assert.deepEqual(workouts.filter(w => w.displayCover).map(w => w.id), [id]);
  assert.equal(resolveWorkoutPhoto(cards, workouts, workout).src, updated);
  assert.equal(resolveExercisePhoto(cards, workouts, "neutral_pulldown", "diana", workout).src, legacy);
  assert.equal(cards.find(c => c.id === "neutral_pulldown").illustration.src, legacy);
  for (const photo of [legacy, updated]) {
    const item = images.find(i => i.path === photo);
    assert.equal(item?.core, true);
    assert.equal(item.sha256, createHash("sha256").update(read(photo)).digest("hex"));
  }
});
