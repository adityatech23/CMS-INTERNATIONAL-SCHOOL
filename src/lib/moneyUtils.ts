// Decimal-safe monetary arithmetic utilities storing amounts strictly in integer paise (1 INR = 100 paise)

export function parseRupeesToPaise(input: string | number): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return 0;
    return Math.round(input * 100);
  }
  const cleaned = String(input || '').replace(/[^0-9.]/g, '').trim();
  if (!cleaned) return 0;
  const parts = cleaned.split('.');
  const whole = parseInt(parts[0] || '0', 10) || 0;
  const fracRaw = (parts[1] || '').padEnd(2, '0').slice(0, 2);
  const frac = parseInt(fracRaw, 10) || 0;
  return whole * 100 + frac;
}

export function paiseToRupeesString(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  return `${sign}${whole}.${String(cents).padStart(2, '0')}`;
}

export function formatPaise(paise: number, currencySymbol = '₹'): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const formattedWhole = whole.toLocaleString('en-IN');
  if (cents === 0) {
    return `${sign}${currencySymbol}${formattedWhole}`;
  }
  return `${sign}${currencySymbol}${formattedWhole}.${String(cents).padStart(2, '0')}`;
}

export function calculatePercentPaise(basePaise: number, percentage: number): number {
  if (!Number.isFinite(basePaise) || !Number.isFinite(percentage) || basePaise <= 0 || percentage <= 0) {
    return 0;
  }
  const cappedPct = Math.min(100, Math.max(0, percentage));
  return Math.round((Math.round(basePaise) * cappedPct) / 100);
}

export function sumPaise(values: number[]): number {
  return values.reduce((acc, v) => acc + (Number.isFinite(v) ? Math.round(v) : 0), 0);
}

export function addPaise(a: number, b: number): number {
  return Math.round(a || 0) + Math.round(b || 0);
}

export function subPaise(a: number, b: number): number {
  return Math.round(a || 0) - Math.round(b || 0);
}
