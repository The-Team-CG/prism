"use client";

import { useRef, useState, type PointerEvent } from "react";
import { SIGNATURE_PAD_ASPECT, type PrismSignatureMark } from "@prism/types";
import { cn } from "./utils";

const WIDTH = 300;
const HEIGHT = WIDTH / SIGNATURE_PAD_ASPECT;
/** Points closer than this (0–1 of the pad) add nothing to a stroke. */
const MIN_STEP = 0.004;
const MAX_POINTS = 600;
const MAX_STROKES = 80;

type Point = [number, number];

function strokePath(stroke: readonly (readonly [number, number])[]) {
  return stroke.map(([x, y], index) => `${index ? "L" : "M"}${(x * WIDTH).toFixed(1)} ${(y * HEIGHT).toFixed(1)}`).join(" ");
}

/** A signature as it was made: the drawn strokes, or the typed name in a handwriting face. */
export function SignatureMark({ mark, className }: { mark: PrismSignatureMark; className?: string }) {
  if (mark.kind === "typed") {
    return <p className={cn("font-[cursive] text-3xl italic leading-none text-[#182054]", className)}>{mark.name}</p>;
  }
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className={cn("h-16 w-48 text-[#182054]", className)} role="img" aria-label="Signature">
      {mark.strokes.map((stroke, index) => (
        <path key={index} d={strokePath(stroke)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/**
 * Sign by drawing with a finger, pen or mouse, or by typing a name. `onChange` gets the mark, or null while it is empty.
 */
export function SignaturePad({ value, onChange, label = "Signature", className }: {
  value: PrismSignatureMark | null;
  onChange: (mark: PrismSignatureMark | null) => void;
  label?: string;
  className?: string;
}) {
  const [mode, setMode] = useState<"drawn" | "typed">(value?.kind ?? "drawn");
  const [strokes, setStrokeState] = useState<Point[][]>(value?.kind === "drawn" ? value.strokes : []);
  // The strokes as drawn so far; pointer handlers read and extend it between renders.
  const current = useRef(strokes);
  const drawing = useRef(false);

  function setStrokes(next: Point[][]) {
    current.current = next;
    setStrokeState(next);
  }
  const surface = useRef<SVGSVGElement>(null);

  function point(event: PointerEvent<SVGSVGElement>): Point {
    const box = surface.current!.getBoundingClientRect();
    const clamp = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10_000) / 10_000;
    return [clamp((event.clientX - box.left) / box.width), clamp((event.clientY - box.top) / box.height)];
  }

  function publish(next: Point[][]) {
    setStrokes(next);
    const usable = next.filter((stroke) => stroke.length >= 2);
    onChange(usable.length ? { kind: "drawn", strokes: usable } : null);
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (strokes.length >= MAX_STROKES) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const first = point(event);
    setStrokes([...current.current, [first, first]]);
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    if (!drawing.current) return;
    const next = point(event);
    const all = current.current;
    const stroke = all[all.length - 1] ?? [];
    const last = stroke[stroke.length - 1];
    if (stroke.length >= MAX_POINTS || (last && Math.hypot(next[0] - last[0], next[1] - last[1]) < MIN_STEP)) return;
    setStrokes([...all.slice(0, -1), [...stroke, next]]);
  }

  function end() {
    if (!drawing.current) return;
    drawing.current = false;
    publish(current.current);
  }

  function switchTo(next: "drawn" | "typed") {
    // Choosing the mode already shown keeps the mark: clearing it would leave a typed name that no longer counts.
    if (next === mode) return;
    setMode(next);
    setStrokes([]);
    onChange(null);
  }

  return (
    <div className={cn("grid gap-2", className)}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-foreground">{label}</span>
        <span className="flex gap-3 text-xs font-semibold">
          <button type="button" aria-pressed={mode === "drawn"} onClick={() => switchTo("drawn")} className={mode === "drawn" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}>Draw</button>
          <button type="button" aria-pressed={mode === "typed"} onClick={() => switchTo("typed")} className={mode === "typed" ? "text-foreground" : "text-muted-foreground hover:text-foreground"}>Type</button>
        </span>
      </div>
      {mode === "drawn" ? (
        <div className="grid gap-1">
          <svg
            ref={surface}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            aria-label={`${label}: draw here`}
            role="img"
            className="aspect-[3/1] w-full touch-none rounded-md border border-dashed border-border bg-white text-[#182054]"
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onPointerLeave={end}
          >
            <line x1={16} x2={WIDTH - 16} y1={HEIGHT * 0.78} y2={HEIGHT * 0.78} stroke="#d8d2d8" strokeWidth={1} />
            {strokes.map((stroke, index) => (
              <path key={index} d={strokePath(stroke)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
            ))}
          </svg>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Sign above the line.</span>
            <button type="button" disabled={!strokes.length} onClick={() => publish([])} className="font-semibold text-foreground disabled:text-muted-foreground">Clear</button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2">
          <input
            aria-label={`${label}: type your name`}
            defaultValue={value?.kind === "typed" ? value.name : ""}
            maxLength={80}
            onChange={(event) => {
              const name = event.target.value.trim();
              onChange(name.length >= 2 ? { kind: "typed", name } : null);
            }}
            className="h-10 w-full rounded-md border border-border bg-white px-3 text-sm"
            placeholder="Your full name"
          />
          {value?.kind === "typed" ? <SignatureMark mark={value} /> : null}
        </div>
      )}
    </div>
  );
}
