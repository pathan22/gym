// Input sanitization and validation aligned strictly with firebase-blueprint.json

export function sanitizeId(input: string): string {
  const cleaned = input.trim().replace(/[^a-zA-Z0-9_-]/g, "-");
  return cleaned.slice(0, 128) || `id-${Date.now()}`;
}

export function sanitizeSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.slice(0, 80) || `gym-${Date.now()}`;
}

export function sanitizeCouponCode(input: string): string {
  return input
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 40);
}

export function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

export function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function isValidSafeUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith("/") || url.startsWith("data:image/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function formatCurrency(amount: number, currency = "INR"): string {
  if (currency === "INR") {
    return `₹${amount.toLocaleString("en-IN")}`;
  }
  return `${currency} ${amount.toLocaleString()}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateISO(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

export function addDaysFromDateISO(baseIso: string | undefined, days: number): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const parsed = parseDateISO(baseIso);
  const anchor = parsed && parsed.getTime() > today.getTime() ? new Date(parsed) : today;
  anchor.setDate(anchor.getDate() + days);
  return formatDateISO(anchor);
}

export function daysBetween(fromDate: Date, toDate: Date): number {
  const a = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate()).getTime();
  const b = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate()).getTime();
  return Math.round((b - a) / 86400000);
}

export function daysUntilISO(expiryIso?: string): number | null {
  const parsed = parseDateISO(expiryIso);
  if (!parsed) return null;
  return daysBetween(new Date(), parsed);
}

export function isExpiredISO(expiryIso?: string): boolean {
  const diff = daysUntilISO(expiryIso);
  return diff !== null && diff < 0;
}

export function generateShortCode(prefix = "TITAN", len = 5): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "GYM";
  return `${cleanPrefix}-${out}`;
}
