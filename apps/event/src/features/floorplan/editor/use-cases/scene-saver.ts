import type { FloorplanSceneDocument, SceneSaveState } from "@prism/types";
import { errorText } from "@prism/ui/error-text";

export type SavePlanScene = (planId: string, scene: FloorplanSceneDocument, expectedUpdatedAt: string) => Promise<{ updatedAt: string }>;

export type SceneSaver = {
  save(scene: FloorplanSceneDocument): Promise<void>;
  retry(): Promise<void>;
  state(): SceneSaveState;
  error(): string | null;
  subscribe(listener: () => void): () => void;
  updatedAt(): string;
};

const isConflict = (error: unknown) => typeof error === "object" && error !== null && (error as { status?: unknown }).status === 409;

export function createSceneSaver({ planId, updatedAt, save }: { planId: string; updatedAt: string; save: SavePlanScene }): SceneSaver {
  let version = updatedAt;
  let previous: Promise<unknown> = Promise.resolve();
  let state: SceneSaveState = "saved";
  let message: string | null = null;
  let unsaved: FloorplanSceneDocument | null = null;
  let inFlight = 0;
  const listeners = new Set<() => void>();
  const setState = (next: SceneSaveState, nextMessage: string | null = null) => {
    if (state === next && message === nextMessage) return;
    state = next;
    message = nextMessage;
    for (const listener of [...listeners]) listener();
  };

  async function sendInTurn(scene: FloorplanSceneDocument) {
    await previous.catch(() => undefined);
    if (state === "conflict") return;
    version = (await save(planId, scene, version)).updatedAt;
    if (unsaved === scene) unsaved = null;
  }

  function send(scene: FloorplanSceneDocument): Promise<void> {
    inFlight += 1;
    setState("saving");
    const sent = sendInTurn(scene);
    previous = sent;
    return sent.then(
      () => {
        inFlight -= 1;
        if (state !== "conflict") setState(inFlight === 0 ? "saved" : "saving");
      },
      (error: unknown) => {
        inFlight -= 1;
        if (state !== "conflict") setState(isConflict(error) ? "conflict" : "failed", errorText(error, "The plan could not be saved."));
        throw error;
      },
    );
  }

  return {
    save(scene) {
      unsaved = scene;
      return state === "conflict" ? Promise.resolve() : send(scene);
    },
    retry() {
      if (state !== "failed" || !unsaved) return Promise.resolve();
      return send(unsaved).catch(() => undefined);
    },
    state: () => state,
    error: () => message,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    updatedAt: () => version,
  };
}
