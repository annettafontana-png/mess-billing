/**
 * Panjab University hostel & mess hierarchy.
 * 8 boys hostels (BH-1..BH-8) + 10 girls hostels (GH-1..GH-10), each with Mess A and Mess B = 36 messes.
 *
 * Each (hostel, mess) pair maps to one backend workspace slug, e.g. "BH-1" + "Mess A" -> "bh-1-mess-a",
 * so the existing API (which identifies a mess by slug) needs no changes.
 */
export const BOYS_HOSTELS = Array.from({ length: 8 }, (_, i) => `BH-${i + 1}`);
export const GIRLS_HOSTELS = Array.from({ length: 10 }, (_, i) => `GH-${i + 1}`);
export const HOSTELS = [...BOYS_HOSTELS, ...GIRLS_HOSTELS];
export const MESSES = ['Mess A', 'Mess B'] as const;
export type MessName = (typeof MESSES)[number];

/** "BH-1" + "Mess A" -> "BH-1-Mess-A" (key used in MESS_PAYMENT_LINKS). */
export const messKey = (hostel: string, mess: string) => `${hostel}-${mess.replace(/\s+/g, '-')}`;
/** "BH-1" + "Mess A" -> "bh-1-mess-a" (backend workspace slug). */
export const messSlug = (hostel: string, mess: string) => messKey(hostel, mess).toLowerCase();
export const messLabel = (hostel: string, mess: string) => `${hostel} · ${mess}`;

export const ALL_MESS_KEYS = HOSTELS.flatMap(h => MESSES.map(m => messKey(h, m)));

const SLUG_RE = /^(bh|gh)-(\d{1,2})-mess-([ab])$/;

/** Reverse of messSlug. Returns null for workspaces outside the 36-mess scheme (e.g. "pu-hostel-mess"). */
export function parseSlug(slug: string | null | undefined): { hostel: string; mess: MessName } | null {
  const m = SLUG_RE.exec((slug ?? '').trim().toLowerCase());
  if (!m) return null;
  const hostel = `${m[1].toUpperCase()}-${Number(m[2])}`;
  if (!HOSTELS.includes(hostel)) return null;
  return { hostel, mess: m[3] === 'a' ? 'Mess A' : 'Mess B' };
}

/** Public landing page of SBI Collect. Replace per mess below (or through NEXT_PUBLIC_MESS_PAYMENT_LINKS). */
export const DEFAULT_SBI_COLLECT_URL = 'https://www.onlinesbi.sbi/sbicollect/icollecthome.htm';

/**
 * One SBI Collect / payment portal URL per hostel + mess.
 *
 * Edit the entries here for mess-specific collection pages, or provide a JSON object at build time:
 *   NEXT_PUBLIC_MESS_PAYMENT_LINKS='{"BH-1-Mess-A":"https://...","GH-3-Mess-B":"https://..."}'
 * Only https:// URLs for known keys are accepted from the environment.
 */
export const MESS_PAYMENT_LINKS: Record<string, string> = (() => {
  const links: Record<string, string> = {};
  for (const key of ALL_MESS_KEYS) links[key] = DEFAULT_SBI_COLLECT_URL;
  // --- mess-specific overrides go here, e.g.:
  // links['BH-1-Mess-A'] = 'https://www.onlinesbi.sbi/sbicollect/...';
  try {
    const raw = process.env.NEXT_PUBLIC_MESS_PAYMENT_LINKS;
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const [key, value] of Object.entries(parsed)) {
        if (key in links && typeof value === 'string' && /^https:\/\//i.test(value)) links[key] = value;
      }
    }
  } catch {
    /* ignore malformed env value and keep defaults */
  }
  return links;
})();

export function paymentLinkFor(hostel: string, mess: string): string | null {
  return MESS_PAYMENT_LINKS[messKey(hostel, mess)] ?? null;
}

const SELECTION_KEY = 'pu_hostel_mess';
export type Selection = { hostel: string; mess: MessName };

export function readSelection(): Selection | null {
  if (typeof window === 'undefined') return null;
  try {
    const v = JSON.parse(window.localStorage.getItem(SELECTION_KEY) || 'null');
    if (v && HOSTELS.includes(v.hostel) && (MESSES as readonly string[]).includes(v.mess)) return v as Selection;
  } catch {
    /* fall through */
  }
  return null;
}

export function writeSelection(s: Selection) {
  window.localStorage.setItem(SELECTION_KEY, JSON.stringify(s));
  window.dispatchEvent(new Event('pu:selection'));
}
