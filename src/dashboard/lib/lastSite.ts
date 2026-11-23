/**
 * The site the person opened last, kept for the tab (sessionStorage). Pages that are not under a site, such as
 * Notifications, start their site pickers on it, so "New rule" begins on the site they came from.
 */
const KEY = 'rt_last_site';

export function rememberSite(id: string): void {
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    // Storage can be blocked; the picker then starts on the first site.
  }
}

export function lastSite(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The site a picker starts on: the last one opened if it is in `sites` and `fits`, else the first that fits, else the first. */
export function startSite<T extends { id: string }>(sites: T[], fits: (s: T) => boolean = () => true): string {
  const last = lastSite();
  const viewed = sites.find((s) => s.id === last);
  if (viewed && fits(viewed)) return viewed.id;
  return (sites.find(fits) ?? sites[0])?.id ?? '';
}
