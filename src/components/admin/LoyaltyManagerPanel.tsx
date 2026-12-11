import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  Check,
  Coins,
  Flame,
  Gift,
  Plus,
  Send,
  Share2,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  AttendanceRecord,
  BuddyPair,
  CouponRedemption,
  GymCoupon,
  GymMember,
  GymPayment,
  GymReferral,
  LoyaltyClaim,
  LoyaltyConfig,
  PointsTransaction,
  RewardCatalogItem,
  RewardRedemption,
} from "../../types/saas";
import {
  adjustMemberPointsByAdmin,
  resolveLoyaltyClaim,
  resolveRewardRedemption,
  saveLoyaltyConfig,
  sendMemberNotification,
  updateBuddyPairStatus,
} from "../../services/gymService";
import { parseDateISO, daysBetween, formatCurrency } from "../../lib/validation";

interface LoyaltyManagerPanelProps {
  gymId: string;
  members: GymMember[];
  attendance: AttendanceRecord[];
  loyaltyConfig: LoyaltyConfig;
  loyaltyClaims: LoyaltyClaim[];
  referrals: GymReferral[];
  buddyPairs: BuddyPair[];
  redemptions: RewardRedemption[];
  pointsTransactions?: PointsTransaction[];
  payments?: GymPayment[];
  coupons?: GymCoupon[];
  couponRedemptions?: CouponRedemption[];
  adminUid?: string;
  adminName?: string;
  onRefresh: () => Promise<void>;
}

