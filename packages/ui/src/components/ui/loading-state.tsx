import { cn } from "../../utils";
import { Skeleton } from "./skeleton";

export type LoadingShape = "lines" | "list" | "table" | "cards" | "detail" | "form" | "block";

interface LoadingStateProps {
  label: string;
  shape?: LoadingShape;
  rows?: number;
  columns?: number;
  className?: string;
}

const DEFAULT_ROWS: Record<LoadingShape, number> = { lines: 3, list: 4, table: 5, cards: 3, detail: 4, form: 3, block: 1 };

function range(count: number) {
  return Array.from({ length: count }, (_, index) => index);
}

function LinesShape({ rows }: { rows: number }) {
  return range(rows).map((index) => <Skeleton key={index} className={cn("h-4", index === rows - 1 ? "w-2/3" : "w-full")} />);
}

function ListShape({ rows }: { rows: number }) {
  return (
    <div className="divide-y divide-border">
      {range(rows).map((index) => (
        <div key={index} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <Skeleton className={cn("h-4", index % 2 ? "w-2/5" : "w-3/5")} />
            <Skeleton className="mt-2 h-3 w-4/5" />
          </div>
          <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function TableShape({ rows, columns }: { rows: number; columns: number }) {
  const template = { gridTemplateColumns: `minmax(0,2fr) repeat(${Math.max(columns - 1, 0)}, minmax(0,1fr))` };
  return (
    <div className="overflow-hidden">
      <div className="grid gap-4 border-b border-border pb-2.5 max-sm:hidden" style={template}>
        {range(columns).map((column) => <Skeleton key={column} className="h-3 w-16" />)}
      </div>
      {range(rows).map((row) => (
        <div key={row} className="grid items-center gap-4 border-b border-border py-3 last:border-b-0 max-sm:grid-cols-1! max-sm:gap-2" style={template}>
          {range(columns).map((column) => (
            <Skeleton key={column} className={cn("h-4", column === 0 ? "w-4/5" : "w-3/5", column > 1 && "max-sm:hidden")} />
          ))}
        </div>
      ))}
    </div>
  );
}

function CardsShape({ rows }: { rows: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {range(rows).map((index) => (
        <div key={index} className="grid gap-3 rounded-lg border border-border bg-card p-4">
          <Skeleton className="h-28 w-full rounded-md" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function DetailShape({ rows }: { rows: number }) {
  return (
    <div className="divide-y divide-border">
      {range(rows).map((index) => (
        <div key={index} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-2 max-sm:grid-cols-1 max-sm:gap-1">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className={cn("h-3.5", index % 2 ? "w-1/2" : "w-3/4")} />
        </div>
      ))}
    </div>
  );
}

function FormShape({ rows }: { rows: number }) {
  return (
    <div className="grid gap-4">
      {range(rows).map((index) => (
        <div key={index} className="grid gap-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      ))}
      <Skeleton className="h-10 w-32 rounded-lg" />
    </div>
  );
}

function Shape({ shape, rows, columns }: { shape: LoadingShape; rows: number; columns: number }) {
  if (shape === "list") return <ListShape rows={rows} />;
  if (shape === "table") return <TableShape rows={rows} columns={columns} />;
  if (shape === "cards") return <CardsShape rows={rows} />;
  if (shape === "detail") return <DetailShape rows={rows} />;
  if (shape === "form") return <FormShape rows={rows} />;
  if (shape === "block") return <Skeleton className="size-full min-h-32 rounded-lg" />;
  return <LinesShape rows={rows} />;
}

export function LoadingState({ label, shape = "lines", rows, columns = 4, className }: LoadingStateProps) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn("grid gap-2", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="contents">
        <Shape shape={shape} rows={rows ?? DEFAULT_ROWS[shape]} columns={columns} />
      </div>
    </div>
  );
}
