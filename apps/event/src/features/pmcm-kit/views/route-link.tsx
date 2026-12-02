import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { portalHref } from "@prism/ui/portal-path";

export function RouteLink({ href, onNavigate, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; onNavigate: () => void }) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate();
  }
  return <a href={portalHref(href)} onClick={handleClick} {...props} />;
}
