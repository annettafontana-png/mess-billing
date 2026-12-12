'use client';
import { Notice } from './ui';
import { money } from '@/lib/auth';

const dateText = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** Itemised bill: every line, the late fine (if any) and what the student has to pay. */
export function BillLedger({ bill }: { bill: any }) {
  const fine = bill.fine;
  const total = fine ? fine.amountDue : Number(bill.totalAmount);
  return (
    <div className="ledger">
      {bill.lines.map((l: any) => (
        <div className="ledger-line" key={l.id}><span>{l.description}</span><span className="dots" /><span className="num">{money(l.amount)}</span></div>
      ))}
      {fine && fine.fine > 0 && (
        <div className="ledger-line">
          <span>Late fine{fine.daysLate ? ` (${days(fine.daysLate)} late)` : ''}</span><span className="dots" /><span className="num">{money(fine.fine)}</span>
        </div>
      )}
      <div className="ledger-line ledger-total"><span>{bill.status === 'PAID' ? 'Total paid' : 'Total payable'}</span><span className="dots" /><span className="num">{money(total)}</span></div>
    </div>
  );
}

/** Due date and late-fine message for an unpaid bill. */
export function DueNotice({ bill }: { bill: any }) {
  const open = bill.status === 'ISSUED' || bill.status === 'PARTIALLY_PAID';
  if (!open || !bill.dueAt) return null;
  const fine = bill.fine;
  if (fine?.daysLate > 0) {
    return (
      <Notice tone="warn">
        This bill was due on {dateText(bill.dueAt)} and is {days(fine.daysLate)} late, so a late fine of {money(fine.fine)} is included. The fine grows the longer the bill stays unpaid.
        {fine.adjustment ? ` Your warden has adjusted the fine by ${fine.adjustment > 0 ? '+' : '−'}${money(Math.abs(fine.adjustment))}.` : ''}
      </Notice>
    );
  }
  return <Notice tone="info">Pay by {dateText(bill.dueAt)} to avoid a late fine.</Notice>;
}
