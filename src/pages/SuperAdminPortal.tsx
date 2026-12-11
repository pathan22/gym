import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  ExternalLink,
  Eye,
  GitBranch,
  History,
  LayoutDashboard,
  Layers,
  Megaphone,
  Menu,
  MessageSquare,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Tag,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth, formatFirebaseAuthError } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  EnterpriseTenantConfig,
  Gym,
  GymApprovalStatus,
  GymSubscriptionStatus,
  GymSubscriptionTier,
  PlatformAdminRecord,
  PlatformAuditLog,
  PlatformExpense,
  PlatformSettings,
  PlatformSupportTicket,
  SaasCoupon,
  SaasPaymentRecord,
  SaasPlan,
  SaasSubscription,
  SaasSubscriptionState,
  TenantDeploymentMode,
  UserAccount,
} from "../types/saas";
import {
  addPlatformAdmin,
  createGymWithDefaults,
  deletePlatformExpense,
  deleteSaasCoupon,
  deleteSaasPlan,
  fetchAllGymOwnersForSuperAdmin,
  fetchAllGymsForSuperAdmin,
  fetchAllPlatformExpenses,
  fetchAllSaasCoupons,
  fetchAllSaasPaymentsForSuperAdmin,
  fetchAllSaasSubscriptionsForSuperAdmin,
  fetchAllSupportTickets,
  fetchPlatformAdmins,
  fetchPlatformAuditLogs,
  fetchPlatformHealthStatus,
  fetchPlatformSettings,
  fetchSaasPlans,
  rejectSaasPayment,
  removePlatformAdmin,
  savePlatformExpense,
  savePlatformSettings,
  saveSaasCoupon,
  saveSaasPlan,
  secureDeleteClosedGym,
  seedDefaultSaasPlansIfEmpty,
  updateGymSettings,
  updateSaasSubscriptionBySuperAdmin,
  updateSupportTicket,
  verifyAndApproveSaasPayment,
  writePlatformAuditLog,
} from "../services/gymService";
import { DEFAULT_PLATFORM_SETTINGS } from "../lib/defaultGymData";
import { DEFAULT_SAAS_PLANS } from "../lib/saasDefaults";
import { resolveTenantDeployment } from "../lib/tenantAdapter";
import {
  addDaysFromDateISO,
  daysUntilISO,
  formatCurrency,
  formatDateISO,
  sanitizeId,
  sanitizeSlug,
} from "../lib/validation";
import { db } from "../firebase";
import { AuthModal } from "../components/AuthModal";
import {
  formatReadableDate,
  SuperAdminNavGroup,
  SuperAdminRuntimeHealth,
  SuperAdminSection,
  toTimestampMs,
} from "../components/superadmin/superAdminTypes";
import { SuperAdminQrSettingsPanel } from "../components/superadmin/SuperAdminQrAndSettingsPanels";
import {
  PlatformExpensesPanel,
  PlatformProfitLossPanel,
  PlatformRevenuePanel,
} from "../components/superadmin/SuperAdminFinancePanels";
import {
  BroadcastsPanel,
  MultiGymAccountsPanel,
  SecurityAndSetupPanel,
  StaffPermissionsPanel,
} from "../components/superadmin/SuperAdminOpsAndSetupPanels";
import {
  PendingApprovalsPanel,
  RenewalsExpirationsPanel,
} from "../components/superadmin/SuperAdminApprovalsAndRenewalsPanels";

const CHART_COLORS = ["#10b981", "#38bdf8", "#f59e0b", "#a78bfa", "#f43f5e"];

