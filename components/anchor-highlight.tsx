"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Marks the element the URL hash points at, for a moment after arriving.
 *
 * CSS `:target` cannot do this here: the router navigates with the History
 * API, and browsers only update `:target` on a real navigation.
 */
export function AnchorHighlight() {
  const pathname = usePathname();

  useEffect(() => {
    let id = window.location.hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // Not valid percent-encoding: no element has such an id anyway.
    }
    const element = id ? document.getElementById(id) : null;
    if (!element?.classList.contains("anchor-target")) return;
    element.setAttribute("data-arrived", "");
    const timer = window.setTimeout(() => element.removeAttribute("data-arrived"), 2000);
    return () => {
      window.clearTimeout(timer);
      element.removeAttribute("data-arrived");
    };
  }, [pathname]);

  return null;
}
