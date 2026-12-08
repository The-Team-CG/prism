import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ESLint } from "eslint";
import { resolve } from "node:path";

const eslint = new ESLint({
  overrideConfigFile: resolve(process.cwd(), "eslint.config.mjs"),
});

async function messages(filePath, source) {
  const [result] = await eslint.lintText(source, { filePath: resolve(process.cwd(), filePath) });
  return result.messages.map(({ ruleId, message }) => ({ ruleId, message }));
}

describe("editor-time architecture lint", () => {
  it("asks portal views for a skeleton instead of 'Loading…' text", async () => {
    assert.deepEqual(
      await messages(
        "apps/event/src/features/example/views/example.tsx",
        'export const A = () => <p>Loading receipts…</p>;\nexport const B = () => <span>Loading bay</span>;\nexport const C = () => <button>{busy ? "Loading…" : "Load more"}</button>;\nexport const D = () => <span className="sr-only">Loading receipts…</span>;',
      ),
      [
        {
          ruleId: "prism/no-text-loading-placeholder",
          message: "Show a skeleton while data loads: use <LoadingState shape=…> from @prism/ui/components/loading-state instead of 'Loading…' text.",
        },
      ],
    );
  });

  it("asks portal code for errorText instead of a raw error message", async () => {
    const report = {
      ruleId: "prism/no-raw-error-message",
      message: "Show errors with errorText(error, fallback) from @prism/ui/error-text so raw technical messages never reach people.",
    };
    const source = [
      'export const a = (caught: unknown) => caught instanceof Error ? caught.message : "Failed";',
      "export const b = (list: { error: Error }) => list.error.message;",
      "export const c = (toast: { message: string }) => toast.message;",
    ].join("\n");
    assert.deepEqual(await messages("apps/client/src/features/example/view-models/example.ts", source), [report, report]);
    assert.deepEqual(await messages("apps/client/src/features/example/data/example.ts", source), []);
    assert.deepEqual(await messages("apps/client/src/features/example/view-models/example.test.ts", source), []);
  });

  it("asks every form field label to say whether the field is required, without '(optional)' text", async () => {
    const unmarked = {
      ruleId: "prism/field-requirement",
      message: "Show whether this field is required: give its label requirement=\"required\" or \"optional\" (or add <RequirementMark>) from @prism/ui/components/field.",
    };
    const text = {
      ruleId: "prism/field-requirement",
      message: "Mark a field with requirement=\"required\" or \"optional\" on its label (or <RequirementMark>) from @prism/ui/components/field, not \"(optional)\", \"(required)\" or \" *\" text.",
    };
    const source = [
      'export const Unmarked = () => <><FieldLabel htmlFor="title">Title</FieldLabel><Input id="title" /></>;',
      'export const Marked = () => <><FieldLabel htmlFor="note" requirement="optional">Note</FieldLabel><Input id="note" /></>;',
      'export const Wrapped = () => <label><span>Venue<RequirementMark requirement="required" /></span><input required /></label>;',
      'export const Spelled = () => <label>Phone (optional)<RequirementMark requirement="optional" /><input /></label>;',
      'export const Choice = () => <label><Checkbox />Send me updates</label>;',
      'export const Filter = () => <div role="search"><label>Venue<input /></label></div>;',
      'export const Find = () => <label><Input type="search" aria-label="Search files" /></label>;',
      'export const Shown = () => <label>Reference<input readOnly value="R-1" /></label>;',
    ].join("\n");
    assert.deepEqual(await messages("apps/event/src/features/example/views/example.tsx", source), [unmarked, text]);
    assert.deepEqual(await messages("packages/ui/src/example.tsx", source), [unmarked, text]);
    assert.deepEqual(await messages("apps/event/src/features/example/views/example.test.tsx", source), []);
  });

  it("asks portals for the shared pickers instead of the browser's native date, time, color, choice and dropdown controls", async () => {
    const source = [
      'export const Due = () => <input type="date" />;',
      'export const Start = () => <Input type="datetime-local" />;',
      'export const Agree = () => <input type="checkbox" />;',
      'export const Platform = () => <select><option>Zoom</option></select>;',
      'export const Hint = () => <datalist id="hints" />;',
      'export const Brand = () => <input type="color" />;',
      'export const Picked = () => <><DatePicker value="" onValueChange={() => {}} /><Checkbox /><Input type="text" /></>;',
      'export const Hidden = () => <input type="checkbox" className="peer sr-only" />;',
    ].join("\n");
    const reported = (await messages("apps/event/src/features/example/views/example.tsx", source))
      .filter(({ ruleId }) => ruleId === "prism/no-native-control")
      .map(({ message }) => message.match(/^Use (<\w+>)/)[1]);
    assert.deepEqual(reported, ["<DatePicker>", "<DateTimePicker>", "<Checkbox>", "<Select>", "<Autocomplete>", "<ColorPicker>"]);
    assert.deepEqual(await messages("apps/event/src/features/example/views/example.test.tsx", source), []);
  });

  it("reports cross-portal imports while allowing shared packages", async () => {
    assert.deepEqual(
      await messages(
        "apps/client/src/features/example.ts",
        'import { EventShell } from "@prism/event";\nimport type { PrismEvent } from "@prism/types";',
      ),
      [
        {
          ruleId: "prism/no-cross-portal-imports",
          message: "Role app 'client' must use package contracts, not another portal's internals.",
        },
      ],
    );
  });

  it("reports private bounded-context aliases but keeps public entrypoints valid", async () => {
    assert.deepEqual(
      await messages(
        "apps/api/src/modules/commercial/application/example.service.ts",
        'import { PublicPort } from "@prism/contexts/platform-ops";\nimport { ClaimPort } from "@prism/contexts/event-lifecycle/conforme-reminder-window";\nimport { ParticipantFacts } from "@prism/contexts/read-models/participant-facts";\nimport { AccountContacts } from "@prism/contexts/read-models/account-contacts";\nimport { References } from "@prism/contexts/operations/live-ops-reference";\nimport { AuditService } from "@prism/contexts/platform-ops/application/trust/audit.service";',
      ),
      [
        {
          ruleId: "prism/no-private-context-imports",
          message: "Import bounded-context capabilities through its public entrypoint, not a private implementation.",
        },
      ],
    );
  });

  it("reports local canonical input definitions and direct Zod imports", async () => {
    assert.deepEqual(
      await messages(
        "apps/client/src/lib/contracts.ts",
        'import { z } from "zod";\nexport type LoginInput = { email: string };\nexport const localSchema = z.object({ email: z.string() });',
      ),
      [
        {
          ruleId: "prism/no-inline-zod",
          message: "Zod schemas belong in packages/types/src/schemas; consume the shared contract instead of defining one here.",
        },
        {
          ruleId: "prism/no-local-contract-definitions",
          message: "Shared contract 'LoginInput' belongs in @prism/types; import the canonical type instead of redefining it locally.",
        },
      ],
    );
  });

  it("allows canonical schemas, route contracts, the API Zod validation adapter, and the API runtime env schema", async () => {
    assert.deepEqual(
      await messages(
        "packages/types/src/schemas/example.ts",
        'import { z } from "zod";\nexport const exampleSchema = z.object({ email: z.string() });',
      ),
      [],
    );
    assert.deepEqual(
      await messages(
        "packages/types/src/routes/example.ts",
        'import { z } from "zod";\nexport const listRoute = { response: z.array(z.string()) };',
      ),
      [],
    );
    assert.deepEqual(
      await messages(
        "apps/api/src/kernel/shared/zod-validation.pipe.ts",
        'import type { ZodTypeAny } from "zod";',
      ),
      [],
    );
    assert.deepEqual(
      await messages(
        "apps/api/src/kernel/shared/runtime-env.ts",
        'import { z } from "zod";\nconst runtimeEnvSchema = z.looseObject({ NODE_ENV: z.string().optional() });',
      ),
      [],
    );
  });

  it("blocks explicit any types and assertions in production API code but allows tests", async () => {
    assert.deepEqual(
      await messages(
        "apps/api/src/modules/floorplan/example.service.ts",
        "const value = input as any;",
      ),
      [
        {
          ruleId: "prism/no-production-any",
          message: "Avoid explicit 'any' in production API code; use a selected payload or explicit contract mapping.",
        },
      ],
    );
    assert.deepEqual(
      await messages(
        "apps/api/src/modules/floorplan/example.service.ts",
        "function passThrough(value: any): { result: any } { return value as { result: any }; }",
      ),
      ["value: any", "result: any", "result: any"].map(() => ({
        ruleId: "prism/no-production-any",
        message: "Avoid explicit 'any' in production API code; use a selected payload or explicit contract mapping.",
      })),
    );
    assert.deepEqual(
      await messages(
        "apps/api/src/modules/floorplan/example.service.test.ts",
        "function passThrough(value: any): { result: any } { return value as { result: any }; }",
      ),
      [],
    );
  });
});
