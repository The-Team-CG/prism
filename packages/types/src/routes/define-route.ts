import type { z } from "zod";
import type { PrismRole } from "../index.js";

export type PrismRouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface PrismRoute {
  readonly method: PrismRouteMethod;
  readonly path: string;
  readonly roles: readonly PrismRole[];
  readonly query?: z.ZodType;
  readonly body?: z.ZodType;
  readonly response: z.ZodType;
  readonly status?: 200 | 201 | 204;
}

export function defineRoute<const R extends PrismRoute>(route: R): R {
  return route;
}

type PathSegments<P extends string> = P extends `${infer Head}/${infer Rest}` ? Head | PathSegments<Rest> : P;
type ParamName<S> = S extends `:${infer Name}` ? Name : never;

export type PrismRouteParams<R extends PrismRoute> = { [K in ParamName<PathSegments<R["path"]>>]: string };

export type PrismRouteParamName<R extends PrismRoute> = ParamName<PathSegments<R["path"]>>;

export type PrismRouteBody<R extends PrismRoute> = R["body"] extends z.ZodType ? z.input<R["body"]> : never;

export type PrismRouteQuery<R extends PrismRoute> = R["query"] extends z.ZodType ? z.output<R["query"]> : never;

export type PrismRouteResponse<R extends PrismRoute> = z.output<R["response"]>;

type ParamsInput<R extends PrismRoute> = [PrismRouteParamName<R>] extends [never] ? object : { params: PrismRouteParams<R> };
type QueryInput<R extends PrismRoute> = R["query"] extends z.ZodType ? { query: PrismRouteQuery<R> } : object;
type BodyInput<R extends PrismRoute> = R["body"] extends z.ZodType ? { body: PrismRouteBody<R> } : object;

export type PrismRouteInput<R extends PrismRoute> = ParamsInput<R> & QueryInput<R> & BodyInput<R>;

export function prismRoutePath(route: PrismRoute, params: Record<string, string> = {}): string {
  return route.path.replace(/:([A-Za-z][A-Za-z0-9]*)/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined || value === "") throw new Error(`Route ${route.method} ${route.path} needs the "${name}" parameter`);
    return encodeURIComponent(value);
  });
}
