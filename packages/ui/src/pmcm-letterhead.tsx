import { cn } from "./utils";

export const PMCM_LOGO_SRC = new URL("../assets/images/pmcm-logo.png", import.meta.url).toString();
export const PMCM_LOGO_ALT = "PMCM Events Management";
export const PMCM_BRAND_GRADIENT = "linear-gradient(90deg, #f09024, #ee4438, #e91e78, #965ca8, #3ea0d6)";
export const PMCM_TABLE_HEAD_CLASS = "rounded-md bg-[#d2deee] px-3 py-2 text-xs font-semibold text-[#171216]";

export function PmcmLetterhead({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-4", className)}>
      <div aria-hidden="true" className="h-1 rounded-full" style={{ backgroundImage: PMCM_BRAND_GRADIENT }} />
      <div className="flex justify-end">
        <img src={PMCM_LOGO_SRC} alt={PMCM_LOGO_ALT} width={480} height={152} className="h-10 w-auto" />
      </div>
    </div>
  );
}
