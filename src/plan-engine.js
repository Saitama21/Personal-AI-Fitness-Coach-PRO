import { exerciseList } from "./exercises.js";
import { setExerciseCatalog } from "../public/engine/plan-engine.js";
setExerciseCatalog(exerciseList);
export { normalizePlanProfile, validatePlanProfile, resolveExerciseEquipment, constrainPrescriptionLoad, PLAN_EQUIPMENT, GYM_EQUIPMENT, canPerformExercise, findExerciseAlternatives, generatePlan, analyzeWorkout } from "../public/engine/plan-engine.js";
