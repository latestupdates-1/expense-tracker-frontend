/**
 * Current year for the landing page footer. Cached so the static page can read
 * the clock under Cache Components without opting into request-time rendering.
 */
export async function getCurrentYear(): Promise<number> {
  "use cache";
  return new Date().getFullYear();
}
