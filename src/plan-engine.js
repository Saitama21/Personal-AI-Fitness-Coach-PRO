import { exerciseList } from "./exercises.js";
import { setExerciseCatalog } from "../public/engine/plan-engine.js";
setExerciseCatalog(exerciseList);
export { canPerformExercise, findExerciseAlternatives, generatePlan, analyzeWorkout } from "../public/engine/plan-engine.js";