export const SuperAdminPortal: React.FC = () => {
  const { user, isSuperAdmin, resendVerificationEmail, reloadUser, signOut } = useAuth();
  const { reloadGymData } = useGym();

  const [section, setSection] = useState<SuperAdminSection>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  const [authError, setAuthError] = useState("");

  // Core SaaS Datasets
  const [allGyms, setAllGyms] = useState<Gym[]>([]);
  const [owners, setOwners] = useState<UserAccount[]>([]);
  const [platformAdmins, setPlatformAdmins] = useState<PlatformAdminRecord[]>([]);
  const [saasPlans, setSaasPlans] = useState<SaasPlan[]>(DEFAULT_SAAS_PLANS);
  const [subscriptions, setSubscriptions] = useState<SaasSubscription[]>([]);
  const [coupons, setCoupons] = useState<SaasCoupon[]>([]);
  const [saasPayments, setSaasPayments] = useState<SaasPaymentRecord[]>([]);
  const [platformExpenses, setPlatformExpenses] = useState<PlatformExpense[]>([]);
  const [supportTickets, setSupportTickets] = useState<PlatformSupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditLog[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [loading, setLoading] = useState(false);

  // Filters & Feedback
  const [tenantSearch, setTenantSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending_review" | GymSubscriptionStatus>("all");
  const [ownerSearch, setOwnerSearch] = useState("");
  const [subFilter, setSubFilter] = useState<"all" | SaasSubscriptionState>("all");
  const [ticketFilter, setTicketFilter] = useState<"all" | PlatformSupportTicket["status"]>("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [tenantNotice, setTenantNotice] = useState("");
  const [tenantError, setTenantError] = useState("");

  // Inspect Drawer & Enterprise/Delete Modals
  const [inspectGym, setInspectGym] = useState<Gym | null>(null);
  const [enterpriseModalGym, setEnterpriseModalGym] = useState<Gym | null>(null);
  const [entMode, setEntMode] = useState<TenantDeploymentMode>("shared_saas");
  const [entProjectId, setEntProjectId] = useState("");
  const [entDbId, setEntDbId] = useState("");
  const [entDomain, setEntDomain] = useState("");
  const [entSaving, setEntSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [confirmDeleteGym, setConfirmDeleteGym] = useState<Gym | null>(null);

  // Manual Gym Provisioning Form
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [tier, setTier] = useState<GymSubscriptionTier>("growth");
  const [creating, setCreating] = useState(false);

  // SaaS Plan Editor
  const [editingPlan, setEditingPlan] = useState<SaasPlan | null>(null);
  const [planFeaturesText, setPlanFeaturesText] = useState("");
  const [planSaving, setPlanSaving] = useState(false);

  // SaaS Coupon Editor
  const [couponCode, setCouponCode] = useState("");
  const [couponName, setCouponName] = useState("");
  const [couponType, setCouponType] = useState<"percent" | "fixed">("percent");
  const [couponVal, setCouponVal] = useState("20");
  const [couponExpiry, setCouponExpiry] = useState("");
  const [couponMaxRedemptions, setCouponMaxRedemptions] = useState("100");
  const [couponActive, setCouponActive] = useState(true);
  const [couponBusy, setCouponBusy] = useState(false);

  // SaaS Payment Proof Review + Rejection Modal
  const [proofPayment, setProofPayment] = useState<SaasPaymentRecord | null>(null);
  const [rejectingPayment, setRejectingPayment] = useState<SaasPaymentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [paymentActionBusy, setPaymentActionBusy] = useState(false);

  // Support Ticket Notes
  const [ticketNotesById, setTicketNotesById] = useState<Record<string, string>>({});

  // Settings & Health
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [health, setHealth] = useState<SuperAdminRuntimeHealth | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const checkHealth = useCallback(async () => {
    setCheckingHealth(true);
    let apiOk = false;
    let aiConfigured = false;
    let firestoreOk = false;
    const details = await fetchPlatformHealthStatus();
    if (details) {
      apiOk = details.status === "ok";
      aiConfigured = Boolean(details.aiConfigured);
    }
    try {
      await getDoc(doc(db, "test", "connection"));
      firestoreOk = true;
    } catch {
      firestoreOk = false;
    }
    setHealth({
      apiOk,
      aiConfigured,
      firestoreOk,
      checkedAt: new Date().toLocaleTimeString(),
      details,
    });
    setCheckingHealth(false);
  }, []);

  const loadData = useCallback(async () => {
    if (!user || !user.emailVerified || !isSuperAdmin) return;
    setLoading(true);
    try {
      await seedDefaultSaasPlansIfEmpty().catch(() => 0);
      const [
        gymsList,
        ownersList,
        adminsList,
        plansList,
        subsList,
        couponsList,
        paysList,
        expensesList,
        ticketsList,
        logsList,
        platSettings,
      ] = await Promise.all([
        fetchAllGymsForSuperAdmin(),
        fetchAllGymOwnersForSuperAdmin().catch(() => []),
        fetchPlatformAdmins().catch(() => []),
        fetchSaasPlans(true),
        fetchAllSaasSubscriptionsForSuperAdmin().catch(() => []),
        fetchAllSaasCoupons().catch(() => []),
        fetchAllSaasPaymentsForSuperAdmin().catch(() => []),
        fetchAllPlatformExpenses().catch(() => []),
        fetchAllSupportTickets().catch(() => []),
        fetchPlatformAuditLogs().catch(() => []),
        fetchPlatformSettings(),
      ]);
      setAllGyms(gymsList);
      setOwners(ownersList);
      setPlatformAdmins(adminsList);
      setSaasPlans(plansList);
      setSubscriptions(subsList);
      setCoupons(couponsList);
      setSaasPayments(paysList);
      setPlatformExpenses(expensesList);
      setSupportTickets(ticketsList);
      setAuditLogs(logsList);
      setSettings(platSettings);
    } catch (err) {
      console.error("Super admin load failed:", err);
    } finally {
      setLoading(false);
    }
  }, [user, isSuperAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (isSuperAdmin && user?.emailVerified) {
      checkHealth();
    }
  }, [isSuperAdmin, user?.emailVerified, checkHealth]);

  // Derived KPI Metrics
  const pendingGyms = useMemo(
    () => allGyms.filter((g) => g.approvalStatus === "pending_review"),
    [allGyms]
  );
  const pendingPayments = useMemo(
    () => saasPayments.filter((p) => p.status === "Pending"),
    [saasPayments]
  );
  const pendingReviewCount = pendingGyms.length;
  const pendingPaymentsCount = pendingPayments.length;
  const openTicketsCount = useMemo(
    () => supportTickets.filter((t) => t.status === "New" || t.status === "In Progress").length,
    [supportTickets]
  );

  const metrics = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.status === "active");
    const trialSubs = subscriptions.filter((s) => s.status === "trial");
    const expiredOrSuspended = subscriptions.filter(
      (s) => s.status === "expired" || s.status === "suspended" || s.status === "past_due"
    );
    const mrr = activeSubs.reduce((sum, s) => {
      const monthlyEq =
        s.billingCycle === "annual" ? Math.round((s.priceAmount || 0) / 12) : s.priceAmount || 0;
      return sum + monthlyEq;
    }, 0);
    const thirtyDaysAgo = Date.now() - 30 * 86_400_000;
    const newReg30d = allGyms.filter((g) => toTimestampMs(g.createdAt) >= thirtyDaysAgo).length;
    const upcomingRenewals = subscriptions.filter((s) => {
      const end = s.currentPeriodEnd || s.trialEndsAt;
      const days = daysUntilISO(end);
      return days !== null && days >= 0 && days <= 14;
    }).length;
    const approvedRevenue = saasPayments
      .filter((p) => p.status === "Approved")
      .reduce((sum, p) => sum + (p.finalAmount || 0), 0);
    const totalExpenses = platformExpenses
      .filter((e) => e.status === "Paid")
      .reduce((sum, e) => sum + (e.amount || 0), 0);

    return {
      totalGyms: allGyms.length,
      activeSubscriptions: activeSubs.length,
      trialAccounts: trialSubs.length,
      expiredSuspended: expiredOrSuspended.length,
      mrr,
      pendingApprovals: pendingReviewCount + pendingPaymentsCount,
      newReg30d,
      upcomingRenewals,
      approvedRevenue,
      totalExpenses,
      netProfit: approvedRevenue - totalExpenses,
    };
  }, [allGyms, subscriptions, saasPayments, platformExpenses, pendingReviewCount, pendingPaymentsCount]);

  // Filtered Views
  const filteredGyms = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    return allGyms.filter((g) => {
      if (statusFilter === "pending_review") {
        if (g.approvalStatus !== "pending_review") return false;
      } else if (statusFilter !== "all" && g.subscriptionStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.slug.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q) ||
        (g.city || "").toLowerCase().includes(q) ||
        (g.ownerName || "").toLowerCase().includes(q) ||
        (g.ownerEmail || "").toLowerCase().includes(q) ||
        (g.branchName || "").toLowerCase().includes(q)
      );
    });
  }, [allGyms, tenantSearch, statusFilter]);

  const ownerGymCounts = useMemo(() => {
    const map = new Map<string, Gym[]>();
    for (const g of allGyms) {
      const list = map.get(g.ownerUid) || [];
      list.push(g);
      map.set(g.ownerUid, list);
    }
    return map;
  }, [allGyms]);

  const filteredOwners = useMemo(() => {
    const q = ownerSearch.trim().toLowerCase();
    return owners.filter((o) => {
      const ownsGyms = (ownerGymCounts.get(o.uid)?.length || 0) > 0;
      if (o.role !== "gym_owner" && !ownsGyms) return false;
      if (!q) return true;
      return (
        (o.displayName || "").toLowerCase().includes(q) ||
        (o.phone || "").toLowerCase().includes(q) ||
        o.uid.toLowerCase().includes(q) ||
        (o.primaryGymId || "").toLowerCase().includes(q)
      );
    });
  }, [owners, ownerSearch, ownerGymCounts]);

  const filteredSubs = useMemo(() => {
    if (subFilter === "all") return subscriptions;
    return subscriptions.filter((s) => s.status === subFilter);
  }, [subscriptions, subFilter]);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === "all") return supportTickets;
    return supportTickets.filter((t) => t.status === ticketFilter);
  }, [supportTickets, ticketFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.targetId.toLowerCase().includes(q) ||
        (a.actorEmail || "").toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  // Chart Datasets
  const tierChartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of allGyms) {
      const key = g.subscriptionTier || "starter";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([k, count]) => ({
      name: k.charAt(0).toUpperCase() + k.slice(1),
      count,
    }));
  }, [allGyms]);

  const statusPieData = useMemo(() => {
    return [
      { name: "Active", value: allGyms.filter((g) => g.subscriptionStatus === "active").length },
      { name: "Trial", value: allGyms.filter((g) => g.subscriptionStatus === "trial").length },
      { name: "Suspended", value: allGyms.filter((g) => g.subscriptionStatus === "suspended").length },
      { name: "Archived", value: allGyms.filter((g) => g.subscriptionStatus === "closed").length },
    ].filter((d) => d.value > 0);
  }, [allGyms]);

  const financeChartData = useMemo(
    () => [
      { name: "Verified Revenue", amount: metrics.approvedRevenue },
      { name: "Platform Expenses", amount: metrics.totalExpenses },
      { name: "Net Profit", amount: Math.max(0, metrics.netProfit) },
    ],
    [metrics]
  );

  // Action Handlers
  const handleApprovalUpdate = async (gym: Gym, nextApproval: GymApprovalStatus) => {
    if (!user) return;
    setTenantError("");
    setTenantNotice("");
    try {
      await updateGymSettings(gym.id, {
        approvalStatus: nextApproval,
        ...(nextApproval === "rejected" ? { subscriptionStatus: "suspended" } : {}),
      });
      await writePlatformAuditLog({
        action: `gym_${nextApproval}`,
        actorUid: user.uid,
        actorEmail: user.email || "",
        actorName: user.displayName || "Super Admin",
        targetType: "gym",
        targetId: gym.id,
        summary: `Updated "${gym.name}" review status to ${nextApproval}.`,
      });
      setTenantNotice(`Updated "${gym.name}" review status to ${nextApproval.replace("_", " ")}.`);
      await loadData();
      await reloadGymData();
    } catch (err) {
      setTenantError(err instanceof Error ? err.message : "Failed updating approval status.");
    }
  };

  const handleLifecycleUpdate = async (gym: Gym, nextStatus: GymSubscriptionStatus) => {
    if (!user) return;
    setTenantError("");
    setTenantNotice("");
    try {
      await updateGymSettings(gym.id, {
        subscriptionStatus: nextStatus,
        ...(nextStatus === "closed" ? { closedAt: new Date().toISOString() } : {}),
      });
      await writePlatformAuditLog({
        action: `gym_status_${nextStatus}`,
        actorUid: user.uid,
        actorEmail: user.email || "",
        actorName: user.displayName || "Super Admin",
        targetType: "gym",
        targetId: gym.id,
        summary: `Changed "${gym.name}" lifecycle status to ${nextStatus}.`,
      });
      setTenantNotice(`Updated "${gym.name}" subscription status to ${nextStatus}.`);
      await loadData();
      await reloadGymData();
    } catch (err) {
      setTenantError(err instanceof Error ? err.message : "Failed updating subscription status.");
    }
  };

  const handleSaveSettings = async (next: PlatformSettings) => {
    await savePlatformSettings(next);
    await reloadGymData();
    setSettingsSaved(true);
    setTenantNotice("Platform configuration saved live.");
    setTimeout(() => setSettingsSaved(false), 3000);
    await loadData();
  };

  const handleApproveSaasPayment = async (pay: SaasPaymentRecord, plan: SaasPlan | undefined) => {
    if (!user) return;
    setPaymentActionBusy(true);
    setTenantError("");
    try {
      await verifyAndApproveSaasPayment(
        pay,
        plan,
        user.uid,
        user.displayName || "Super Admin"
      );
      setTenantNotice(`Verified payment & activated subscription for "${pay.gymName}".`);
      await loadData();
    } catch (err) {
      setTenantError(err instanceof Error ? err.message : "Failed approving SaaS payment.");
    } finally {
      setPaymentActionBusy(false);
    }
  };

  const openEnterpriseModal = (gym: Gym) => {
    setEnterpriseModalGym(gym);
    setEntMode(gym.enterpriseConfig?.mode || "shared_saas");
    setEntProjectId(gym.enterpriseConfig?.dedicatedProjectId || "");
    setEntDbId(gym.enterpriseConfig?.dedicatedDatabaseId || "");
    setEntDomain(gym.enterpriseConfig?.customDomain || "");
  };

  // Auth Gates
  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <Shield className="w-10 h-10 text-emerald-400 mx-auto" />
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-wider text-emerald-400">
              AK Lifting Club
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">Platform Super Admin</h1>
          </div>
          <p className="text-sm text-zinc-400">
            Sign in with your verified Super Admin account (<span className="font-mono text-zinc-200 break-all">pathanadil2004@gmail.com</span>) to manage gyms, subscriptions, billing QR, and platform revenue.
          </p>
          <button
            onClick={() => setAuthModalOpen(true)}
            className="min-h-[46px] w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold hover:bg-emerald-400 cursor-pointer"
          >
            Sign In as Super Admin
          </button>
          <Link to="/" className="block text-xs text-zinc-400 hover:underline">
            Return to AK Lifting Club Home
          </Link>
        </div>
        <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      </div>
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <h1 className="font-display text-2xl font-bold text-amber-300">Verify Email</h1>
          <p className="text-sm text-zinc-300">
            Please verify <span className="break-all font-medium">{user.email}</span> to access AK Lifting Club Super Admin controls.
          </p>
          {authNotice && <p className="text-xs text-emerald-400">{authNotice}</p>}
          {authError && <p className="text-xs text-rose-400">{authError}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={async () => {
                setAuthError("");
                const u = await reloadUser();
                if (!u?.emailVerified) setAuthError("Not verified yet.");
              }}
              className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer px-4"
            >
              I Verified — Refresh
            </button>
            <button
              onClick={async () => {
                try {
                  await resendVerificationEmail();
                  setAuthNotice("Verification email sent.");
                } catch (err) {
                  setAuthError(formatFirebaseAuthError(err));
                }
              }}
              className="min-h-[44px] px-4 rounded-xl border border-zinc-700 text-xs cursor-pointer"
            >
              Resend
            </button>
          </div>
          <button onClick={signOut} className="text-xs text-zinc-400 hover:text-white cursor-pointer">
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <Shield className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="font-display text-2xl font-bold">Super Admin Access Restricted</h1>
          <p className="text-sm text-zinc-400">
            AK Lifting Club platform governance is restricted to authorized Super Administrators.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link
              to="/admin"
              className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold"
            >
              Go to Gym Workspace
            </Link>
            <Link
              to="/"
              className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl border border-zinc-700 text-xs"
            >
              Platform Home
            </Link>
            <button
              onClick={signOut}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-800 text-xs text-zinc-400 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navGroups: SuperAdminNavGroup[] = [
    {
      group: "OVERVIEW",
      items: [
        {
          id: "overview",
          label: "Overview Dashboard",
          shortDesc: "KPIs, quick actions, health & recent activity",
          icon: LayoutDashboard,
        },
        {
          id: "analytics",
          label: "Platform Analytics",
          shortDesc: "Tier distribution, lifecycle & revenue charts",
          icon: BarChart3,
        },
      ],
    },
    {
      group: "GYM MANAGEMENT",
      items: [
        {
          id: "gyms",
          label: "All Gyms",
          shortDesc: "Create, search, inspect, suspend & configure gyms",
          icon: Building2,
        },
        {
          id: "multi_gym",
          label: "Multi-Gym Accounts",
          shortDesc: "Branches grouped by gym owner & plan limits",
          icon: GitBranch,
        },
        {
          id: "approvals",
          label: "Pending Approvals",
          shortDesc: "Review new gyms & pending payment proofs",
          icon: UserCheck,
          badge: metrics.pendingApprovals || undefined,
        },
        {
          id: "owners",
          label: "Gym Owners",
          shortDesc: "Directory of registered gym owner accounts",
          icon: Users,
        },
      ],
    },
    {
      group: "SAAS BUSINESS",
      items: [
        {
          id: "plans",
          label: "Subscription Plans",
          shortDesc: "Edit Starter, Growth & Pro pricing & quotas",
          icon: Layers,
        },
        {
          id: "subscriptions",
          label: "Active Subscriptions",
          shortDesc: "Manage trial & paid gym software plans",
          icon: Activity,
        },
        {
          id: "renewals",
          label: "Renewals & Expirations",
          shortDesc: "Expiring within 14d & lapsed renewals queue",
          icon: Clock,
          badge: metrics.upcomingRenewals || undefined,
        },
        {
          id: "coupons",
          label: "Coupons & Offers",
          shortDesc: "Create & manage SaaS promo discount codes",
          icon: Tag,
        },
      ],
    },
    {
      group: "PAYMENTS & FINANCE",
      items: [
        {
          id: "payments",
          label: "Payment Verification",
          shortDesc: "Verify UTR proofs & activate owner plans",
          icon: CreditCard,
          badge: pendingPaymentsCount || undefined,
        },
        {
          id: "revenue",
          label: "Platform Revenue",
          shortDesc: "Verified SaaS inflows broken down by plan",
          icon: Wallet,
        },
        {
          id: "expenses",
          label: "Platform Expenses",
          shortDesc: "Log hosting, AI & operations costs",
          icon: Receipt,
        },
        {
          id: "pnl",
          label: "Profit & Loss",
          shortDesc: "Net SaaS profit & operating margin",
          icon: TrendingUp,
        },
        {
          id: "qr_settings",
          label: "Payment Settings & My QR",
          shortDesc: "Manage /static/qr.png, UPI ID & checkout preview",
          icon: QrCode,
        },
      ],
    },
    {
      group: "SUPPORT",
      items: [
        {
          id: "support",
          label: "Support Requests",
          shortDesc: "Respond to owner & landing support tickets",
          icon: MessageSquare,
          badge: openTicketsCount || undefined,
        },
        {
          id: "broadcasts",
          label: "Notices & Broadcasts",
          shortDesc: "Maintenance notice & owner billing alerts",
          icon: Megaphone,
        },
      ],
    },
    {
      group: "SYSTEM",
      items: [
        {
          id: "staff",
          label: "Staff & Permissions",
          shortDesc: "Manage delegated platform Super Admins",
          icon: ShieldCheck,
        },
        {
          id: "audit",
          label: "Audit Logs",
          shortDesc: "Immutable log of governance actions",
          icon: History,
        },
        {
          id: "security_health",
          label: "Security & System Health",
          shortDesc: "Live API, Firestore & isolation status",
          icon: Shield,
        },
        {
          id: "settings",
          label: "Platform Settings",
          shortDesc: "Brand name, support email & trial defaults",
          icon: Settings,
        },
        {
          id: "setup_guide",
          label: "Setup & Deployment Guide",
          shortDesc: "Environment coordinates & launch checklist",
          icon: BookOpen,
        },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const activeNavItem = allNavItems.find((n) => n.id === section) || allNavItems[0];

  const selectSection = (next: SuperAdminSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  const brandName = settings.platformName || "AK Lifting Club";

  const renderSidebarNav = () => (
    <div className="space-y-4">
      {navGroups.map((group) => (
        <div key={group.group} className="space-y-1">
          <p className="px-3 text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-500">
            {group.group}
          </p>
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  className={`min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left ${
                    active
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 font-mono text-[10px] font-bold text-amber-300 tabular-nums shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col lg:flex-row overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 bg-zinc-900 border-r border-zinc-800 p-4 flex-col justify-between max-h-screen sticky top-0">
        <div className="flex flex-col min-h-0 space-y-5">
          <div className="px-2 pt-1 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-white truncate">{brandName}</p>
                <p className="text-[11px] text-zinc-400 truncate">Super Admin Control Center</p>
              </div>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto pr-1">{renderSidebarNav()}</nav>
        </div>

        <div className="pt-4 border-t border-zinc-800 space-y-1.5 text-xs shrink-0">
          <Link
            to="/"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-zinc-300 hover:bg-zinc-800"
          >
            <span>SaaS Storefront</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <Link
            to="/pricing"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-zinc-300 hover:bg-zinc-800"
          >
            <span>Public Pricing</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            onClick={signOut}
            className="w-full text-left px-3 py-2 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-80 max-w-[85vw] bg-zinc-900 border-r border-zinc-800 p-4 flex flex-col justify-between z-10 overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1 pb-2 border-b border-zinc-800">
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-display text-base font-bold text-white truncate">{brandName}</p>
                    <p className="text-[11px] text-zinc-400">Super Admin</p>
                  </div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-300 rounded-xl border border-zinc-800 cursor-pointer"
                  aria-label="Close navigation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderSidebarNav()}
            </div>
            <div className="pt-4 mt-4 border-t border-zinc-800 space-y-1.5 text-xs">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-zinc-300 hover:bg-zinc-800"
              >
                SaaS Storefront
              </Link>
              <Link
                to="/pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-zinc-300 hover:bg-zinc-800"
              >
                Public Pricing
              </Link>
              <button
                onClick={signOut}
                className="w-full text-left px-3 py-2.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 min-h-[64px] border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-3 sm:px-6 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 cursor-pointer shrink-0"
              aria-label="Open Super Admin navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-400 truncate hidden sm:block">
                {brandName} Governance
              </p>
              <p className="text-sm font-semibold text-white truncate">{activeNavItem.label}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadData()}
              disabled={loading}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 px-3 text-xs text-zinc-200 hover:bg-zinc-900 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Link
              to="/"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <span className="hidden xs:inline">Storefront</span>
              <span className="xs:hidden">Home</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {tenantNotice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300 flex items-center justify-between gap-2">
              <span>{tenantNotice}</span>
              <button
                type="button"
                onClick={() => setTenantNotice("")}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {tenantError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300 flex items-center justify-between gap-2">
              <span>{tenantError}</span>
              <button
                type="button"
                onClick={() => setTenantError("")}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* OVERVIEW DASHBOARD */}
          {section === "overview" && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg sm:text-xl font-bold text-white">
                    {brandName} Control Center
                  </h1>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                    Monitor gyms, approve SaaS payments, manage your platform UPI QR, and track net profit in one place.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => selectSection("approvals")}
                    className="min-h-[42px] px-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    Pending Approvals ({metrics.pendingApprovals})
                  </button>
                  <button
                    type="button"
                    onClick={() => selectSection("qr_settings")}
                    className="min-h-[42px] px-3.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Configure My QR
                  </button>
                  <button
                    type="button"
                    onClick={() => selectSection("gyms")}
                    className="min-h-[42px] px-3.5 rounded-xl border border-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                  >
                    Manage Gyms
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Total Gyms</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1">{metrics.totalGyms}</p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Active Subscriptions</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-emerald-400">
                    {metrics.activeSubscriptions}
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Trial Accounts</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-sky-400">
                    {metrics.trialAccounts}
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Expired / Suspended</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-rose-400">
                    {metrics.expiredSuspended}
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Estimated MRR</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-emerald-400">
                    {formatCurrency(metrics.mrr, "INR")}
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Pending Approvals</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-amber-300">
                    {metrics.pendingApprovals}
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">New Gyms (30d)</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1">{metrics.newReg30d}</p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Renewals (14d)</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-sky-400">
                    {metrics.upcomingRenewals}
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Net SaaS Profit</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-emerald-400">
                    {formatCurrency(metrics.netProfit, "INR")}
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                  <p className="text-xs text-zinc-400">Open Support Tickets</p>
                  <p className="font-display text-2xl font-bold tabular-nums mt-1 text-amber-300">
                    {openTicketsCount}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-emerald-400" />
                      <h2 className="text-sm font-semibold">Platform Health Check</h2>
                    </div>
                    <button
                      type="button"
                      onClick={checkHealth}
                      disabled={checkingHealth}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin" : ""}`} />
                      Re-check
                    </button>
                  </div>
                  {health && (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                        <span className="text-zinc-300">Express API Server</span>
                        <span className={health.apiOk ? "text-emerald-400 font-semibold" : "text-rose-400 font-semibold"}>
                          {health.apiOk ? "Operational" : "Unreachable"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                        <span className="text-zinc-300">Google Gemini AI Backend</span>
                        <span className={health.aiConfigured ? "text-emerald-400 font-semibold" : "text-amber-300 font-semibold"}>
                          {health.aiConfigured ? "Key Configured" : "Missing GEMINI_API_KEY"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                        <span className="text-zinc-300">Cloud Firestore Connection</span>
                        <span className={health.firestoreOk ? "text-emerald-400 font-semibold" : "text-rose-400 font-semibold"}>
                          {health.firestoreOk ? "Connected" : "Error"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                        <span className="text-zinc-300">Payment QR Asset (/static/qr.png)</span>
                        <span
                          className={
                            health.details?.qrAssetPresent
                              ? "text-emerald-400 font-semibold"
                              : "text-amber-300 font-semibold"
                          }
                        >
                          {health.details?.qrAssetPresent ? "Verified" : "Missing"}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500">Last verified: {health.checkedAt}</p>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Recent Platform Audit Trail</h2>
                    <button
                      type="button"
                      onClick={() => selectSection("audit")}
                      className="text-xs text-emerald-400 hover:underline cursor-pointer"
                    >
                      View all logs
                    </button>
                  </div>
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-6 text-center">No audit events recorded yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {auditLogs.slice(0, 6).map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-white">{log.summary}</p>
                            <p className="text-[11px] text-zinc-400 mt-0.5 font-mono truncate">
                              {log.action} · {log.actorEmail || log.actorName || log.actorUid}
                            </p>
                          </div>
                          <span className="text-[11px] text-zinc-500 shrink-0 tabular-nums">
                            {formatReadableDate(log.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PLATFORM ANALYTICS */}
          {section === "analytics" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">Platform Analytics</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Visual breakdown of gym plans, subscription lifecycles, and SaaS financial performance.
                </p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white">Gyms by SaaS Tier</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={tierChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                        <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                        <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white">SaaS Revenue vs Platform Expenses (INR)</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={financeChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                        <YAxis stroke="#71717a" fontSize={11} />
                        <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                        <Bar dataKey="amount" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-12 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white">Tenant Lifecycle Breakdown</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={statusPieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={90}
                          label
                        >
                          {statusPieData.map((_, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ALL GYMS */}
          {section === "gyms" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">All Gyms Directory</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Provision managed gyms, approve new signups, switch lifecycle states, inspect tenant metadata, or purge archived gyms.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!name.trim()) return;
                  setCreating(true);
                  try {
                    const slug = sanitizeSlug(name);
                    const id = sanitizeId(`${slug}-${Date.now().toString().slice(-4)}`);
                    await createGymWithDefaults({
                      id,
                      name: name.trim(),
                      slug,
                      city: city.trim() || "India",
                      ownerUid: user.uid,
                      ownerName: user.displayName || "Admin",
                      ownerEmail: user.email || "",
                      subscriptionTier: tier,
                      subscriptionStatus: "active",
                    });
                    setName("");
                    setCity("");
                    setTenantNotice(`Provisioned gym "${name.trim()}" cleanly.`);
                    await loadData();
                    await reloadGymData();
                  } finally {
                    setCreating(false);
                  }
                }}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
              >
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  Provision Demo or Managed Gym Tenant
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Gym Name (e.g. Iron Peak Studio)"
                    className="min-h-[44px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                  />
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City / Location"
                    className="min-h-[44px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                  />
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value as GymSubscriptionTier)}
                    className="min-h-[44px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                  >
                    <option value="starter">Starter Tier</option>
                    <option value="growth">Growth Tier</option>
                    <option value="enterprise">Enterprise Tier</option>
                  </select>
                  <button
                    type="submit"
                    disabled={creating}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    {creating ? "Creating..." : "Create Gym"}
                  </button>
                </div>
              </form>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tenantSearch}
                    onChange={(e) => setTenantSearch(e.target.value)}
                    placeholder="Search gyms by name, slug, branch, city, or owner email..."
                    className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 text-xs text-zinc-100"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "pending_review", label: `Pending Review (${pendingReviewCount})` },
                      { id: "active", label: "Active" },
                      { id: "trial", label: "Trial" },
                      { id: "suspended", label: "Suspended" },
                      { id: "closed", label: "Archived" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs cursor-pointer border whitespace-nowrap ${
                        statusFilter === st.id
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold"
                          : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {filteredGyms.map((g) => {
                  const dep = resolveTenantDeployment(g);
                  const approval = g.approvalStatus || "approved";
                  return (
                    <div
                      key={g.id}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-white text-sm truncate">{g.name}</p>
                          <p className="font-mono text-[11px] text-emerald-400 truncate">/gym/{g.slug}</p>
                          <p className="text-zinc-400 truncate">{g.branchName || g.city}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                            approval === "pending_review"
                              ? "bg-amber-500/15 text-amber-300"
                              : approval === "rejected"
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          {approval.replace("_", " ")}
                        </span>
                      </div>

                      <div className="text-zinc-400 space-y-0.5">
                        <p className="text-zinc-200 truncate">
                          Owner: {g.ownerName || "Owner"} ({g.ownerEmail || g.ownerUid})
                        </p>
                        <p className="text-[11px]">
                          {dep.usesDedicatedProject ? "Dedicated Enterprise" : "Shared SaaS"} · Created{" "}
                          {formatReadableDate(g.createdAt)}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={g.subscriptionTier}
                          onChange={async (e) => {
                            await updateGymSettings(g.id, {
                              subscriptionTier: e.target.value as GymSubscriptionTier,
                            });
                            await loadData();
                          }}
                          className="min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 text-xs capitalize"
                        >
                          <option value="starter">Starter</option>
                          <option value="growth">Growth</option>
                          <option value="enterprise">Enterprise</option>
                        </select>
                        <select
                          value={g.subscriptionStatus}
                          onChange={(e) => handleLifecycleUpdate(g, e.target.value as GymSubscriptionStatus)}
                          className="min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 text-xs capitalize"
                        >
                          <option value="active">Active</option>
                          <option value="trial">Trial</option>
                          <option value="suspended">Suspended</option>
                          <option value="closed">Archived</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {approval !== "approved" && (
                          <button
                            type="button"
                            onClick={() => handleApprovalUpdate(g, "approved")}
                            className="min-h-[40px] px-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {approval !== "rejected" && (
                          <button
                            type="button"
                            onClick={() => handleApprovalUpdate(g, "rejected")}
                            className="min-h-[40px] px-3 rounded-xl border border-rose-500/30 text-rose-300 cursor-pointer"
                          >
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectGym(g)}
                          className="min-h-[40px] px-3 rounded-xl border border-zinc-700 text-zinc-200 cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => openEnterpriseModal(g)}
                          className="min-h-[40px] px-3 rounded-xl border border-zinc-700 text-zinc-200 cursor-pointer"
                        >
                          Deploy
                        </button>
                        <Link
                          to={`/gym/${g.slug}`}
                          className="min-h-[40px] inline-flex items-center px-3 rounded-xl border border-zinc-700 text-emerald-300"
                        >
                          Site
                        </Link>
                        {g.subscriptionStatus === "closed" && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGym(g)}
                            disabled={deletingId === g.id}
                            className="min-h-[40px] px-3 rounded-xl border border-rose-500/30 text-rose-400 cursor-pointer"
                          >
                            Purge
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3.5 px-4">Gym Name &amp; URL</th>
                      <th className="py-3.5 px-4">Owner &amp; Created</th>
                      <th className="py-3.5 px-4">Tier &amp; Approval</th>
                      <th className="py-3.5 px-4">Lifecycle</th>
                      <th className="py-3.5 px-4 text-right">Governance Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredGyms.map((g) => {
                      const dep = resolveTenantDeployment(g);
                      const approval = g.approvalStatus || "approved";
                      return (
                        <tr key={g.id}>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-white">{g.name}</div>
                            <div className="text-[11px] font-mono text-emerald-400">/gym/{g.slug}</div>
                            <div className="text-[11px] text-zinc-500">{g.branchName || g.city}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="text-zinc-200 font-medium">{g.ownerName || "Owner"}</div>
                            <div className="text-zinc-400">{g.ownerEmail || g.ownerUid}</div>
                            <div className="text-[11px] text-zinc-500 tabular-nums">
                              {formatReadableDate(g.createdAt)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 space-y-1.5">
                            <select
                              value={g.subscriptionTier}
                              onChange={async (e) => {
                                await updateGymSettings(g.id, {
                                  subscriptionTier: e.target.value as GymSubscriptionTier,
                                });
                                await loadData();
                              }}
                              className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs capitalize"
                            >
                              <option value="starter">Starter</option>
                              <option value="growth">Growth</option>
                              <option value="enterprise">Enterprise</option>
                            </select>
                            <div className="text-[11px]">
                              <span
                                className={
                                  approval === "pending_review"
                                    ? "text-amber-300 font-semibold"
                                    : approval === "rejected"
                                      ? "text-rose-300 font-semibold"
                                      : "text-emerald-400 font-semibold"
                                }
                              >
                                {approval.replace("_", " ")}
                              </span>{" "}
                              · <span className="text-zinc-500">{dep.usesDedicatedProject ? "Dedicated" : "Shared"}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <select
                              value={g.subscriptionStatus}
                              onChange={(e) => handleLifecycleUpdate(g, e.target.value as GymSubscriptionStatus)}
                              className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs capitalize"
                            >
                              <option value="active">Active</option>
                              <option value="trial">Trial</option>
                              <option value="suspended">Suspended</option>
                              <option value="closed">Archived</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {approval !== "approved" && (
                              <button
                                type="button"
                                onClick={() => handleApprovalUpdate(g, "approved")}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {approval !== "rejected" && (
                              <button
                                type="button"
                                onClick={() => handleApprovalUpdate(g, "rejected")}
                                className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setInspectGym(g)}
                              className="px-2.5 py-1.5 rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 inline mr-1 text-emerald-400" />
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() => openEnterpriseModal(g)}
                              className="px-2.5 py-1.5 rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                              <Database className="w-3.5 h-3.5 inline mr-1 text-sky-400" />
                              Deploy
                            </button>
                            <Link
                              to={`/gym/${g.slug}`}
                              className="inline-block px-2.5 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                            >
                              Site
                            </Link>
                            {g.subscriptionStatus === "closed" && (
                              <button
                                onClick={() => setConfirmDeleteGym(g)}
                                disabled={deletingId === g.id}
                                className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MULTI-GYM ACCOUNTS */}
          {section === "multi_gym" && (
            <MultiGymAccountsPanel
              allGyms={allGyms}
              owners={owners}
              subscriptions={subscriptions}
              onInspectGym={(g) => setInspectGym(g)}
            />
          )}

          {/* PENDING APPROVALS QUEUE */}
          {section === "approvals" && (
            <PendingApprovalsPanel
              pendingGyms={pendingGyms}
              pendingPayments={pendingPayments}
              saasPlans={saasPlans}
              busy={paymentActionBusy}
              onApproveGym={handleApprovalUpdate}
              onInspectGym={(g) => setInspectGym(g)}
              onApprovePayment={handleApproveSaasPayment}
              onRejectPayment={(pay) => {
                setRejectingPayment(pay);
                setRejectReason("");
              }}
              onViewProof={(pay) => setProofPayment(pay)}
            />
          )}

          {/* GYM OWNERS DIRECTORY */}
          {section === "owners" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">Gym Owners Directory</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  All registered gym owner accounts and the active branches linked to each owner profile.
                </p>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ownerSearch}
                    onChange={(e) => setOwnerSearch(e.target.value)}
                    placeholder="Search gym owners by name, phone, UID, or primary gymId..."
                    className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 text-xs"
                  />
                </div>
                <span className="text-xs text-zinc-400 tabular-nums">
                  {filteredOwners.length} registered gym owners
                </span>
              </div>

              <div className="md:hidden space-y-3">
                {filteredOwners.map((owner) => {
                  const ownerGyms = ownerGymCounts.get(owner.uid) || [];
                  return (
                    <div
                      key={owner.uid}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2 text-xs"
                    >
                      <p className="font-semibold text-white text-sm">{owner.displayName || "Gym Owner"}</p>
                      <p className="font-mono text-[11px] text-zinc-500 break-all">{owner.uid}</p>
                      <p className="text-zinc-300">Phone: {owner.phone || "—"}</p>
                      <p className="text-zinc-400">Joined: {formatReadableDate(owner.createdAt)}</p>
                      <div className="pt-2 border-t border-zinc-800">
                        {ownerGyms.length === 0 ? (
                          <span className="text-zinc-500">Onboarding not completed</span>
                        ) : (
                          <div className="space-y-1">
                            {ownerGyms.map((g) => (
                              <div key={g.id} className="text-zinc-200">
                                {g.name} <span className="text-emerald-400 font-mono">(/gym/{g.slug})</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3.5 px-4">Owner Name &amp; UID</th>
                      <th className="py-3.5 px-4">Phone</th>
                      <th className="py-3.5 px-4">Owned Gyms</th>
                      <th className="py-3.5 px-4">Registered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredOwners.map((owner) => {
                      const ownerGyms = ownerGymCounts.get(owner.uid) || [];
                      return (
                        <tr key={owner.uid}>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-white">{owner.displayName || "Gym Owner"}</div>
                            <div className="font-mono text-[11px] text-zinc-500">{owner.uid}</div>
                          </td>
                          <td className="py-3.5 px-4 text-zinc-300 tabular-nums">{owner.phone || "—"}</td>
                          <td className="py-3.5 px-4">
                            {ownerGyms.length === 0 ? (
                              <span className="text-zinc-500">Onboarding not completed</span>
                            ) : (
                              <div className="space-y-1">
                                {ownerGyms.map((g) => (
                                  <div key={g.id} className="text-zinc-200">
                                    {g.name} <span className="text-zinc-500 font-mono">(/gym/{g.slug})</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-zinc-400 tabular-nums">
                            {formatReadableDate(owner.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SAAS PLANS CRUD */}
          {section === "plans" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-white">Commercial SaaS Plans</h2>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                    Live plans appear on /pricing, landing page, onboarding wizard, and gym owner SaaS billing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlan({
                      id: `plan-${Date.now().toString(36)}`,
                      tierKey: "growth",
                      name: "New SaaS Plan",
                      tagline: "Commercial plan for gyms",
                      monthlyPrice: 1499,
                      annualPrice: 14990,
                      currency: "INR",
                      trialDays: 14,
                      maxMembers: 500,
                      maxBranches: 2,
                      aiMonthlyLimit: 500,
                      websiteBuilderEnabled: true,
                      multiBranchEnabled: true,
                      financeReportsEnabled: true,
                      aiAssistantEnabled: true,
                      features: ["Branded gym website", "Check-in attendance desk", "UPI billing proof tracking"],
                      featured: false,
                      active: true,
                      sortOrder: saasPlans.length + 1,
                    });
                    setPlanFeaturesText("Branded gym website\nCheck-in attendance desk\nUPI billing proof tracking");
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create SaaS Plan
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {saasPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className={`rounded-2xl border p-5 space-y-4 ${
                      plan.featured ? "border-emerald-500/40 bg-zinc-900" : "border-zinc-800 bg-zinc-900"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-white truncate">{plan.name}</p>
                        <p className="text-[11px] font-mono text-zinc-400">
                          {plan.id} · {plan.tierKey} · {plan.active ? "Active" : "Hidden"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPlan(plan);
                            setPlanFeaturesText((plan.features || []).join("\n"));
                          }}
                          className="min-h-[36px] px-3 rounded-lg border border-zinc-700 text-xs text-zinc-200 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSaasPlan(plan.id);
                            await loadData();
                          }}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-rose-500/30 text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-400">{plan.tagline}</p>
                    <div className="grid grid-cols-2 gap-2 text-xs rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                      <div>
                        <span className="text-zinc-500">Monthly</span>
                        <p className="font-mono font-bold text-emerald-400 tabular-nums">
                          {formatCurrency(plan.monthlyPrice, plan.currency)}
                        </p>
                      </div>
                      <div>
                        <span className="text-zinc-500">Annual</span>
                        <p className="font-mono font-bold text-emerald-400 tabular-nums">
                          {formatCurrency(plan.annualPrice, plan.currency)}
                        </p>
                      </div>
                    </div>
                    <div className="text-xs text-zinc-300 space-y-1 tabular-nums">
                      <p>Members limit: {plan.maxMembers.toLocaleString("en-IN")}</p>
                      <p>Branches limit: {plan.maxBranches}</p>
                      <p>AI credits/mo: {plan.aiMonthlyLimit.toLocaleString("en-IN")}</p>
                    </div>
                  </div>
                ))}
              </div>

              {editingPlan && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPlanSaving(true);
                    try {
                      await saveSaasPlan({
                        ...editingPlan,
                        features: planFeaturesText
                          .split("\n")
                          .map((l) => l.trim())
                          .filter(Boolean),
                      });
                      setEditingPlan(null);
                      setTenantNotice(`Saved SaaS plan "${editingPlan.name}".`);
                      await loadData();
                    } finally {
                      setPlanSaving(false);
                    }
                  }}
                  className="bg-zinc-900 border border-emerald-500/40 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">Edit Plan: {editingPlan.name}</h3>
                    <button
                      type="button"
                      onClick={() => setEditingPlan(null)}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-zinc-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1">
                      <span className="text-zinc-400">Plan Name</span>
                      <input
                        required
                        value={editingPlan.name}
                        onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Tier Key</span>
                      <select
                        value={editingPlan.tierKey}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, tierKey: e.target.value as GymSubscriptionTier })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                      >
                        <option value="starter">starter</option>
                        <option value="growth">growth</option>
                        <option value="enterprise">enterprise</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Trial Days</span>
                      <input
                        type="number"
                        value={editingPlan.trialDays}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, trialDays: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Monthly Price (INR)</span>
                      <input
                        type="number"
                        value={editingPlan.monthlyPrice}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, monthlyPrice: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Annual Price (INR)</span>
                      <input
                        type="number"
                        value={editingPlan.annualPrice}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, annualPrice: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Sort Order</span>
                      <input
                        type="number"
                        value={editingPlan.sortOrder}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, sortOrder: Number(e.target.value) || 1 })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Max Members</span>
                      <input
                        type="number"
                        value={editingPlan.maxMembers}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, maxMembers: Number(e.target.value) || 50 })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">Max Branches</span>
                      <input
                        type="number"
                        value={editingPlan.maxBranches}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, maxBranches: Number(e.target.value) || 1 })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-zinc-400">AI Monthly Credits</span>
                      <input
                        type="number"
                        value={editingPlan.aiMonthlyLimit}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, aiMonthlyLimit: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                      />
                    </label>
                  </div>

                  <input
                    value={editingPlan.tagline}
                    onChange={(e) => setEditingPlan({ ...editingPlan, tagline: e.target.value })}
                    placeholder="Plan tagline"
                    className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                  />

                  <textarea
                    rows={4}
                    value={planFeaturesText}
                    onChange={(e) => setPlanFeaturesText(e.target.value)}
                    placeholder="One feature per line"
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 p-3"
                  />

                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingPlan.websiteBuilderEnabled}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, websiteBuilderEnabled: e.target.checked })
                        }
                      />
                      Website Builder
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingPlan.multiBranchEnabled}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, multiBranchEnabled: e.target.checked })
                        }
                      />
                      Multi-Branch
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingPlan.financeReportsEnabled}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, financeReportsEnabled: e.target.checked })
                        }
                      />
                      Finance &amp; P&amp;L
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingPlan.aiAssistantEnabled}
                        onChange={(e) =>
                          setEditingPlan({ ...editingPlan, aiAssistantEnabled: e.target.checked })
                        }
                      />
                      AI Assistant
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(editingPlan.featured)}
                        onChange={(e) => setEditingPlan({ ...editingPlan, featured: e.target.checked })}
                      />
                      Featured Plan
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={editingPlan.active}
                        onChange={(e) => setEditingPlan({ ...editingPlan, active: e.target.checked })}
                      />
                      Visible / Active
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={planSaving}
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                  >
                    {planSaving ? "Saving Plan..." : "Save SaaS Plan"}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ACTIVE SUBSCRIPTIONS */}
          {section === "subscriptions" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">Active SaaS Subscriptions</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Switch gym software tiers, grant trial extensions, activate paid billing periods, or suspend lapsed gyms.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {(["all", "active", "trial", "pending_verification", "expired", "suspended"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setSubFilter(f)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs border cursor-pointer capitalize ${
                      subFilter === f
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400"
                    }`}
                  >
                    {f.replace("_", " ")}
                  </button>
                ))}
              </div>

              <div className="md:hidden space-y-3">
                {filteredSubs.map((sub) => (
                  <div
                    key={sub.gymId}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{sub.gymName}</p>
                        <p className="text-zinc-400 truncate">{sub.ownerEmail || sub.ownerUid}</p>
                      </div>
                      <span
                        className={`font-semibold capitalize shrink-0 ${
                          sub.status === "active"
                            ? "text-emerald-400"
                            : sub.status === "trial"
                              ? "text-sky-400"
                              : sub.status === "pending_verification"
                                ? "text-amber-300"
                                : "text-rose-400"
                        }`}
                      >
                        {sub.status.replace("_", " ")}
                      </span>
                    </div>
                    <select
                      value={sub.planId}
                      onChange={async (e) => {
                        const nextPlan = saasPlans.find((p) => p.id === e.target.value);
                        if (!nextPlan) return;
                        await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                          planId: nextPlan.id,
                          planName: nextPlan.name,
                          tierKey: nextPlan.tierKey,
                          priceAmount:
                            sub.billingCycle === "annual" ? nextPlan.annualPrice : nextPlan.monthlyPrice,
                          maxMembers: nextPlan.maxMembers,
                          maxBranches: nextPlan.maxBranches,
                          aiMonthlyLimit: nextPlan.aiMonthlyLimit,
                        });
                        await loadData();
                      }}
                      className="w-full min-h-[40px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs"
                    >
                      {saasPlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-between text-zinc-400 tabular-nums">
                      <span className="font-mono text-emerald-400">
                        {formatCurrency(sub.priceAmount, sub.currency)} ({sub.billingCycle})
                      </span>
                      <span>Ends: {sub.currentPeriodEnd || sub.trialEndsAt || "—"}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                            status: "trial",
                            trialEndsAt: addDaysFromDateISO(sub.trialEndsAt, 14),
                          });
                          await loadData();
                        }}
                        className="min-h-[40px] px-3 rounded-xl border border-sky-500/30 text-sky-300 cursor-pointer"
                      >
                        +14d Trial
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                            status: "active",
                            currentPeriodStart: formatDateISO(new Date()),
                            currentPeriodEnd: addDaysFromDateISO(
                              undefined,
                              sub.billingCycle === "annual" ? 365 : 30
                            ),
                          });
                          await loadData();
                        }}
                        className="min-h-[40px] flex-1 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                            status: sub.status === "suspended" ? "expired" : "suspended",
                          });
                          await loadData();
                        }}
                        className="min-h-[40px] px-3 rounded-xl border border-rose-500/30 text-rose-300 cursor-pointer"
                      >
                        {sub.status === "suspended" ? "Mark Expired" : "Suspend"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3.5 px-4">Gym &amp; Owner</th>
                      <th className="py-3.5 px-4">Plan &amp; Price</th>
                      <th className="py-3.5 px-4">Status &amp; Period End</th>
                      <th className="py-3.5 px-4 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredSubs.map((sub) => (
                      <tr key={sub.gymId}>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-white">{sub.gymName}</div>
                          <div className="text-zinc-400">{sub.ownerEmail || sub.ownerUid}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={sub.planId}
                            onChange={async (e) => {
                              const nextPlan = saasPlans.find((p) => p.id === e.target.value);
                              if (!nextPlan) return;
                              await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                                planId: nextPlan.id,
                                planName: nextPlan.name,
                                tierKey: nextPlan.tierKey,
                                priceAmount:
                                  sub.billingCycle === "annual" ? nextPlan.annualPrice : nextPlan.monthlyPrice,
                                maxMembers: nextPlan.maxMembers,
                                maxBranches: nextPlan.maxBranches,
                                aiMonthlyLimit: nextPlan.aiMonthlyLimit,
                              });
                              await loadData();
                            }}
                            className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            {saasPlans.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <div className="font-mono text-[11px] text-emerald-400 mt-1 tabular-nums">
                            {formatCurrency(sub.priceAmount, sub.currency)} ({sub.billingCycle})
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`font-semibold capitalize ${
                              sub.status === "active"
                                ? "text-emerald-400"
                                : sub.status === "trial"
                                  ? "text-sky-400"
                                  : sub.status === "pending_verification"
                                    ? "text-amber-300"
                                    : "text-rose-400"
                            }`}
                          >
                            {sub.status.replace("_", " ")}
                          </span>
                          <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                            Ends: {sub.currentPeriodEnd || sub.trialEndsAt || "—"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                                status: "trial",
                                trialEndsAt: addDaysFromDateISO(sub.trialEndsAt, 14),
                              });
                              await loadData();
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-sky-500/30 text-sky-300 cursor-pointer"
                          >
                            +14d Trial
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                                status: "active",
                                currentPeriodStart: formatDateISO(new Date()),
                                currentPeriodEnd: addDaysFromDateISO(
                                  undefined,
                                  sub.billingCycle === "annual" ? 365 : 30
                                ),
                              });
                              await loadData();
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                          >
                            Activate
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await updateSaasSubscriptionBySuperAdmin(sub.gymId, {
                                status: sub.status === "suspended" ? "expired" : "suspended",
                              });
                              await loadData();
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 cursor-pointer"
                          >
                            {sub.status === "suspended" ? "Mark Expired" : "Suspend"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* RENEWALS & EXPIRATIONS */}
          {section === "renewals" && (
            <RenewalsExpirationsPanel
              subscriptions={subscriptions}
              onUpdateSubscription={async (gymId, updates) => {
                await updateSaasSubscriptionBySuperAdmin(gymId, updates);
                setTenantNotice("Updated subscription renewal period.");
                await loadData();
              }}
            />
          )}

          {/* COUPONS & OFFERS */}
          {section === "coupons" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">SaaS Coupons &amp; Promotional Offers</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Create software discount codes that gym owners can apply during SaaS Plan &amp; Billing checkout.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!couponCode.trim()) return;
                    setCouponBusy(true);
                    try {
                      await saveSaasCoupon({
                        id: couponCode.trim().toUpperCase(),
                        code: couponCode.trim().toUpperCase(),
                        name: couponName.trim() || couponCode.trim().toUpperCase(),
                        discountType: couponType,
                        discountValue: Number(couponVal) || 10,
                        applicablePlanIds: [],
                        expiryDate: couponExpiry,
                        maxRedemptions: Number(couponMaxRedemptions) || 0,
                        usedCount: 0,
                        active: couponActive,
                      });
                      setCouponCode("");
                      setCouponName("");
                      setTenantNotice("SaaS promo coupon saved.");
                      await loadData();
                    } finally {
                      setCouponBusy(false);
                    }
                  }}
                  className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 text-xs"
                >
                  <h3 className="text-sm font-semibold text-white">Create SaaS Promo Coupon</h3>
                  <input
                    required
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Code (e.g. LAUNCH25)"
                    className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 font-mono"
                  />
                  <input
                    required
                    value={couponName}
                    onChange={(e) => setCouponName(e.target.value)}
                    placeholder="Campaign Title"
                    className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={couponType}
                      onChange={(e) => setCouponType(e.target.value as "percent" | "fixed")}
                      className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                    >
                      <option value="percent">Percent (%)</option>
                      <option value="fixed">Fixed INR</option>
                    </select>
                    <input
                      type="number"
                      required
                      value={couponVal}
                      onChange={(e) => setCouponVal(e.target.value)}
                      placeholder="Value"
                      className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={couponExpiry}
                      onChange={(e) => setCouponExpiry(e.target.value)}
                      className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                    />
                    <input
                      type="number"
                      value={couponMaxRedemptions}
                      onChange={(e) => setCouponMaxRedemptions(e.target.value)}
                      placeholder="Max Uses (0=unlimited)"
                      className="min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 tabular-nums"
                    />
                  </div>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={couponActive}
                      onChange={(e) => setCouponActive(e.target.checked)}
                    />
                    Active immediately
                  </label>
                  <button
                    type="submit"
                    disabled={couponBusy}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                  >
                    {couponBusy ? "Saving..." : "Save SaaS Coupon"}
                  </button>
                </form>

                <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-white">Active SaaS Coupons</h3>
                  {coupons.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-8 text-center">No SaaS promo coupons created yet.</p>
                  ) : (
                    <>
                      <div className="md:hidden space-y-2.5">
                        {coupons.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-emerald-400">{c.code}</span>
                              <p className="text-zinc-300">
                                {c.discountType === "percent"
                                  ? `${c.discountValue}% off`
                                  : formatCurrency(c.discountValue, "INR")}{" "}
                                · {c.usedCount || 0}/{c.maxRedemptions || "∞"}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await saveSaasCoupon({ ...c, active: !c.active });
                                  await loadData();
                                }}
                                className="min-h-[38px] px-3 rounded-lg border border-zinc-700 cursor-pointer"
                              >
                                {c.active ? "Disable" : "Enable"}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteSaasCoupon(c.id);
                                  await loadData();
                                }}
                                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-rose-500/30 text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-zinc-800 text-zinc-400">
                            <tr>
                              <th className="py-2.5 pr-4">Code</th>
                              <th className="py-2.5 pr-4">Discount</th>
                              <th className="py-2.5 pr-4">Uses</th>
                              <th className="py-2.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/70">
                            {coupons.map((c) => (
                              <tr key={c.id}>
                                <td className="py-2.5 pr-4">
                                  <span className="font-mono font-bold text-emerald-400">{c.code}</span>
                                  <div className="text-[11px] text-zinc-400">{c.name}</div>
                                </td>
                                <td className="py-2.5 pr-4 tabular-nums">
                                  {c.discountType === "percent"
                                    ? `${c.discountValue}%`
                                    : formatCurrency(c.discountValue, "INR")}
                                </td>
                                <td className="py-2.5 pr-4 tabular-nums">
                                  {c.usedCount || 0} / {c.maxRedemptions || "∞"}
                                </td>
                                <td className="py-2.5 text-right space-x-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await saveSaasCoupon({ ...c, active: !c.active });
                                      await loadData();
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-zinc-700 cursor-pointer"
                                  >
                                    {c.active ? "Disable" : "Enable"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteSaasCoupon(c.id);
                                      await loadData();
                                    }}
                                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 cursor-pointer"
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
          )}

          {/* PAYMENT VERIFICATION */}
          {section === "payments" && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-white">SaaS Payment Verification</h2>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                    Inspect gym owner UTR numbers and payment screenshots, then approve to activate their software subscription.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectSection("qr_settings")}
                  className="min-h-[42px] px-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <QrCode className="w-4 h-4" /> Edit Collection QR
                </button>
              </div>

              {saasPayments.length === 0 ? (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                  No SaaS billing submissions yet.
                </div>
              ) : (
                <>
                  <div className="md:hidden space-y-3">
                    {saasPayments.map((pay) => (
                      <div
                        key={pay.id}
                        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{pay.gymName}</p>
                            <p className="text-zinc-400 truncate">{pay.ownerEmail || pay.ownerUid}</p>
                          </div>
                          <span
                            className={`font-semibold shrink-0 ${
                              pay.status === "Approved"
                                ? "text-emerald-400"
                                : pay.status === "Rejected"
                                  ? "text-rose-400"
                                  : "text-amber-300"
                            }`}
                          >
                            {pay.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>
                            {pay.planName} ({pay.billingCycle})
                          </span>
                          <span className="font-mono font-bold text-emerald-400 tabular-nums">
                            {formatCurrency(pay.finalAmount, pay.currency)}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-zinc-400">
                          Ref: {pay.referenceCode || "No reference"}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {pay.proofImageDataUrl && (
                            <button
                              type="button"
                              onClick={() => setProofPayment(pay)}
                              className="min-h-[40px] px-3 rounded-xl border border-sky-500/30 text-sky-300 cursor-pointer"
                            >
                              View Proof
                            </button>
                          )}
                          {pay.status === "Pending" && (
                            <>
                              <button
                                type="button"
                                disabled={paymentActionBusy}
                                onClick={() =>
                                  handleApproveSaasPayment(
                                    pay,
                                    saasPlans.find((pl) => pl.id === pay.planId)
                                  )
                                }
                                className="min-h-[40px] flex-1 px-3 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                              >
                                Approve &amp; Activate
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingPayment(pay);
                                  setRejectReason("");
                                }}
                                className="min-h-[40px] px-3 rounded-xl border border-rose-500/30 text-rose-300 cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block bg-zinc-900 border border-zinc-800 rounded-2xl p-5 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-800 text-zinc-400">
                        <tr>
                          <th className="py-3 pr-4">Gym &amp; Owner</th>
                          <th className="py-3 pr-4">Plan &amp; Amount</th>
                          <th className="py-3 pr-4">Reference / Proof</th>
                          <th className="py-3 pr-4">Status</th>
                          <th className="py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {saasPayments.map((pay) => (
                          <tr key={pay.id}>
                            <td className="py-3 pr-4">
                              <div className="font-semibold text-white">{pay.gymName}</div>
                              <div className="text-zinc-400">{pay.ownerEmail || pay.ownerUid}</div>
                            </td>
                            <td className="py-3 pr-4">
                              <div className="text-white">
                                {pay.planName} ({pay.billingCycle})
                              </div>
                              <div className="font-mono text-emerald-400 tabular-nums">
                                {formatCurrency(pay.finalAmount, pay.currency)}
                              </div>
                            </td>
                            <td className="py-3 pr-4">
                              <span className="font-mono text-zinc-300">{pay.referenceCode || "No ref"}</span>
                              {pay.proofImageDataUrl && (
                                <button
                                  type="button"
                                  onClick={() => setProofPayment(pay)}
                                  className="ml-2 text-sky-400 hover:underline cursor-pointer"
                                >
                                  View Proof
                                </button>
                              )}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={
                                  pay.status === "Approved"
                                    ? "text-emerald-400 font-semibold"
                                    : pay.status === "Rejected"
                                      ? "text-rose-400 font-semibold"
                                      : "text-amber-300 font-semibold"
                                }
                              >
                                {pay.status}
                              </span>
                            </td>
                            <td className="py-3 text-right space-x-2 whitespace-nowrap">
                              {pay.status === "Pending" && (
                                <>
                                  <button
                                    type="button"
                                    disabled={paymentActionBusy}
                                    onClick={() =>
                                      handleApproveSaasPayment(
                                        pay,
                                        saasPlans.find((pl) => pl.id === pay.planId)
                                      )
                                    }
                                    className="px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                                  >
                                    Approve &amp; Activate
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectingPayment(pay);
                                      setRejectReason("");
                                    }}
                                    className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* PLATFORM REVENUE */}
          {section === "revenue" && (
            <PlatformRevenuePanel
              saasPayments={saasPayments}
              allGyms={allGyms}
              metrics={metrics}
              onGoToVerification={() => selectSection("payments")}
            />
          )}

          {/* PLATFORM EXPENSES */}
          {section === "expenses" && (
            <PlatformExpensesPanel
              platformExpenses={platformExpenses}
              userUid={user.uid}
              onSaveExpense={async (exp) => {
                await savePlatformExpense(exp);
                setTenantNotice(`Added platform expense "${exp.title}".`);
                await loadData();
              }}
              onDeleteExpense={async (id) => {
                await deletePlatformExpense(id);
                await loadData();
              }}
            />
          )}

          {/* PROFIT & LOSS */}
          {section === "pnl" && (
            <PlatformProfitLossPanel
              metrics={metrics}
              platformExpenses={platformExpenses}
              financeChartData={financeChartData}
            />
          )}

          {/* PAYMENT SETTINGS & MY QR */}
          {section === "qr_settings" && (
            <SuperAdminQrSettingsPanel
              settings={settings}
              setSettings={setSettings}
              onSave={handleSaveSettings}
              saved={settingsSaved}
            />
          )}

          {/* SUPPORT REQUESTS */}
          {section === "support" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">Support Requests Inbox</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Respond to inquiries submitted from the public landing page and gym owner workspaces.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {(["all", "New", "In Progress", "Resolved", "Closed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTicketFilter(st)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs border cursor-pointer ${
                      ticketFilter === st
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-semibold"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {filteredTickets.length === 0 ? (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                  No support tickets match this filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTickets.map((t) => (
                    <div
                      key={t.id}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white">{t.subject}</p>
                          <p className="text-zinc-400 mt-0.5 break-words">
                            {t.submitterName} ({t.submitterEmail}) · Source:{" "}
                            <span className="font-mono text-emerald-400">{t.source}</span>
                            {t.gymName ? ` · Gym: ${t.gymName}` : ""}
                          </p>
                        </div>
                        <select
                          value={t.status}
                          onChange={async (e) => {
                            await updateSupportTicket(t.id, {
                              status: e.target.value as PlatformSupportTicket["status"],
                            });
                            await loadData();
                          }}
                          className="min-h-[40px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs"
                        >
                          <option value="New">New</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Resolved">Resolved</option>
                          <option value="Closed">Closed</option>
                        </select>
                      </div>
                      <p className="text-zinc-300 leading-relaxed whitespace-pre-wrap">{t.message}</p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={ticketNotesById[t.id] ?? t.adminNotes ?? ""}
                          onChange={(e) =>
                            setTicketNotesById((prev) => ({ ...prev, [t.id]: e.target.value }))
                          }
                          placeholder="Super Admin reply / resolution notes..."
                          className="flex-1 min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await updateSupportTicket(t.id, {
                              adminNotes: ticketNotesById[t.id] ?? t.adminNotes ?? "",
                            });
                            setTenantNotice(`Saved reply on ticket "${t.subject}".`);
                            await loadData();
                          }}
                          className="min-h-[42px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                        >
                          Save Reply
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* BROADCASTS */}
          {section === "broadcasts" && (
            <BroadcastsPanel
              settings={settings}
              setSettings={setSettings}
              onSave={handleSaveSettings}
              saved={settingsSaved}
            />
          )}

          {/* STAFF & PERMISSIONS */}
          {section === "staff" && (
            <StaffPermissionsPanel
              currentUserUid={user.uid}
              platformAdmins={platformAdmins}
              onAddAdmin={async (params) => {
                await addPlatformAdmin({
                  ...params,
                  addedByUid: user.uid,
                });
                await writePlatformAuditLog({
                  action: "platform_admin_added",
                  actorUid: user.uid,
                  actorEmail: user.email || "",
                  actorName: user.displayName || "Super Admin",
                  targetType: "settings",
                  targetId: params.uid,
                  summary: `Granted Super Admin access to ${params.email} (${params.roleLabel}).`,
                });
                setTenantNotice(`Added platform admin "${params.displayName}".`);
                await loadData();
              }}
              onRemoveAdmin={async (uid) => {
                await removePlatformAdmin(uid);
                await writePlatformAuditLog({
                  action: "platform_admin_removed",
                  actorUid: user.uid,
                  actorEmail: user.email || "",
                  actorName: user.displayName || "Super Admin",
                  targetType: "settings",
                  targetId: uid,
                  summary: `Revoked Super Admin access for UID ${uid}.`,
                });
                setTenantNotice("Revoked delegated platform admin.");
                await loadData();
              }}
            />
          )}

          {/* AUDIT LOGS */}
          {section === "audit" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">Platform Audit Logs</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Chronological record of gym approvals, subscription updates, payment verifications, and admin actions.
                </p>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter audit logs by action, actor email, target ID, or summary..."
                    className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 text-xs"
                  />
                </div>
              </div>

              <div className="md:hidden space-y-2.5">
                {filteredAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-emerald-400 truncate">{log.action}</span>
                      <span className="text-zinc-500 tabular-nums shrink-0">
                        {formatReadableDate(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-white font-medium">{log.summary}</p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {log.actorEmail || log.actorName || log.actorUid}
                    </p>
                  </div>
                ))}
              </div>

              <div className="hidden md:block bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Actor</th>
                      <th className="py-3 px-4">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredAuditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 text-zinc-400 tabular-nums whitespace-nowrap">
                          {formatReadableDate(log.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-mono text-emerald-400">{log.action}</td>
                        <td className="py-3 px-4 text-zinc-300">
                          {log.actorEmail || log.actorName || log.actorUid}
                        </td>
                        <td className="py-3 px-4 text-zinc-200">{log.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECURITY & HEALTH */}
          {section === "security_health" && (
            <SecurityAndSetupPanel
              mode="security"
              health={health}
              checkingHealth={checkingHealth}
              onRefreshHealth={checkHealth}
              settings={settings}
            />
          )}

          {/* PLATFORM SETTINGS */}
          {section === "settings" && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold text-white">General Platform Settings</h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Configure public platform identity, trial window, and self-service gym owner registration.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await handleSaveSettings(settings);
                }}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="text-zinc-300 font-medium">Platform Brand Name</span>
                    <input
                      required
                      value={settings.platformName}
                      onChange={(e) => setSettings({ ...settings, platformName: e.target.value })}
                      placeholder="AK Lifting Club"
                      className="w-full min-h-[44px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-zinc-300 font-medium">Platform Support Email</span>
                    <input
                      required
                      type="email"
                      value={settings.supportEmail}
                      onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                      className="w-full min-h-[44px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-zinc-300 font-medium">Default SaaS Trial Window (Days)</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={settings.defaultTrialDays}
                      onChange={(e) =>
                        setSettings({ ...settings, defaultTrialDays: Number(e.target.value) || 14 })
                      }
                      className="w-full min-h-[44px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 tabular-nums"
                    />
                  </label>
                  <div className="flex flex-col justify-end gap-3 p-3 rounded-xl border border-zinc-800 bg-zinc-950">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.allowSelfGymRegistration}
                        onChange={(e) =>
                          setSettings({ ...settings, allowSelfGymRegistration: e.target.checked })
                        }
                        className="h-4 w-4 accent-emerald-500"
                      />
                      Allow Self-Service Gym Owner Registration
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.maintenanceMode}
                        onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                        className="h-4 w-4 accent-emerald-500"
                      />
                      Enable Maintenance Banner Notice
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
                  {settingsSaved ? (
                    <span className="text-emerald-400 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Platform settings saved to Firestore
                    </span>
                  ) : (
                    <span className="text-zinc-500">
                      Payment QR settings have moved to{" "}
                      <button
                        type="button"
                        onClick={() => selectSection("qr_settings")}
                        className="text-emerald-400 underline cursor-pointer"
                      >
                        Payment Settings &amp; My QR
                      </button>
                      .
                    </span>
                  )}
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                  >
                    Save Platform Settings
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SETUP & DEPLOYMENT GUIDE */}
          {section === "setup_guide" && (
            <SecurityAndSetupPanel
              mode="setup"
              health={health}
              checkingHealth={checkingHealth}
              onRefreshHealth={checkHealth}
              settings={settings}
            />
          )}
        </main>
      </div>

      {/* Inspect Gym Drawer */}
      {inspectGym &&
        (() => {
          const linkedSub = subscriptions.find((s) => s.gymId === inspectGym.id);
          const dep = resolveTenantDeployment(inspectGym);
          return (
            <div className="fixed inset-0 z-50 bg-black/75 flex justify-end backdrop-blur-sm">
              <div className="w-full max-w-md bg-zinc-900 border-l border-zinc-800 p-5 sm:p-6 space-y-5 overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-white truncate">{inspectGym.name}</h3>
                    <p className="font-mono text-xs text-emerald-400 truncate">/gym/{inspectGym.slug}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectGym(null)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                    aria-label="Close inspection drawer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
                    <p className="text-zinc-500">Tenant Identity</p>
                    <p className="font-mono text-zinc-200 break-all">gymId: {inspectGym.id}</p>
                    <p className="text-zinc-300">Branch: {inspectGym.branchName || "Main Branch"}</p>
                    <p className="text-zinc-300">City: {inspectGym.city || "—"}</p>
                    <p className="text-zinc-300">Phone: {inspectGym.contactPhone || "—"}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
                    <p className="text-zinc-500">Owner &amp; SaaS Subscription</p>
                    <p className="text-white font-medium">{inspectGym.ownerName || "Owner"}</p>
                    <p className="text-zinc-400 break-all">{inspectGym.ownerEmail || inspectGym.ownerUid}</p>
                    <p className="text-emerald-400 font-semibold capitalize mt-1">
                      {linkedSub?.planName || inspectGym.subscriptionTier} ·{" "}
                      {linkedSub?.status?.replace("_", " ") || inspectGym.subscriptionStatus}
                    </p>
                    <p className="text-zinc-400 tabular-nums">
                      Period / Trial End: {linkedSub?.currentPeriodEnd || linkedSub?.trialEndsAt || "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
                    <p className="text-zinc-500">Isolation &amp; Deployment Mode</p>
                    <p className="text-zinc-200">
                      {dep.usesDedicatedProject
                        ? `Dedicated Enterprise (${dep.projectId})`
                        : "Shared Multi-Tenant SaaS"}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-400 break-all">
                      {dep.isolationNamespace}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    to={`/gym/${inspectGym.slug}`}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold"
                  >
                    View Public Website <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })()}

      {/* SaaS Payment Proof Inspection Modal */}
      {proofPayment && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white truncate">
                  SaaS Payment Proof — {proofPayment.gymName}
                </h3>
                <p className="text-xs text-zinc-400">
                  {proofPayment.planName} ({proofPayment.billingCycle}) ·{" "}
                  {formatCurrency(proofPayment.finalAmount, proofPayment.currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofPayment(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Close payment proof preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {proofPayment.proofImageDataUrl ? (
              <img
                src={proofPayment.proofImageDataUrl}
                alt="SaaS payment screenshot"
                className="w-full max-h-[60vh] object-contain rounded-xl border border-zinc-800 bg-zinc-950"
              />
            ) : (
              <p className="text-xs text-zinc-500 py-8 text-center">No screenshot attached.</p>
            )}
          </div>
        </div>
      )}

      {/* Reject SaaS Payment Modal */}
      {rejectingPayment && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await rejectSaasPayment(
                rejectingPayment.id,
                rejectReason || "Payment verification failed.",
                user.uid,
                user.displayName || "Super Admin"
              );
              setRejectingPayment(null);
              setRejectReason("");
              await loadData();
            }}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 text-xs"
          >
            <h3 className="text-sm font-semibold text-white">
              Reject SaaS Payment — {rejectingPayment.gymName}
            </h3>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why the payment reference/screenshot was rejected..."
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 p-3"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingPayment(null)}
                className="min-h-[42px] px-4 rounded-xl border border-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-rose-500 text-zinc-950 font-semibold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Enterprise Deployment Modal */}
      {enterpriseModalGym && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white truncate">
                Deployment Target — {enterpriseModalGym.name}
              </h3>
              <button
                type="button"
                onClick={() => setEnterpriseModalGym(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEntSaving(true);
                setTenantError("");
                try {
                  const nextConfig: EnterpriseTenantConfig = {
                    mode: entMode,
                    ...(entProjectId.trim() ? { dedicatedProjectId: entProjectId.trim() } : {}),
                    ...(entDbId.trim() ? { dedicatedDatabaseId: entDbId.trim() } : {}),
                    ...(entDomain.trim() ? { customDomain: entDomain.trim() } : {}),
                    ...(entMode === "dedicated_enterprise" ? { provisionedAt: new Date().toISOString() } : {}),
                  };
                  await updateGymSettings(enterpriseModalGym.id, { enterpriseConfig: nextConfig });
                  setEnterpriseModalGym(null);
                  setTenantNotice(`Updated deployment routing pointer for ${enterpriseModalGym.name}.`);
                  await loadData();
                } catch (err) {
                  setTenantError(err instanceof Error ? err.message : "Failed updating deployment pointer.");
                } finally {
                  setEntSaving(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block text-zinc-400 mb-1">Deployment Mode</label>
                <select
                  value={entMode}
                  onChange={(e) => setEntMode(e.target.value as TenantDeploymentMode)}
                  className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                >
                  <option value="shared_saas">Shared Multi-Tenant SaaS (Default)</option>
                  <option value="dedicated_enterprise">Dedicated Enterprise Project Pointer</option>
                </select>
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Dedicated Firebase Project ID</label>
                <input
                  type="text"
                  value={entProjectId}
                  onChange={(e) => setEntProjectId(e.target.value)}
                  disabled={entMode !== "dedicated_enterprise"}
                  className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 font-mono disabled:opacity-40"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Dedicated Firestore Database ID</label>
                <input
                  type="text"
                  value={entDbId}
                  onChange={(e) => setEntDbId(e.target.value)}
                  disabled={entMode !== "dedicated_enterprise"}
                  className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 font-mono disabled:opacity-40"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Custom Domain</label>
                <input
                  type="text"
                  value={entDomain}
                  onChange={(e) => setEntDomain(e.target.value)}
                  placeholder="e.g. members.ironpeakgym.com"
                  className="w-full min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                />
              </div>
              <button
                type="submit"
                disabled={entSaving}
                className="w-full min-h-[44px] rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
              >
                {entSaving ? "Saving..." : "Save Deployment Pointer"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Permanent Delete Closed Gym Modal */}
      {confirmDeleteGym && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-zinc-900 border border-rose-500/40 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">
              Permanently Delete Closed Gym: {confirmDeleteGym.name}?
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              This will permanently purge all subcollections and records under{" "}
              <span className="font-mono text-zinc-200">/gyms/{confirmDeleteGym.id}</span>.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteGym(null)}
                className="min-h-[42px] px-4 rounded-xl border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingId === confirmDeleteGym.id}
                onClick={async () => {
                  setDeletingId(confirmDeleteGym.id);
                  setTenantError("");
                  try {
                    const res = await secureDeleteClosedGym(confirmDeleteGym.id);
                    setConfirmDeleteGym(null);
                    setTenantNotice(
                      `Deleted closed tenant "${confirmDeleteGym.name}" (${res.deletedDocs} records removed).`
                    );
                    await loadData();
                    await reloadGymData();
                  } catch (err) {
                    setTenantError(err instanceof Error ? err.message : "Deletion failed.");
                  } finally {
                    setDeletingId("");
                  }
                }}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                {deletingId === confirmDeleteGym.id ? "Purging..." : "Delete Forever"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
