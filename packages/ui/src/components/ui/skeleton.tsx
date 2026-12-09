import { cn } from "../../utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("prism-skeleton rounded-md", className)} {...props} />;
}

export { Skeleton };
