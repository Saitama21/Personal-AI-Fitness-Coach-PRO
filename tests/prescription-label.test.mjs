import test from 'node:test';
import assert from 'node:assert/strict';
import { prescriptionLabel } from '../public/prescription-label.js';
test('promotes bare and abbreviated repetitions without changing bounds', () => {
  assert.equal(prescriptionLabel({target:'10–14',unit:'кг'}),'10–14 повторений');
  assert.equal(prescriptionLabel({target:'8–12 повт.'}),'8–12 повторений');
  assert.equal(prescriptionLabel({target:'1'}),'1 повторение');
  assert.equal(prescriptionLabel({target:'4'}),'4 повторения');
});
test('duration preserves seconds and minutes, never adding repetitions', () => {
  assert.equal(prescriptionLabel({target:'25–45 сек.'}),'25–45 секунд');
  assert.equal(prescriptionLabel({target:'1–2 мин.'}),'1–2 минуты');
  assert.equal(prescriptionLabel({unit:'сек.',repRange:{min:25,max:25}}),'25 секунд');
});
test('explicit side in structured prescriptions and legacy labels', () => {
  assert.equal(prescriptionLabel({target:'8–10/нога'}),'8–10 повторений на каждую сторону');
  assert.equal(prescriptionLabel({target:'20–30 сек.',perSide:true}),'20–30 секунд на каждую сторону');
  assert.equal(prescriptionLabel({target:'6–12/сторона'}),'6–12 повторений на каждую сторону');
  assert.equal(prescriptionLabel({target:'3 км'}),'3 км');
});
