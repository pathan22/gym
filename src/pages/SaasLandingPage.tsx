import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Building2,
  Check,
  ChevronDown,
  CreditCard,
  Dumbbell,
  ExternalLink,
  Globe,
  Layers,
  Mail,
  Menu,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  DEFAULT_SAAS_PLANS,
  SAAS_DEMO_TESTIMONIALS,
  SAAS_LANDING_FAQS,
} from "../lib/saasDefaults";
import { fetchSaasPlans, submitPlatformSupportTicket } from "../services/gymService";
import { SaasBillingCycle, SaasPlan } from "../types/saas";
import { formatCurrency, isValidEmail } from "../lib/validation";
import { SafeImage } from "../components/SafeImage";
import saasHeroCommand from "../assets/images/saas_hero_command_1796988809187.jpg";
import saasQrCheckin from "../assets/images/saas_qr_checkin_1796988809370.jpg";
import saasOwnerAnalytics from "../assets/images/saas_owner_analytics_1796988811729.jpg";

export const SaasLandingPage: React.FC = () => {
  const { user, isSuperAdmin } = useAuth();
  const { platformSettings } = useGym();

  const [plans, setPlans] = useState<SaasPlan[]>(DEFAULT_SAAS_PLANS);
  const [billingCycle, setBillingCycle] = useState<SaasBillingCycle>("monthly");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoTab, setDemoTab] = useState<"ops" | "qr" | "site" | "ai">("ops");
  const [openFaqId, setOpenFaqId] = useState<string | null>(SAAS_LANDING_FAQS[0]?.id ?? null);
  const [legalModal, setLegalModal] = useState<"privacy" | "terms" | null>(null);

  // Contact / Support Form
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cGymName, setCGymName] = useState("");
  const [cSubject, setCSubject] = useState("Product Demo & Trial Question");
  const [cMessage, setCMessage] = useState("");
  const [cBusy, setCBusy] = useState(false);
  const [cSuccessId, setCSuccessId] = useState<string | null>(null);
  const [cError, setCError] = useState<string | null>(null);

  useEffect(() => {
    const brand = platformSettings.platformName || "AK Lifting Club";
    document.title = `${brand} — Commercial Gym Management SaaS Platform`;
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

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCError(null);
    setCSuccessId(null);
    if (!cName.trim() || !isValidEmail(cEmail)) {
      setCError("Please enter your name and a valid business email address.");
      return;
    }
    if (cMessage.trim().length < 10) {
      setCError("Please include at least a short message (10+ characters).");
      return;
    }
    setCBusy(true);
    try {
      const id = await submitPlatformSupportTicket({
        source: "landing_contact",
        submitterUid: user?.uid,
        submitterName: cName.trim(),
        submitterEmail: cEmail.trim(),
        submitterPhone: cPhone.trim(),
        gymName: cGymName.trim(),
        subject: cSubject.trim(),
        message: cMessage.trim(),
      });
      setCSuccessId(id);
      setCName("");
      setCEmail("");
      setCPhone("");
      setCGymName("");
      setCMessage("");
    } catch (err) {
      setCError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setCBusy(false);
    }
  };

  const brandName = platformSettings.platformName || "AK Lifting Club";

  const coreFeatures = [
    {
      icon: Users,
      title: "Member Management",
      desc: "Central profiles, start/expiry dates, assigned coaches, body goals, and instant status filters per gym.",
    },
    {
      icon: QrCode,
      title: "QR Attendance",
      desc: "Rotating signed QR passes verified from staff check-in desks with duplicate same-day protection.",
    },
    {
      icon: RefreshCw,
      title: "Membership & Renewals",
      desc: "Automated 30/7/1-day expiry alerts, quick one-tap extensions, and streak-protected renewal flows.",
    },
    {
      icon: CreditCard,
      title: "Payment Management",
      desc: "Members upload UPI screenshots directly to your gym ledger; generate receipts and track pending approvals.",
    },
    {
      icon: Globe,
      title: "Gym Website Builder",
      desc: "Each gym gets its own branded site at /gym/your-slug with custom logo, color palette, themes, trainers, and gallery.",
    },
    {
      icon: BarChart3,
      title: "Finance & Profit/Loss Reports",
      desc: "Separate revenue, expenses, coupon discounts, and net monthly profit across individual or multi-branch clubs.",
    },
    {
      icon: Dumbbell,
      title: "Trainer Management",
      desc: "Dedicated Trainer Portal for assigned clients, custom workout splits, nutrition macro plans, and progress logs.",
    },
    {
      icon: Sparkles,
      title: "AI Fitness Assistant",
      desc: "Member-facing coach guidance grounded in assigned goals, progress history, and optional safety notes.",
    },
    {
      icon: Bot,
      title: "AI Business Assistant",
      desc: "Owner-scoped operational analysis over live collections, expiring members, inactive streaks, and branch metrics.",
    },
    {
      icon: Layers,
      title: "Multi-Branch Management",
      desc: "Expand from 1 studio to multiple locations under one owner login with consolidated cross-branch reporting.",
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-emerald-500/30">
      {/* Maintenance Notice Banner if enabled by Super Admin */}
      {platformSettings.maintenanceMode && (
        <div className="border-b border-amber-500/30 bg-amber-950/40 px-4 py-2 text-center text-xs text-amber-200">
          Scheduled platform maintenance notice active · Support:{" "}
          <span className="font-mono">{platformSettings.supportEmail}</span>
        </div>
      )}

      {/* 3-Zone Header */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="font-display text-lg font-bold tracking-tight text-white">
                {brandName}
              </span>
              <span className="ml-2 hidden sm:inline text-[11px] font-medium text-zinc-400">
                Gym SaaS
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-300">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors whitespace-nowrap">
              How It Works
            </a>
            <Link to="/pricing" className="hover:text-white transition-colors whitespace-nowrap">
              Pricing
            </Link>
            <a href="#about" className="hover:text-white transition-colors whitespace-nowrap">
              About
            </a>
            <a href="#contact" className="hover:text-white transition-colors whitespace-nowrap">
              Contact
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            {isSuperAdmin && (
              <Link
                to="/super-admin"
                className="min-h-[38px] inline-flex items-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
              >
                Super Admin
              </Link>
            )}
            <Link
              to="/login"
              className="min-h-[38px] inline-flex items-center rounded-lg border border-zinc-800 px-3.5 text-xs font-medium text-zinc-200 hover:border-zinc-600 hover:text-white whitespace-nowrap"
            >
              Login
            </Link>
            <Link
              to="/onboarding"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
            >
              Start Free Trial
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-zinc-800 text-zinc-200"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-zinc-800 bg-zinc-950 px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-1 text-sm text-zinc-200">
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-2">
                Features
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-2">
                How It Works
              </a>
              <Link to="/pricing" onClick={() => setMobileMenuOpen(false)} className="py-2">
                SaaS Pricing
              </Link>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="py-2">
                FAQ
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="py-2">
                Contact &amp; Support
              </a>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[42px] inline-flex items-center justify-center rounded-lg border border-zinc-800 text-xs font-medium text-zinc-200"
              >
                Member Login
              </Link>
              <Link
                to="/login?role=owner"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[42px] inline-flex items-center justify-center rounded-lg border border-zinc-800 text-xs font-medium text-zinc-200"
              >
                Gym Owner Login
              </Link>
              <Link
                to="/onboarding"
                onClick={() => setMobileMenuOpen(false)}
                className="col-span-2 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 text-xs font-semibold text-zinc-950"
              >
                Start Free Trial
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              {isSuperAdmin && (
                <Link
                  to="/super-admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="col-span-2 min-h-[40px] inline-flex items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-300"
                >
                  Platform Super Admin
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        {/* HERO SECTION */}
        <section className="pt-12 pb-16 sm:pt-16 lg:pt-24 lg:pb-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Commercial Multi-Tenant Gym Operating System
                </p>
                <h1
                  className="font-display font-bold tracking-tight leading-[1.03] text-white text-balance"
                  style={{ fontSize: "clamp(2.25rem, 4.8vw, 4rem)" }}
                >
                  Launch your gym’s own website, QR desk &amp; billing software in minutes.
                </h1>
                <p className="text-sm sm:text-base lg:text-lg text-zinc-400 leading-relaxed max-w-xl">
                  {brandName} is B2B gym management software built for independent fitness studios and multi-branch clubs. Replace manual registers with rotating QR check-ins, isolated member portals, UPI payment verification, trainer coaching, and P&amp;L reports.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to="/onboarding"
                    className="min-h-[46px] inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
                  >
                    Start Free Trial
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDemoOpen(true)}
                    className="min-h-[46px] inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm font-medium text-zinc-100 hover:border-zinc-500 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 text-emerald-400" />
                    Watch Interactive Demo
                  </button>
                  <Link
                    to="/gym/titan-fitness"
                    className="min-h-[46px] inline-flex items-center gap-1.5 px-3 text-xs font-medium text-zinc-400 hover:text-white underline underline-offset-4 whitespace-nowrap"
                  >
                    View Live Sample Gym Site
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-3 gap-4 border-t border-zinc-800/80 pt-6">
                  <div>
                    <div className="font-display text-2xl font-bold text-white tabular-nums">
                      {platformSettings.defaultTrialDays} Days
                    </div>
                    <div className="text-xs text-zinc-400">Free Owner Trial</div>
                  </div>
                  <div>
                    <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                      ₹499/mo
                    </div>
                    <div className="text-xs text-zinc-400">Starter SaaS Plan</div>
                  </div>
                  <div>
                    <div className="font-display text-2xl font-bold text-white tabular-nums">
                      100%
                    </div>
                    <div className="text-xs text-zinc-400">Tenant Data Isolation</div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <SafeImage
                      src={saasHeroCommand}
                      alt="Gym owner command workstation showing live membership analytics and gym floor"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="border-t border-zinc-800 bg-zinc-950/90 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-zinc-200 font-medium">
                      <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                      Dedicated <span className="font-mono text-emerald-300">/gym/your-brand</span> storefront + private Admin Ops
                    </div>
                    <span className="text-zinc-500 font-mono">Multi-Tenant Cloud</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PLATFORM VISUAL SHOWCASE (QR + ANALYTICS) */}
        <section className="border-t border-zinc-800/80 bg-zinc-900/40 py-14 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden flex flex-col justify-between">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <SafeImage
                  src={saasQrCheckin}
                  alt="Front desk tablet scanning rotating member QR pass on smartphone"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Zero Fake Check-Ins
                </p>
                <h2 className="font-display text-2xl font-bold text-white">
                  Rotating QR Attendance with Instant Expiry Checks
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Members present their dynamic pass while your reception check-in desk verifies gym branch ownership, active membership dates, and prevents duplicate daily logs automatically.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden flex flex-col justify-between">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <SafeImage
                  src={saasOwnerAnalytics}
                  alt="Gym owner reviewing multi-branch revenue and profit reports on tablet"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Built-In P&amp;L Ledger
                </p>
                <h2 className="font-display text-2xl font-bold text-white">
                  Live Profit &amp; Loss, Payment Proofs &amp; Branch Analytics
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Track every UPI membership screenshot, generate itemized receipts, manage equipment or rent expenses, and ask the AI Business Assistant for instant retention priorities.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ALL 10 CORE FEATURES */}
        <section id="features" className="border-t border-zinc-800/80 py-14 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Complete Platform Capabilities
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Everything a modern gym needs in one subscription
              </h2>
              <p className="text-sm sm:text-base text-zinc-400">
                Built specifically for gym owners, branch managers, trainers, and everyday members — without stitching together 5 separate tools.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {coreFeatures.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 sm:p-6 space-y-3 hover:border-zinc-700 transition-colors"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-semibold text-white">{feat.title}</h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS + OWNER BENEFITS */}
        <section id="how-it-works" className="border-t border-zinc-800/80 bg-zinc-900/30 py-14 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  How It Works
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Go from signup to a live gym website &amp; QR front desk in 3 steps
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Zero coding or servers to configure. Your database workspace, public website URL, and staff invite links provision automatically.
                </p>
                <div className="pt-2">
                  <Link
                    to="/onboarding"
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                  >
                    Start Guided Setup
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    step: "01",
                    title: "Create Owner Account & Pick Plan",
                    desc: "Register securely, start a 14-day free trial on Starter, Growth, or Pro, and complete the 5-step gym wizard.",
                  },
                  {
                    step: "02",
                    title: "Customize Storefront & Payments",
                    desc: "Upload your logo, gallery, trainers, membership plans, and your gym’s own UPI/QR account at /gym/your-slug.",
                  },
                  {
                    step: "03",
                    title: "Run Operations & Scale Branches",
                    desc: "Approve member signups, scan rotating QR passes, invite trainers, and track consolidated P&L reports.",
                  },
                ].map((s) => (
                  <div
                    key={s.step}
                    className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-2.5"
                  >
                    <div className="font-mono text-xs font-bold text-emerald-400">STEP {s.step}</div>
                    <h3 className="text-base font-semibold text-white">{s.title}</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">{s.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Owner Benefits Strip */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-white">100% Isolated Tenant Security</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Every gym owner only sees their own members, revenue, and branches. Members never access admin tools or other gyms’ data.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-white">Member Fees Stay Directly Yours</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Your gym’s customer membership payments go directly to your UPI QR or desk ledger — completely separate from platform SaaS billing.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-white">Full Data Portability &amp; Backups</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Export server-verified JSON archives across all tenant collections or restore cloud snapshots anytime.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* PRICING PREVIEW */}
        <section id="pricing" className="border-t border-zinc-800/80 py-14 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Transparent SaaS Pricing
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Simple plans that grow with your gym
                </h2>
                <p className="text-sm text-zinc-400">
                  Start with a free trial today. Upgrade via verified bank/UPI transfer when ready.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1 self-start">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                    billingCycle === "monthly" ? "bg-emerald-500 text-zinc-950" : "text-zinc-300"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("annual")}
                  className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold cursor-pointer ${
                    billingCycle === "annual" ? "bg-emerald-500 text-zinc-950" : "text-zinc-300"
                  }`}
                >
                  Annual (Save ~17%)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
              {plans.map((plan) => {
                const price = billingCycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
                return (
                  <div
                    key={plan.id}
                    className={`rounded-2xl border p-6 flex flex-col justify-between bg-zinc-900/70 ${
                      plan.featured ? "border-emerald-500" : "border-zinc-800"
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xl font-bold text-white">{plan.name}</h3>
                        {plan.featured && (
                          <span className="text-xs font-semibold text-emerald-400">Most Popular</span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 min-h-[32px]">{plan.tagline}</p>

                      <div className="flex items-baseline gap-1.5">
                        <span className="font-display text-4xl font-bold text-white tabular-nums">
                          {formatCurrency(price, plan.currency)}
                        </span>
                        <span className="text-xs text-zinc-400">
                          / {billingCycle === "annual" ? "year" : "month"}
                        </span>
                      </div>

                      <div className="text-xs font-mono text-zinc-300 border-y border-zinc-800 py-2.5 flex items-center justify-between">
                        <span>{plan.maxMembers.toLocaleString()} Members</span>
                        <span>{plan.maxBranches} {plan.maxBranches === 1 ? "Branch" : "Branches"}</span>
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
                      className={`mt-6 min-h-[44px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${
                        plan.featured
                          ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                          : "bg-zinc-800 text-white hover:bg-zinc-700"
                      }`}
                    >
                      Start {plan.trialDays}-Day Free Trial
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>

            <div className="text-center">
              <Link
                to="/pricing"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:underline"
              >
                Compare all SaaS plan limits &amp; features
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* DEMO TESTIMONIALS (CLEARLY LABELED) */}
        <section className="border-t border-zinc-800/80 bg-zinc-900/30 py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Illustrative Gym Use Cases
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Built for real gym workflows
                </h2>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                Sample Demo Profiles (Illustrative)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {SAAS_DEMO_TESTIMONIALS.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="text-xs font-mono text-emerald-400">{t.outcome}</div>
                    <p className="text-sm text-zinc-200 leading-relaxed">“{t.quote}”</p>
                  </div>
                  <div className="border-t border-zinc-800/80 pt-3 text-xs">
                    <div className="font-semibold text-white">{t.authorName}</div>
                    <div className="text-zinc-500">{t.role}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-zinc-800/80 py-14">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Frequently Asked Questions
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Platform, billing &amp; security questions
              </h2>
            </div>

            <div className="space-y-3">
              {SAAS_LANDING_FAQS.map((faq) => {
                const open = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="rounded-xl border border-zinc-800 bg-zinc-900/60">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(open ? null : faq.id)}
                      className="w-full min-h-[48px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-white">{faq.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-zinc-400 shrink-0 transition-transform ${
                          open ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {open && (
                      <div className="px-5 pb-4 text-sm text-zinc-400 leading-relaxed">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ABOUT US + CONTACT & SUPPORT FORM */}
        <section id="about" className="border-t border-zinc-800/80 bg-zinc-900/30 py-14 lg:py-20">
          <div id="contact" className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                About {brandName}
              </p>
              <h2 className="font-display text-3xl font-bold text-white">
                Purpose-built software for fitness entrepreneurs
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                We built {brandName} so gym owners never have to choose between overpriced enterprise software and messy spreadsheets. Every tenant runs on isolated multi-tenant infrastructure with mobile-first workflows for staff, trainers, and members.
              </p>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-3 text-xs">
                <div className="flex items-center gap-2.5 text-zinc-200">
                  <Mail className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Platform Support: {platformSettings.supportEmail}</span>
                </div>
                <div className="flex items-center gap-2.5 text-zinc-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Direct tickets routed to our Super Admin support inbox</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-zinc-800 bg-zinc-950 p-6 sm:p-8 space-y-5">
              <div>
                <h3 className="text-lg font-bold text-white">Contact Sales &amp; Platform Support</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Questions about migrating members, multi-branch pricing, or SaaS billing? Send a ticket below.
                </p>
              </div>

              <form onSubmit={handleContactSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-300">Your Name *</span>
                    <input
                      required
                      type="text"
                      value={cName}
                      onChange={(e) => setCName(e.target.value)}
                      placeholder="Full name"
                      className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 text-sm text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-300">Business Email *</span>
                    <input
                      required
                      type="email"
                      value={cEmail}
                      onChange={(e) => setCEmail(e.target.value)}
                      placeholder="owner@yourgym.com"
                      className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 text-sm text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-300">Phone / WhatsApp</span>
                    <input
                      type="tel"
                      value={cPhone}
                      onChange={(e) => setCPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 text-sm text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-300">Gym / Brand Name</span>
                    <input
                      type="text"
                      value={cGymName}
                      onChange={(e) => setCGymName(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 text-sm text-white"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-zinc-300">Topic</span>
                  <input
                    type="text"
                    required
                    value={cSubject}
                    onChange={(e) => setCSubject(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 text-sm text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-zinc-300">Message *</span>
                  <textarea
                    rows={3}
                    required
                    value={cMessage}
                    onChange={(e) => setCMessage(e.target.value)}
                    placeholder="Tell us about your gym branches, member count, or question..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 text-sm text-white"
                  />
                </label>

                {cError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                    {cError}
                  </div>
                )}
                {cSuccessId && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                    Support request logged (Ticket <span className="font-mono">{cSuccessId}</span>). Our platform team will follow up via email.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={cBusy}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
                >
                  {cBusy ? "Sending..." : "Send Support Request"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-zinc-800 bg-zinc-950 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-emerald-400" />
              <span className="font-display text-base font-bold text-white">{brandName}</span>
            </div>
            <p className="text-xs text-zinc-500">
              © {new Date().getFullYear()} {brandName}. Commercial Gym Management SaaS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-400">
            <Link to="/pricing" className="hover:text-white">
              Pricing
            </Link>
            <Link to="/onboarding" className="hover:text-white">
              Start Free Trial
            </Link>
            <Link to="/login" className="hover:text-white">
              Member &amp; Owner Login
            </Link>
            <Link to="/gym/titan-fitness" className="hover:text-emerald-400">
              Sample Gym Website
            </Link>
            <button
              type="button"
              onClick={() => setLegalModal("privacy")}
              className="hover:text-white cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal("terms")}
              className="hover:text-white cursor-pointer"
            >
              Terms
            </button>
          </div>
        </div>
      </footer>

      {/* INTERACTIVE WATCH DEMO MODAL */}
      {demoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4 sticky top-0 bg-zinc-950 z-10">
              <div>
                <h3 className="text-sm font-bold text-white">{brandName} — Live Platform Walkthrough</h3>
                <p className="text-xs text-zinc-400">Explore each core module before starting your trial</p>
              </div>
              <button
                type="button"
                onClick={() => setDemoOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Close demo modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "ops", label: "Owner Operations & P&L" },
                    { id: "qr", label: "QR Attendance Desk" },
                    { id: "site", label: "Gym Website Builder" },
                    { id: "ai", label: "AI Assistants" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDemoTab(tab.id)}
                    className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                      demoTab === tab.id
                        ? "bg-emerald-500 text-zinc-950"
                        : "border border-zinc-800 bg-zinc-900 text-zinc-300"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {demoTab === "ops" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                  <SafeImage
                    src={saasOwnerAnalytics}
                    alt="Owner P&L demo"
                    className="rounded-lg aspect-[4/3] w-full object-cover"
                  />
                  <div className="space-y-2.5 text-xs">
                    <div className="font-semibold text-sm text-white">Isolated Owner Dashboard (/admin)</div>
                    <p className="text-zinc-400 leading-relaxed">
                      Approve UPI payment screenshots, send renewal alerts, compare monthly net profit across your branches, and manage your SaaS subscription in one place.
                    </p>
                    <Link
                      to="/onboarding"
                      onClick={() => setDemoOpen(false)}
                      className="inline-flex items-center gap-1 text-emerald-400 font-semibold hover:underline"
                    >
                      Launch your own gym workspace →
                    </Link>
                  </div>
                </div>
              )}

              {demoTab === "qr" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                  <SafeImage
                    src={saasQrCheckin}
                    alt="QR attendance desk verification demo"
                    className="rounded-lg aspect-[4/3] w-full object-cover"
                  />
                  <div className="space-y-2.5 text-xs">
                    <div className="font-semibold text-sm text-white">Authorized Check-In Desk Verification</div>
                    <p className="text-zinc-400 leading-relaxed">
                      Every member receives a dynamic signed pass inside `/member`. Staff verify member identity, branch eligibility, plan expiry, and prevent same-day duplicates in real time without browser camera prompts.
                    </p>
                  </div>
                </div>
              )}

              {demoTab === "site" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                  <SafeImage
                    src={saasHeroCommand}
                    alt="Website builder demo"
                    className="rounded-lg aspect-[4/3] w-full object-cover"
                  />
                  <div className="space-y-2.5 text-xs">
                    <div className="font-semibold text-sm text-white">Dedicated Storefront (/gym/your-slug)</div>
                    <p className="text-zinc-400 leading-relaxed">
                      Upload your logo, favicon, hero banner, gallery, trainers, offers, and membership plans with draft vs published workflow.
                    </p>
                    <Link
                      to="/gym/titan-fitness"
                      onClick={() => setDemoOpen(false)}
                      className="inline-flex items-center gap-1 text-emerald-400 font-semibold hover:underline"
                    >
                      Inspect live sample gym website →
                    </Link>
                  </div>
                </div>
              )}

              {demoTab === "ai" && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-3 text-xs">
                  <div className="font-semibold text-sm text-white flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-emerald-400" />
                    Dual AI Assistants (Member Fitness + Admin Business)
                  </div>
                  <p className="text-zinc-400 leading-relaxed">
                    Members get non-medical workout &amp; nutrition guidance synced with their assigned coach plans, while owners get read-only operational briefings over real revenue, expenses, and expiring passes.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRIVACY / TERMS MODAL */}
      {legalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {legalModal === "privacy" ? "Privacy & Tenant Data Policy" : "SaaS Terms of Service"}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="text-xs text-zinc-400 space-y-2.5 leading-relaxed">
              {legalModal === "privacy" ? (
                <>
                  <p>
                    Every gym tenant registered on {brandName} stores its operational records under an isolated tenant namespace enforced by database security rules and verified API authentication.
                  </p>
                  <p>
                    Gym member records, attendance logs, and customer UPI payment proofs are accessible only to authorized staff and the respective member. Platform support inquiries are stored strictly for customer service follow-up.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Gym owners receive a {platformSettings.defaultTrialDays}-day trial workspace upon onboarding. Paid SaaS subscription periods activate only upon verified payment confirmation.
                  </p>
                  <p>
                    Gym owners retain 100% ownership of their member lists and financial exports and may download full JSON archives or close their tenant workspace at any time.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
