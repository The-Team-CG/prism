export type FinishMode = "dye" | "stain";

export type Finish = {
  library: string;
  mode: FinishMode;
  color: string;
  roughness?: number;
  metalness?: number;
  repeat?: number;
  relief?: number;
  opacity?: number;
  glow?: { color: string; intensity: number };
};

const PREFIX = "prism-finish:";

export function finish(spec: Finish): string {
  return `${PREFIX}${JSON.stringify(spec)}`;
}

export const dyed = (library: string, color: string, extras: Omit<Finish, "library" | "mode" | "color"> = {}) => finish({ library, mode: "dye", color, ...extras });
export const stained = (library: string, color: string, extras: Omit<Finish, "library" | "mode" | "color"> = {}) => finish({ library, mode: "stain", color, ...extras });

export function parseFinish(ref: string): Finish | null {
  if (!ref.startsWith(PREFIX)) return null;
  return JSON.parse(ref.slice(PREFIX.length)) as Finish;
}
