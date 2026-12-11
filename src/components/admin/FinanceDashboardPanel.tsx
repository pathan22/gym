import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Edit3, Plus, ShieldAlert, Trash2, TrendingDown, TrendingUp, X } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GymCoupon, GymExpense, GymPayment, GymStaff } from "../../types/saas";
import {
  deleteGymExpense,
  fetchGymCoupons,
  fetchGymExpenses,
  saveGymExpense,
} from "../../services/gymService";
import { formatCurrency, formatDateISO } from "../../lib/validation";

interface FinanceDashboardPanelProps {
  gymId: string;
  gymName: string;
  gymSlug: string;
  payments: GymPayment[];
  userUid: string;
  userName: string;
  isSuperAdmin: boolean;
  staffRecord: GymStaff | null;
}

type TimeRange = "all" | "daily" | "weekly" | "monthly" | "yearly";

const EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Staff Salaries",
  "Trainer Salaries",
  "Equipment Purchases",
  "Equipment Maintenance",
  "Marketing",
  "Cleaning",
  "Custom",
];

function extractIsoDate(value: unknown, fallback: string): string {
  if (!value) return fallback;
  if (typeof value === "string") return value.slice(0, 10);
  if (typeof value === "object" && value !== null) {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === "function") {
      return formatDateISO(maybeTs.toDate());
    }
    if (typeof maybeTs.seconds === "number") {
      return formatDateISO(new Date(maybeTs.seconds * 1000));
    }
  }
  return fallback;
}

