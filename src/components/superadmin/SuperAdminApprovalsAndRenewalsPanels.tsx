import React, { useMemo } from "react";
import { AlertCircle, Building2, CheckCircle2, Clock, CreditCard, Eye } from "lucide-react";
import { Gym, GymApprovalStatus, SaasPaymentRecord, SaasPlan, SaasSubscription } from "../../types/saas";
import { addDaysFromDateISO, daysUntilISO, formatCurrency, formatDateISO } from "../../lib/validation";

interface PendingApprovalsPanelProps {
  pendingGyms: Gym[];
  pendingPayments: SaasPaymentRecord[];
  saasPlans: SaasPlan[];
  busy: boolean;
  onApproveGym: (gym: Gym, status: GymApprovalStatus) => Promise<void>;
  onInspectGym: (gym: Gym) => void;
  onApprovePayment: (pay: SaasPaymentRecord, plan: SaasPlan | undefined) => Promise<void>;
  onRejectPayment: (pay: SaasPaymentRecord) => void;
  onViewProof: (pay: SaasPaymentRecord) => void;
}

export const PendingApprovalsPanel: React.FC<PendingApprovalsPanelProps> = ({
  pendingGyms,
  pendingPayments,
  saasPlans,
  busy,
  onApproveGym,
  onInspectGym,
  onApprovePayment,
  onRejectPayment,
  onViewProof,
}) => {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">Pending Approvals Queue</h2>
        <p className="text-xs sm:text-sm text-zinc-300 mt-0.5">
          Fast action queue for new gyms awaiting review and SaaS subscription payment proofs waiting for verification.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-300" />
              Gyms Awaiting Review ({pendingGyms.length})
            </h3>
          </div>

          {pendingGyms.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-400">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto mb-2" />
              All registered gyms have been reviewed.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingGyms.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-white text-sm truncate">{g.name}</p>
                      <p className="font-mono text-[11px] text-emerald-400 truncate">/gym/{g.slug}</p>
                      <p className="text-zinc-400 mt-0.5 truncate">
                        Owner: {g.ownerName || "Owner"} ({g.ownerEmail || g.ownerUid})
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 font-semibold capitalize shrink-0">
                      {g.subscriptionTier}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onApproveGym(g, "approved")}
                      className="min-h-[40px] flex-1 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                    >
                      Approve Gym
                    </button>
                    <button
                      type="button"
                      onClick={() => onApproveGym(g, "rejected")}
                      className="min-h-[40px] px-3 rounded-xl border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectGym(g)}
                      className="min-h-[40px] inline-flex items-center gap-1 px-3 rounded-xl border border-zinc-700 text-zinc-200 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-amber-300" />
              Pending SaaS Payments ({pendingPayments.length})
            </h3>
          </div>

          {pendingPayments.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-400">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto mb-2" />
              No pending SaaS subscription proofs to verify.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingPayments.map((pay) => (
                <div
                  key={pay.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-white text-sm truncate">{pay.gymName}</p>
                      <p className="text-zinc-400 truncate">{pay.ownerEmail || pay.ownerUid}</p>
                      <p className="text-zinc-300 mt-1">
                        {pay.planName} ({pay.billingCycle}) ·{" "}
                        <span className="font-mono text-emerald-400 font-bold">
                          {formatCurrency(pay.finalAmount, pay.currency)}
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400 mt-0.5">
                        UTR / Ref: {pay.referenceCode || "Not entered"}
                      </p>
                    </div>
                    {pay.proofImageDataUrl && (
                      <button
                        type="button"
                        onClick={() => onViewProof(pay)}
                        className="min-h-[38px] px-3 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-300 font-semibold cursor-pointer shrink-0"
                      >
                        View Proof
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onApprovePayment(
                          pay,
                          saasPlans.find((pl) => pl.id === pay.planId)
                        )
                      }
                      className="min-h-[40px] flex-1 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Approve &amp; Activate
                    </button>
                    <button
                      type="button"
                      onClick={() => onRejectPayment(pay)}
                      className="min-h-[40px] px-3 rounded-xl border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface RenewalsExpirationsPanelProps {
  subscriptions: SaasSubscription[];
  onUpdateSubscription: (gymId: string, updates: Partial<SaasSubscription>) => Promise<void>;
}

export const RenewalsExpirationsPanel: React.FC<RenewalsExpirationsPanelProps> = ({
  subscriptions,
  onUpdateSubscription,
}) => {
  const { expiringSoon, expiredOrSuspended } = useMemo(() => {
    const soon: Array<{ sub: SaasSubscription; daysLeft: number }> = [];
    const lapsed: SaasSubscription[] = [];

    for (const sub of subscriptions) {
      if (sub.status === "expired" || sub.status === "suspended" || sub.status === "past_due") {
        lapsed.push(sub);
        continue;
      }
      const end = sub.currentPeriodEnd || sub.trialEndsAt;
      const days = daysUntilISO(end);
      if (days !== null && days < 0) {
        lapsed.push(sub);
      } else if (days !== null && days <= 14) {
        soon.push({ sub, daysLeft: days });
      }
    }
    soon.sort((a, b) => a.daysLeft - b.daysLeft);
    return { expiringSoon: soon, expiredOrSuspended: lapsed };
  }, [subscriptions]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">Renewals &amp; Expirations</h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
          Identify gyms within 14 days of expiry or already lapsed, and grant trial extensions or active renewals in one tap.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-400" />
            Expiring Within 14 Days ({expiringSoon.length})
          </h3>
          {expiringSoon.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">No subscriptions expiring in the next 14 days.</p>
          ) : (
            <div className="space-y-3">
              {expiringSoon.map(({ sub, daysLeft }) => (
                <div
                  key={sub.gymId}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{sub.gymName}</p>
                      <p className="text-zinc-400 truncate">
                        {sub.planName} · Ends {sub.currentPeriodEnd || sub.trialEndsAt}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 font-semibold tabular-nums shrink-0">
                      {daysLeft === 0 ? "Expires Today" : `${daysLeft}d left`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSubscription(sub.gymId, {
                          status: "active",
                          currentPeriodStart: formatDateISO(new Date()),
                          currentPeriodEnd: addDaysFromDateISO(
                            sub.currentPeriodEnd || sub.trialEndsAt,
                            sub.billingCycle === "annual" ? 365 : 30
                          ),
                        })
                      }
                      className="min-h-[40px] flex-1 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                    >
                      Extend +{sub.billingCycle === "annual" ? "365d" : "30d"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSubscription(sub.gymId, {
                          status: "trial",
                          trialEndsAt: addDaysFromDateISO(sub.trialEndsAt, 14),
                        })
                      }
                      className="min-h-[40px] px-3 rounded-xl border border-sky-500/30 text-sky-300 cursor-pointer"
                    >
                      +14d Trial
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400" />
            Expired, Past Due &amp; Suspended ({expiredOrSuspended.length})
          </h3>
          {expiredOrSuspended.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">No lapsed or suspended subscriptions.</p>
          ) : (
            <div className="space-y-3">
              {expiredOrSuspended.map((sub) => (
                <div
                  key={sub.gymId}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{sub.gymName}</p>
                      <p className="text-zinc-400 truncate">
                        {sub.ownerEmail || sub.ownerUid} · {sub.planName}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                        Ended: {sub.currentPeriodEnd || sub.trialEndsAt || "—"}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 font-semibold capitalize shrink-0">
                      {sub.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSubscription(sub.gymId, {
                          status: "active",
                          currentPeriodStart: formatDateISO(new Date()),
                          currentPeriodEnd: addDaysFromDateISO(undefined, 30),
                        })
                      }
                      className="min-h-[40px] flex-1 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                    >
                      Reactivate 30d
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSubscription(sub.gymId, {
                          status: "trial",
                          trialEndsAt: addDaysFromDateISO(undefined, 14),
                        })
                      }
                      className="min-h-[40px] px-3 rounded-xl border border-sky-500/30 text-sky-300 cursor-pointer"
                    >
                      Grant 14d Trial
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
