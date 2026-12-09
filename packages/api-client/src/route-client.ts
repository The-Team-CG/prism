import {
  endOfDayRecapRoutes,
  paymentReceiptRoutes,
  proposalRoutes,
  quoteRevisionRoutes,
  aiAutonomyRoutes,
  aiScorecardRoutes,
  lessonsRoutes,
  aiSuggestionRoutes,
  prismChatRoutes,
  portalChatRoutes,
  conformeRoutes,
  clientInquiryRoutes,
  inquiryDetailRoutes,
  inquiryInfoRequestRoutes,
  addendumConformeRoutes,
  postEventAddendumRoutes,
  fileRequestRoutes,
  eventStageRoutes,
  supplierQuoteRequestRoutes,
  prismRoutePath,
  type PrismRole,
  type PrismRoute,
  type PrismRouteEvent,
  type PrismRouteInput,
  type PrismRouteResponse,
  type PrismStreamRoute,
} from "@prism/types";
import { prismRequest, prismSse, toQueryString } from "./http";
import { withBase } from "./event-ops-client/shared";
import type { EventOpsClientOptions } from "./event-ops-client/contracts";


export class PrismContractError extends Error {
  readonly route: string;
  readonly issues: readonly { path: PropertyKey[]; message: string }[];

  constructor(route: Pick<PrismRoute, "method" | "path">, issues: readonly { path: PropertyKey[]; message: string }[]) {
    super(`The API's answer to ${route.method} /${route.path} does not match its contract`);
    this.name = "PrismContractError";
    this.route = `${route.method} /${route.path}`;
    this.issues = issues;
  }
}

export interface PrismRouteCallInit {
  signal?: AbortSignal;
}

type RouteArgs<R extends PrismRoute | PrismStreamRoute> = keyof PrismRouteInput<R> extends never
  ? [input?: PrismRouteInput<R>, init?: PrismRouteCallInit]
  : [input: PrismRouteInput<R>, init?: PrismRouteCallInit];

export async function callRoute<R extends PrismRoute>(
  route: R,
  options: EventOpsClientOptions,
  ...[input, init = {}]: RouteArgs<R>
): Promise<PrismRouteResponse<R>> {
  const values = (input ?? {}) as { params?: Record<string, string>; query?: object; body?: unknown };
  const path = `/${prismRoutePath(route, values.params)}`;
  const query = route.query && values.query ? toQueryString(values.query as Record<string, string>) : "";
  const raw = await prismRequest<unknown>(query ? `${path}?${query}` : path, withBase(options, {
    ...(route.method === "GET" ? {} : { method: route.method }),
    ...(route.body ? { body: values.body } : {}),
    ...(init.signal ? { signal: init.signal } : {}),
  }));
  const parsed = route.response.safeParse(raw);
  if (!parsed.success) throw new PrismContractError(route, parsed.error.issues);
  return parsed.data as PrismRouteResponse<R>;
}

export function callStreamRoute<R extends PrismStreamRoute>(
  route: R,
  options: EventOpsClientOptions,
  ...[input, init = {}]: RouteArgs<R>
): AsyncIterable<PrismRouteEvent<R>> {
  const values = (input ?? {}) as { params?: Record<string, string>; body?: unknown };
  return prismSse(`/${prismRoutePath(route, values.params)}`, withBase(options, {
    method: route.method,
    ...(route.body ? { body: values.body } : {}),
    ...(init.signal ? { signal: init.signal } : {}),
  }), (raw) => {
    const parsed = route.events.safeParse(raw);
    if (!parsed.success) throw new PrismContractError(route, parsed.error.issues);
    return parsed.data as PrismRouteEvent<R>;
  });
}

type RouteGroup = Record<string, PrismRoute | PrismStreamRoute>;

type RouteCall<R extends PrismRoute | PrismStreamRoute> = R extends PrismStreamRoute
  ? (...args: RouteArgs<R>) => AsyncIterable<PrismRouteEvent<R>>
  : R extends PrismRoute ? (...args: RouteArgs<R>) => Promise<PrismRouteResponse<R>> : never;

