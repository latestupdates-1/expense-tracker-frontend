/**
 * Sidebar preference store.
 *
 * The authoritative visual state lives in `document.documentElement.dataset.sidebar`
 * ("collapsed" | "expanded"). A tiny inline script in the root layout sets that
 * attribute before first paint (reading localStorage and, when nothing is
 * saved, defaulting tablet to collapsed), and CSS derives the sidebar width and
 * content offset from it. React subscribes to the same attribute through
 * `useSyncExternalStore`, so hydration always matches the served HTML and the
 * sidebar never flashes the wrong state.
 */

export const SIDEBAR_STORAGE_KEY = "myfinance:sidebar-collapsed";

const SIDEBAR_CHANGE_EVENT = "myfinance:sidebar-change";

/** Persists the preference; storage failures are non-fatal. */
function writeSidebarPreference(collapsed: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  } catch {
    // Ignore: the preference just won't survive a reload.
  }
}

/** Client snapshot: true when the root element marks the sidebar collapsed. */
export function getSidebarCollapsedSnapshot(): boolean {
  return document.documentElement.dataset.sidebar === "collapsed";
}

/** Server snapshot: desktop default is expanded. */
export function getSidebarServerSnapshot(): boolean {
  return false;
}

export function subscribeSidebar(onChange: () => void): () => void {
  window.addEventListener(SIDEBAR_CHANGE_EVENT, onChange);
  return () => window.removeEventListener(SIDEBAR_CHANGE_EVENT, onChange);
}

/** Applies the collapsed state to the root attribute, persists it and notifies React. */
export function setSidebarCollapsed(collapsed: boolean): void {
  const root = document.documentElement;
  root.dataset.sidebar = collapsed ? "collapsed" : "expanded";
  writeSidebarPreference(collapsed);
  window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
}

export function toggleSidebar(): void {
  setSidebarCollapsed(!getSidebarCollapsedSnapshot());
}

/**
 * Inline pre-paint script (injected by the root layout). Runs before the app
 * paints so geometry is correct from the first frame:
 *   - saved preference wins when present;
 *   - otherwise tablet (768–1023px) starts collapsed and desktop expanded.
 * It also marks the sidebar "pending" so its inner content stays hidden until
 * React has hydrated with the matching state.
 */
export const SIDEBAR_INIT_SCRIPT = `(function(){var c=false;try{c=window.matchMedia("(min-width: 768px) and (max-width: 1023px)").matches}catch(e){}try{var s=localStorage.getItem("${SIDEBAR_STORAGE_KEY}");if(s==="true")c=true;else if(s==="false")c=false}catch(e){}var r=document.documentElement;r.dataset.sidebar=c?"collapsed":"expanded";r.dataset.sidebarPending="true";})();`;
