// Pure fine logic (no database). All dates are treated in India Standard Time (IST, UTC+5:30).
export type FinePolicyInput = {
  graceDay: number; // bill must be paid up to the end of this day of the month
  initialAmount: number; // fine from the first late day
  escalationAfterDays: number; // every this many late days the fine increases
  escalationAmount: number; // by this amount
  maxAmount: number | null; // optional cap on the automatic fine
};

export type FineBreakdown = {
  daysLate: number;
  automaticFine: number;
  adjustment: number;
  fine: number; // automaticFine + adjustment, never below 0
  frozen: boolean; // true once the bill is paid
};

export const DEFAULT_POLICY: FinePolicyInput = { graceDay: 15, initialAmount: 100, escalationAfterDays: 10, escalationAmount: 100, maxAmount: null };

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Due date = end of graceDay (IST) of the month the bill was issued; if issued after that day, of the next month. */
export function computeDueAt(issuedAt: Date, graceDay: number): Date {
  const day = Math.min(28, Math.max(1, Math.floor(graceDay)));
  const ist = new Date(issuedAt.getTime() + IST_OFFSET_MS);
  let year = ist.getUTCFullYear();
  let month = ist.getUTCMonth();
  if (ist.getUTCDate() > day) month += 1;
  return new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);
}

/** Whole late days: 0 on or before the due date, 1 for the whole first late day, 2 for the next, ... */
export function daysLate(dueAt: Date, now: Date): number {
  const diff = now.getTime() - dueAt.getTime();
  return diff > 0 ? Math.ceil(diff / DAY_MS) : 0;
}

/** Example (100 / 10 days / +100): days 1-10 late = 100, days 11-20 = 200, days 21-30 = 300 ... */
export function computeFine(policy: FinePolicyInput, dueAt: Date, now: Date, adjustment = 0): FineBreakdown {
  const late = daysLate(dueAt, now);
  let automatic = 0;
  if (late > 0) {
    const every = Math.max(1, policy.escalationAfterDays);
    automatic = policy.initialAmount + Math.floor((late - 1) / every) * policy.escalationAmount;
    if (policy.maxAmount !== null && automatic > policy.maxAmount) automatic = policy.maxAmount;
  }
  automatic = round2(automatic);
  const adj = round2(adjustment);
  return { daysLate: late, automaticFine: automatic, adjustment: adj, fine: Math.max(0, round2(automatic + adj)), frozen: false };
}