type RoleRoutes<G extends RouteGroup, Role extends PrismRole> = {
  [K in keyof G as Role extends G[K]["roles"][number] ? K : never]: RouteCall<G[K]>;
};

export function bindRoutes<G extends RouteGroup, Role extends PrismRole>(role: Role, group: G, options: EventOpsClientOptions): RoleRoutes<G, Role> {
  const bound: Record<string, unknown> = {};
  for (const [name, route] of Object.entries(group)) {
    if (!route.roles.includes(role)) continue;
    bound[name] = "events" in route
      ? (...args: RouteArgs<typeof route>) => callStreamRoute(route, options, ...args)
      : (...args: RouteArgs<typeof route>) => callRoute(route, options, ...args);
  }
  return bound as RoleRoutes<G, Role>;
}

export function createPmcmClient(options: EventOpsClientOptions = {}) {
  return {
    paymentReceipts: bindRoutes("pmcm", paymentReceiptRoutes, options),
    endOfDayRecap: bindRoutes("pmcm", endOfDayRecapRoutes, options),
    proposals: bindRoutes("pmcm", proposalRoutes, options),
    quoteRevisions: bindRoutes("pmcm", quoteRevisionRoutes, options),
    aiSuggestions: bindRoutes("pmcm", aiSuggestionRoutes, options),
    aiAutonomy: bindRoutes("pmcm", aiAutonomyRoutes, options),
    aiScorecard: bindRoutes("pmcm", aiScorecardRoutes, options),
    lessons: bindRoutes("pmcm", lessonsRoutes, options),
    prismChat: bindRoutes("pmcm", prismChatRoutes, options),
    conforme: bindRoutes("pmcm", conformeRoutes, options),
    inquiryDetails: bindRoutes("pmcm", inquiryDetailRoutes, options),
    inquiryInfoRequests: bindRoutes("pmcm", inquiryInfoRequestRoutes, options),
    addendumConforme: bindRoutes("pmcm", addendumConformeRoutes, options),
    postEventAddenda: bindRoutes("pmcm", postEventAddendumRoutes, options),
    fileRequests: bindRoutes("pmcm", fileRequestRoutes, options),
    eventStage: bindRoutes("pmcm", eventStageRoutes, options),
  };
}

export type PrismPmcmClient = ReturnType<typeof createPmcmClient>;

export function createCoordinatorClient(options: EventOpsClientOptions = {}) {
  return {
    aiSuggestions: bindRoutes("coordinator", aiSuggestionRoutes, options),
    prismChat: bindRoutes("coordinator", prismChatRoutes, options),
  };
}

export type PrismCoordinatorClient = ReturnType<typeof createCoordinatorClient>;

export function createClientClient(options: EventOpsClientOptions = {}) {
  return {
    proposals: bindRoutes("client", proposalRoutes, options),
    conforme: bindRoutes("client", conformeRoutes, options),
    inquiries: bindRoutes("client", clientInquiryRoutes, options),
    inquiryQuestions: bindRoutes("client", inquiryInfoRequestRoutes, options),
    addendumConforme: bindRoutes("client", addendumConformeRoutes, options),
    postEventAddenda: bindRoutes("client", postEventAddendumRoutes, options),
    portalChat: bindRoutes("client", portalChatRoutes, options),
  };
}

export type PrismClientClient = ReturnType<typeof createClientClient>;

export function createSupplierClient(options: EventOpsClientOptions = {}) {
  return {
    quoteRequests: bindRoutes("supplier", supplierQuoteRequestRoutes, options),
    portalChat: bindRoutes("supplier", portalChatRoutes, options),
  };
}

export type PrismSupplierClient = ReturnType<typeof createSupplierClient>;

export function createGuestClient(options: EventOpsClientOptions = {}) {
  return {
    portalChat: bindRoutes("guest", portalChatRoutes, options),
  };
}

export type PrismGuestClient = ReturnType<typeof createGuestClient>;
