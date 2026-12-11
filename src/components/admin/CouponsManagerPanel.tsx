import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Edit3, Plus, Tag, Trash2, X } from "lucide-react";
import { CouponRedemption, GymCoupon, MembershipPlan } from "../../types/saas";
import {
  deleteGymCoupon,
  fetchCouponRedemptions,
  fetchGymCoupons,
  saveGymCoupon,
} from "../../services/gymService";
import { formatCurrency, sanitizeCouponCode } from "../../lib/validation";

interface CouponsManagerPanelProps {
  gymId: string;
  plans: MembershipPlan[];
}

export const CouponsManagerPanel: React.FC<CouponsManagerPanelProps> = ({ gymId, plans }) => {
  const [coupons, setCoupons] = useState<GymCoupon[]>([]);
  const [redemptions, setRedemptions] = useState<CouponRedemption[]>([]);
  const [loading, setLoading] = useState(false);

  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState("20");
  const [minPurchaseAmount, setMinPurchaseAmount] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [perCustomerLimit, setPerCustomerLimit] = useState("1");
  const [selectedPlanIds, setSelectedPlanIds] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [c, r] = await Promise.all([
        fetchGymCoupons(gymId),
        fetchCouponRedemptions(gymId),
      ]);
      setCoupons(c);
      setRedemptions(r);
    } catch (e) {
      console.error("Failed loading coupons:", e);
    } finally {
      setLoading(false);
    }
  }, [gymId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingCode(null);
    setCode("");
    setName("");
    setDiscountType("percent");
    setDiscountValue("20");
    setMinPurchaseAmount("");
    setExpiryDate("");
    setMaxRedemptions("");
    setPerCustomerLimit("1");
    setSelectedPlanIds([]);
    setActive(true);
  };

  const handleEdit = (c: GymCoupon) => {
    setEditingCode(c.code);
    setCode(c.code);
    setName(c.name);
    setDiscountType(c.discountType);
    setDiscountValue(String(c.discountValue));
    setMinPurchaseAmount(c.minPurchaseAmount ? String(c.minPurchaseAmount) : "");
    setExpiryDate(c.expiryDate || "");
    setMaxRedemptions(c.maxRedemptions ? String(c.maxRedemptions) : "");
    setPerCustomerLimit(c.perCustomerLimit ? String(c.perCustomerLimit) : "");
    setSelectedPlanIds(c.planIds || []);
    setActive(c.active);
    setMsg(null);
    setErr(null);
  };

  const togglePlan = (planId: string) => {
    setSelectedPlanIds((prev) =>
      prev.includes(planId) ? prev.filter((id) => id !== planId) : [...prev, planId]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const cleanCode = sanitizeCouponCode(code);
    if (cleanCode.length < 2) {
      setErr("Coupon code must have at least 2 alphanumeric characters.");
      return;
    }
    const existing = coupons.find((c) => c.code === cleanCode);
    setSaving(true);
    try {
      await saveGymCoupon(
        gymId,
        {
          id: cleanCode,
          code: cleanCode,
          name: name.trim() || cleanCode,
          discountType,
          discountValue: Number(discountValue) || 10,
          minPurchaseAmount: minPurchaseAmount ? Number(minPurchaseAmount) : undefined,
          expiryDate: expiryDate.trim() || undefined,
          maxRedemptions: maxRedemptions ? Number(maxRedemptions) : undefined,
          perCustomerLimit: perCustomerLimit ? Number(perCustomerLimit) : undefined,
          usedCount: existing?.usedCount ?? 0,
          totalDiscountGiven: existing?.totalDiscountGiven ?? 0,
          planIds: selectedPlanIds,
          active,
        },
        !editingCode
      );
      resetForm();
      await loadData();
      setMsg(`Coupon ${cleanCode} saved.`);
      setTimeout(() => setMsg(null), 3500);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not save coupon.");
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(() => {
    const activeCount = coupons.filter((c) => c.active).length;
    const totalUsed = coupons.reduce((s, c) => s + (c.usedCount || 0), 0);
    const totalDiscounts = coupons.reduce((s, c) => s + (c.totalDiscountGiven || 0), 0);
    return { activeCount, totalUsed, totalDiscounts };
  }, [coupons]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-zinc-800">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-100">
            Coupon &amp; Discount Management
          </h2>
          <p className="text-xs text-zinc-400">
            Create gym-specific promo codes with percentage or fixed discounts, expiry dates, plan restrictions, and server-side checkout validation.
          </p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Total Coupons</p>
          <div className="text-2xl font-display font-bold tabular-nums mt-1">{coupons.length}</div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Active Coupons</p>
          <div className="text-2xl font-display font-bold tabular-nums mt-1 text-emerald-400">
            {summary.activeCount}
          </div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Approved Redemptions</p>
          <div className="text-2xl font-display font-bold tabular-nums mt-1">
            {summary.totalUsed}
          </div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Total Discounts Given</p>
          <div className="text-2xl font-display font-bold tabular-nums mt-1 text-amber-400">
            {formatCurrency(summary.totalDiscounts)}
          </div>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {err}
        </div>
      )}

      {/* Create / Edit Coupon Form */}
      <form onSubmit={handleSave} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2 text-white">
            <Tag className="w-4 h-4 text-emerald-400" />
            {editingCode ? `Editing Coupon ${editingCode}` : "Create Custom Coupon"}
          </h3>
          {editingCode && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Coupon Code *</label>
            <input
              type="text"
              required
              disabled={Boolean(editingCode)}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. GYM20 or WELCOME500"
              className="w-full min-h-[42px] rounded-xl px-3 text-sm font-mono uppercase bg-zinc-950 border border-zinc-800 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Coupon Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. New Joiner Offer"
              className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Discount Type</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as "percent" | "fixed")}
              className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
            >
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed Amount (INR)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Discount Value ({discountType === "percent" ? "%" : "INR"}) *
            </label>
            <input
              type="number"
              required
              min={1}
              max={discountType === "percent" ? 100 : 1000000}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Min Purchase (INR)</label>
            <input
              type="number"
              min={0}
              value={minPurchaseAmount}
              onChange={(e) => setMinPurchaseAmount(e.target.value)}
              placeholder="Optional (e.g. 1500)"
              className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Expiry Date</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Max Total Redemptions</label>
            <input
              type="number"
              min={1}
              value={maxRedemptions}
              onChange={(e) => setMaxRedemptions(e.target.value)}
              placeholder="Unlimited if blank"
              className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Per-Customer Limit</label>
            <input
              type="number"
              min={1}
              value={perCustomerLimit}
              onChange={(e) => setPerCustomerLimit(e.target.value)}
              placeholder="e.g. 1"
              className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs text-zinc-400">
            Restrict to Selected Plans (leave all unchecked to allow every plan)
          </label>
          <div className="flex flex-wrap gap-2">
            {plans.map((p) => {
              const checked = selectedPlanIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePlan(p.id)}
                  className={`min-h-[36px] rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                    checked
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400"
                  }`}
                >
                  {p.name} ({formatCurrency(p.price, p.currency)})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-zinc-700"
            />
            Coupon Active at Checkout
          </label>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? "Saving..." : editingCode ? "Update Coupon" : "Create Coupon"}
          </button>
        </div>
      </form>

      {/* Coupons List */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-800 text-zinc-400">
            <tr>
              <th className="py-3.5 px-4">Code &amp; Name</th>
              <th className="py-3.5 px-4">Discount</th>
              <th className="py-3.5 px-4">Conditions</th>
              <th className="py-3.5 px-4">Usage &amp; Given</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {loading && coupons.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-zinc-500">
                  Loading coupons...
                </td>
              </tr>
            ) : coupons.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-zinc-500">
                  No coupons created yet. Add one above (e.g. GYM20 or WELCOME500).
                </td>
              </tr>
            ) : (
              coupons.map((c) => (
                <tr key={c.code}>
                  <td className="py-3.5 px-4">
                    <div className="font-mono font-bold text-emerald-400">{c.code}</div>
                    <div className="text-zinc-300">{c.name}</div>
                  </td>
                  <td className="py-3.5 px-4 font-semibold tabular-nums">
                    {c.discountType === "percent"
                      ? `${c.discountValue}% Off`
                      : `${formatCurrency(c.discountValue)} Off`}
                  </td>
                  <td className="py-3.5 px-4 text-zinc-400 space-y-0.5">
                    <div>
                      Min: {c.minPurchaseAmount ? formatCurrency(c.minPurchaseAmount) : "None"}
                      {c.expiryDate ? ` · Exp ${c.expiryDate}` : ""}
                    </div>
                    <div>
                      Plans: {c.planIds?.length ? `${c.planIds.length} selected` : "All plans"} · Limit/user:{" "}
                      {c.perCustomerLimit || "∞"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">
                    <div>
                      {c.usedCount || 0} / {c.maxRedemptions || "∞"} uses
                    </div>
                    <div className="text-amber-300 font-mono">
                      {formatCurrency(c.totalDiscountGiven || 0)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={async () => {
                        await saveGymCoupon(gymId, { ...c, active: !c.active }, false);
                        await loadData();
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        c.active
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {c.active ? "Active" : "Disabled"}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleEdit(c)}
                      className="p-2 rounded-lg text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                      aria-label={`Edit ${c.code}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteGymCoupon(gymId, c.code);
                        await loadData();
                      }}
                      className="p-2 rounded-lg text-rose-400 hover:bg-zinc-800 cursor-pointer"
                      aria-label={`Delete ${c.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Redemption History */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 overflow-x-auto">
        <h3 className="text-sm font-semibold text-white">Coupon Redemption History</h3>
        {redemptions.length === 0 ? (
          <p className="text-xs text-zinc-500">No coupon redemptions recorded yet.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Member</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3 text-right">Discount</th>
                <th className="py-2.5 px-3 text-right">Paid</th>
                <th className="py-2.5 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {redemptions.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-mono font-semibold text-emerald-400">{r.couponCode}</td>
                  <td className="py-2.5 px-3">{r.memberName}</td>
                  <td className="py-2.5 px-3 text-zinc-400">{r.planName}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-300">
                    -{formatCurrency(r.discountAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {formatCurrency(r.finalAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold">
                    <span
                      className={
                        r.status === "Applied"
                          ? "text-emerald-400"
                          : r.status === "Pending"
                          ? "text-amber-300"
                          : "text-rose-400"
                      }
                    >
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
