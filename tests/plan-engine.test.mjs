import test from "node:test";
import assert from "node:assert/strict";
import { generatePlan, analyzeWorkout } from "../src/plan-engine.js";

test("generates a mobile-ready weekly plan", () => {
  const plan = generatePlan({ age: 30, height: 180, weight: 82, goal: "strength", level: "beginner", daysPerWeek: 3, duration: 45, equipment: ["gym"] });
  assert.equal(plan.workouts.length, 3);
  assert.ok(plan.workouts.every((workout) => workout.exercises.length >= 4));
  assert.ok(plan.workouts[0].exercises[0].suggestedWeight >= 2);
});

test("progresses load after an easy complete workout", () => {
  const analysis = analyzeWorkout({
    readiness: { sleep: 8, energy: 8, mood: 8 },
    entries: [
      { exerciseId: "goblet_squat", name: "Гоблет-присед", weight: 20, unit: "кг", movementPattern: "squat", repRange: { min: 8, max: 12 }, sets: Array.from({ length: 3 }, () => ({ weight: 20, reps: 12, done: true })), completed: true, rpe: 7, pain: 0 },
      { exerciseId: "dumbbell_row", name: "Тяга", weight: 12, unit: "кг", movementPattern: "horizontal_pull", repRange: { min: 8, max: 12 }, sets: Array.from({ length: 3 }, () => ({ weight: 12, reps: 12, done: true })), completed: true, rpe: 7, pain: 0 }
    ]
  });
  assert.equal(analysis.state, "progress");
  assert.ok(analysis.recommendations[0].nextWeight > 20);
});

test("reduces load when pain is reported", () => {
  const analysis = analyzeWorkout({ entries: [{ exerciseId: "x", name: "Тест", weight: 20, unit: "кг", completed: true, rpe: 8, pain: 7 }] });
  assert.equal(analysis.state, "reduce");
  assert.match(analysis.safety, /прекратить/i);
});

test("does not increase load without evidence of top-range reps", () => {
  const readiness = { sleep: 8, energy: 8, mood: 8 };
  const entry = { exerciseId: "goblet_squat", unit: "кг", completed: true, weight: 20, rpe: 7, pain: 0, repRange: { min: 8, max: 12 } };
  const legacy = analyzeWorkout({ readiness, entries: [entry] });
  assert.equal(legacy.state, "maintain");
  assert.equal(legacy.recommendations[0].nextWeight, 20);
  const partial = analyzeWorkout({ readiness, entries: [{...entry, sets: [{weight:20,reps:12,done:true},{weight:20,reps:8,done:true}]}] });
  assert.notEqual(partial.state, "progress");
  assert.equal(partial.recommendations[0].nextWeight, 20);
});

test("an incomplete session has no invented RPE and cannot trigger deload or progression", () => {
  const entry={exerciseId:"goblet_squat",name:"Присед",unit:"кг",completed:false,repRange:{min:8,max:12}};
  const unmarked=analyzeWorkout({entries:[{...entry,sets:[{done:false,weight:20,reps:12}]}]});
  assert.equal(unmarked.state,"insufficient");
  assert.equal(unmarked.metrics.completion,0);
  assert.equal(unmarked.metrics.avgRpe,null);
  assert.deepEqual(unmarked.recommendations,[]);
  const partial=analyzeWorkout({entries:[{...entry,rpe:10,sets:[{done:true,weight:20,reps:12},{done:false,weight:20,reps:12}]}]});
  assert.equal(partial.state,"insufficient");
  assert.equal(partial.metrics.completion,50);
  assert.equal(partial.metrics.avgRpe,10);
  assert.deepEqual(partial.recommendations,[]);
});

test("top-range reps alone never increase weight without a measured RPE", () => {
  const entry={exerciseId:"goblet_squat",name:"Присед",unit:"кг",weight:20,completed:true,repRange:{min:8,max:12},sets:[{done:true,weight:20,reps:12}]};
  for (const rpe of [undefined,null,"",0,11]) {
    const result=analyzeWorkout({readiness:{sleep:8,energy:8,mood:8},entries:[{...entry,rpe}]});
    assert.equal(result.metrics.avgRpe,null);
    assert.equal(result.state,"maintain");
    assert.equal(result.recommendations[0].nextWeight,20);
  }
});