export const LoyaltyManagerPanel: React.FC<LoyaltyManagerPanelProps> = ({
  gymId,
  members,
  attendance,
  loyaltyConfig,
  loyaltyClaims,
  referrals,
  buddyPairs,
  redemptions,
  pointsTransactions = [],
  payments = [],
  coupons = [],
  couponRedemptions = [],
  adminUid = "admin",
  adminName = "Admin",
  onRefresh,
}) => {
  const [cfg, setCfg] = useState<LoyaltyConfig>(loyaltyConfig);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [newRewardTitle, setNewRewardTitle] = useState("");
  const [newRewardPoints, setNewRewardPoints] = useState("250");
  const [newRewardDays, setNewRewardDays] = useState("7");
  const [newRewardDesc, setNewRewardDesc] = useState("");
  const [sentComebackIds, setSentComebackIds] = useState<Record<string, boolean>>({});

  // Manual points adjustment state
  const [adjMemberUid, setAdjMemberUid] = useState("");
  const [adjAction, setAdjAction] = useState<"add" | "deduct">("add");
  const [adjPoints, setAdjPoints] = useState("50");
  const [adjReason, setAdjReason] = useState("");
  const [adjBusy, setAdjBusy] = useState(false);

  useEffect(() => {
    setCfg(loyaltyConfig);
  }, [loyaltyConfig]);

  // Financial impact of active offers & coupon redemptions
  const promoProfitImpact = useMemo(() => {
    const activeCoupons = coupons.filter((c) => c.active).length;
    const appliedRedemptions = couponRedemptions.filter((r) => r.status === "Applied");
    const couponOrdersRevenue = appliedRedemptions.reduce((s, r) => s + (r.finalAmount || 0), 0);
    const couponOrdersGross = appliedRedemptions.reduce((s, r) => s + (r.originalAmount || 0), 0);
    const couponDiscountCost = appliedRedemptions.reduce((s, r) => s + (r.discountAmount || 0), 0);
    const totalCollectedRevenue = payments
      .filter((p) => p.status === "Approved")
      .reduce((s, p) => s + (p.amount || 0), 0);
    const discountRatio =
      couponOrdersGross > 0 ? Math.round((couponDiscountCost / couponOrdersGross) * 100) : 0;

    return {
      activeCoupons,
      appliedCount: appliedRedemptions.length,
      couponOrdersGross,
      couponOrdersRevenue,
      couponDiscountCost,
      totalCollectedRevenue,
      discountRatio,
      highDiscountWarning: discountRatio > 30,
    };
  }, [coupons, couponRedemptions, payments]);

  // Identify inactive or expired members eligible for Comeback Offers
  const comebackTargets = useMemo(() => {
    const today = new Date();
    const lastVisitByUid = new Map<string, string>();
    for (const a of attendance) {
      const prev = lastVisitByUid.get(a.memberUid);
      if (!prev || a.dateKey > prev) {
        lastVisitByUid.set(a.memberUid, a.dateKey);
      }
    }

    return members
      .map((m) => {
        const lastKey = lastVisitByUid.get(m.uid);
        const lastDate = parseDateISO(lastKey);
        const daysSinceVisit = lastDate ? daysBetween(lastDate, today) : null;
        const isInactive =
          m.status === "expired" ||
          (daysSinceVisit !== null && daysSinceVisit >= cfg.comebackInactiveDays) ||
          (daysSinceVisit === null && m.status !== "pending");
        return { member: m, lastKey, daysSinceVisit, isInactive };
      })
      .filter((item) => item.isInactive);
  }, [members, attendance, cfg.comebackInactiveDays]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice("");
    setErrorMsg("");
    try {
      await saveLoyaltyConfig(gymId, cfg);
      await onRefresh();
      setNotice("Loyalty rules, strict challenge settings & reward catalog saved.");
      setTimeout(() => setNotice(""), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save loyalty settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setNotice("");
    const target = members.find((m) => m.uid === adjMemberUid);
    if (!target) {
      setErrorMsg("Select a member first.");
      return;
    }
    const amt = Math.max(1, Math.round(Number(adjPoints) || 0));
    if (amt <= 0) {
      setErrorMsg("Points amount must be greater than zero.");
      return;
    }
    setAdjBusy(true);
    try {
      await adjustMemberPointsByAdmin({
        gymId,
        memberUid: target.uid,
        memberName: target.name,
        deltaPoints: adjAction === "add" ? amt : -amt,
        reason: adjReason.trim(),
        adminUid,
        adminName,
      });
      setAdjReason("");
      setNotice(`${adjAction === "add" ? "Added" : "Deducted"} ${amt} pts for ${target.name}.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not adjust points.");
    } finally {
      setAdjBusy(false);
    }
  };

  const handleAddRewardItem = () => {
    if (!newRewardTitle.trim()) return;
    const item: RewardCatalogItem = {
      id: `rw-${Date.now().toString().slice(-5)}`,
      title: newRewardTitle.trim(),
      pointsCost: Math.max(10, Number(newRewardPoints) || 100),
      extensionDays: Math.max(0, Number(newRewardDays) || 0),
      description: newRewardDesc.trim() || "Redeemable gym perk",
    };
    setCfg((prev) => ({ ...prev, rewardCatalog: [...prev.rewardCatalog, item] }));
    setNewRewardTitle("");
    setNewRewardDesc("");
  };

  const handleSendComeback = async (m: GymMember) => {
    await sendMemberNotification(gymId, {
      memberUid: m.uid,
      title: `We Miss You — ${cfg.comebackDiscountPercent}% Comeback Offer`,
      body: `Use code ${cfg.comebackPromoCode} on your next renewal to save ${cfg.comebackDiscountPercent}% and restart your training streak.`,
      type: "comeback",
    });
    setSentComebackIds((prev) => ({ ...prev, [m.uid]: true }));
  };

  const handleSendAllComebacks = async () => {
    for (const target of comebackTargets) {
      if (!sentComebackIds[target.member.uid]) {
        await handleSendComeback(target.member);
      }
    }
    setNotice(`Sent Comeback Offer (${cfg.comebackPromoCode}) to ${comebackTargets.length} members.`);
  };

  const pendingClaims = loyaltyClaims.filter((c) => c.status === "Pending");
  const pendingRedemptions = redemptions.filter((r) => r.status === "Pending");

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Offers & Coupons Financial Profit Impact */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Offers &amp; Coupons Financial Impact</h3>
          </div>
          {promoProfitImpact.highDiscountWarning && (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-medium">
              <AlertTriangle className="w-3.5 h-3.5" />
              Avg coupon discount ({promoProfitImpact.discountRatio}%) exceeds 30% margin threshold
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3.5">
            <div className="text-zinc-400">Active Coupons</div>
            <div className="text-xl font-display font-bold tabular-nums text-white mt-1">
              {promoProfitImpact.activeCoupons}
            </div>
            <div className="text-zinc-500 mt-0.5 tabular-nums">{promoProfitImpact.appliedCount} applied orders</div>
          </div>
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3.5">
            <div className="text-zinc-400">Coupon Net Revenue</div>
            <div className="text-xl font-display font-bold tabular-nums text-emerald-400 mt-1">
              {formatCurrency(promoProfitImpact.couponOrdersRevenue)}
            </div>
            <div className="text-zinc-500 mt-0.5 tabular-nums">
              Gross {formatCurrency(promoProfitImpact.couponOrdersGross)}
            </div>
          </div>
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3.5">
            <div className="text-zinc-400">Discount Cost Given</div>
            <div className="text-xl font-display font-bold tabular-nums text-amber-300 mt-1">
              {formatCurrency(promoProfitImpact.couponDiscountCost)}
            </div>
            <div className="text-zinc-500 mt-0.5 tabular-nums">
              {promoProfitImpact.discountRatio}% effective discount
            </div>
          </div>
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3.5">
            <div className="text-zinc-400">Total Collected Revenue</div>
            <div className="text-xl font-display font-bold tabular-nums text-white mt-1">
              {formatCurrency(promoProfitImpact.totalCollectedRevenue)}
            </div>
            <div className="text-zinc-500 mt-0.5">Approved memberships &amp; upgrades</div>
          </div>
        </div>
      </div>

      {/* Approvals Queue: Consistency/Streak Claims + Reward Redemptions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold">Consistency &amp; Streak Claims</h3>
            </div>
            <span className="text-xs font-mono text-amber-300 tabular-nums">
              {pendingClaims.length} pending
            </span>
          </div>

          {loyaltyClaims.length === 0 ? (
            <p className="text-xs text-zinc-500">No loyalty claims submitted by members yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {loyaltyClaims.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {c.memberName} ·{" "}
                      <span className="text-emerald-400">
                        {c.type === "consistency" ? `+${c.rewardDays}d Consistency` : `+${c.bonusPoints} pts Streak`}
                      </span>
                    </div>
                    <div className="text-zinc-400 mt-0.5 tabular-nums">
                      Cycle {c.cycleKey} · {c.qualifyingVisits} verified visits · Status: {c.status}
                    </div>
                  </div>
                  {c.status === "Pending" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={async () => {
                          await resolveLoyaltyClaim(gymId, c, true);
                          await onRefresh();
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={async () => {
                          await resolveLoyaltyClaim(gymId, c, false);
                          await onRefresh();
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold">Point Reward Redemptions</h3>
            </div>
            <span className="text-xs font-mono text-amber-300 tabular-nums">
              {pendingRedemptions.length} pending
            </span>
          </div>

          {redemptions.length === 0 ? (
            <p className="text-xs text-zinc-500">No point redemptions requested yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {redemptions.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {r.memberName} · {r.rewardTitle}
                    </div>
                    <div className="text-zinc-400 mt-0.5 tabular-nums">
                      {r.pointsCost} pts {r.extensionDays > 0 ? `(+${r.extensionDays}d expiry)` : ""} · {r.status}
                    </div>
                  </div>
                  {r.status === "Pending" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={async () => {
                          await resolveRewardRedemption(gymId, r, true);
                          await onRefresh();
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Fulfill
                      </button>
                      <button
                        onClick={async () => {
                          await resolveRewardRedemption(gymId, r, false);
                          await onRefresh();
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Comeback Campaign + Referrals + Buddy Pairs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Comeback Offer Campaign</h3>
              <p className="text-xs text-zinc-400">
                Inactive {cfg.comebackInactiveDays}+ days or expired · Promo:{" "}
                <span className="font-mono text-emerald-400">{cfg.comebackPromoCode}</span> ({cfg.comebackDiscountPercent}% off)
              </p>
            </div>
            {comebackTargets.length > 0 && (
              <button
                onClick={handleSendAllComebacks}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send All ({comebackTargets.length})
              </button>
            )}
          </div>

          {comebackTargets.length === 0 ? (
            <p className="text-xs text-zinc-500">All active members have recent attendance.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {comebackTargets.map(({ member, lastKey, daysSinceVisit }) => (
                <div
                  key={member.id}
                  className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{member.name}</div>
                    <div className="text-zinc-400 tabular-nums">
                      Status: {member.status} ·{" "}
                      {lastKey ? `Last visit ${lastKey} (${daysSinceVisit}d ago)` : "No recorded check-ins"}
                    </div>
                  </div>
                  <button
                    disabled={sentComebackIds[member.uid]}
                    onClick={() => handleSendComeback(member)}
                    className="min-h-[36px] shrink-0 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                  >
                    {sentComebackIds[member.uid] ? "Sent" : "Send Offer"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold">Referrals ({referrals.length}) &amp; Buddy Pairs ({buddyPairs.length})</h3>
            </div>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
            {referrals.map((r) => (
              <div key={r.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-white">{r.referrerName}</span>{" "}
                  <span className="text-zinc-400">referred</span>{" "}
                  <span className="font-semibold text-white">{r.refereeName}</span>
                  <div className="text-zinc-500 font-mono">{r.referralCode}</div>
                </div>
                <span className={r.status === "Rewarded" ? "text-emerald-400 font-semibold" : "text-amber-300 font-semibold"}>
                  {r.status}
                </span>
              </div>
            ))}
            {buddyPairs.map((bp) => (
              <div key={bp.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-white">
                    Buddy Duo {bp.pairCode} ({bp.discountPercent}% Off)
                  </div>
                  <div className="text-zinc-400">
                    {bp.member1Name} &amp; {bp.member2Name || "Pending Partner"}
                  </div>
                </div>
                <select
                  value={bp.status}
                  onChange={async (e) => {
                    await updateBuddyPairStatus(gymId, bp.id, e.target.value as BuddyPair["status"]);
                    await onRefresh();
                  }}
                  className="min-h-[34px] rounded-lg bg-zinc-900 border border-zinc-700 px-2 text-xs"
                >
                  <option value="PendingPartner">PendingPartner</option>
                  <option value="Active">Active</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            ))}
            {referrals.length === 0 && buddyPairs.length === 0 && (
              <p className="text-zinc-500">No member referrals or buddy pairs recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Loyalty System Rules Editor */}
      <form onSubmit={handleSaveConfig} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h3 className="text-base font-semibold text-white">Configure Loyalty, Challenge &amp; Points Rules</h3>
            <p className="text-xs text-zinc-400">
              All incentives remain disabled unless explicitly enabled and configured here.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Loyalty Rules"}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* System A: Strict 90-Day Attendance Challenge */}
          <div className="lg:col-span-2 rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
            <label className="flex items-center justify-between font-semibold text-white cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-emerald-400" /> A. Strict 90-Day Attendance Challenge
              </span>
              <input
                type="checkbox"
                checked={cfg.consistencyEnabled}
                onChange={(e) => setCfg({ ...cfg, consistencyEnabled: e.target.checked })}
              />
            </label>
            <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              Anti-Abuse Policy: Rewards are never granted automatically. Members earn progress only from staff-verified QR check-ins (max 1/day), and rewards require your explicit enablement and approval.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="text-zinc-400">Target Visits</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={cfg.consistencyTargetVisits}
                  onChange={(e) => setCfg({ ...cfg, consistencyTargetVisits: Number(e.target.value) || 90 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Window (Days)</span>
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={cfg.consistencyWindowDays}
                  onChange={(e) => setCfg({ ...cfg, consistencyWindowDays: Number(e.target.value) || 90 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Start Date (opt)</span>
                <input
                  type="date"
                  value={cfg.challengeStartDate || ""}
                  onChange={(e) => setCfg({ ...cfg, challengeStartDate: e.target.value })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">End Date (opt)</span>
                <input
                  type="date"
                  value={cfg.challengeEndDate || ""}
                  onChange={(e) => setCfg({ ...cfg, challengeEndDate: e.target.value })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Reward Type</span>
                <select
                  value={cfg.challengeRewardType || "none"}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      challengeRewardType: e.target.value as LoyaltyConfig["challengeRewardType"],
                    })
                  }
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800"
                >
                  <option value="none">Recognition Badge Only</option>
                  <option value="free_days">Membership Free Days</option>
                  <option value="points">Bonus Reward Points</option>
                  <option value="discount_coupon">Renewal Discount %</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Free Days Reward</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={cfg.consistencyRewardDays}
                  onChange={(e) => setCfg({ ...cfg, consistencyRewardDays: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Reward Value (pts/%)</span>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={cfg.challengeRewardValue ?? 0}
                  onChange={(e) => setCfg({ ...cfg, challengeRewardValue: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Eligibility</span>
                <select
                  value={cfg.challengeEligibility || "active_paid"}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      challengeEligibility: e.target.value as LoyaltyConfig["challengeEligibility"],
                    })
                  }
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800"
                >
                  <option value="active_paid">Active Paid Members</option>
                  <option value="all">All Active Profiles</option>
                  <option value="selected_plans">Selected Plans</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="text-zinc-400">Max Participants</span>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={cfg.challengeMaxParticipants ?? 100}
                  onChange={(e) => setCfg({ ...cfg, challengeMaxParticipants: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Reward Expiry (d)</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={cfg.challengeRewardExpiryDays ?? 30}
                  onChange={(e) => setCfg({ ...cfg, challengeRewardExpiryDays: Number(e.target.value) || 30 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
            </div>
          </div>

          {/* System B */}
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
            <label className="flex items-center justify-between font-semibold text-white cursor-pointer">
              <span className="flex items-center gap-1.5"><Share2 className="w-4 h-4 text-emerald-400" /> B. Refer a Friend</span>
              <input
                type="checkbox"
                checked={cfg.referralEnabled}
                onChange={(e) => setCfg({ ...cfg, referralEnabled: e.target.checked })}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-zinc-400">Referrer Bonus (d)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={cfg.referralRewardDaysReferrer}
                  onChange={(e) => setCfg({ ...cfg, referralRewardDaysReferrer: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Friend Bonus (d)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={cfg.referralRewardDaysReferee}
                  onChange={(e) => setCfg({ ...cfg, referralRewardDaysReferee: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
            </div>
          </div>

          {/* System C */}
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
            <label className="flex items-center justify-between font-semibold text-white cursor-pointer">
              <span className="flex items-center gap-1.5"><Award className="w-4 h-4 text-emerald-400" /> C. Comeback Offer</span>
              <input
                type="checkbox"
                checked={cfg.comebackEnabled}
                onChange={(e) => setCfg({ ...cfg, comebackEnabled: e.target.checked })}
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-zinc-400">Discount %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={cfg.comebackDiscountPercent}
                  onChange={(e) => setCfg({ ...cfg, comebackDiscountPercent: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Inactive (d)</span>
                <input
                  type="number"
                  min={3}
                  max={365}
                  value={cfg.comebackInactiveDays}
                  onChange={(e) => setCfg({ ...cfg, comebackInactiveDays: Number(e.target.value) || 14 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Promo Code</span>
                <input
                  value={cfg.comebackPromoCode}
                  onChange={(e) => setCfg({ ...cfg, comebackPromoCode: e.target.value.toUpperCase() })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 font-mono"
                />
              </label>
            </div>
          </div>

          {/* System D */}
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
            <label className="flex items-center justify-between font-semibold text-white cursor-pointer">
              <span className="flex items-center gap-1.5"><Users className="w-4 h-4 text-emerald-400" /> D. Buddy Membership</span>
              <input
                type="checkbox"
                checked={cfg.buddyEnabled}
                onChange={(e) => setCfg({ ...cfg, buddyEnabled: e.target.checked })}
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="col-span-2 space-y-1">
                <span className="text-zinc-400">Program Title</span>
                <input
                  value={cfg.buddyTitle}
                  onChange={(e) => setCfg({ ...cfg, buddyTitle: e.target.value })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Discount %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={cfg.buddyDiscountPercent}
                  onChange={(e) => setCfg({ ...cfg, buddyDiscountPercent: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
            </div>
          </div>

          {/* System E */}
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 font-semibold text-white cursor-pointer">
                <Flame className="w-4 h-4 text-emerald-400" /> E. Monthly Streaks
                <input
                  type="checkbox"
                  checked={cfg.streakEnabled}
                  onChange={(e) => setCfg({ ...cfg, streakEnabled: e.target.checked })}
                />
              </label>
              <label className="flex items-center gap-2 font-semibold text-emerald-300 cursor-pointer">
                <Coins className="w-4 h-4 text-emerald-400" /> Enable Reward Points
                <input
                  type="checkbox"
                  checked={Boolean(cfg.pointsEnabled)}
                  onChange={(e) => setCfg({ ...cfg, pointsEnabled: e.target.checked })}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="text-zinc-400">Monthly Target</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={cfg.monthlyTargetVisits}
                  onChange={(e) => setCfg({ ...cfg, monthlyTargetVisits: Number(e.target.value) || 20 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Pts / Check-in</span>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={cfg.pointsPerVisit}
                  onChange={(e) => setCfg({ ...cfg, pointsPerVisit: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Monthly Bonus Pts</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={cfg.monthlyBonusPoints}
                  onChange={(e) => setCfg({ ...cfg, monthlyBonusPoints: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Referral Pts</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={cfg.pointsForReferral ?? 50}
                  onChange={(e) => setCfg({ ...cfg, pointsForReferral: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Activity Pts</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={cfg.pointsForActivity ?? 20}
                  onChange={(e) => setCfg({ ...cfg, pointsForActivity: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Point Value (₹)</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={cfg.pointsRedemptionValue ?? 1}
                  onChange={(e) => setCfg({ ...cfg, pointsRedemptionValue: Number(e.target.value) || 1 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Min Redeem Pts</span>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={cfg.minRedemptionThreshold ?? 100}
                  onChange={(e) => setCfg({ ...cfg, minRedemptionThreshold: Number(e.target.value) || 0 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Points Expiry (d)</span>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={cfg.pointsExpiryDays ?? 180}
                  onChange={(e) => setCfg({ ...cfg, pointsExpiryDays: Number(e.target.value) || 180 })}
                  className="w-full min-h-[38px] rounded-lg px-2.5 bg-zinc-900 border border-zinc-800 tabular-nums"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Reward Catalog Editor */}
        <div className="space-y-3 pt-2 border-t border-zinc-800">
          <h4 className="text-xs font-semibold text-zinc-200">Redeemable Reward Catalog ({cfg.rewardCatalog.length})</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {cfg.rewardCatalog.map((item) => (
              <div key={item.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-start justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-white">{item.title}</div>
                  <div className="text-zinc-400 tabular-nums">
                    {item.pointsCost} pts {item.extensionDays > 0 ? `· +${item.extensionDays}d extension` : ""}
                  </div>
                  <div className="text-zinc-500 mt-0.5">{item.description}</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCfg((prev) => ({
                      ...prev,
                      rewardCatalog: prev.rewardCatalog.filter((r) => r.id !== item.id),
                    }))
                  }
                  className="p-1.5 text-rose-400 hover:bg-zinc-900 rounded cursor-pointer"
                  aria-label="Remove reward"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1">
            <input
              value={newRewardTitle}
              onChange={(e) => setNewRewardTitle(e.target.value)}
              placeholder="New Reward Title"
              className="sm:col-span-2 min-h-[40px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            />
            <input
              type="number"
              value={newRewardPoints}
              onChange={(e) => setNewRewardPoints(e.target.value)}
              placeholder="Points Cost"
              className="min-h-[40px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
            />
            <input
              type="number"
              value={newRewardDays}
              onChange={(e) => setNewRewardDays(e.target.value)}
              placeholder="Free Days (0 if perk)"
              className="min-h-[40px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
            />
            <button
              type="button"
              onClick={handleAddRewardItem}
              className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Reward
            </button>
            <input
              value={newRewardDesc}
              onChange={(e) => setNewRewardDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="sm:col-span-5 min-h-[38px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            />
          </div>
        </div>
      </form>

      {/* Admin Points Adjustment & Immutable Points Ledger */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Points Adjustment &amp; Immutable Ledger</h3>
          </div>
          <span className="text-xs text-zinc-400 tabular-nums">{pointsTransactions.length} entries</span>
        </div>

        <form onSubmit={handleAdjustPoints} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
          <select
            required
            value={adjMemberUid}
            onChange={(e) => setAdjMemberUid(e.target.value)}
            className="sm:col-span-3 min-h-[42px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
          >
            <option value="">Select Member...</option>
            {members.map((m) => (
              <option key={m.id} value={m.uid}>
                {m.name} ({m.status})
              </option>
            ))}
          </select>
          <select
            value={adjAction}
            onChange={(e) => setAdjAction(e.target.value as "add" | "deduct")}
            className="sm:col-span-2 min-h-[42px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
          >
            <option value="add">Add (+)</option>
            <option value="deduct">Deduct (-)</option>
          </select>
          <input
            type="number"
            required
            min={1}
            max={100000}
            value={adjPoints}
            onChange={(e) => setAdjPoints(e.target.value)}
            placeholder="Points"
            className="sm:col-span-2 min-h-[42px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 tabular-nums"
          />
          <input
            type="text"
            required
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
            placeholder="Mandatory reason (e.g. Challenge winner / correction)"
            className="sm:col-span-3 min-h-[42px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
          />
          <button
            type="submit"
            disabled={adjBusy}
            className="sm:col-span-2 min-h-[42px] rounded-xl bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            {adjBusy ? "Saving..." : "Log Points"}
          </button>
        </form>

        {pointsTransactions.length === 0 ? (
          <p className="text-xs text-zinc-500">No points transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-zinc-400">
                <tr>
                  <th className="py-2.5 px-3">Member</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Delta</th>
                  <th className="py-2.5 px-3">Reason</th>
                  <th className="py-2.5 px-3">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {pointsTransactions.slice(0, 30).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 px-3 font-semibold text-white">{tx.memberName}</td>
                    <td className="py-2.5 px-3 font-mono text-zinc-400">{tx.type}</td>
                    <td
                      className={`py-2.5 px-3 font-mono font-bold tabular-nums ${
                        tx.points >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {tx.points >= 0 ? `+${tx.points}` : tx.points}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-300">{tx.reason}</td>
                    <td className="py-2.5 px-3 text-zinc-400">{tx.performedByName || "System"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
