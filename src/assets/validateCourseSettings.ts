import { assembleCourse } from "../course/assembleCourse";
import { COURSE_OBSTACLES } from "../course/arc";
import { authoredModule } from "./authoredRegistry";
import { MODULE_IDS, parseModuleSettings } from "./settings";
import type { ModuleSettings } from "./types";

/** Checks Showcase geometry and assembles the active Course before a settings save. */
export function validateCourseSettings(settings: ModuleSettings): void {
  const parsed = parseModuleSettings(settings);
  for (const id of MODULE_IDS) {
    if (!COURSE_OBSTACLES.includes(id)) authoredModule(id).buildSpec({ ...parsed[id] });
  }
  assembleCourse(0, { source: "authored", settings: parsed });
}
