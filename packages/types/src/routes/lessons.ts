import { lessonsQuerySchema, lessonsSchema } from "../schemas/lessons.js";
import { defineRoute } from "./define-route.js";

export const lessonsRoutes = {
  search: defineRoute({ method: "GET", path: "lessons", roles: ["pmcm"], query: lessonsQuerySchema, response: lessonsSchema }),
};