export const FinanceDashboardPanel: React.FC<FinanceDashboardPanelProps> = ({
  gymId,
  gymName,
  gymSlug,
  payments,
  userUid,
  userName,
  isSuperAdmin,
  staffRecord,
}) => {
  const canViewFinance =
    isSuperAdmin ||
    Boolean(staffRecord?.active && (staffRecord.role === "gym_admin" || staffRecord.role === "manager"));

  const [expenses, setExpenses] = useState<GymExpense[]>([]);
  const [coupons, setCoupons] = useState<GymCoupon[]>([]);
  const [loading, setLoading] = useState(false);

  const [range, setRange] = useState<TimeRange>("monthly");
  const [selectedMonth, setSelectedMonth] = useState("");

  // Expense form
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expTitle, setExpTitle] = useState("");
  const [expCategorySelect, setExpCategorySelect] = useState("Rent");
  const [expCustomCategory, setExpCustomCategory] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(formatDateISO(new Date()));
  const [expStatus, setExpStatus] = useState<"Paid" | "Pending">("Paid");
  const [expVendor, setExpVendor] = useState("");
  const [expNotes, setExpNotes] = useState("");
  const [savingExp, setSavingExp] = useState(false);

  const loadFinanceData = useCallback(async () => {
    if (!canViewFinance) return;
    setLoading(true);
    try {
      const [exp, coup] = await Promise.all([
        fetchGymExpenses(gymId),
        fetchGymCoupons(gymId),
      ]);
      setExpenses(exp);
      setCoupons(coup);
    } catch (err) {
      console.error("Failed loading finance data:", err);
    } finally {
      setLoading(false);
    }
  }, [gymId, canViewFinance]);

  useEffect(() => {
    loadFinanceData();
  }, [loadFinanceData]);

  const todayIso = formatDateISO(new Date());

  const matchesTimeFilter = useCallback(
    (isoDate: string) => {
      if (selectedMonth && !isoDate.startsWith(selectedMonth)) return false;
      if (range === "all") return true;
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      const target = new Date(`${isoDate}T00:00:00`);
      if (Number.isNaN(target.getTime())) return true;
      const diffDays = Math.floor((now.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
      if (range === "daily") return isoDate === todayIso;
      if (range === "weekly") return diffDays >= 0 && diffDays <= 7;
      if (range === "monthly") return diffDays >= 0 && diffDays <= 30;
      if (range === "yearly") return diffDays >= 0 && diffDays <= 365;
      return true;
    },
    [range, selectedMonth, todayIso]
  );

  const scopedPayments = useMemo(() => {
    return payments.filter((p) => {
      const d = extractIsoDate(p.reviewedAt || p.createdAt || p.updatedAt, todayIso);
      return matchesTimeFilter(d);
    });
  }, [payments, matchesTimeFilter, todayIso]);

  const scopedExpenses = useMemo(() => {
    return expenses.filter((e) => matchesTimeFilter(e.expenseDate || todayIso));
  }, [expenses, matchesTimeFilter, todayIso]);

  // Strict financial accuracy: ONLY Approved payments enter Collected Revenue and Net Profit
  const metrics = useMemo(() => {
    const approved = scopedPayments.filter((p) => p.status === "Approved");
    const pending = scopedPayments.filter((p) => p.status === "Pending");
    const outstanding = scopedPayments.filter((p) => p.status === "Outstanding");
    const refunded = scopedPayments.filter((p) => p.status === "Refunded");

    const collectedRevenue = approved.reduce((s, p) => s + (p.amount || 0), 0);
    const pendingRevenue = pending.reduce((s, p) => s + (p.amount || 0), 0);
    const outstandingDues = outstanding.reduce((s, p) => s + (p.amount || 0), 0);
    const totalRefunds = refunded.reduce((s, p) => s + (p.refundAmount ?? p.amount ?? 0), 0);

    const paidExpenses = scopedExpenses
      .filter((e) => e.status === "Paid")
      .reduce((s, e) => s + (e.amount || 0), 0);
    const pendingExpenses = scopedExpenses
      .filter((e) => e.status === "Pending")
      .reduce((s, e) => s + (e.amount || 0), 0);

    const netProfit = collectedRevenue - paidExpenses - totalRefunds;
    const estimatedProfit =
      collectedRevenue + pendingRevenue - (paidExpenses + pendingExpenses) - totalRefunds;

    const totalDiscounts = approved.reduce((s, p) => {
      if (typeof p.couponDiscountAmount === "number") return s + p.couponDiscountAmount;
      if (typeof p.originalAmount === "number" && p.originalAmount > p.amount) {
        return s + (p.originalAmount - p.amount);
      }
      return s;
    }, 0);

    const renewalRevenue = approved
      .filter((p) => p.isRenewal)
      .reduce((s, p) => s + (p.amount || 0), 0);
    const newSalesRevenue = collectedRevenue - renewalRevenue;

    return {
      approvedCount: approved.length,
      pendingCount: pending.length,
      outstandingCount: outstanding.length,
      refundedCount: refunded.length,
      collectedRevenue,
      pendingRevenue,
      outstandingDues,
      totalRefunds,
      paidExpenses,
      pendingExpenses,
      netProfit,
      estimatedProfit,
      totalDiscounts,
      renewalRevenue,
      newSalesRevenue,
    };
  }, [scopedPayments, scopedExpenses]);

  const monthlySeries = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number; expenses: number }>();
    for (const p of payments) {
      if (p.status !== "Approved") continue;
      const month = extractIsoDate(p.reviewedAt || p.createdAt, todayIso).slice(0, 7);
      const curr = map.get(month) || { month, revenue: 0, expenses: 0 };
      curr.revenue += p.amount || 0;
      map.set(month, curr);
    }
    for (const e of expenses) {
      if (e.status !== "Paid") continue;
      const month = (e.expenseDate || todayIso).slice(0, 7);
      const curr = map.get(month) || { month, revenue: 0, expenses: 0 };
      curr.expenses += e.amount || 0;
      map.set(month, curr);
    }
    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);
  }, [payments, expenses, todayIso]);

  const methodBreakdown = useMemo(() => {
    const map = new Map<string, { method: string; total: number; count: number }>();
    for (const p of scopedPayments) {
      if (p.status !== "Approved") continue;
      const key = p.method || "UPI / QR";
      const curr = map.get(key) || { method: key, total: 0, count: 0 };
      curr.total += p.amount || 0;
      curr.count += 1;
      map.set(key, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [scopedPayments]);

  const expenseBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of scopedExpenses) {
      if (e.status !== "Paid") continue;
      map.set(e.category, (map.get(e.category) || 0) + (e.amount || 0));
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [scopedExpenses]);

  const resetExpenseForm = () => {
    setEditingExpenseId(null);
    setExpTitle("");
    setExpCategorySelect("Rent");
    setExpCustomCategory("");
    setExpAmount("");
    setExpDate(todayIso);
    setExpStatus("Paid");
    setExpVendor("");
    setExpNotes("");
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCategory =
      expCategorySelect === "Custom"
        ? expCustomCategory.trim() || "Other"
        : expCategorySelect;
    setSavingExp(true);
    try {
      await saveGymExpense(
        gymId,
        {
          id: editingExpenseId || `exp-${Date.now()}`,
          title: expTitle.trim(),
          category: resolvedCategory,
          amount: Number(expAmount) || 0,
          currency: "INR",
          expenseDate: expDate || todayIso,
          status: expStatus,
          vendor: expVendor.trim(),
          notes: expNotes.trim(),
          createdByUid: userUid,
          createdByName: userName,
        },
        !editingExpenseId
      );
      resetExpenseForm();
      await loadFinanceData();
    } finally {
      setSavingExp(false);
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ["Type", "Date", "Title / Member", "Category / Plan", "Status", "Amount (INR)"],
      ...scopedPayments.map((p) => [
        "Payment",
        extractIsoDate(p.reviewedAt || p.createdAt, todayIso),
        p.memberName,
        `${p.planName}${p.couponCode ? ` (${p.couponCode})` : ""}`,
        p.status,
        String(p.amount),
      ]),
      ...scopedExpenses.map((e) => [
        "Expense",
        e.expenseDate,
        e.title,
        e.category,
        e.status,
        String(-e.amount),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${gymSlug}-finance-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!canViewFinance) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 flex items-center gap-3 text-xs text-rose-200">
        <ShieldAlert className="w-5 h-5 shrink-0 text-rose-400" />
        <span>
          Financial records and profit/loss statements are restricted to Gym Admins and Finance Managers.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-100">
            Business Finance &amp; Profit / Loss
          </h2>
          <p className="text-xs text-zinc-400">
            Real-time P&amp;L for {gymName}. Collected revenue counts verified <strong>Approved</strong> payments only; pending dues remain isolated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
            {(
              [
                { id: "daily", label: "Daily" },
                { id: "weekly", label: "Weekly" },
                { id: "monthly", label: "Monthly" },
                { id: "yearly", label: "Yearly" },
                { id: "all", label: "All" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setRange(opt.id);
                  setSelectedMonth("");
                }}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs cursor-pointer ${
                  range === opt.id && !selectedMonth
                    ? "bg-zinc-800 text-white font-semibold"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Filter by Month"
            className="min-h-[38px] rounded-xl px-2.5 text-xs bg-zinc-900 border border-zinc-800 text-zinc-200"
          />

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            Export P&amp;L CSV
          </button>
        </div>
      </div>

      {/* Primary Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-zinc-400">Collected Revenue (Approved Only)</p>
          <div className="text-2xl sm:text-3xl font-display font-bold tabular-nums text-emerald-400">
            {formatCurrency(metrics.collectedRevenue)}
          </div>
          <p className="text-[11px] text-zinc-400 tabular-nums">
            {metrics.approvedCount} approved · New {formatCurrency(metrics.newSalesRevenue)} · Renewals {formatCurrency(metrics.renewalRevenue)}
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-zinc-400">Paid Expenses &amp; Refunds</p>
          <div className="text-2xl sm:text-3xl font-display font-bold tabular-nums text-rose-400">
            {formatCurrency(metrics.paidExpenses + metrics.totalRefunds)}
          </div>
          <p className="text-[11px] text-zinc-400 tabular-nums">
            Expenses {formatCurrency(metrics.paidExpenses)} · Refunds {formatCurrency(metrics.totalRefunds)} ({metrics.refundedCount})
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-zinc-400 flex items-center gap-1.5">
            {metrics.netProfit >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
            )}
            Net {metrics.netProfit >= 0 ? "Profit" : "Loss"} (Realized)
          </p>
          <div
            className={`text-2xl sm:text-3xl font-display font-bold tabular-nums ${
              metrics.netProfit >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {formatCurrency(metrics.netProfit)}
          </div>
          <p className="text-[11px] text-zinc-400">
            Collected minus Paid Expenses &amp; Refunds
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-zinc-400">Pending &amp; Outstanding (Not Collected)</p>
          <div className="text-2xl sm:text-3xl font-display font-bold tabular-nums text-amber-400">
            {formatCurrency(metrics.pendingRevenue + metrics.outstandingDues)}
          </div>
          <p className="text-[11px] text-zinc-400 tabular-nums">
            {metrics.pendingCount} pending · {metrics.outstandingCount} due · Est. P&amp;L {formatCurrency(metrics.estimatedProfit)}
          </p>
        </div>
      </div>

      {/* Discounts + Monthly Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Monthly Collected Revenue vs Paid Expenses</h3>
            <span className="text-xs text-zinc-400 tabular-nums">
              Discounts Given: {formatCurrency(metrics.totalDiscounts)}
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="month" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                <Bar dataKey="revenue" name="Collected Revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Paid Expenses" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Payment Methods &amp; Categories</h3>
          <div className="space-y-2 text-xs">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">By Payment Method</div>
            {methodBreakdown.length === 0 ? (
              <p className="text-zinc-500">No approved payments in range.</p>
            ) : (
              methodBreakdown.map((m) => (
                <div key={m.method} className="flex justify-between rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2">
                  <span>{m.method} ({m.count})</span>
                  <span className="font-mono tabular-nums text-emerald-400">{formatCurrency(m.total)}</span>
                </div>
              ))
            )}
          </div>
          <div className="space-y-2 text-xs pt-2 border-t border-zinc-800">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">Paid Expenses by Category</div>
            {expenseBreakdown.length === 0 ? (
              <p className="text-zinc-500">No paid expenses in range.</p>
            ) : (
              expenseBreakdown.map((eb) => (
                <div key={eb.category} className="flex justify-between rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2">
                  <span>{eb.category}</span>
                  <span className="font-mono tabular-nums text-rose-400">{formatCurrency(eb.amount)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Expense Management Form & Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSaveExpense}
          className="lg:col-span-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              {editingExpenseId ? "Edit Expense" : "Record Business Expense"}
            </h3>
            {editingExpenseId && (
              <button
                type="button"
                onClick={resetExpenseForm}
                className="text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <input
            type="text"
            required
            value={expTitle}
            onChange={(e) => setExpTitle(e.target.value)}
            placeholder="Expense Title (e.g. Monthly Studio Rent)"
            className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
          />

          <select
            value={expCategorySelect}
            onChange={(e) => setExpCategorySelect(e.target.value)}
            className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {expCategorySelect === "Custom" && (
            <input
              type="text"
              required
              value={expCustomCategory}
              onChange={(e) => setExpCustomCategory(e.target.value)}
              placeholder="Custom Category Name"
              className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            />
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              required
              min={0}
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Amount (INR)"
              className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
            />
            <input
              type="date"
              required
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={expStatus}
              onChange={(e) => setExpStatus(e.target.value as "Paid" | "Pending")}
              className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            >
              <option value="Paid">Paid</option>
              <option value="Pending">Pending Bill</option>
            </select>
            <input
              type="text"
              value={expVendor}
              onChange={(e) => setExpVendor(e.target.value)}
              placeholder="Vendor / Staff Name"
              className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            />
          </div>

          <input
            type="text"
            value={expNotes}
            onChange={(e) => setExpNotes(e.target.value)}
            placeholder="Notes / Invoice ref (optional)"
            className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
          />

          <button
            type="submit"
            disabled={savingExp}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {savingExp ? "Saving..." : editingExpenseId ? "Update Expense" : "Add Expense"}
          </button>
        </form>

        <div className="lg:col-span-8 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 overflow-x-auto">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              Expense Ledger ({scopedExpenses.length})
            </h3>
            <span className="text-xs text-zinc-400 tabular-nums">
              Pending Bills: {formatCurrency(metrics.pendingExpenses)}
            </span>
          </div>

          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {loading && scopedExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-zinc-500">
                    Loading expenses...
                  </td>
                </tr>
              ) : scopedExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-zinc-500">
                    No expenses recorded for this period.
                  </td>
                </tr>
              ) : (
                scopedExpenses.map((exp) => (
                  <tr key={exp.id}>
                    <td className="py-2.5 px-3 tabular-nums text-zinc-400">{exp.expenseDate}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-zinc-100">{exp.title}</div>
                      {exp.vendor && <div className="text-[11px] text-zinc-500">{exp.vendor}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-300">{exp.category}</td>
                    <td className="py-2.5 px-3">
                      <span className={exp.status === "Paid" ? "text-emerald-400 font-semibold" : "text-amber-300 font-semibold"}>
                        {exp.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-300">
                      {formatCurrency(exp.amount, exp.currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExpenseId(exp.id);
                          setExpTitle(exp.title);
                          if (EXPENSE_CATEGORIES.includes(exp.category)) {
                            setExpCategorySelect(exp.category);
                            setExpCustomCategory("");
                          } else {
                            setExpCategorySelect("Custom");
                            setExpCustomCategory(exp.category);
                          }
                          setExpAmount(String(exp.amount));
                          setExpDate(exp.expenseDate);
                          setExpStatus(exp.status);
                          setExpVendor(exp.vendor || "");
                          setExpNotes(exp.notes || "");
                        }}
                        className="p-1.5 text-zinc-300 hover:bg-zinc-800 rounded cursor-pointer"
                        aria-label="Edit expense"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteGymExpense(gymId, exp.id);
                          await loadFinanceData();
                        }}
                        className="p-1.5 text-rose-400 hover:bg-zinc-800 rounded cursor-pointer"
                        aria-label="Delete expense"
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
      </div>

      {/* Coupon Performance Summary */}
      {coupons.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 overflow-x-auto">
          <h3 className="text-sm font-semibold text-white">Coupon Discount Performance</h3>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3 text-right">Uses</th>
                <th className="py-2 px-3 text-right">Total Discounts Given</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {coupons.map((c) => (
                <tr key={c.code}>
                  <td className="py-2 px-3 font-mono font-semibold text-emerald-400">{c.code}</td>
                  <td className="py-2 px-3">{c.name}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{c.usedCount || 0}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-300">
                    {formatCurrency(c.totalDiscountGiven || 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
