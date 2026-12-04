import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { findBoundaryViolations } from "./check-prism-boundaries.mjs";

describe("findBoundaryViolations", () => {
  const removedSourceRoot = "apps/api/libs/modules/event-ops/src";

  it("allows role apps to import shared packages", () => {
    const violations = findBoundaryViolations({
      "apps/client/src/app/page.tsx": 'import { Button } from "@prism/ui";',
      "apps/event/src/app/page.tsx": 'import type { PrismEvent } from "@prism/types";',
      "packages/api-client/src/index.ts": 'import type { PrismClientWorkspace } from "@prism/types";',
    });

    assert.deepEqual(violations, []);
  });


  it("sends new overlays through @prism/ui/overlay instead of the raw dialog and sheet primitives", () => {
    const violations = findBoundaryViolations({
      "apps/client/src/features/billing/views/new-dialog.tsx": 'import { Dialog } from "@prism/ui/components/dialog";',
      "packages/ui/src/new-panel.tsx": 'import { Sheet } from "./components/ui/sheet";',
      "apps/event/src/features/finance/views/ok.tsx": 'import { FormDialog } from "@prism/ui/overlay";',
      "packages/ui/src/overlay/form-dialog.tsx": 'import { Dialog } from "../components/ui/dialog";',
      "packages/ui/src/shell/phone-bar.tsx": 'import { Sheet } from "../components/ui/sheet";',
    });

    assert.deepEqual(violations.map((violation) => violation.split(":")[0]), [
      "apps/client/src/features/billing/views/new-dialog.tsx",
      "packages/ui/src/new-panel.tsx",
    ]);
  });

  it("allows the shared floorplan canvas to import only neutral shared packages", () => {
    assert.deepEqual(findBoundaryViolations({
      "packages/floorplan-canvas/src/index.ts": 'import type { CreatePrismInquiryInput } from "@prism/types";',
      "packages/floorplan-canvas/src/Canvas.tsx": 'import { useState } from "react";',
    }), []);

    for (const imported of [
      "@/lib/prism-api",
      "apps/client/src/lib/prism-api",
      "@prism/api-client",
      "@prism/event",
      "@prism/ui",
    ]) {
      assert.deepEqual(findBoundaryViolations({
        "packages/floorplan-canvas/src/Canvas.tsx": `import { value } from "${imported}";`,
      }), [
        "packages/floorplan-canvas/src/Canvas.tsx: shared floorplan canvas must not import apps, portals, UI or API clients",
      ]);
    }
  });
  it("keeps the floorplan scene package free of UI, HTTP and app code", () => {
    assert.deepEqual(findBoundaryViolations({
      "packages/floorplan-scene/src/index.ts": 'import type { FloorplanSceneDocument } from "@prism/types";',
      "packages/floorplan-scene/src/plan-scene.ts": 'import { WallNode } from "@pascal-app/core";',
    }), []);

    for (const imported of ["react", "react-dom", "@pascal-app/editor", "@pascal-app/viewer", "@prism/api-client", "@prism/ui", "@prism/floorplan-canvas", "@/lib/prism-api", "apps/event/src/app/page"]) {
      assert.deepEqual(findBoundaryViolations({
        "packages/floorplan-scene/src/validate-scene.ts": `import { value } from "${imported}";`,
      }), [
        "packages/floorplan-scene/src/validate-scene.ts: floorplan scene logic must stay free of UI, HTTP and app code",
      ]);
    }
  });

  it("keeps PMCM-only event features out of the coordinator portal", () => {
    const allowed = findBoundaryViolations(Object.fromEntries([
      ["apps/event/src/features/coordinators/desk/views/coordinator-view.tsx", 'import { EventMessagesWorkspace } from "@/features/event-dashboard/messages/views/event-messages-workspace";\nimport { LiveOpsRunSheet } from "@/features/live-ops/schedule";'],
      ["apps/event/src/app/(coordinator)/layout.tsx", 'import { EventPortalQueryProvider } from "@/features/event-dashboard/shell/views/event-portal-query-provider";'],
      ["apps/event/src/features/coordinators/portal/views/coordinator-portal-view.tsx", 'import type { PrismEvent } from "@prism/types";\nimport type { RouteState } from "@/features/event-dashboard/shell";'],
    ]));
    assert.deepEqual(allowed, []);
    const blocked = findBoundaryViolations(Object.fromEntries([
      ["apps/event/src/features/coordinators/desk/views/coordinator-view.tsx", 'import { FinanceDeskView } from "@/features/finance/desk/views/finance-desk-view";'],
      ["apps/event/src/app/(coordinator)/coordinator/page.tsx", 'const Shell = dynamic(() => import("@/features/event-dashboard/shell/views/event-dashboard-shell-view"));'],
    ]));
    assert.equal(blocked.length, 2);
    assert.match(blocked[0], /the coordinator portal must not import PMCM-only event features/);
  });

  it("keeps portal and shared ui text on the type scale", () => {
    const violations = findBoundaryViolations({
      "apps/event/src/features/finance/desk/views/finance-charts.tsx": '<text className="fill-muted-foreground text-[11px]">x</text>',
      "packages/ui/src/landing/landing-sections.tsx": '<h2 className="text-[2.1rem] sm:text-[34px]">Plan</h2>',
      "apps/guest/src/features/pass/views/pass.tsx": '<p className="text-2xs sm:text-sm">Gate</p>',
      "apps/event/src/features/finance/desk/views/finance-charts.test.tsx": 'expect(label.className).toContain("text-[11px]");',
      "apps/client/src/features/brief/views/brief.tsx": '<div className="w-[11px] text-muted-foreground">',
    });

    assert.deepEqual(violations, [
      "apps/event/src/features/finance/desk/views/finance-charts.tsx: portal and shared ui text must use the type scale (text-3xs to text-9xl), not a hand-typed font size",
      "packages/ui/src/landing/landing-sections.tsx: portal and shared ui text must use the type scale (text-3xs to text-9xl), not a hand-typed font size",
    ]);
  });

  it("blocks role app imports across app boundaries", () => {
    const violations = findBoundaryViolations({
      "apps/client/src/app/page.tsx": 'import { EventShell } from "@prism/event";',
      "apps/event/src/app/page.tsx": 'import { ClientShell } from "apps/client/src/app/page";',
    });

    assert.deepEqual(violations, [
      "apps/client/src/app/page.tsx: client app must not import event app internals",
      "apps/event/src/app/page.tsx: event app must not import client app internals",
    ]);
  });

  it("keeps shared packages free of app-local imports", () => {
    const violations = findBoundaryViolations({
      "packages/ui/src/card.tsx": 'import { cn } from "@/lib/utils";',
      "packages/types/src/event-ops.ts": 'import type { ReactNode } from "react";',
      "packages/api-client/src/event-ops-client.ts": 'import { prismApi } from "apps/client/src/lib/prism-api";',
    });

    assert.deepEqual(violations, [
      "packages/ui/src/card.tsx: shared ui must not import app-local modules",
      "packages/types/src/event-ops.ts: shared types must not import React or app modules",
      "packages/api-client/src/event-ops-client.ts: api client must not import role app modules",
    ]);
  });

  it("blocks browser-local fixture fallbacks, whole-system state, and app-local session keys", () => {
    const violations = findBoundaryViolations({
      "apps/client/src/app/page.tsx": 'import { createInitialPrismSampleState } from "@/mock/prism-sample-state";',
      "apps/client/src/features/client-dashboard/data/local-fixture-fallback.ts": 'import { createInitialPrismSampleState } from "@/mock/prism-sample-state";',
      "apps/guest/src/app/dashboard/page.tsx": 'const key = "prism:guest-session";',
      "apps/event/src/app/dashboard/page.tsx": "eventOpsClient.sample.state();",
    });

    assert.deepEqual(violations, [
      "apps/client/src/app/page.tsx: role apps must not retain browser-local fixture fallbacks",
      "apps/client/src/features/client-dashboard/data/local-fixture-fallback.ts: role apps must not retain browser-local fixture fallbacks",
      "apps/guest/src/app/dashboard/page.tsx: role apps must use shared Prism session keys",
      "apps/event/src/app/dashboard/page.tsx: role apps must not read a whole-system state aggregate",
    ]);
  });

  it("blocks backend modular-monolith boundary violations", () => {
    const violations = findBoundaryViolations({
      "apps/api/src/modules/commercial/application/suppliers/supplier.service.ts":
        'import { AuditService } from "@prism/contexts/platform-ops/application/trust/audit.service";',
      "apps/api/src/modules/event-lifecycle/application/archive.service.ts":
        'import { BillingOperationsService } from "apps/api/src/modules/commercial/application/billing/billing-operations.service";',
      "apps/api/src/modules/read-models/application/services/pmcm-read-model.service.ts":
        "await this.prisma.opsEvent.update({ where: { id }, data: input });",
      "apps/api/src/modules/read-models/application/queries/raw-dashboard.service.ts":
        "await this.prisma.$queryRaw('select * from ops_event');",
      "apps/api/src/modules/commercial/application/suppliers/fixture-import.service.ts":
        'import { LocalFixtureSeeder } from "../../../../fixtures/local-fixture-seeder";',
      "apps/api/src/kernel/access-control/fixture-import.ts":
        'import { LocalFixtureSeeder } from "../../fixtures/local-fixture-seeder";',
      [removedSourceRoot + "/services/new-risk-workflow.service.ts"]: "export class NewRiskWorkflowService {}",
      [removedSourceRoot + "/controllers/new-risk.controller.ts"]: "export class NewRiskController {}",
      "packages/ui/src/backend-button.tsx": 'import { RemovedService } from "@prism/kernel/event-core";',
    });

    assert.deepEqual(violations, [
      "apps/api/src/modules/commercial/application/suppliers/supplier.service.ts: backend code must use public context and kernel entrypoints",
      "apps/api/src/modules/event-lifecycle/application/archive.service.ts: backend contexts must not import another context's private implementation",
      "apps/api/src/modules/read-models/application/services/pmcm-read-model.service.ts: read models must not mutate Prisma state",
      "apps/api/src/modules/read-models/application/queries/raw-dashboard.service.ts: read models raw queries require an approved query builder with a query budget",
      "apps/api/src/modules/commercial/application/suppliers/fixture-import.service.ts: backend contexts must not import local fixture seed code",
      "apps/api/src/kernel/access-control/fixture-import.ts: kernel must not import local fixture seed code",
      removedSourceRoot + "/services/new-risk-workflow.service.ts: legacy backend source roots must remain empty after DDD consolidation",
      removedSourceRoot + "/controllers/new-risk.controller.ts: legacy backend source roots must remain empty after DDD consolidation",
      "packages/ui/src/backend-button.tsx: shared ui must not import backend modules",
    ]);
  });

  it("allows approved backend modular-monolith patterns", () => {
    const violations = findBoundaryViolations({
      "apps/api/src/modules/commercial/application/suppliers/supplier.service.ts":
        'import { PLATFORM_AUDIT } from "@prism/contexts/platform-ops";',
      "apps/api/src/modules/read-models/application/queries/pmcm-event-dashboard.query.ts":
        "// Query budget: one event summary query plus one scoped relation query.\nawait this.prisma.$queryRaw('select id from ops_event');",
      "apps/api/src/modules/read-models/application/services/pmcm-read-model.service.ts":
        "await this.prisma.opsEvent.findMany({ where: { id } });",
      "apps/api/src/fixtures/local-fixture-seeder.ts":
        'import { EventCoreModule } from "@prism/kernel/event-core";',
    });

    assert.deepEqual(violations, []);
  });

  it("allows only the focused read entrypoints, not their private implementations", () => {
    const path = 'apps/api/src/modules/event-lifecycle/application/files/matrix.service.ts';
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { readUnresolvedCloseoutIssues } from "@prism/contexts/read-models/closeout";',
    }), []);
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { readEventAccessScope } from "@prism/contexts/read-models/event-scope";',
    }), []);
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { readStoredConformeEvidence } from "@prism/contexts/read-models/file-evidence";',
    }), []);
    for (const imported of ['@prism/contexts/read-models/application/queries/closeout-issue-reader', '@prism/contexts/read-models/closeout/private', '@prism/contexts/read-models/event-scope/private', '@prism/contexts/read-models/file-evidence/private']) {
      assert.deepEqual(findBoundaryViolations({ [path]: `import { reader } from "${imported}";` }), [
        `${path}: backend code must use public context and kernel entrypoints`,
      ]);
    }
  });

  it("allows the focused conforme reminder claim seam only", () => {
    const path = "apps/api/src/modules/platform-ops/application/ai-governance/conforme-comms-draft.service.ts";
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { CONFORME_REMINDER_WINDOW_CLAIMER } from "@prism/contexts/event-lifecycle/conforme-reminder-window";',
    }), []);
    for (const imported of ["@prism/contexts/event-lifecycle/application/onboarding/inquiries.service", "@prism/contexts/event-lifecycle/conforme-reminder-window/private"]) {
      assert.deepEqual(findBoundaryViolations({ [path]: `import { InquiryService } from "${imported}";` }), [
        `${path}: backend code must use public context and kernel entrypoints`,
      ]);
    }
  });

  it("allows focused owner reference capability seams only", () => {
    const path = "apps/api/src/modules/commercial/application/billing/billing-adjustment.service.ts";
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { POST_EVENT_LIFECYCLE_STATE_READER } from "@prism/contexts/event-lifecycle/post-event-reference"; import { URGENT_ISSUE_REFERENCE_READER } from "@prism/contexts/live-ops/urgent-issue-reference";',
    }), []);
    for (const imported of [
      "@prism/contexts/event-lifecycle/application/onboarding/post-event-lifecycle-state-reader.service",
      "@prism/contexts/event-lifecycle/post-event-reference/private",
      "@prism/contexts/live-ops/application/urgent-issue-reference-reader.service",
      "@prism/contexts/live-ops/urgent-issue-reference/private",
    ]) {
      assert.deepEqual(findBoundaryViolations({ [path]: 'import { reader } from "' + imported + '";' }), [
        path + ": backend code must use public context and kernel entrypoints",
      ]);
    }
  });

  it("allows Operations read projections only through the public guest event reader", () => {
    const path = "apps/api/src/modules/operations/application/guest/guest-workflow.service.ts";
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { GUEST_EVENT_PROJECTION_READER } from "@prism/contexts/read-models/guest-events";',
    }), []);
    for (const imported of [
      "@prism/contexts/read-models/application/services/guest-event-projection.service",
      "@prism/contexts/read-models/guest-events/private",
    ]) {
      assert.deepEqual(findBoundaryViolations({ [path]: 'import { reader } from "' + imported + '";' }), [
        path + ": backend code must use public context and kernel entrypoints",
      ]);
    }
  });

  it("allows focused account, commercial, and lifecycle read-model entrypoints only", () => {
    const path = "apps/api/src/modules/event-lifecycle/application/compliance/compliance-workflow.service.ts";
    for (const imported of [
      "@prism/contexts/read-models/account-contacts",
      "@prism/contexts/read-models/commercial-facts-reader",
      "@prism/contexts/read-models/lifecycle-facts",
    ]) {
      assert.deepEqual(findBoundaryViolations({ [path]: `import { reader } from \"${imported}\";` }), []);
      assert.deepEqual(findBoundaryViolations({ [path]: `import { reader } from \"${imported}/private\";` }), [
        `${path}: backend code must use public context and kernel entrypoints`,
      ]);
    }
  });

  it("allows Operations to check linked coordinator identity through the public Identity seam", () => {
    const path = "apps/api/src/modules/operations/application/staffing/coordinator-assignment-command.service.ts";
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { COORDINATOR_ACCOUNT_ELIGIBILITY_READER } from "@prism/contexts/identity-access/coordinator-reference";',
    }), []);
    for (const imported of [
      "@prism/contexts/identity-access/application/coordinator-account-reference.service",
      "@prism/contexts/identity-access/coordinator-reference/private",
    ]) {
      assert.deepEqual(findBoundaryViolations({ [path]: 'import { reader } from "' + imported + '";' }), [
        path + ": backend code must use public context and kernel entrypoints",
      ]);
    }
  });

  it("allows the Operations owner reference capabilities only through their public seams", () => {
    const path = "apps/api/src/modules/operations/application/guest/registration-platform.service.ts";
    assert.deepEqual(findBoundaryViolations({ [path]:
      'import { OPERATIONS_EVENT_REFERENCE_READER } from "@prism/contexts/event-lifecycle/operations-reference"; import { REGISTRATION_SUPPLIER_REFERENCE_READER } from "@prism/contexts/commercial/registration-supplier-reference";',
    }), []);
    for (const imported of [
      "@prism/contexts/event-lifecycle/application/onboarding/operations-event-reference.service",
      "@prism/contexts/event-lifecycle/operations-reference/private",
      "@prism/contexts/commercial/application/suppliers/registration-supplier-reference.service",
      "@prism/contexts/commercial/registration-supplier-reference/private",
    ]) {
      assert.deepEqual(findBoundaryViolations({ [path]: 'import { reader } from "' + imported + '";' }), [
        path + ": backend code must use public context and kernel entrypoints",
      ]);
    }
  });

  it("confines provider SDK imports to gateway infrastructure after the PARE migration", () => {
    const allowedAdapter = "apps/api/src/modules/platform-ops/infrastructure/ai-governance/anthropic.adapter.ts";
    const migratedAgent = "apps/api/src/modules/platform-ops/application/ai-governance/pare/agents/budget.agent.ts";
    const blockedPortal = "apps/event/src/features/pare/data/provider.ts";
    const blockedBackend = "apps/api/src/modules/commercial/application/provider.ts";
    const blockedSharedTypes = "packages/types/src/provider.ts";
    const mockOnlyTest = "apps/api/src/modules/platform-ops/application/ai-governance/pare/pare-safety.test.ts";

    assert.deepEqual(
      findBoundaryViolations({
        [allowedAdapter]: 'import Anthropic from "@anthropic-ai/sdk";',
        [migratedAgent]: 'const sdk = await import("@anthropic-ai/sdk");',
        [mockOnlyTest]: 'vi.mock("@anthropic-ai/sdk");',
        [blockedPortal]: 'const sdk = await import("openai");',
        [blockedBackend]: 'const sdk = require("@openrouter/sdk");',
        [blockedSharedTypes]: 'import type { Anthropic } from "@anthropic-ai/sdk";',
      }),
      [
        `${migratedAgent}: provider SDK imports must stay in AI gateway infrastructure`,
        `${blockedPortal}: provider SDK imports must stay in AI gateway infrastructure`,
        `${blockedBackend}: provider SDK imports must stay in AI gateway infrastructure`,
        `${blockedSharedTypes}: provider SDK imports must stay in AI gateway infrastructure`,
      ],
    );
  });

  it("keeps the event portal on the shared API client, with only its documented exceptions", () => {
    const pathRule = "event app must call the API through @prism/api-client, not hand-written /api/ paths";
    const helperRule = "event app must not use the hand-built eventApiRequest helper outside logout and the floorplan template store";
    const handBuilt = "apps/event/src/features/finance/data/billing-repository.ts";

    assert.deepEqual(
      findBoundaryViolations({
        [handBuilt]: 'import { eventApiRequest } from "@/lib/prism-api";\nexport const list = () => eventApiRequest(`/api/events/${id}/billing`);',
        "apps/event/src/features/closure/data/other.ts": 'const url = "/api/events/x";',
      }),
      [
        `${handBuilt}: ${pathRule}`,
        `${handBuilt}: ${helperRule}`,
        `apps/event/src/features/closure/data/other.ts: ${pathRule}`,
      ],
    );

    assert.deepEqual(findBoundaryViolations({
      "apps/event/src/features/finance/data/billing-repository.ts": 'import { eventApi } from "@/lib/prism-api";\nexport const list = () => eventApi.billing.list();',
      "apps/event/src/features/finance/data/billing-repository.test.ts": 'expect(url).toBe("http://localhost:4000/api/billing"); const x = "/api/billing";',
    }), []);

    assert.deepEqual(findBoundaryViolations({
      "apps/event/src/features/conforme/signing/data/pmcm-conforme-repository.ts": 'const url = apiUrl(`/api/inquiries/${id}/conforme-executions/latest/pdf`);',
      "apps/event/src/features/event-dashboard/shell/data/session-commands.ts": 'import { eventApiRequest } from "@/lib/prism-api";',
      "apps/event/src/features/floorplan/editor/data/templates-repository.ts": 'import { eventApiRequest } from "@/lib/prism-api";',
      "apps/event/src/lib/prism-api.ts": "export function eventApiRequest() {}",
    }), []);
  });

  it("keeps the client app on the shared API client, with only its documented exceptions", () => {
    const pathRule = "client app must call the API through @prism/api-client, not hand-written /api/ paths";
    const helperRule = "client app must not use the hand-built clientApiRequest helper outside logout and the floorplan template store";
    const handBuilt = "apps/client/src/features/client-dashboard/billing/data/dispute-repository.ts";

    assert.deepEqual(
      findBoundaryViolations({
        [handBuilt]: 'import { clientApiRequest } from "@/lib/prism-api";\nexport const create = () => clientApiRequest(`/api/events/${id}/billing-disputes`);',
      }),
      [`${handBuilt}: ${pathRule}`, `${handBuilt}: ${helperRule}`],
    );

    assert.deepEqual(findBoundaryViolations({
      "apps/client/src/features/client-dashboard/billing/data/dispute-repository.ts": 'import { clientApi } from "@/lib/prism-api";\nexport const create = () => clientApi.commercial.createClientBillingDispute(id, input);',
      "apps/client/src/features/client-dashboard/billing/data/dispute-repository.test.ts": 'expect(url).toBe("http://localhost:4000/api/events/e1/billing-disputes");',
      "apps/client/src/features/client-dashboard/workspace/data/client-dashboard-repository.ts": 'import { clientApiRequest } from "@/lib/prism-api";',
      "apps/client/src/features/floorplan/editor/data/templates-repository.ts": 'import { clientApiRequest } from "@/lib/prism-api";',
      "apps/client/src/lib/prism-api.ts": "export function clientApiRequest() {}",
    }), []);
  });

  it("keeps the supplier and guest apps on the shared API client", () => {
    const rule = "supplier and guest apps must call the API through @prism/api-client, with no hand-written /api/ paths or direct fetch";
    const pathFile = "apps/guest/src/features/guest-access/data/repo.ts";
    const fetchFile = "apps/supplier/src/lib/prism-api.ts";

    assert.deepEqual(
      findBoundaryViolations({
        [pathFile]: 'const path = `/api/guest/events/${code}`;',
        [fetchFile]: 'const response = await fetch(url);',
      }),
      [`${pathFile}: ${rule}`, `${fetchFile}: ${rule}`],
    );

    assert.deepEqual(findBoundaryViolations({
      "apps/guest/src/features/guest-access/data/repo.ts": 'import { guestApi } from "@/lib/prism-api";' + String.fromCharCode(10) + 'export const open = (code) => guestApi.guest.eventPass(code);',
      "apps/supplier/src/features/supplier-dashboard/data/workflow.ts": 'export const repo = { fetch(session) { return load(session); } };',
      "apps/guest/src/lib/prism-api.test.ts": 'vi.stubGlobal("fetch", vi.fn()); const url = "/api/guest/events/x";',
    }), []);
  });
});
