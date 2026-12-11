import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Building2, Check, ShieldCheck, X } from "lucide-react";
import { DEFAULT_SAAS_PLANS } from "../lib/saasDefaults";
import { fetchSaasPlans } from "../services/gymService";
import { useGym } from "../contexts/GymContext";
import { SaasBillingCycle, SaasPlan } from "../types/saas";
import { formatCurrency } from "../lib/validation";

export const SaasPricingPage: React.FC = () => {
  const { platformSettings } = useGym();
  const [plans, setPlans] = useState<SaasPlan[]>(DEFAULT_SAAS_PLANS);
  const [billingCycle, setBillingCycle] = useState<SaasBillingCycle>("monthly");

  useEffect(() => {
    const brand = platformSettings.platformName || "AK Lifting Club";
    document.title = `Pricing — ${brand} Gym Management SaaS`;
  }, [platformSettings.platformName]);

  useEffect(() => {
    let active = true;
    fetchSaasPlans(false).then((list) => {
      if (active && list.length > 0) setPlans(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const brandName = platformSettings.platformName || "AK Lifting Club";

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <Link to="/" className="flex items-center gap-2 text-xs font-medium text-zinc-300 hover:text-white min-w-0">
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="truncate">Back to {brandName}</span>
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/login?role=owner"
              className="min-h-[40px] inline-flex items-center rounded-lg border border-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:border-zinc-600 whitespace-nowrap"
            >
              Owner Login
            </Link>
            <Link
              to="/onboarding"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap"
            >
              Start Trial
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Building2 className="h-4 w-4" />
              SaaS Subscription Plans
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
              Choose the plan built for your gym size
            </h1>
            <p className="text-sm sm:text-base text-zinc-400">
              Every plan begins with a free trial workspace. SaaS coupons can be validated inside Gym Owner Onboarding or your Admin Billing screen.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1 self-start">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold cursor-pointer ${
                billingCycle === "monthly" ? "bg-emerald-500 text-zinc-950" : "text-zinc-300"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("annual")}
              className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold cursor-pointer ${
                billingCycle === "annual" ? "bg-emerald-500 text-zinc-950" : "text-zinc-300"
              }`}
            >
              Annual Billing
            </button>
          </div>
        </div>

        {/* Plan Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const price = billingCycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl border p-6 flex flex-col justify-between bg-zinc-900/70 ${
                  plan.featured ? "border-emerald-500" : "border-zinc-800"
                }`}
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-bold text-white">{plan.name}</h2>
                    {plan.featured && (
                      <span className="text-xs font-semibold text-emerald-400">Recommended</span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400">{plan.tagline}</p>

                  <div className="flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold text-white tabular-nums">
                      {formatCurrency(price, plan.currency)}
                    </span>
                    <span className="text-xs text-zinc-400">
                      / {billingCycle === "annual" ? "year" : "month"}
                    </span>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs space-y-1.5 tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Member Limit</span>
                      <span className="font-semibold text-white">{plan.maxMembers.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Gym Branches</span>
                      <span className="font-semibold text-white">{plan.maxBranches}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Monthly AI Credits</span>
                      <span className="font-semibold text-white">{plan.aiMonthlyLimit.toLocaleString()}</span>
                    </div>
                  </div>

                  <ul className="space-y-2.5">
                    {plan.features.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-zinc-200">
                        <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to={`/onboarding?plan=${encodeURIComponent(plan.id)}&billing=${billingCycle}`}
                  className={`mt-6 min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl text-xs font-semibold ${
                    plan.featured
                      ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                      : "bg-zinc-800 text-white hover:bg-zinc-700"
                  }`}
                >
                  Start {plan.trialDays}-Day Free Trial
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Comparison Table */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="py-4 px-5">SaaS Capability</th>
                {plans.map((p) => (
                  <th key={p.id} className="py-4 px-5 text-white font-semibold">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              <tr>
                <td className="py-3.5 px-5 text-zinc-300">Free Trial Period</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-3.5 px-5 tabular-nums">
                    {p.trialDays} Days
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3.5 px-5 text-zinc-300">Active Members Limit</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-3.5 px-5 tabular-nums">
                    {p.maxMembers.toLocaleString()}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3.5 px-5 text-zinc-300">Authorized Branches</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-3.5 px-5 tabular-nums">
                    {p.maxBranches}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3.5 px-5 text-zinc-300">Custom Website Builder (/gym/slug)</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-3.5 px-5">
                    {p.websiteBuilderEnabled ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <X className="h-4 w-4 text-zinc-600" />
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3.5 px-5 text-zinc-300">Multi-Branch Combined Analytics</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-3.5 px-5">
                    {p.multiBranchEnabled ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <X className="h-4 w-4 text-zinc-600" />
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3.5 px-5 text-zinc-300">Finance &amp; Profit/Loss Reports</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-3.5 px-5">
                    {p.financeReportsEnabled ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <X className="h-4 w-4 text-zinc-600" />
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3.5 px-5 text-zinc-300">AI Fitness &amp; Business Assistants</td>
                {plans.map((p) => (
                  <td key={p.id} className="py-3.5 px-5 tabular-nums">
                    {p.aiAssistantEnabled ? `${p.aiMonthlyLimit.toLocaleString()} / mo` : "Disabled"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Billing Separation Note */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 text-xs text-zinc-300 max-w-2xl">
            <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-white">
                SaaS Billing vs. Gym Member Billing Separation
              </p>
              <p className="mt-1 text-zinc-400 leading-relaxed">
                Payments shown here are strictly for your gym’s {brandName} software subscription. Paid subscription periods activate only after trial initiation or Super Admin verification of your payment reference. Member membership dues flow directly to your own gym’s UPI/bank accounts.
              </p>
            </div>
          </div>
          <Link
            to="/onboarding"
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 shrink-0"
          >
            Create Gym Workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </main>
    </div>
  );
};
