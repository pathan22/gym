import type { ComponentType } from "react";
import type { PlatformHealthStatus } from "../../services/gymService";

export type SuperAdminSection =
  | "overview"
  | "analytics"
  | "gyms"
  | "multi_gym"
  | "approvals"
  | "owners"
  | "plans"
  | "subscriptions"
  | "renewals"
  | "coupons"
  | "payments"
  | "revenue"
  | "expenses"
  | "pnl"
  | "qr_settings"
  | "support"
  | "broadcasts"
  | "staff"
  | "audit"
  | "security_health"
  | "settings"
  | "setup_guide";

export interface SuperAdminNavItem {
  id: SuperAdminSection;
  label: string;
  shortDesc: string;
  icon: ComponentType<{ className?: string }>;
  badge?: number;
}

export interface SuperAdminNavGroup {
  group: string;
  items: SuperAdminNavItem[];
}

export interface SuperAdminRuntimeHealth {
  apiOk: boolean;
  aiConfigured: boolean;
  firestoreOk: boolean;
  checkedAt: string;
  details: PlatformHealthStatus | null;
}

export function toTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === "string") {
    const ms = Date.parse(raw);
    return Number.isNaN(ms) ? 0 : ms;
  }
  const ts = raw as { toMillis?: () => number; seconds?: number; _seconds?: number };
  if (typeof ts.toMillis === "function") return ts.toMillis();
  const sec = ts.seconds ?? ts._seconds;
  return typeof sec === "number" ? sec * 1000 : 0;
}

export function formatReadableDate(raw: unknown): string {
  const ms = toTimestampMs(raw);
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
