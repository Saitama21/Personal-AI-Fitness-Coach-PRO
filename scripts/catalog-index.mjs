import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { exerciseList } from '../src/exercises.js';

const pub = new URL('../public/', import.meta.url);
const read = path => readFileSync(new URL(path.replace(/^\//, ''), pub));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = JSON.parse(read('/data/workouts/manifest.json'));
const exerciseIds = new Set(exerciseList.map(exercise => exercise.id));
assert.equal(manifest.cards.length, 200);
assert.deepEqual(manifest.byTrainer, { diana: 100, ivan: 100 });
const seen = new Set();
const coverHashes = new Set();
const cards = manifest.cards.map((entry, index) => {
  const json = read(entry.record);
  const cover = read(entry.cover);
  assert.equal(hash(json), entry.recordSha256, entry.id);
  assert.equal(hash(cover), entry.coverSha256, entry.id);
  assert.equal(cover.length, entry.coverBytes);
  assert.equal(cover.subarray(8, 12).toString(), 'WEBP');
  assert.ok(!seen.has(entry.id));
  assert.ok(!coverHashes.has(entry.coverSha256));
  seen.add(entry.id);
  coverHashes.add(entry.coverSha256);
  const row = JSON.parse(json);
  assert.equal(row.id, entry.id);
  assert.equal(row.trainerId, entry.trainerId);
  assert.equal(row.cover.src, entry.cover);
  assert.ok(row.exercises.length > 1 && row.exercises.every(e => exerciseIds.has(e.exerciseId)));
  assert.ok(row.exercises.some(e => e.exerciseId === row.cover.exerciseId), entry.id);
  return { ...row, ordinal: index + 1, visualReview: index === 118 };
});
assert.equal(cards[118].id, 'ivan-gym-delts-press-split');
for (const [path, value] of [['data/catalog-v2.json', { schemaVersion: 1, cards }], ['data/exercises-v2.json', { exercises: exerciseList }]]) {
  const target = new URL(path, pub);
  const contents = JSON.stringify(value) + '\n';
  if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), contents, 'Regenerate ' + path);
  else writeFileSync(target, contents);
}
console.log('PASS 200 IDs, 200 unique original WebP hashes, record hashes, exercise links; #119 flagged');
