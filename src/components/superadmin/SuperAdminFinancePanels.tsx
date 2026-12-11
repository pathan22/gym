import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Plus, Trash2 } from "lucide-react";
import { Gym, PlatformExpense, SaasPaymentRecord } from "../../types/saas";
import { formatCurrency, formatDateISO, sanitizeId } from "../../lib/validation";

interface FinanceMetrics {
  approvedRevenue: number;
  totalExpenses: number;
  netProfit: number;
}

interface PlatformRevenuePanelProps {
  saasPayments: SaasPaymentRecord[];
  allGyms: Gym[];
  metrics: FinanceMetrics;
  onGoToVerification: () => void;
}

export const PlatformRevenuePanel: React.FC<PlatformRevenuePanelProps> = ({
  saasPayments,
  allGyms,
  metrics,
  onGoToVerification,
}) => {
  const approvedPayments = useMemo(
    () => saasPayments.filter((p) => p.status === "Approved"),
    [saasPayments]
  );
  const pendingAmount = useMemo(
    () =>
      saasPayments
        .filter((p) => p.status === "Pending")
        .reduce((s, p) => s + (p.finalAmount || 0), 0),
    [saasPayments]
  );

  const byPlan = useMemo(() => {
    const map = new Map<string, { planName: string; count: number; total: number }>();
    for (const p of approvedPayments) {
      const key = p.planName || p.planId;
      const prev = map.get(key) || { planName: key, count: 0, total: 0 };
      prev.count += 1;
      prev.total += p.finalAmount || 0;
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [approvedPayments]);

  const gymNameMap = useMemo(() => new Map(allGyms.map((g) => [g.id, g.name])), [allGyms]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-white">Platform SaaS Revenue</h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
            Track verified software subscription income received from gym owners (separate from member gym fees).
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToVerification}
          className="min-h-[44px] px-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-semibold cursor-pointer hover:bg-emerald-500/20"
        >
          Review Pending Proofs
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Verified SaaS Revenue</p>
          <p className="font-display text-2xl font-bold text-emerald-400 tabular-nums mt-1">
            {formatCurrency(metrics.approvedRevenue, "INR")}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">{approvedPayments.length} approved invoices</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Pending Review Inflow</p>
          <p className="font-display text-2xl font-bold text-amber-300 tabular-nums mt-1">
            {formatCurrency(pendingAmount, "INR")}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">Awaiting Super Admin approval</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Average Revenue / Payment</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
            {formatCurrency(
              approvedPayments.length ? Math.round(metrics.approvedRevenue / approvedPayments.length) : 0,
              "INR"
            )}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">Across all plans</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Revenue by Plan</h3>
          {byPlan.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">No approved SaaS revenue yet.</p>
          ) : (
            <div className="space-y-2.5">
              {byPlan.map((item) => (
                <div
                  key={item.planName}
                  className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{item.planName}</p>
                    <p className="text-[11px] text-zinc-400">{item.count} approved payments</p>
                  </div>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    {formatCurrency(item.total, "INR")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Verified Revenue Ledger</h3>
          {approvedPayments.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">No verified invoices yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {approvedPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {gymNameMap.get(p.gymId) || p.gymName}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {p.planName} ({p.billingCycle}) · Ref: {p.referenceCode || "Manual"}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatCurrency(p.finalAmount, p.currency)}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {p.verifiedAt ? p.verifiedAt.slice(0, 10) : "Approved"}
                    </p>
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

interface PlatformExpensesPanelProps {
  platformExpenses: PlatformExpense[];
  userUid: string;
  onSaveExpense: (expense: Omit<PlatformExpense, "createdAt" | "updatedAt">) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
}

export const PlatformExpensesPanel: React.FC<PlatformExpensesPanelProps> = ({
  platformExpenses,
  userUid,
  onSaveExpense,
  onDeleteExpense,
}) => {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Cloud & Infrastructure");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => formatDateISO(new Date()));
  const [vendor, setVendor] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">Platform Operating Expenses</h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
          Log Firebase hosting, Gemini API usage, support, and marketing costs to calculate true SaaS net profit.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            setBusy(true);
            try {
              await onSaveExpense({
                id: sanitizeId(`pexp-${Date.now()}`),
                title: title.trim(),
                category,
                amount: Number(amount) || 0,
                currency: "INR",
                expenseDate: date,
                vendor: vendor.trim(),
                status: "Paid",
                notes: notes.trim(),
                createdByUid: userUid,
              });
              setTitle("");
              setAmount("");
              setVendor("");
              setNotes("");
            } finally {
              setBusy(false);
            }
          }}
          className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 text-xs"
        >
          <h3 className="text-sm font-semibold text-white">Record Platform Expense</h3>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Expense Title (e.g. Firebase & Cloud Hosting)"
            className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
            >
              <option value="Cloud & Infrastructure">Cloud &amp; Infrastructure</option>
              <option value="Gemini AI Usage">Gemini AI Usage</option>
              <option value="Support & Operations">Support &amp; Operations</option>
              <option value="Marketing">Marketing</option>
              <option value="Domains & Compliance">Domains &amp; Compliance</option>
            </select>
            <input
              type="number"
              required
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (INR)"
              className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums text-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
            />
            <input
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Vendor (optional)"
              className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
            />
          </div>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {busy ? "Saving..." : "Add Platform Expense"}
          </button>
        </form>

        <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Platform Expense Ledger</h3>
          {platformExpenses.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">No platform expenses logged yet.</p>
          ) : (
            <>
              <div className="md:hidden space-y-2.5">
                {platformExpenses.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{ex.title}</p>
                      <p className="text-[11px] text-zinc-400">
                        {ex.category} · {ex.expenseDate}
                      </p>
                      <p className="font-mono font-bold text-amber-300 mt-1 tabular-nums">
                        {formatCurrency(ex.amount, ex.currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(ex.id)}
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-rose-500/30 text-rose-400 cursor-pointer shrink-0"
                      aria-label={`Delete expense ${ex.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-2.5 pr-4">Expense</th>
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Amount</th>
                      <th className="py-2.5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {platformExpenses.map((ex) => (
                      <tr key={ex.id}>
                        <td className="py-2.5 pr-4">
                          <div className="font-semibold text-white">{ex.title}</div>
                          <div className="text-[11px] text-zinc-400">{ex.category}</div>
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums text-zinc-400">{ex.expenseDate}</td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-amber-300">
                          {formatCurrency(ex.amount, ex.currency)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteExpense(ex.id)}
                            className="p-2 rounded-lg border border-rose-500/30 text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface ProfitLossPanelProps {
  metrics: FinanceMetrics;
  platformExpenses: PlatformExpense[];
  financeChartData: Array<{ name: string; amount: number }>;
}

export const PlatformProfitLossPanel: React.FC<ProfitLossPanelProps> = ({
  metrics,
  platformExpenses,
  financeChartData,
}) => {
  const marginPct =
    metrics.approvedRevenue > 0
      ? Math.round((metrics.netProfit / metrics.approvedRevenue) * 100)
      : 0;

  const expensesByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of platformExpenses) {
      map.set(ex.category, (map.get(ex.category) || 0) + (ex.amount || 0));
    }
    return Array.from(map.entries()).map(([category, amount]) => ({ category, amount }));
  }, [platformExpenses]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">Platform Profit &amp; Loss (P&amp;L)</h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
          Real-time comparison of verified SaaS subscription collections against platform operating costs.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-400">Verified Revenue</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums mt-1">
            {formatCurrency(metrics.approvedRevenue, "INR")}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-400">Operating Expenses</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-amber-300 tabular-nums mt-1">
            {formatCurrency(metrics.totalExpenses, "INR")}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-400">Net Profit</p>
          <p
            className={`font-display text-xl sm:text-2xl font-bold tabular-nums mt-1 ${
              metrics.netProfit >= 0 ? "text-white" : "text-rose-400"
            }`}
          >
            {formatCurrency(metrics.netProfit, "INR")}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-400">Net Margin</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-sky-400 tabular-nums mt-1">
            {marginPct}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Revenue vs Expenses vs Net Profit</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financeChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                <Bar dataKey="amount" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Expense Breakdown by Category</h3>
          {expensesByCategory.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">No expense categories recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {expensesByCategory.map((row) => (
                <div
                  key={row.category}
                  className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs"
                >
                  <span className="text-zinc-200">{row.category}</span>
                  <span className="font-mono font-semibold text-amber-300 tabular-nums">
                    {formatCurrency(row.amount, "INR")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
