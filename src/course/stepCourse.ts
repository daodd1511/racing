import { COURSE_MODULES } from "./courseModules";
import type { KinematicTransform, Spec } from "../modules/types";
import { stepRotatingSpec } from "../modules/stepRotatingSpec";
export { stepRotatingSpec } from "../modules/stepRotatingSpec";
import { stepStartGate } from "./startFinish";
import type { Course } from "./types";

interface CourseMotionPlan {
  readonly modules: readonly {
    readonly spec: Spec;
    readonly step: (spec: Spec, tSeconds: number) => readonly KinematicTransform[];
  }[];
  readonly connectors: readonly Spec[];
}

const motionPlans = new WeakMap<Course, CourseMotionPlan>();

function hasKinematicCollider(spec: Spec): boolean {
  return spec.colliders.some(({ kinematic }) => kinematic === true);
}

function motionPlanFor(course: Course): CourseMotionPlan {
  const cached = motionPlans.get(course);
  if (cached !== undefined) return cached;

  const modules = course.modules.flatMap(({ moduleId, spec }) => {
    const module = COURSE_MODULES.find(({ id }) => id === moduleId);
    if (!module) {
      throw new Error(`Course references unknown Module ${moduleId}`);
    }
    if (!hasKinematicCollider(spec)) return [];
    return [{ spec, step: module.step }];
  });
  const connectors = course.connectors.flatMap(({ spec }) =>
    hasKinematicCollider(spec) ? [spec] : [],
  );
  const plan = { modules, connectors };
  motionPlans.set(course, plan);
  return plan;
}

export function stepCourse(
  course: Course,
  tSeconds: number,
  near?: (spec: Spec) => boolean,
): readonly KinematicTransform[] {
  if (!Number.isFinite(tSeconds)) {
    throw new Error("Course step time must be finite");
  }

  const transforms: KinematicTransform[] =
    near && !near(course.start) ? [] : [...stepStartGate(course.start, tSeconds)];
  const plan = motionPlanFor(course);
  for (const module of plan.modules) {
    if (near && !near(module.spec)) continue;
    transforms.push(...module.step(module.spec, tSeconds));
  }
  for (const connector of plan.connectors) {
    if (near && !near(connector)) continue;
    transforms.push(...stepRotatingSpec(connector, tSeconds));
  }
  return transforms;
}
