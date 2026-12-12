'use client';
import { ReactNode, useEffect, useRef } from 'react';

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral';

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = {
  CONFIRMED: 'ok', PAID: 'ok', APPROVED: 'ok', ACCEPTED: 'ok', RESOLVED: 'ok', ISSUED: 'info', DRAFT: 'neutral',
  PARTIALLY_PAID: 'warn', PENDING: 'warn', OPEN: 'warn', DISPUTED: 'warn', REJECTED: 'bad', VOIDED: 'bad', VOID: 'bad',
};
const STATUS_LABEL: Record<string, string> = {
  CONFIRMED: 'Confirmed', PAID: 'Paid', APPROVED: 'Approved', ACCEPTED: 'Accepted', RESOLVED: 'Resolved', ISSUED: 'Issued',
  DRAFT: 'Draft', PARTIALLY_PAID: 'Part paid', PENDING: 'Pending', OPEN: 'Pending', DISPUTED: 'Disputed', REJECTED: 'Rejected',
  VOIDED: 'Cancelled', VOID: 'Void',
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{STATUS_LABEL[status] ?? status}</Badge>;
}

export function Notice({ tone = 'info', children }: { tone?: 'ok' | 'bad' | 'info' | 'warn'; children: ReactNode }) {
  return (
    <p className={`notice notice-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

export function PageHead({ eyebrow, title, lede, action }: { eyebrow?: string; title: string; lede?: ReactNode; action?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {lede && <p className="lede">{lede}</p>}
      </div>
      {action && <div className="page-head-action">{action}</div>}
    </div>
  );
}

/** Accessible modal: Esc closes, focus moves into the dialog and returns to the trigger on close. */
export function Modal({ open, title, onClose, children, footer, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; previous?.focus(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={wide ? 'modal modal-wide' : 'modal'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <h2 className="modal-title">{title}</h2>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

const MANAGER_LINKS: [string, string][] = [
  ['/attendance', 'Attendance'], ['/students', 'Students'], ['/pricing', 'Pricing'], ['/billing', 'Billing'],
  ['/payments', 'Payments'], ['/inventory', 'Inventory'], ['/disputes', 'Disputes'],
];

/** Sub-navigation shared by every contractor page. */
export function ManagerNav({ active }: { active: string }) {
  return (
    <nav className="subnav" aria-label="Contractor sections">
      {MANAGER_LINKS.map(([href, label]) => (
        <a key={href} href={href} aria-current={active === href ? 'page' : undefined}>{label}</a>
      ))}
    </nav>
  );
}
