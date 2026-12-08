---
type: "Decision"
title: "Shared contracts and route contracts"
status: canonical
decision_date: "2026-11-27"
---
# ADR-0011: Shared contracts and route contracts

## Summary

- **Decision:** each HTTP route is one `defineRoute` object in `packages/types/src/routes/`. It holds the method,
  the full path, the roles whose client includes it, the query and body schemas, the response schema and the success
  status. The API mounts the handler with `@Endpoint(route)`, and the role clients call the same object.
- **Responses are checked:** the client parses every answer with the route's response schema and throws
  `PrismContractError` on a mismatch. The API handler must return the response type, or it does not compile.
- **Role clients:** `createPmcmClient` and later `createClientPortalClient`, `createSupplierClient`,
  `createCoordinatorClient` and `createGuestClient` hold only the routes their role may call. Calling another role's
  route is a compile error. The API still authorizes every request; the client split is a developer guard.
- **Migration:** one bounded context per pull request, starting with payment receipts. Each migrated route's
  hand-written `createEventOpsClient` method is deleted in the same change.

## Shared contracts

- Every shared write schema is a Zod schema in `packages/types/src/schemas/` with its input type from `z.infer`. Read
  models, session and storage keys also live in `@prism/types`; apps add no literal `prism:*` keys.
- Untrusted data is parsed with `parseContract` or `safeParse` in use-cases and with `zodBody`/`zodQuery` at Nest
  boundaries. Prisma models are never a public API; controllers return mapped contracts.
- HTTP transport lives in `@prism/api-client` and is called from feature `data/` modules or thin portal adapters only.
- Rebuild `@prism/types` after changing it so stale `dist/` output cannot hide contract drift.
- Rejected: app-local copies of shared schemas (they drift while compiling) and type-only contracts for writes.

## Context

Every route was written twice: once in a Nest decorator and again by hand in `@prism/api-client`, where 486 methods
rebuilt each path from strings. Nothing tied the two together, so a renamed path or a changed body compiled on both
sides and failed at runtime. Responses were cast with `prismRequest<T>` and almost never checked, so an answer that
lost a field rendered as blank instead of failing.

Each portal also received the whole client. The guest portal could call PMCM finance routes and found out only from a
403. The shared-contract rules above already put request schemas in `@prism/types`; the repository has no OpenAPI or code generation, and
this decision keeps it that way. The contracts are ordinary TypeScript objects that both sides import.

## Decision

### The contract

```typescript
export const paymentReceiptRoutes = {
  verify: defineRoute({
    method: "POST", path: "payment-receipts/:receiptId/verify", roles: ["pmcm"],
    body: verifyPaymentReceiptSchema, response: paymentReceiptSchema,
  }),
};
```

- `path` is the whole path after the API prefix, with no leading slash. Its `:name` segments become the typed
  `params` of a call.
- `roles` lists the role apps whose client includes the route. It does not replace the API's role checks.
- `status` defaults to 200 for every method; a route that creates something says `status: 201`.
- Route groups live in `packages/types/src/routes/<group>.ts`, one group per owning context or resource.

### Responses

- A migrated route has a Zod response schema. Its read type is `z.infer` of that schema and replaces the hand-written
  interface, which keeps its name as a type alias, so there is one definition.
- Response schemas describe what the API sends: no transforms or defaults. Unknown fields are dropped by parsing, so a
  field a screen needs must be in the schema.
- The API client parses every response. A mismatch throws `PrismContractError` naming the route and the fields.

### The API

- A migrated controller is declared with `@Controller()` and no prefix. Each handler takes `@Endpoint(route)`, which
  applies the method, the path and the status, and requires the handler to return the route's response type.
- `@RouteBody(route)` and `@RouteQuery(route)` validate with the contract's schemas. `@RouteParam(route, "name")`
  accepts only a name that appears in the path.
- Authorization stays in the handler or its service, exactly as before.

### The client

- `callRoute(route, options, input)` fills the path, serializes the query, sends the body and parses the answer.
- `bindRoutes(role, group, options)` returns the group's routes the role may call, as functions taking
  `{ params, query, body }`. Role clients compose the migrated groups.
- Role apps construct their role client in `lib/prism-api` beside `createEventOpsClient`, and feature `data/`
  modules call it, as the shared-contract rules and ADR-0001 already require.

### Stream routes

- A route that answers with server-sent events is a `defineStreamRoute` with an `events` schema in place of
  `response` and `status`. It is always `POST`.
- The API mounts it with `@StreamEndpoint(route)`, takes `@Res()`, and writes through
  `writeEventStream(route, response, run)`: `run(send, signal)` gets a `send` typed by the events schema and an
  abort signal for a closed connection. Role and resource checks run before the stream opens, so they still answer
  with a normal status.
- `callStreamRoute`, and a bound stream route in a role client, returns an `AsyncIterable` of events and parses each
  one with the events schema. A mismatch throws `PrismContractError`.
- The P.R.I.S.M chat (`prismChatRoutes.ask`) is the first stream route: `preview` events carry checked drafts, then
  one `answer` event carries the final answer.

### Naming rules for migrated routes

- An action on a resource is `POST <resource>/:id/<verb>` with status 200, such as `.../verify` or `.../approve`.
  `PATCH` updates fields of a resource; `PUT` replaces a whole document.
- A route lives under the path of the role that uses it. PMCM tooling for guests moves under `pmcm/`; `guest/` is for
  the guest portal.
- A route's verb or path is changed only when its context migrates, together with every caller in the same pull
  request.

## Consequences

- A path, method, body or response change is one edit, and both sides fail to compile until they agree.
- A screen sees a contract mismatch at the boundary, with the route and the fields named.
- The client calls take one object: `verify({ params: { receiptId }, body })` instead of positional arguments.
- Until a context migrates, its routes keep the old pattern. Both clients coexist in a role app during migration.
- Once every context has migrated, a CI check will require every route contract to have a caller in some role client
  or a place on an allow-list, and `createEventOpsClient` is deleted.

## Rejected alternatives

- **OpenAPI or Kubb generation:** adds a generator and a build step, and the repository rules exclude code generation.
  Shared objects give the same single definition with plain imports.
- **Keeping the hand-written client and adding response schemas to it:** fixes responses but leaves every path written
  twice.
- **One big client with role checks at runtime:** the guest portal would still compile calls to PMCM routes.

## Verification

```bash
npm --workspace @prism/types run build
npm --workspace @prism/types run typecheck
npm --workspace @prism/api-client run typecheck && npm --workspace @prism/api-client run test
npm --workspace apps/api run typecheck
cd apps/api && npx vitest run src/kernel/shared/route-endpoint.test.ts src/modules/commercial/api/billing
```

`route-endpoint.test.ts` and `route-client.test.ts` hold `@ts-expect-error` guards: a handler returning the wrong
shape, a role calling a route it is not given, and a call missing a path parameter must each fail to compile.
