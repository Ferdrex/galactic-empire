import { useSyncExternalStore } from "react";
import { useGame } from "@/game/store";

const MOBILE_QUERY = "(max-width: 639px)";

function subscribe(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function getViewportIsMobile() {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

/**
 * Mirrors Tailwind's `sm:` breakpoint (640px) by default ("auto"), but lets the
 * player's "Interfaz" setting force mobile or desktop layout regardless of the
 * real viewport — for the few structural (not just spacing) layout branches.
 */
export function useIsMobileLayout(): boolean {
  const displayMode = useGame((s) => s.settings.displayMode);
  const viewportIsMobile = useSyncExternalStore(subscribe, getViewportIsMobile, () => false);
  if (displayMode === "mobile") return true;
  if (displayMode === "desktop") return false;
  return viewportIsMobile;
}
