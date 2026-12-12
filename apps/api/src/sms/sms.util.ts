export type SmsConfig = {
  apiUrl: string;
  apiKey: string;
  senderId: string;
  templateId: string; // DLT template id (required by Indian operators)
  countryPrefix: string; // e.g. "91", leave empty to send the 10-digit number
  billTemplate: string;
};

export const DEFAULT_BILL_TEMPLATE = 'Dear {name}, your mess bill for {month}/{year} is Rs {amount}. Pay by {due} to avoid late fine. - {mess}';

/** Fills {placeholders}. Unknown placeholders become empty. DLT-approved text must match your registered template exactly. */
export function renderTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => (key in vars ? String(vars[key]) : ''));
}

export function formatDueDate(date: Date | null): string {
  if (!date) return '15th';
  return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Builds the HTTP request for the SMS provider.
 * NOTE: the parameter names below are a common GET-style layout. Match them to the CheapSMS API
 * documentation (this is the only place that needs to change).
 */
export function buildSmsRequest(cfg: SmsConfig, phone: string, message: string): { url: string } {
  const params = new URLSearchParams({ apikey: cfg.apiKey, number: cfg.countryPrefix + phone, message });
  if (cfg.senderId) params.set('sender', cfg.senderId);
  if (cfg.templateId) params.set('template_id', cfg.templateId);
  return { url: cfg.apiUrl + (cfg.apiUrl.includes('?') ? '&' : '?') + params.toString() };
}
