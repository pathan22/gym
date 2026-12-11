import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Keyboard,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { AttendanceSettings, GymMember } from "../types/saas";
import { SafeImage } from "./SafeImage";
import { GYM_ASSETS } from "../lib/assets";
import { isValidSafeUrl } from "../lib/validation";

export interface QrVerificationDisplay {
  status: "idle" | "verifying" | "success" | "rejected";
  memberName?: string;
  memberPhotoUrl?: string;
  planName?: string;
  membershipStatus?: string;
  branchName?: string;
  timestampISO?: string;
  message: string;
}

interface QrCameraScannerProps {
  onScanToken: (rawToken: string) => Promise<void> | void;
  onCheckInMember?: (member: GymMember) => Promise<void> | void;
  members?: GymMember[];
  verification: QrVerificationDisplay;
  settings?: AttendanceSettings;
}

export const QrCameraScanner: React.FC<QrCameraScannerProps> = ({
  onScanToken,
  onCheckInMember,
  members = [],
  verification,
  settings,
}) => {
  const [memberQuery, setMemberQuery] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const matchingMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    const list = q
      ? members.filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.phone || "").toLowerCase().includes(q) ||
            (m.email || "").toLowerCase().includes(q) ||
            m.id.toLowerCase().includes(q) ||
            (m.qrToken || "").toLowerCase().includes(q)
        )
      : members.filter((m) => m.status === "active" || m.status === "pending");
    return list.slice(0, 8);
  }, [members, memberQuery]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = manualToken.trim();
    if (!val) return;
    await onScanToken(val);
    setManualToken("");
  };

  const handleMemberSelectCheckIn = async (member: GymMember) => {
    setBusyId(member.id);
    try {
      if (onCheckInMember) {
        await onCheckInMember(member);
      } else if (member.qrToken) {
        await onScanToken(member.qrToken);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>Authorized Member Check-In Desk</span>
          </div>
          <h3 className="font-display text-lg font-bold text-white mt-0.5">
            {settings?.branchName || "Main Branch"} — Staff Attendance Verification
          </h3>
          <p className="text-xs text-zinc-400">
            Search member by name, phone, email, or pass ID, or paste/enter a rotating pass token. Zero camera permissions required.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-300">
          {settings?.requireActiveMembership !== false ? "Active Plan Enforced" : "Open Check-In"}
        </span>
      </div>

      {/* Member Lookup & Instant One-Tap Staff Verification */}
      {members.length > 0 && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Search member by name, phone, email, member ID, or pass code..."
              className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 pl-10 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
            {matchingMembers.length === 0 ? (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-4 text-xs text-zinc-500 text-center">
                No matching members found at this branch.
              </div>
            ) : (
              matchingMembers.map((m) => {
                const isProcessing = busyId === m.id && verification.status === "verifying";
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <SafeImage
                        src={m.photoUrl && isValidSafeUrl(m.photoUrl) ? m.photoUrl : GYM_ASSETS.trainerMale}
                        alt={m.name}
                        className="w-10 h-10 rounded-lg object-cover border border-zinc-800 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white truncate">{m.name}</span>
                          <span
                            className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                              m.status === "active"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : m.status === "pending"
                                  ? "bg-amber-500/15 text-amber-300"
                                  : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 truncate">
                          {m.planName || "No plan"} · {m.phone || m.email || m.qrToken}
                          {m.expiryDate ? ` · Exp ${m.expiryDate}` : ""}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isProcessing || verification.status === "verifying"}
                      onClick={() => void handleMemberSelectCheckIn(m)}
                      className="min-h-[42px] w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" />
                      {isProcessing ? "Verifying..." : "Verify & Check In"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Pass Code / Token Entry (Keyboard or Handheld USB Scanner) */}
      <form onSubmit={handleManualSubmit} className="space-y-2 pt-2 border-t border-zinc-800/80">
        <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
          <Keyboard className="w-3.5 h-3.5 text-emerald-400" />
          Member Pass Code / USB Scanner Input
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="Paste rotating QR token or enter Pass ID (e.g. GYM-1024)"
            className="flex-1 min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!manualToken.trim() || verification.status === "verifying"}
            className="min-h-[44px] px-5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            Verify Pass
          </button>
        </div>
      </form>

      {/* Verification Status Result Card */}
      {verification.status !== "idle" && (
        <div
          className={`rounded-2xl border p-4 flex items-center gap-4 ${
            verification.status === "verifying"
              ? "border-zinc-700 bg-zinc-950 text-zinc-300"
              : verification.status === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
                : "border-rose-500/40 bg-rose-500/10 text-rose-100"
          }`}
        >
          {verification.memberPhotoUrl && isValidSafeUrl(verification.memberPhotoUrl) ? (
            <SafeImage
              src={verification.memberPhotoUrl}
              alt={verification.memberName || "Member"}
              className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
            />
          ) : verification.status === "verifying" ? (
            <RefreshCw className="w-8 h-8 animate-spin text-zinc-400 shrink-0" />
          ) : verification.status === "success" ? (
            <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
          ) : (
            <XCircle className="w-8 h-8 text-rose-400 shrink-0" />
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-sm">
                {verification.memberName ||
                  (verification.status === "verifying" ? "Validating..." : "Verification Result")}
              </span>
              {verification.planName && (
                <span className="text-[11px] font-mono opacity-80">· {verification.planName}</span>
              )}
              {verification.membershipStatus && (
                <span className="text-[11px] uppercase font-semibold opacity-90">
                  ({verification.membershipStatus})
                </span>
              )}
            </div>
            <p className="text-xs opacity-90">{verification.message}</p>
            {(verification.branchName || verification.timestampISO) && (
              <p className="text-[11px] opacity-75 font-mono">
                {verification.branchName ? `${verification.branchName} · ` : ""}
                {verification.timestampISO
                  ? new Date(verification.timestampISO).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : ""}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
