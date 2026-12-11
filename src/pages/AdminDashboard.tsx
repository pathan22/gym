import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Download,
  Dumbbell,
  ExternalLink,
  Eye,
  Fingerprint,
  Globe,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  MessageSquare,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  AttendanceAuditLog,
  AttendanceRecord,
  AttendanceSettings,
  BuddyPair,
  CombinedBranchReport,
  CouponRedemption,
  DietPlan,
  FitnessUpgradeTier,
  GymAiSettings,
  GymAnnouncement,
  GymBackupRecord,
  GymCmsConfig,
  GymCoupon,
  GymEnquiry,
  GymMember,
  GymNotificationConfig,
  GymPayment,
  GymReferral,
  GymStaff,
  LoyaltyClaim,
  PaymentProof,
  PlatformSupportTicket,
  PointsTransaction,
  RewardRedemption,
  SaasBillingCycle,
  SaasPaymentRecord,
  SaasPlan,
  SaasSubscription,
  StaffInvite,
  StaffRole,
  WorkoutPlan,
} from "../types/saas";
import {
  approvePaymentAndActivateMember,
  closeGymAccount,
  createGymAnnouncement,
  createGymBackupSnapshot,
  createGymWithDefaults,
  createPaymentRecord,
  createStaffInvite,
  deleteFitnessUpgradeTier,
  deleteGymAnnouncement,
  deleteGymBackupSnapshot,
  deleteGymMember,
  deleteStaffMember,
  exportTenantBundleViaApi,
  fetchAllStaff,
  fetchAttendanceAuditLogs,
  fetchBuddyPairs,
  fetchCombinedBranchReport,
  fetchCouponRedemptions,
  fetchFitnessUpgradeTiers,
  fetchGymAnnouncements,
  fetchGymAttendance,
  fetchGymBackups,
  fetchGymCoupons,
  fetchGymDiets,
  fetchGymEnquiries,
  fetchGymMembers,
  fetchGymNotificationConfig,
  fetchGymPayments,
  fetchGymReferrals,
  fetchGymWorkouts,
  fetchLoyaltyClaims,
  fetchMySupportTickets,
  fetchOwnerSaasPayments,
  fetchPaymentProof,
  fetchPointsTransactions,
  fetchRewardRedemptions,
  fetchSaasPlans,
  fetchSaasSubscription,
  fetchStaffInvites,
  recordAdminAttendanceCorrection,
  recordVerifiedScannerAttendance,
  refundPaymentRecord,
  rejectPaymentWithReason,
  restoreGymConfigBackup,
  revokeStaffInvite,
  runDataRetentionPurge,
  runNotificationAutomationScan,
  saveAttendanceSettings,
  saveDietPlan,
  saveFitnessUpgradeTier,
  saveGymAiSettings,
  saveGymNotificationConfig,
  saveStaffMember,
  saveWorkoutPlan,
  secureDeleteClosedGym,
  sendMemberNotification,
  submitPlatformSupportTicket,
  submitSaasPaymentProof,
  updateEnquiryStatus,
  updateGymSettings,
  upsertMemberByAdmin,
  validateSaasCouponViaApi,
} from "../services/gymService";
import {
  addDaysFromDateISO,
  addDaysISO,
  daysUntilISO,
  formatCurrency,
  formatDateISO,
} from "../lib/validation";
import { processImageUpload } from "../lib/imageUpload";
import { DEFAULT_SAAS_PLANS } from "../lib/saasDefaults";
import { resolveTenantDeployment } from "../lib/tenantAdapter";
import { CmsBuilderPanel } from "../components/admin/CmsBuilderPanel";
import { LoyaltyManagerPanel } from "../components/admin/LoyaltyManagerPanel";
import { PaymentSettingsPanel } from "../components/admin/PaymentSettingsPanel";
import { CouponsManagerPanel } from "../components/admin/CouponsManagerPanel";
import { FinanceDashboardPanel } from "../components/admin/FinanceDashboardPanel";
import { QrCameraScanner, QrVerificationDisplay } from "../components/QrCameraScanner";
import { ReceiptModal } from "../components/ReceiptModal";
import { AuthModal } from "../components/AuthModal";
import { PublicWebsite } from "./PublicWebsite";
import {
  DEFAULT_AI_SETTINGS,
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_NOTIFICATION_CONFIG,
  FLAGSHIP_GYM_ID,
} from "../lib/defaultGymData";

type AdminSection =
  | "overview"
  | "cms"
  | "paymentSettings"
  | "coupons"
  | "finance"
  | "attendance"
  | "loyalty"
  | "aiAndUpgrades"
  | "notifications"
  | "members"
  | "payments"
  | "workouts"
  | "enquiries"
  | "announcements"
  | "staff"
  | "saasBilling"
  | "settings";

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const welcomeGymId = searchParams.get("welcome");
  const { user, isSuperAdmin, signOut } = useAuth();
  const {
    managedGyms,
    activeGym,
    activeGymId,
    platformSettings,
    isProvisionedInFirestore,
    publishedCms,
    draftCms,
    paymentSettings,
    plans,
    trainers,
    gallery,
    loyaltyConfig,
    attendanceSettings,
    aiSettings,
    staffRecord,
    selectGym,
    reloadGymData,
  } = useGym();

  const [section, setSection] = useState<AdminSection>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewDraft, setPreviewDraft] = useState<GymCmsConfig | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [checklistDismissed, setChecklistDismissed] = useState(false);

  const [members, setMembers] = useState<GymMember[]>([]);
  const [payments, setPayments] = useState<GymPayment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditLog[]>([]);
  const [pointsTransactions, setPointsTransactions] = useState<PointsTransaction[]>([]);
  const [coupons, setCoupons] = useState<GymCoupon[]>([]);
  const [couponRedemptions, setCouponRedemptions] = useState<CouponRedemption[]>([]);
  const [allUpgradeTiers, setAllUpgradeTiers] = useState<FitnessUpgradeTier[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [diets, setDiets] = useState<DietPlan[]>([]);
  const [enquiries, setEnquiries] = useState<GymEnquiry[]>([]);
  const [announcements, setAnnouncements] = useState<GymAnnouncement[]>([]);
  const [staffList, setStaffList] = useState<GymStaff[]>([]);
  const [loyaltyClaims, setLoyaltyClaims] = useState<LoyaltyClaim[]>([]);
  const [referrals, setReferrals] = useState<GymReferral[]>([]);
  const [buddyPairs, setBuddyPairs] = useState<BuddyPair[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [loading, setLoading] = useState(false);

  // SaaS Plan, Billing & Platform Support Tickets (isolated from gym member billing)
  const [saasSub, setSaasSub] = useState<SaasSubscription | null>(null);
  const [saasPlans, setSaasPlans] = useState<SaasPlan[]>(DEFAULT_SAAS_PLANS);
  const [saasPayments, setSaasPayments] = useState<SaasPaymentRecord[]>([]);
  const [supportTickets, setSupportTickets] = useState<PlatformSupportTicket[]>([]);
  const [upgradePlanId, setUpgradePlanId] = useState("growth");
  const [upgradeCycle, setUpgradeCycle] = useState<SaasBillingCycle>("monthly");
  const [saasCouponInput, setSaasCouponInput] = useState("");
  const [saasCouponBusy, setSaasCouponBusy] = useState(false);
  const [saasCouponPreview, setSaasCouponPreview] = useState<{
    valid: boolean;
    discountAmount: number;
    finalAmount: number;
    message: string;
  } | null>(null);
  const [saasPayMethod, setSaasPayMethod] = useState("UPI Transfer");
  const [saasPayRef, setSaasPayRef] = useState("");
  const [saasPayProofUrl, setSaasPayProofUrl] = useState("");
  const [saasPayNotes, setSaasPayNotes] = useState("");
  const [saasPayBusy, setSaasPayBusy] = useState(false);
  const [saasPayNotice, setSaasPayNotice] = useState("");
  const [saasPayError, setSaasPayError] = useState("");
  const [memberLimitError, setMemberLimitError] = useState("");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketPriority, setTicketPriority] = useState<"Normal" | "High">("Normal");
  const [ticketMessage, setTicketMessage] = useState("");
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketNotice, setTicketNotice] = useState("");

  // Filters
  const [memberSearch, setMemberSearch] = useState("");
  const [memberFilter, setMemberFilter] = useState<"all" | "active" | "pending" | "expiring">("all");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "Pending" | "Approved" | "Outstanding" | "Rejected" | "Refunded">("all");
  const [attendanceRange, setAttendanceRange] = useState<"daily" | "weekly" | "monthly">("monthly");

  // Modals / forms
  const [showAddMember, setShowAddMember] = useState(false);
  const [mName, setMName] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mPhone, setMPhone] = useState("");
  const [mPlanId, setMPlanId] = useState("");
  const [mGoal, setMGoal] = useState("Muscle Building");

  const [customDaysByMember, setCustomDaysByMember] = useState<Record<string, string>>({});
  const [expirySentIds, setExpirySentIds] = useState<Record<string, boolean>>({});
  const [receiptPayment, setReceiptPayment] = useState<GymPayment | null>(null);
  const [proofModal, setProofModal] = useState<{ payment: GymPayment; proof: PaymentProof | null; loading: boolean } | null>(null);
  const [rejectModalPayment, setRejectModalPayment] = useState<GymPayment | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [refundModalPayment, setRefundModalPayment] = useState<GymPayment | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState("");
  const [refundNotesInput, setRefundNotesInput] = useState("");

  // Verified QR Scanner & Manual Correction + Audit Log + Device Settings
  const [qrVerification, setQrVerification] = useState<QrVerificationDisplay>({
    status: "idle",
    message: "Search a member or paste their pass token to verify check-in.",
  });
  const [attSettingsDraft, setAttSettingsDraft] = useState<AttendanceSettings>(
    attendanceSettings || DEFAULT_ATTENDANCE_SETTINGS
  );
  const [attSettingsNotice, setAttSettingsNotice] = useState("");
  const [corrMemberUid, setCorrMemberUid] = useState("");
  const [corrDateKey, setCorrDateKey] = useState(() => formatDateISO(new Date()));
  const [corrRemove, setCorrRemove] = useState(false);
  const [corrReason, setCorrReason] = useState("");
  const [corrBusy, setCorrBusy] = useState(false);
  const [corrStatus, setCorrStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  // AI Policy, Fitness Upgrade Tiers & Notification Automation
  const [aiSettingsDraft, setAiSettingsDraft] = useState<GymAiSettings>(
    aiSettings || DEFAULT_AI_SETTINGS
  );
  const [aiSettingsSaved, setAiSettingsSaved] = useState("");
  const [tierForm, setTierForm] = useState<{
    id: string;
    name: string;
    tagline: string;
    price: string;
    durationDays: string;
    featuresText: string;
    limitationsText: string;
    aiEnabled: boolean;
    trainerMonitoringEnabled: boolean;
    recommended: boolean;
    active: boolean;
    order: string;
  }>({
    id: "",
    name: "",
    tagline: "",
    price: "499",
    durationDays: "30",
    featuresText: "Personalized AI workout & diet guidance\nGoal-specific split recommendations",
    limitationsText: "Educational fitness guidance only — not medical care",
    aiEnabled: true,
    trainerMonitoringEnabled: false,
    recommended: false,
    active: true,
    order: "4",
  });
  const [tierNotice, setTierNotice] = useState("");
  const [notifConfigDraft, setNotifConfigDraft] = useState<GymNotificationConfig>(
    DEFAULT_NOTIFICATION_CONFIG
  );
  const [notifNotice, setNotifNotice] = useState("");
  const [scanBusy, setScanBusy] = useState(false);

  // Gemini Admin Ops Assistant
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiReply, setAiReply] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiScope, setAiScope] = useState<"current" | "all">("current");

  // Multi-branch combined analytics
  const [combinedReport, setCombinedReport] = useState<CombinedBranchReport | null>(null);
  const [combinedBusy, setCombinedBusy] = useState(false);
  const [combinedError, setCombinedError] = useState("");

  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annAudience, setAnnAudience] = useState<"all" | "members" | "trainers">("all");

  const [staffUid, setStaffUid] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<StaffRole>("trainer");

  // Staff email invitations
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<StaffRole>("trainer");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteNotice, setInviteNotice] = useState("");
  const [copiedInviteCode, setCopiedInviteCode] = useState("");

  const [wTitle, setWTitle] = useState("");
  const [wMemberUid, setWMemberUid] = useState("");
  const [wExercises, setWExercises] = useState("Squat | 4 | 8-10 | 90s\nBench Press | 4 | 8-10 | 90s");
  const [dTitle, setDTitle] = useState("");
  const [dCals, setDCals] = useState("2400");
  const [dProtein, setDProtein] = useState("160");
  const [dMemberUid, setDMemberUid] = useState("");
  const [dMeals, setDMeals] = useState("Breakfast | Oats + 4 Eggs | 550 kcal\nLunch | Chicken & Rice | 750 kcal");

  const [gymNameEdit, setGymNameEdit] = useState(activeGym.name);
  const [gymCityEdit, setGymCityEdit] = useState(activeGym.city || "");
  const [gymTaglineEdit, setGymTaglineEdit] = useState(activeGym.tagline || "");
  const [branchNameEdit, setBranchNameEdit] = useState(activeGym.branchName || "Main Branch");
  const [orgIdEdit, setOrgIdEdit] = useState(activeGym.organizationId || activeGym.id);
  const [retentionDaysEdit, setRetentionDaysEdit] = useState(String(activeGym.dataRetentionDays ?? 365));
  const [autoPurgeEdit, setAutoPurgeEdit] = useState(Boolean(activeGym.autoPurgeExpiredLogs));
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Backups, retention & tenant lifecycle
  const [backups, setBackups] = useState<GymBackupRecord[]>([]);
  const [backupLabel, setBackupLabel] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState("");
  const [exportApiBusy, setExportApiBusy] = useState(false);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const [purgeNotice, setPurgeNotice] = useState("");
  const [closureReasonInput, setClosureReasonInput] = useState("");
  const [closingBusy, setClosingBusy] = useState(false);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState("");
  const [deletingGymBusy, setDeletingGymBusy] = useState(false);
  const [tenantLifecycleError, setTenantLifecycleError] = useState("");

  // Strict workspace separation: Super Admin cannot auto-enter another owner's /admin workspace
  const hasAdminAccess =
    Boolean(user) &&
    (activeGym.ownerUid === user?.uid ||
      Boolean(staffRecord && staffRecord.active && (staffRecord.role === "gym_admin" || staffRecord.role === "manager")));

  const loadCombinedReport = useCallback(async () => {
    if (!user || managedGyms.length === 0) return;
    setCombinedBusy(true);
    setCombinedError("");
    try {
      const report = await fetchCombinedBranchReport(managedGyms.map((g) => g.id));
      setCombinedReport(report);
    } catch (err) {
      setCombinedError(err instanceof Error ? err.message : "Failed loading combined branch metrics.");
    } finally {
      setCombinedBusy(false);
    }
  }, [user, managedGyms]);

  const loadAdminData = useCallback(async () => {
    if (!user || !isProvisionedInFirestore || !hasAdminAccess) return;
    setLoading(true);
    setMembers([]);
    setPayments([]);
    setAttendance([]);
    setSaasSub(null);
    try {
      const [
        m,
        p,
        a,
        aud,
        pts,
        cpns,
        cpnRed,
        tiers,
        notifCfg,
        w,
        d,
        e,
        ann,
        st,
        inv,
        bkp,
        claims,
        refs,
        buds,
        reds,
        subDoc,
        plansList,
        sPays,
        tix,
      ] = await Promise.all([
        fetchGymMembers(activeGymId),
        fetchGymPayments(activeGymId),
        fetchGymAttendance(activeGymId),
        fetchAttendanceAuditLogs(activeGymId).catch(() => []),
        fetchPointsTransactions(activeGymId).catch(() => []),
        fetchGymCoupons(activeGymId).catch(() => []),
        fetchCouponRedemptions(activeGymId).catch(() => []),
        fetchFitnessUpgradeTiers(activeGymId, true),
        fetchGymNotificationConfig(activeGymId),
        fetchGymWorkouts(activeGymId),
        fetchGymDiets(activeGymId),
        fetchGymEnquiries(activeGymId),
        fetchGymAnnouncements(activeGymId, false),
        fetchAllStaff(activeGymId),
        fetchStaffInvites(activeGymId).catch(() => []),
        fetchGymBackups(activeGymId).catch(() => []),
        fetchLoyaltyClaims(activeGymId),
        fetchGymReferrals(activeGymId),
        fetchBuddyPairs(activeGymId),
        fetchRewardRedemptions(activeGymId),
        fetchSaasSubscription(activeGymId).catch(() => null),
        fetchSaasPlans(false).catch(() => DEFAULT_SAAS_PLANS),
        fetchOwnerSaasPayments(user.uid).catch(() => []),
        fetchMySupportTickets(user.uid).catch(() => []),
      ]);
      setMembers(m);
      setPayments(p);
      setAttendance(
        [...a].sort((x, y) =>
          (y.timestampISO || y.dateKey || "").localeCompare(x.timestampISO || x.dateKey || "")
        )
      );
      setAuditLogs([...aud].sort((x, y) => (y.dateKey || "").localeCompare(x.dateKey || "")));
      setPointsTransactions(pts);
      setCoupons(cpns);
      setCouponRedemptions(cpnRed);
      setAllUpgradeTiers(tiers);
      setNotifConfigDraft(notifCfg);
      setWorkouts(w);
      setDiets(d);
      setEnquiries(e);
      setAnnouncements(ann);
      setStaffList(st);
      setStaffInvites(inv);
      setBackups(bkp);
      setLoyaltyClaims(claims);
      setReferrals(refs);
      setBuddyPairs(buds);
      setRedemptions(reds);
      setSaasSub(subDoc);
      if (plansList.length > 0) setSaasPlans(plansList);
      if (subDoc?.planId) setUpgradePlanId(subDoc.planId);
      setSaasPayments(sPays);
      setSupportTickets(tix);
    } catch (err) {
      console.error("Failed loading admin data:", err);
    } finally {
      setLoading(false);
    }
  }, [user, isProvisionedInFirestore, hasAdminAccess, activeGymId]);

  useEffect(() => {
    setGymNameEdit(activeGym.name);
    setGymCityEdit(activeGym.city || "");
    setGymTaglineEdit(activeGym.tagline || "");
    setBranchNameEdit(activeGym.branchName || "Main Branch");
    setOrgIdEdit(activeGym.organizationId || activeGym.id);
    setRetentionDaysEdit(String(activeGym.dataRetentionDays ?? 365));
    setAutoPurgeEdit(Boolean(activeGym.autoPurgeExpiredLogs));
    setDeleteConfirmSlug("");
    setTenantLifecycleError("");
    try {
      setChecklistDismissed(
        localStorage.getItem(`titan_checklist_dismissed_${activeGym.id}`) === "1"
      );
    } catch {
      setChecklistDismissed(false);
    }
  }, [activeGym]);

  useEffect(() => {
    setAttSettingsDraft(attendanceSettings || DEFAULT_ATTENDANCE_SETTINGS);
  }, [attendanceSettings]);

  useEffect(() => {
    setAiSettingsDraft(aiSettings || DEFAULT_AI_SETTINGS);
  }, [aiSettings]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    if (user && hasAdminAccess && managedGyms.length > 1) {
      loadCombinedReport();
    } else {
      setCombinedReport(null);
    }
  }, [user, hasAdminAccess, managedGyms.length, loadCombinedReport]);

  // Metrics & Charts
  const todayISO = formatDateISO(new Date());
  const approvedPayments = payments.filter((p) => p.status === "Approved");
  const pendingPayments = payments.filter((p) => p.status === "Pending");
  const outstandingPayments = payments.filter((p) => p.status === "Outstanding");
  const totalRevenue = approvedPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const todayCheckIns = attendance.filter((a) => a.dateKey === todayISO).length;

  const expiringMembers = useMemo(() => {
    return members.filter((m) => {
      const days = daysUntilISO(m.expiryDate);
      return days !== null && days <= 14;
    });
  }, [members]);

  const planDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    members.forEach((m) => {
      const key = m.planName || "Unassigned";
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [members]);

  const attendanceChartData = useMemo(() => {
    const daysToShow = attendanceRange === "daily" ? 1 : attendanceRange === "weekly" ? 7 : 14;
    const result: { date: string; checkIns: number }[] = [];
    for (let i = daysToShow - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = formatDateISO(d);
      result.push({
        date: key.slice(5),
        checkIns: attendance.filter((a) => a.dateKey === key).length,
      });
    }
    return result;
  }, [attendance, attendanceRange]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (memberFilter === "active" && m.status !== "active") return false;
      if (memberFilter === "pending" && m.status !== "pending") return false;
      if (memberFilter === "expiring" && !expiringMembers.some((e) => e.id === m.id)) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.email || "").toLowerCase().includes(q) ||
        (m.phone || "").toLowerCase().includes(q) ||
        m.qrToken.toLowerCase().includes(q)
      );
    });
  }, [members, memberSearch, memberFilter, expiringMembers]);

  const filteredPayments = useMemo(() => {
    if (paymentFilter === "all") return payments;
    return payments.filter((p) => p.status === paymentFilter);
  }, [payments, paymentFilter]);

  if (previewDraft) {
    return (
      <PublicWebsite
        previewCms={previewDraft}
        onExitPreview={() => setPreviewDraft(null)}
      />
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold">Gym Admin Console</h1>
            <p className="text-sm text-zinc-400 mt-1.5">
              Sign in with Google or your staff email to manage members, payments, QR check-ins, loyalty programs, and your live website.
            </p>
          </div>
          <button
            onClick={() => setAuthModalOpen(true)}
            className="min-h-[46px] w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold hover:bg-emerald-400 cursor-pointer"
          >
            Sign In to Admin Console
          </button>
          <Link to="/" className="block text-xs text-zinc-400 hover:underline">
            Return to Website
          </Link>
        </div>
        <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      </div>
    );
  }



  if (!isProvisionedInFirestore) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-5">
          <h1 className="font-display text-3xl font-bold">Launch Your Gym Workspace</h1>
          <p className="text-sm text-zinc-400">
            No gyms are provisioned in Firestore yet. Initialize the flagship gym workspace as Gym Admin to start managing members and the live CMS.
          </p>
          <button
            onClick={async () => {
              await createGymWithDefaults({
                id: FLAGSHIP_GYM_ID,
                name: "Titan Fitness",
                slug: "titan-fitness",
                city: "Kadapa, Andhra Pradesh",
                ownerUid: user.uid,
                ownerName: user.displayName || "Admin",
                ownerEmail: user.email || "",
              });
              await reloadGymData();
            }}
            className="min-h-[46px] w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold hover:bg-emerald-400 cursor-pointer"
          >
            Initialize Flagship Gym Workspace
          </button>
        </div>
      </div>
    );
  }

  if (!hasAdminAccess) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <Shield className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="font-display text-2xl font-bold">Gym Owner / Admin Access Required</h1>
          <p className="text-sm text-zinc-400">
            Signed in as {user.email}.{" "}
            {isSuperAdmin
              ? "Platform Super Admin accounts govern the SaaS platform at /super-admin and do not auto-enter independent gym owners' workspaces."
              : `You do not have administrator permissions for ${activeGym.name}.`}
          </p>
          {isSuperAdmin && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
              <Link
                to="/super-admin"
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <Shield className="w-4 h-4" />
                Open Super Admin Control Center
              </Link>
            </div>
          )}
          {managedGyms.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-left space-y-2.5">
              <p className="text-xs font-semibold text-zinc-200">Switch to Your Authorized Gym / Branch:</p>
              <div className="flex flex-wrap gap-2">
                {managedGyms.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => selectGym(g.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    {g.name} ({g.branchName || g.city})
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/onboarding" className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold">
              Launch Your Gym
            </Link>
            <Link to="/member" className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium">
              Go to Member Portal
            </Link>
            <Link to="/" className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium">
              Platform Home
            </Link>
            <button onClick={signOut} className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-800 text-xs text-zinc-400 cursor-pointer">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleQrToken = async (rawToken: string) => {
    setQrVerification({ status: "verifying", message: "Validating QR pass..." });
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/qr/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ gymId: activeGymId, token: rawToken }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setQrVerification({
          status: "rejected",
          message: data?.error || "Invalid or expired QR pass.",
        });
        return;
      }

      const matched =
        data.mode === "rotating_signed"
          ? members.find((m) => m.uid === data.memberUid || m.id === data.memberUid)
          : members.find((m) => m.qrToken === data.staticQrToken);

      if (!matched) {
        setQrVerification({
          status: "rejected",
          message: "Member record not found at this gym branch.",
        });
        return;
      }

      try {
        const rec = await recordVerifiedScannerAttendance({
          gymId: activeGymId,
          member: matched,
          scannerUid: user.uid,
          scannerName: user.displayName || "Admin",
          branchName: attSettingsDraft.branchName || activeGym.name,
          method: "qr",
          qrNonce: data.nonce,
          requireActiveMembership: attSettingsDraft.requireActiveMembership,
          awardPointsIfEnabled: loyaltyConfig,
        });
        setQrVerification({
          status: "success",
          memberName: matched.name,
          memberPhotoUrl: matched.photoUrl,
          planName: matched.planName,
          membershipStatus: matched.status,
          branchName: rec.branchName,
          timestampISO: rec.timestampISO,
          message: `Verified check-in logged at ${rec.branchName}.`,
        });
        await loadAdminData();
      } catch (err) {
        setQrVerification({
          status: "rejected",
          memberName: matched.name,
          memberPhotoUrl: matched.photoUrl,
          planName: matched.planName,
          membershipStatus: matched.status,
          branchName: attSettingsDraft.branchName || activeGym.name,
          message: err instanceof Error ? err.message : "Could not record attendance.",
        });
      }
    } catch {
      setQrVerification({
        status: "rejected",
        message: "Network error verifying pass with server.",
      });
    }
  };

  const handleDirectMemberCheckIn = async (member: GymMember) => {
    setQrVerification({ status: "verifying", message: `Checking in ${member.name}...` });
    try {
      const rec = await recordVerifiedScannerAttendance({
        gymId: activeGymId,
        member,
        scannerUid: user.uid,
        scannerName: user.displayName || "Admin",
        branchName: attSettingsDraft.branchName || activeGym.name,
        method: "qr",
        qrNonce: `desk-${Date.now()}`,
        requireActiveMembership: attSettingsDraft.requireActiveMembership,
        awardPointsIfEnabled: loyaltyConfig,
      });
      setQrVerification({
        status: "success",
        memberName: member.name,
        memberPhotoUrl: member.photoUrl,
        planName: member.planName,
        membershipStatus: member.status,
        branchName: rec.branchName,
        timestampISO: rec.timestampISO,
        message: `Verified check-in logged at ${rec.branchName}.`,
      });
      await loadAdminData();
    } catch (err) {
      setQrVerification({
        status: "rejected",
        memberName: member.name,
        memberPhotoUrl: member.photoUrl,
        planName: member.planName,
        membershipStatus: member.status,
        branchName: attSettingsDraft.branchName || activeGym.name,
        message: err instanceof Error ? err.message : "Could not record attendance.",
      });
    }
  };

  const activeSaasPlan =
    saasPlans.find((p) => p.id === (saasSub?.planId || activeGym.subscriptionTier)) ||
    saasPlans[0] ||
    DEFAULT_SAAS_PLANS[0];
  const maxMembersAllowed = saasSub?.maxMembers ?? activeSaasPlan.maxMembers ?? 200;
  const maxBranchesAllowed = saasSub?.maxBranches ?? activeSaasPlan.maxBranches ?? 1;
  const memberLimitReached = members.length >= maxMembersAllowed;
  const branchLimitReached = managedGyms.length >= maxBranchesAllowed;

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (memberLimitReached) {
      setMemberLimitError(
        `Your current SaaS plan (${activeSaasPlan.name}) allows up to ${maxMembersAllowed.toLocaleString("en-IN")} members. Upgrade under SaaS Plan & Billing to add more.`
      );
      return;
    }
    setMemberLimitError("");
    const plan = plans.find((p) => p.id === mPlanId) || plans[0];
    const uid = `mem-${Date.now()}`;
    await upsertMemberByAdmin(
      activeGymId,
      {
        id: uid,
        uid,
        name: mName.trim(),
        email: mEmail.trim(),
        phone: mPhone.trim(),
        planId: plan?.id || "",
        planName: plan?.name || "",
        status: "active",
        startDate: todayISO,
        expiryDate: addDaysISO(plan?.durationDays || 30),
        qrToken: `GYM-${uid.slice(-6).toUpperCase()}`,
        goal: mGoal,
      },
      true
    );
    setShowAddMember(false);
    setMName("");
    setMEmail("");
    setMPhone("");
    await loadAdminData();
  };

  const handleExtendMember = async (m: GymMember, days: number) => {
    const nextExpiry = addDaysFromDateISO(m.expiryDate, days);
    await upsertMemberByAdmin(
      activeGymId,
      {
        ...m,
        status: "active",
        startDate: m.startDate || todayISO,
        expiryDate: nextExpiry,
      },
      false
    );
    await loadAdminData();
  };

  const handleSendExpiryAlert = async (m: GymMember) => {
    const days = daysUntilISO(m.expiryDate);
    await sendMemberNotification(activeGymId, {
      memberUid: m.uid,
      title: days !== null && days < 0 ? "Membership Expired — Renew Today" : "Membership Expiring Soon",
      body:
        days !== null && days < 0
          ? `Your ${m.planName || ""} plan expired on ${m.expiryDate}. Renew in your Member Portal to restore full gym access.`
          : `Your ${m.planName || ""} membership expires on ${m.expiryDate}. Renew early to keep your attendance streak unbroken.`,
      type: "expiry",
    });
    setExpirySentIds((prev) => ({ ...prev, [m.uid]: true }));
  };

  const handleAskAdminAi = async (customQuery?: string) => {
    const q = (customQuery || aiPrompt).trim();
    if (!q) return;
    setAiBusy(true);
    setAiError("");
    try {
      const idToken = await user.getIdToken();
      const targetGymIds =
        aiScope === "all" && managedGyms.length > 1
          ? managedGyms.map((g) => g.id)
          : [activeGymId];
      const res = await fetch("/api/admin-assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          gymId: activeGymId,
          gymIds: targetGymIds,
          prompt: q,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data?.error || "Gym Business Assistant request failed.");
      } else {
        setAiReply(data.reply || "");
      }
    } catch {
      setAiError("Network error contacting Gym Business Assistant.");
    } finally {
      setAiBusy(false);
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ["Name", "Email", "Phone", "Plan", "Status", "Start Date", "Expiry", "QR Token", "Referral Code"],
      ...members.map((m) => [
        m.name,
        m.email || "",
        m.phone || "",
        m.planName || "",
        m.status,
        m.startDate || "",
        m.expiryDate || "",
        m.qrToken,
        m.referralCode || "",
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeGym.slug}-members-${todayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJsonBackup = async () => {
    setExportApiBusy(true);
    setBackupNotice("");
    try {
      const bundle = await exportTenantBundleViaApi(activeGymId);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeGym.slug}-verified-export-${todayISO}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupNotice("Server-verified full tenant JSON export downloaded.");
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExportApiBusy(false);
    }
  };

  const navItems: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "cms", label: "Website Customization", icon: Globe },
    { id: "members", label: "Members & Renewals", icon: Users },
    { id: "payments", label: "Payments", icon: CreditCard },
    { id: "paymentSettings", label: "Payment Settings", icon: Wallet },
    { id: "coupons", label: "Coupons & Discounts", icon: Tag },
    { id: "finance", label: "Finance & P&L", icon: BarChart3 },
    { id: "attendance", label: "QR Attendance", icon: QrCode },
    { id: "loyalty", label: "Loyalty & Promos", icon: Trophy },
    { id: "aiAndUpgrades", label: "AI & Upgrades", icon: Sparkles },
    { id: "notifications", label: "Automation", icon: Bell },
    { id: "workouts", label: "Workouts & Diets", icon: Dumbbell },
    { id: "enquiries", label: "Enquiries", icon: MessageSquare },
    { id: "announcements", label: "Announcements", icon: Bell },
    { id: "staff", label: "Staff & Roles", icon: Shield },
    { id: "saasBilling", label: "SaaS Plan & Billing", icon: Receipt },
    { id: "settings", label: "Gym & Backups", icon: Settings },
  ];

  const selectSection = (id: AdminSection) => {
    setSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col lg:flex-row pb-20 lg:pb-0 overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-zinc-900 border-r border-zinc-800 p-4 flex-col justify-between">
        <div className="space-y-5">
          <div className="px-1 pt-1 space-y-2.5">
            <div>
              <div className="font-display text-xl font-bold text-zinc-100 truncate">{activeGym.name}</div>
              <p className="text-[11px] text-zinc-400 truncate">
                {activeGym.branchName || activeGym.city} ·{" "}
                <span
                  className={
                    activeGym.subscriptionStatus === "closed"
                      ? "text-rose-400 font-semibold"
                      : activeGym.subscriptionStatus === "suspended"
                      ? "text-amber-400 font-semibold"
                      : "text-emerald-400"
                  }
                >
                  {saasSub?.planName || activeSaasPlan.name} ({saasSub?.status || activeGym.subscriptionStatus})
                </span>
              </p>
            </div>
            {managedGyms.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-[10px] uppercase tracking-wider text-zinc-500">
                  Authorized Branch ({managedGyms.length}/{maxBranchesAllowed})
                </label>
                <select
                  value={activeGymId}
                  onChange={(e) => selectGym(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl bg-zinc-950 border border-zinc-800 px-2.5 text-xs text-zinc-100"
                >
                  {managedGyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} — {g.branchName || g.city}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {branchLimitReached ? (
              <button
                type="button"
                onClick={() => selectSection("saasBilling")}
                className="min-h-[36px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-200 hover:bg-amber-500/15 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Upgrade for More Branches
              </button>
            ) : (
              <Link
                to="/onboarding?mode=branch"
                className="min-h-[36px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                New Branch / Gym
              </Link>
            )}
          </div>

          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => selectSection(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-2 pt-4 border-t border-zinc-800">
          <Link
            to={`/gym/${activeGym.slug}`}
            className="inline-flex items-center justify-between px-3 py-2 rounded-lg text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <span>Public Branch URL</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          {isSuperAdmin && (
            <Link
              to="/super-admin"
              className="inline-flex items-center justify-between px-3 py-2 rounded-lg text-xs text-emerald-400 hover:bg-zinc-800"
            >
              <span>Platform Super Admin</span>
              <Shield className="w-3.5 h-3.5" />
            </Link>
          )}
          <button
            onClick={signOut}
            className="text-left px-3 py-2 rounded-lg text-xs text-zinc-400 hover:text-white cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-zinc-900 border-r border-zinc-800 p-4 flex flex-col justify-between z-10 overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div>
                  <div className="font-display text-lg font-bold text-white">{activeGym.name}</div>
                  <div className="text-[11px] text-zinc-400">
                    {activeGym.branchName || activeGym.city} · {activeGym.subscriptionStatus}
                  </div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {managedGyms.length > 0 && (
                <div className="space-y-1.5">
                  <select
                    value={activeGymId}
                    onChange={(e) => {
                      selectGym(e.target.value);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[40px] rounded-xl bg-zinc-950 border border-zinc-800 px-2.5 text-xs text-zinc-100"
                  >
                    {managedGyms.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} — {g.branchName || g.city}
                      </option>
                    ))}
                  </select>
                  {branchLimitReached ? (
                    <button
                      type="button"
                      onClick={() => selectSection("saasBilling")}
                      className="min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-200 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Upgrade for More Branches
                    </button>
                  ) : (
                    <Link
                      to="/onboarding?mode=branch"
                      className="min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-200"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-400" />
                      New Branch / Gym
                    </Link>
                  )}
                </div>
              )}
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => selectSection(item.id)}
                      className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-xs font-medium cursor-pointer ${
                        active ? "bg-emerald-500/15 text-emerald-400" : "text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="pt-4 border-t border-zinc-800 space-y-2">
              {isSuperAdmin && (
                <Link
                  to="/super-admin"
                  className="block px-3 py-2 text-xs text-emerald-400 font-semibold"
                >
                  Platform Super Admin
                </Link>
              )}
              <button onClick={signOut} className="w-full text-left px-3 py-2 text-xs text-zinc-400">
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-zinc-800 px-4 sm:px-6 flex items-center justify-between gap-3 bg-zinc-950/95 backdrop-blur">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-zinc-800 text-zinc-200 cursor-pointer"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-zinc-400 truncate">
              <span className="hidden sm:inline">{activeGym.name} / </span>
              <span className="text-zinc-100 font-semibold">
                {navItems.find((n) => n.id === section)?.label}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/gym/${activeGym.slug}`}
              className="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg border border-zinc-800 text-xs font-medium text-zinc-200 hover:bg-zinc-900 whitespace-nowrap"
            >
              Live Site
            </Link>
            <button
              onClick={() => selectSection("cms")}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 whitespace-nowrap cursor-pointer"
            >
              Edit Website
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {(saasSub?.status === "expired" || saasSub?.status === "past_due") && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Your SaaS plan ({saasSub.planName}) status is <strong className="uppercase">{saasSub.status}</strong>. Renew your platform software subscription to prevent workspace interruption.
                </span>
              </div>
              <button
                type="button"
                onClick={() => selectSection("saasBilling")}
                className="min-h-[34px] px-3 rounded-lg bg-amber-400 text-zinc-950 font-semibold cursor-pointer"
              >
                Renew SaaS Plan
              </button>
            </div>
          )}

          {welcomeGymId === activeGym.id && (
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-200">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Workspace initialized for <strong className="text-white">{activeGym.name}</strong>. Your public URL{" "}
                  <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-emerald-300">/gym/{activeGym.slug}</code> is live.
                </span>
              </div>
              <Link
                to={`/gym/${activeGym.slug}`}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap"
              >
                View Public Website
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {activeGym.approvalStatus === "pending_review" && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Review Status: <strong className="text-white">Pending Platform Approval</strong>. Your trial dashboard and storefront are active while platform administrators verify your gym.
                </span>
              </div>
            </div>
          )}

          {activeGym.approvalStatus === "rejected" && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  This gym was marked <strong className="uppercase">Rejected</strong> during platform review. Contact platform support or verify your gym details in Settings.
                </span>
              </div>
            </div>
          )}

          {(activeGym.subscriptionStatus === "closed" || activeGym.subscriptionStatus === "suspended") && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  This tenant is currently marked <strong className="uppercase">{activeGym.subscriptionStatus}</strong>. Public directory listing is hidden while your admin export and lifecycle tools remain accessible.
                </span>
              </div>
              <button
                type="button"
                onClick={() => selectSection("settings")}
                className="min-h-[34px] px-3 rounded-lg bg-rose-500/20 border border-rose-400/30 text-rose-100 font-semibold cursor-pointer"
              >
                Open Gym &amp; Backups
              </button>
            </div>
          )}

          {loading && (
            <div className="text-xs text-zinc-400">Syncing gym records from Firestore...</div>
          )}

          {section === "overview" && (
            <div className="space-y-6">
              {(() => {
                const cmsSource = draftCms || publishedCms;
                const slugPrefix = activeGym.slug.replace(/[^a-z0-9]/g, "").slice(0, 20) || "gym";
                const onboardingChecklist = [
                  {
                    id: "profile",
                    label: "Complete gym profile & address",
                    done: Boolean(activeGym.city && (activeGym.address || cmsSource.address) && (activeGym.contactPhone || cmsSource.contactPhone)),
                    target: "cms" as AdminSection,
                  },
                  {
                    id: "media",
                    label: "Upload gym logo & facility gallery",
                    done: Boolean(cmsSource.logoUrl && gallery.length > 0),
                    target: "cms" as AdminSection,
                  },
                  {
                    id: "plans",
                    label: "Configure membership plans",
                    done: plans.length > 0,
                    target: "cms" as AdminSection,
                  },
                  {
                    id: "upi",
                    label: "Configure UPI ID & payment QR",
                    done: Boolean(
                      (paymentSettings.upiId && paymentSettings.upiId !== `${slugPrefix}@upi`) ||
                        paymentSettings.qrImageUrl
                    ),
                    target: "paymentSettings" as AdminSection,
                  },
                  {
                    id: "trainers",
                    label: "Add coaching staff & trainers",
                    done: trainers.length > 0,
                    target: "cms" as AdminSection,
                  },
                  {
                    id: "website",
                    label: "Publish customized public website",
                    done: Boolean(publishedCms.publishedAt || draftCms?.publishedAt),
                    target: "cms" as AdminSection,
                  },
                  {
                    id: "staff",
                    label: "Invite branch managers or trainers",
                    done: staffList.length > 1 || staffInvites.length > 0,
                    target: "staff" as AdminSection,
                  },
                ];
                const completedCount = onboardingChecklist.filter((i) => i.done).length;
                if (checklistDismissed || completedCount === onboardingChecklist.length) {
                  return null;
                }
                return (
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold text-white">
                          Gym Setup Checklist
                        </h2>
                        <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                          {completedCount} of {onboardingChecklist.length} launch steps completed
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setChecklistDismissed(true);
                          try {
                            localStorage.setItem(`titan_checklist_dismissed_${activeGym.id}`, "1");
                          } catch {
                            // Ignore storage failure
                          }
                        }}
                        className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        Dismiss checklist
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {onboardingChecklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectSection(item.target)}
                          className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                            item.done
                              ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-300"
                              : "border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-600"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-medium">
                            <span className="truncate">{item.label}</span>
                            {item.done ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <span className="text-[11px] text-emerald-400 shrink-0">Setup →</span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-zinc-400">Total Members</p>
                  <div className="text-2xl sm:text-3xl font-display font-bold tabular-nums mt-1">{members.length}</div>
                  <p className="text-xs text-emerald-400 mt-1 tabular-nums">
                    {members.filter((m) => m.status === "active").length} active · {expiringMembers.length} expiring
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-zinc-400">Collected Revenue</p>
                  <div className="text-2xl sm:text-3xl font-display font-bold tabular-nums mt-1">
                    {formatCurrency(totalRevenue)}
                  </div>
                  <p className="text-xs text-amber-400 mt-1 tabular-nums">
                    {pendingPayments.length} pending approvals
                  </p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-zinc-400">Check-ins Today</p>
                  <div className="text-2xl sm:text-3xl font-display font-bold tabular-nums mt-1">{todayCheckIns}</div>
                  <p className="text-xs text-zinc-400 mt-1 tabular-nums">{attendance.length} total logged</p>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-zinc-400">Action Queue</p>
                  <div className="text-2xl sm:text-3xl font-display font-bold tabular-nums mt-1">
                    {enquiries.filter((e) => e.status === "New").length +
                      loyaltyClaims.filter((c) => c.status === "Pending").length}
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                    {enquiries.filter((e) => e.status === "New").length} leads · {loyaltyClaims.filter((c) => c.status === "Pending").length} claims
                  </p>
                </div>
              </div>

              {managedGyms.length > 1 && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-sm font-semibold text-white">
                        Authorized Multi-Branch Combined Reporting ({managedGyms.length} Branches)
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={loadCombinedReport}
                      disabled={combinedBusy}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${combinedBusy ? "animate-spin" : ""}`} />
                      {combinedBusy ? "Refreshing..." : "Refresh Combined"}
                    </button>
                  </div>

                  {combinedError && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                      {combinedError}
                    </div>
                  )}

                  {combinedReport && (
                    <>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                          <div className="text-[11px] text-zinc-400">Active / Total Members</div>
                          <div className="text-lg font-display font-bold tabular-nums mt-0.5">
                            {combinedReport.totals.activeMembers} / {combinedReport.totals.totalMembers}
                          </div>
                        </div>
                        <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                          <div className="text-[11px] text-zinc-400">Combined Revenue</div>
                          <div className="text-lg font-display font-bold text-emerald-400 tabular-nums mt-0.5">
                            {formatCurrency(combinedReport.totals.approvedRevenue)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                          <div className="text-[11px] text-zinc-400">Pending Approvals</div>
                          <div className="text-lg font-display font-bold text-amber-400 tabular-nums mt-0.5">
                            {formatCurrency(combinedReport.totals.pendingPaymentsAmount)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                          <div className="text-[11px] text-zinc-400">Combined Expenses</div>
                          <div className="text-lg font-display font-bold text-zinc-200 tabular-nums mt-0.5">
                            {formatCurrency(combinedReport.totals.paidExpenses)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                          <div className="text-[11px] text-zinc-400">Net Operating Profit</div>
                          <div className="text-lg font-display font-bold text-emerald-300 tabular-nums mt-0.5">
                            {formatCurrency(combinedReport.totals.netProfit)}
                          </div>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-zinc-800 text-zinc-400">
                            <tr>
                              <th className="py-2.5 pr-3">Branch</th>
                              <th className="py-2.5 px-3">Status</th>
                              <th className="py-2.5 px-3">Active / Total</th>
                              <th className="py-2.5 px-3">Revenue</th>
                              <th className="py-2.5 px-3">Expenses</th>
                              <th className="py-2.5 px-3">Check-ins Today</th>
                              <th className="py-2.5 pl-3 text-right">Switch</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/70">
                            {combinedReport.branches.map((b) => (
                              <tr key={b.gymId}>
                                <td className="py-2.5 pr-3">
                                  <div className="font-semibold text-white">{b.gymName}</div>
                                  <div className="text-[11px] text-zinc-400">
                                    {b.branchName} · {b.city}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 capitalize text-zinc-300">{b.subscriptionStatus}</td>
                                <td className="py-2.5 px-3 tabular-nums">
                                  {b.activeMembers} / {b.totalMembers}
                                </td>
                                <td className="py-2.5 px-3 text-emerald-400 tabular-nums">
                                  {formatCurrency(b.approvedRevenue)}
                                </td>
                                <td className="py-2.5 px-3 text-zinc-300 tabular-nums">
                                  {formatCurrency(b.paidExpenses)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums">{b.todayCheckIns}</td>
                                <td className="py-2.5 pl-3 text-right">
                                  {b.gymId === activeGymId ? (
                                    <span className="text-[11px] text-emerald-400 font-semibold">Current</span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => selectGym(b.gymId)}
                                      className="px-2.5 py-1 rounded-lg border border-zinc-700 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                                    >
                                      Open
                                    </button>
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

              {/* Gym Business AI Assistant */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-sm font-semibold text-white">Gym Business Assistant</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {managedGyms.length > 1 && (
                      <select
                        value={aiScope}
                        onChange={(e) => setAiScope(e.target.value as "current" | "all")}
                        className="min-h-[32px] rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 text-[11px] text-zinc-200"
                      >
                        <option value="current">Current Branch ({activeGym.name})</option>
                        <option value="all">All Authorized Branches ({managedGyms.length})</option>
                      </select>
                    )}
                    <span className="text-[11px] text-zinc-400">
                      RBAC-scoped live Firestore analysis (read-only)
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    "Compare this month's revenue, expenses, and net profit",
                    "List members expiring in 7 days and 30 days plus inactive 14+ days",
                    "Summarize coupon usage, active upgrade tiers, and pending payments",
                    "Identify attendance trends and actionable member retention priorities",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={aiBusy}
                      onClick={() => {
                        setAiPrompt(preset);
                        handleAskAdminAi(preset);
                      }}
                      className="min-h-[36px] rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer text-left"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAskAdminAi();
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Ask about revenue, expenses, expiries, inactive members, coupons, or trainers..."
                    className="flex-1 min-h-[44px] rounded-xl px-3.5 text-sm bg-zinc-950 border border-zinc-800"
                  />
                  <button
                    type="submit"
                    disabled={aiBusy}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiBusy ? "Analyzing..." : "Analyze Gym Data"}
                  </button>
                </form>
                {aiError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {aiError}
                  </div>
                )}
                {aiReply && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
                    {aiReply}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">14-Day Attendance Trend</h3>
                    <span className="text-xs text-zinc-400">QR &amp; Desk Check-ins</span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={attendanceChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                        <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                        <Area type="monotone" dataKey="checkIns" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold">Members by Plan</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={planDistribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                        <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                        <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === "cms" && (
            <CmsBuilderPanel onOpenPreview={(draft) => setPreviewDraft(draft)} />
          )}

          {section === "members" && (
            <div className="space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search name, email, phone, QR..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
                    {(["all", "active", "pending", "expiring"] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setMemberFilter(f)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs capitalize cursor-pointer whitespace-nowrap ${
                          memberFilter === f ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {members.length}/{maxMembersAllowed.toLocaleString("en-IN")} seats
                  </span>
                  <button
                    onClick={() => {
                      if (memberLimitReached) {
                        selectSection("saasBilling");
                        return;
                      }
                      setMemberLimitError("");
                      setShowAddMember(true);
                    }}
                    className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                      memberLimitReached
                        ? "bg-amber-400 text-zinc-950"
                        : "bg-emerald-500 text-zinc-950"
                    }`}
                  >
                    <UserPlus className="w-4 h-4" />
                    {memberLimitReached ? "Plan Limit Reached — Upgrade" : "Add Member"}
                  </button>
                </div>
              </div>
              {memberLimitError && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {memberLimitError}
                </div>
              )}

              {/* Mobile Member Cards */}
              <div className="md:hidden space-y-3">
                {filteredMembers.map((m) => {
                  const daysLeft = daysUntilISO(m.expiryDate);
                  return (
                    <div key={m.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-white">{m.name}</div>
                          <div className="text-zinc-400">{m.phone || m.email}</div>
                          <div className="text-zinc-400 mt-1 tabular-nums">
                            {m.planName || "No Plan"} · Exp: {m.expiryDate || "—"}
                            {daysLeft !== null && ` (${daysLeft >= 0 ? `${daysLeft}d left` : "Expired"})`}
                          </div>
                        </div>
                        <span
                          className={`font-semibold capitalize ${
                            m.status === "active"
                              ? "text-emerald-400"
                              : m.status === "pending"
                              ? "text-amber-400"
                              : "text-rose-400"
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleExtendMember(m, 30)}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-500/15 text-emerald-400 font-semibold"
                        >
                          +30d
                        </button>
                        <button
                          disabled={expirySentIds[m.uid]}
                          onClick={() => handleSendExpiryAlert(m)}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg border border-zinc-700 text-zinc-200 disabled:opacity-40"
                        >
                          <Send className="w-3 h-3" />
                          {expirySentIds[m.uid] ? "Alerted" : "Expiry Alert"}
                        </button>
                        <button
                          onClick={async () => {
                            await deleteGymMember(activeGymId, m.id);
                            await loadAdminData();
                          }}
                          className="min-h-[38px] px-3 rounded-lg text-rose-400 border border-rose-500/20"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Members Table */}
              <div className="hidden md:block bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3.5 px-4">Member</th>
                      <th className="py-3.5 px-4">Plan &amp; Status</th>
                      <th className="py-3.5 px-4">Start / Expiry</th>
                      <th className="py-3.5 px-4">Coach</th>
                      <th className="py-3.5 px-4 text-right">Extend / Alerts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredMembers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-zinc-500">
                          No members found matching your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredMembers.map((m) => {
                        const daysLeft = daysUntilISO(m.expiryDate);
                        return (
                          <tr key={m.id} className="hover:bg-zinc-800/30">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-zinc-100">{m.name}</div>
                              <div className="text-zinc-400">{m.phone || m.email}</div>
                              <div className="font-mono text-[11px] text-zinc-500">{m.qrToken}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div>{m.planName || "No Plan"}</div>
                              <div
                                className={`text-[11px] font-semibold capitalize ${
                                  m.status === "active"
                                    ? "text-emerald-400"
                                    : m.status === "pending"
                                    ? "text-amber-400"
                                    : "text-rose-400"
                                }`}
                              >
                                {m.status}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 tabular-nums">
                              <div>{m.expiryDate || "—"}</div>
                              {daysLeft !== null && (
                                <div className={daysLeft <= 7 ? "text-amber-300 text-[11px]" : "text-zinc-500 text-[11px]"}>
                                  {daysLeft >= 0 ? `${daysLeft} days left` : `Expired ${Math.abs(daysLeft)}d ago`}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <select
                                value={m.assignedTrainerUid || ""}
                                onChange={async (e) => {
                                  await upsertMemberByAdmin(
                                    activeGymId,
                                    { ...m, assignedTrainerUid: e.target.value },
                                    false
                                  );
                                  await loadAdminData();
                                }}
                                className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs"
                              >
                                <option value="">Unassigned</option>
                                {trainers.map((t) => (
                                  <option key={t.id} value={t.uid || t.id}>
                                    {t.name}
                                  </option>
                                ))}
                                {staffList
                                  .filter((s) => s.role === "trainer")
                                  .map((s) => (
                                    <option key={s.uid} value={s.uid}>
                                      {s.displayName} (Staff)
                                    </option>
                                  ))}
                              </select>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  max={365}
                                  value={customDaysByMember[m.id] ?? "30"}
                                  onChange={(e) =>
                                    setCustomDaysByMember((prev) => ({ ...prev, [m.id]: e.target.value }))
                                  }
                                  className="w-14 rounded-lg bg-zinc-950 border border-zinc-800 px-2 py-1 text-xs text-center tabular-nums"
                                  aria-label="Days to extend"
                                />
                                <button
                                  onClick={() =>
                                    handleExtendMember(m, Math.max(1, Number(customDaysByMember[m.id] ?? 30) || 30))
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 font-semibold hover:bg-emerald-500/25 cursor-pointer"
                                >
                                  +Extend
                                </button>
                                <button
                                  disabled={expirySentIds[m.uid]}
                                  onClick={() => handleSendExpiryAlert(m)}
                                  className="px-2.5 py-1.5 rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                                >
                                  {expirySentIds[m.uid] ? "Alerted" : "Remind"}
                                </button>
                                <button
                                  onClick={async () => {
                                    await deleteGymMember(activeGymId, m.id);
                                    await loadAdminData();
                                  }}
                                  className="p-1.5 text-rose-400 hover:bg-zinc-800 rounded-lg cursor-pointer"
                                  aria-label="Delete member"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "paymentSettings" && <PaymentSettingsPanel />}

          {section === "coupons" && (
            <CouponsManagerPanel gymId={activeGymId} plans={plans} />
          )}

          {section === "finance" && (
            <FinanceDashboardPanel
              gymId={activeGymId}
              gymName={activeGym.name}
              gymSlug={activeGym.slug}
              payments={payments}
              userUid={user.uid}
              userName={user.displayName || "Admin"}
              isSuperAdmin={isSuperAdmin}
              staffRecord={staffRecord}
            />
          )}

          {section === "payments" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
                  {(["all", "Pending", "Approved", "Outstanding", "Rejected", "Refunded"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setPaymentFilter(f)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs cursor-pointer whitespace-nowrap ${
                        paymentFilter === f ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                {members.length > 0 && (
                  <button
                    onClick={async () => {
                      const m = members[0];
                      const p = plans[0];
                      await createPaymentRecord(activeGymId, {
                        id: `pay-${Date.now()}`,
                        memberUid: m.uid,
                        memberName: m.name,
                        planId: p?.id || "",
                        planName: p?.name || "Basic",
                        amount: p?.price || 1299,
                        currency: "INR",
                        method: "Desk Invoice",
                        status: "Outstanding",
                        notes: "Created by admin",
                      });
                      await loadAdminData();
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-700 text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Log Outstanding Invoice
                  </button>
                )}
              </div>

              {/* Mobile Payment Cards */}
              <div className="md:hidden space-y-3">
                {filteredPayments.map((p) => (
                  <div key={p.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-white">{p.memberName}</div>
                        <div className="text-zinc-400">{p.planName} · {p.method || "UPI"}</div>
                        <div className="font-mono text-zinc-500 mt-0.5">{p.referenceCode || "—"}</div>
                        {p.couponCode && (
                          <div className="text-[11px] text-emerald-400 mt-0.5">
                            Coupon: {p.couponCode} (-{formatCurrency(p.couponDiscountAmount || 0)})
                          </div>
                        )}
                        {p.rejectionReason && (
                          <div className="text-[11px] text-rose-300 mt-0.5">Reason: {p.rejectionReason}</div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold tabular-nums text-white">
                          {formatCurrency(p.amount, p.currency || "INR")}
                        </div>
                        <div
                          className={
                            p.status === "Approved"
                              ? "text-emerald-400 font-semibold"
                              : p.status === "Pending"
                              ? "text-amber-300 font-semibold"
                              : "text-rose-400 font-semibold"
                          }
                        >
                          {p.status}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(p.hasScreenshot || p.proofId) && (
                        <button
                          type="button"
                          onClick={async () => {
                            setProofModal({ payment: p, proof: null, loading: true });
                            const proof = await fetchPaymentProof(activeGymId, p.proofId || p.id);
                            setProofModal({ payment: p, proof, loading: false });
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg border border-zinc-700 text-zinc-100"
                        >
                          <Eye className="w-3.5 h-3.5 text-emerald-400" />
                          View Proof
                        </button>
                      )}
                      {(p.status === "Pending" || p.status === "Outstanding") && (
                        <>
                          <button
                            onClick={async () => {
                              const plan = plans.find((pl) => pl.id === p.planId || pl.name === p.planName);
                              await approvePaymentAndActivateMember(activeGymId, p, plan?.durationDays || 30, {
                                uid: user.uid,
                                name: user.displayName || "Admin",
                              });
                              await loadAdminData();
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-emerald-500 text-zinc-950 font-semibold"
                          >
                            Approve &amp; Activate
                          </button>
                          <button
                            onClick={() => {
                              setRejectModalPayment(p);
                              setRejectReason("");
                            }}
                            className="min-h-[38px] px-3 rounded-lg border border-rose-500/40 text-rose-300"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {p.status === "Approved" && (
                        <button
                          onClick={() => {
                            setRefundModalPayment(p);
                            setRefundAmountInput(String(p.amount));
                            setRefundNotesInput("");
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg border border-zinc-700 text-zinc-300"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Refund
                        </button>
                      )}
                      <button
                        onClick={() => setReceiptPayment(p)}
                        className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg border border-zinc-700 text-zinc-200"
                      >
                        <Receipt className="w-3.5 h-3.5" /> Receipt
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Payments Table */}
              <div className="hidden md:block bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3.5 px-4">Member</th>
                      <th className="py-3.5 px-4">Plan &amp; Coupon</th>
                      <th className="py-3.5 px-4">Amount</th>
                      <th className="py-3.5 px-4">Method &amp; Ref</th>
                      <th className="py-3.5 px-4">Status &amp; Audit</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-zinc-500">
                          No payment records in this view.
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3.5 px-4 font-semibold">{p.memberName}</td>
                          <td className="py-3.5 px-4">
                            <div>{p.planName}</div>
                            {p.couponCode && (
                              <div className="text-[11px] font-mono text-emerald-400">
                                {p.couponCode} (-{formatCurrency(p.couponDiscountAmount || 0)})
                              </div>
                            )}
                            {p.discountApplied && !p.couponCode && (
                              <div className="text-[11px] text-emerald-400">{p.discountApplied}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums">
                            <div>{formatCurrency(p.amount, p.currency || "INR")}</div>
                            {p.originalAmount && p.originalAmount > p.amount && (
                              <div className="text-[11px] line-through text-zinc-500">
                                {formatCurrency(p.originalAmount, p.currency || "INR")}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div>{p.method || "UPI"}</div>
                            <div className="text-zinc-400 font-mono">{p.referenceCode || "—"}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-semibold ${
                                p.status === "Approved"
                                  ? "text-emerald-400"
                                  : p.status === "Pending"
                                  ? "text-amber-400"
                                  : "text-rose-400"
                              }`}
                            >
                              {p.status}
                            </span>
                            {p.reviewedByName && (
                              <div className="text-[11px] text-zinc-500">By {p.reviewedByName}</div>
                            )}
                            {p.rejectionReason && (
                              <div className="text-[11px] text-rose-300 max-w-[180px] truncate" title={p.rejectionReason}>
                                {p.rejectionReason}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {(p.hasScreenshot || p.proofId) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setProofModal({ payment: p, proof: null, loading: true });
                                  const proof = await fetchPaymentProof(activeGymId, p.proofId || p.id);
                                  setProofModal({ payment: p, proof, loading: false });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 text-zinc-100 hover:bg-zinc-800 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-emerald-400" />
                                Proof
                              </button>
                            )}
                            {(p.status === "Pending" || p.status === "Outstanding") && (
                              <>
                                <button
                                  onClick={async () => {
                                    const plan = plans.find((pl) => pl.id === p.planId || pl.name === p.planName);
                                    await approvePaymentAndActivateMember(
                                      activeGymId,
                                      p,
                                      plan?.durationDays || 30,
                                      { uid: user.uid, name: user.displayName || "Admin" }
                                    );
                                    await loadAdminData();
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  Approve
                                </button>
                                <button
                                  onClick={() => {
                                    setRejectModalPayment(p);
                                    setRejectReason("");
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {p.status === "Approved" && (
                              <button
                                onClick={() => {
                                  setRefundModalPayment(p);
                                  setRefundAmountInput(String(p.amount));
                                  setRefundNotesInput("");
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Refund
                              </button>
                            )}
                            <button
                              onClick={() => setReceiptPayment(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                              <Receipt className="w-3 h-3" />
                              Receipt
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "attendance" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 space-y-4">
                  <QrCameraScanner
                    onScanToken={handleQrToken}
                    onCheckInMember={handleDirectMemberCheckIn}
                    members={members}
                    verification={qrVerification}
                    settings={attSettingsDraft}
                  />
                </div>

                <div className="lg:col-span-6 space-y-5">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Attendance Trend</h3>
                      <div className="flex gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
                        {(["daily", "weekly", "monthly"] as const).map((r) => (
                          <button
                            key={r}
                            onClick={() => setAttendanceRange(r)}
                            className={`px-2.5 py-1 rounded text-xs capitalize cursor-pointer ${
                              attendanceRange === r ? "bg-zinc-800 text-zinc-100" : "text-zinc-400"
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={attendanceChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                          <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                          <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                          <Tooltip contentStyle={{ backgroundColor: "#18181b", borderColor: "#27272a", fontSize: 12 }} />
                          <Bar dataKey="checkIns" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Admin Manual Attendance Correction (Audited) */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setCorrStatus(null);
                      const m = members.find((mem) => mem.uid === corrMemberUid);
                      if (!m) {
                        setCorrStatus({ ok: false, msg: "Select a member to apply correction." });
                        return;
                      }
                      if (!attSettingsDraft.allowManualAdminOverride && !isSuperAdmin) {
                        setCorrStatus({
                          ok: false,
                          msg: "Manual admin override is disabled in QR Security Settings.",
                        });
                        return;
                      }
                      setCorrBusy(true);
                      try {
                        await recordAdminAttendanceCorrection({
                          gymId: activeGymId,
                          member: m,
                          dateKey: corrDateKey || todayISO,
                          reason: corrReason.trim(),
                          branchName: attSettingsDraft.branchName || activeGym.name,
                          adminUid: user.uid,
                          adminName: user.displayName || "Admin",
                          remove: corrRemove,
                        });
                        setCorrReason("");
                        setCorrStatus({
                          ok: true,
                          msg: `Logged ${corrRemove ? "removal" : "manual add"} correction for ${m.name} (${corrDateKey}).`,
                        });
                        await loadAdminData();
                      } catch (err) {
                        setCorrStatus({
                          ok: false,
                          msg: err instanceof Error ? err.message : "Could not record manual correction.",
                        });
                      } finally {
                        setCorrBusy(false);
                      }
                    }}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">Admin Manual Attendance Correction</span>
                      <span className="text-[11px] text-amber-300">Mandatory Audit Log</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        required
                        value={corrMemberUid}
                        onChange={(e) => setCorrMemberUid(e.target.value)}
                        className="min-h-[40px] rounded-xl px-2.5 bg-zinc-950 border border-zinc-800"
                      >
                        <option value="">Select Member...</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.uid}>
                            {m.name} ({m.status})
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        required
                        value={corrDateKey}
                        onChange={(e) => setCorrDateKey(e.target.value)}
                        className="min-h-[40px] rounded-xl px-2.5 bg-zinc-950 border border-zinc-800 tabular-nums"
                      />
                      <select
                        value={corrRemove ? "remove" : "add"}
                        onChange={(e) => setCorrRemove(e.target.value === "remove")}
                        className="min-h-[40px] rounded-xl px-2.5 bg-zinc-950 border border-zinc-800"
                      >
                        <option value="add">Add Check-In</option>
                        <option value="remove">Remove Check-In</option>
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={corrReason}
                        onChange={(e) => setCorrReason(e.target.value)}
                        placeholder="Mandatory correction reason (e.g. Member forgot phone / wrong date)"
                        className="flex-1 min-h-[40px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                      />
                      <button
                        type="submit"
                        disabled={corrBusy}
                        className="min-h-[40px] px-4 rounded-xl bg-amber-400 text-zinc-950 font-semibold hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                      >
                        {corrBusy ? "Saving..." : "Apply Correction"}
                      </button>
                    </div>
                    {corrStatus && (
                      <div
                        className={`rounded-xl border p-2.5 ${
                          corrStatus.ok
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                        }`}
                      >
                        {corrStatus.msg}
                      </div>
                    )}
                  </form>
                </div>
              </div>

              {/* QR Security & Biometric Device Settings */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAttSettingsNotice("");
                  await saveAttendanceSettings(activeGymId, attSettingsDraft);
                  await reloadGymData();
                  setAttSettingsNotice("Attendance, QR security & biometric adapter settings saved.");
                  setTimeout(() => setAttSettingsNotice(""), 3500);
                }}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Fingerprint className="w-4 h-4 text-cyan-400" />
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        QR Security &amp; Modular Fingerprint Terminal Settings
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        Biometric hardware is strictly optional; zero raw fingerprint images or biometric templates are ever stored in this database.
                      </p>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400 cursor-pointer"
                  >
                    Save Device Settings
                  </button>
                </div>

                {attSettingsNotice && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-300">
                    {attSettingsNotice}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Branch / Gate Name</span>
                    <input
                      value={attSettingsDraft.branchName}
                      onChange={(e) => setAttSettingsDraft({ ...attSettingsDraft, branchName: e.target.value })}
                      className="w-full min-h-[38px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">QR Rotation Window (sec)</span>
                    <input
                      type="number"
                      min={30}
                      max={600}
                      value={attSettingsDraft.qrRotationSeconds}
                      onChange={(e) =>
                        setAttSettingsDraft({
                          ...attSettingsDraft,
                          qrRotationSeconds: Number(e.target.value) || 90,
                        })
                      }
                      className="w-full min-h-[38px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Adapter Mode</span>
                    <select
                      value={attSettingsDraft.deviceAdapterType}
                      onChange={(e) =>
                        setAttSettingsDraft({
                          ...attSettingsDraft,
                          deviceAdapterType: e.target.value as AttendanceSettings["deviceAdapterType"],
                        })
                      }
                      className="w-full min-h-[38px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                    >
                      <option value="qr_only">QR Pass Only (Active)</option>
                      <option value="qr_and_biometric">QR + Certified Fingerprint Terminal</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Biometric Terminal Name (opt)</span>
                    <input
                      value={attSettingsDraft.biometricProviderName || ""}
                      onChange={(e) =>
                        setAttSettingsDraft({ ...attSettingsDraft, biometricProviderName: e.target.value })
                      }
                      placeholder="e.g. ZKTeco USB / Local Bridge"
                      className="w-full min-h-[38px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attSettingsDraft.requireActiveMembership}
                      onChange={(e) =>
                        setAttSettingsDraft({ ...attSettingsDraft, requireActiveMembership: e.target.checked })
                      }
                    />
                    <span>Require Active Membership</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attSettingsDraft.allowStaticTokenFallback}
                      onChange={(e) =>
                        setAttSettingsDraft({ ...attSettingsDraft, allowStaticTokenFallback: e.target.checked })
                      }
                    />
                    <span>Allow Printed Card Fallback</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attSettingsDraft.allowManualAdminOverride}
                      onChange={(e) =>
                        setAttSettingsDraft({ ...attSettingsDraft, allowManualAdminOverride: e.target.checked })
                      }
                    />
                    <span>Allow Audited Admin Corrections</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attSettingsDraft.fingerprintSupportEnabled}
                      onChange={(e) =>
                        setAttSettingsDraft({ ...attSettingsDraft, fingerprintSupportEnabled: e.target.checked })
                      }
                    />
                    <span>Enable Hardware Fingerprint Adapter</span>
                  </label>
                </div>
              </form>

              {/* Verified Attendance Log & Correction Audit Log */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-white">Verified Attendance Log</h3>
                    <span className="text-[11px] text-zinc-400 tabular-nums">{attendance.length} records</span>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-800 text-zinc-400">
                      <tr>
                        <th className="py-3 px-4">Member</th>
                        <th className="py-3 px-4">Date &amp; Time</th>
                        <th className="py-3 px-4">Branch</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4">Verified By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {attendance.slice(0, 40).map((a) => (
                        <tr key={a.id}>
                          <td className="py-3 px-4 font-semibold text-white">{a.memberName}</td>
                          <td className="py-3 px-4 tabular-nums text-zinc-300">
                            <div>{a.dateKey}</div>
                            {a.timestampISO && (
                              <div className="text-[11px] text-zinc-500">
                                {new Date(a.timestampISO).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-zinc-400">{a.branchName || "Main Branch"}</td>
                          <td className="py-3 px-4 uppercase font-mono text-emerald-400">{a.method}</td>
                          <td className="py-3 px-4 text-zinc-400">{a.scannerName || "Staff"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-amber-400" />
                      <h3 className="text-xs font-semibold text-white">Immutable Correction Audit Log</h3>
                    </div>
                    <span className="text-[11px] text-zinc-400 tabular-nums">{auditLogs.length} entries</span>
                  </div>
                  {auditLogs.length === 0 ? (
                    <p className="p-6 text-xs text-zinc-500 text-center">No manual attendance corrections logged.</p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-800 text-zinc-400">
                        <tr>
                          <th className="py-2.5 px-3">Member</th>
                          <th className="py-2.5 px-3">Action</th>
                          <th className="py-2.5 px-3">Reason</th>
                          <th className="py-2.5 px-3">Admin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {auditLogs.slice(0, 30).map((log) => (
                          <tr key={log.id}>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-white">{log.memberName}</div>
                              <div className="text-[11px] text-zinc-500 tabular-nums">{log.dateKey}</div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-amber-300">{log.action}</td>
                            <td className="py-2.5 px-3 text-zinc-300">{log.reason}</td>
                            <td className="py-2.5 px-3 text-zinc-400">{log.performedByName}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === "loyalty" && (
            <LoyaltyManagerPanel
              gymId={activeGymId}
              members={members}
              attendance={attendance}
              loyaltyConfig={loyaltyConfig}
              loyaltyClaims={loyaltyClaims}
              referrals={referrals}
              buddyPairs={buddyPairs}
              redemptions={redemptions}
              pointsTransactions={pointsTransactions}
              payments={payments}
              coupons={coupons}
              couponRedemptions={couponRedemptions}
              adminUid={user.uid}
              adminName={user.displayName || "Admin"}
              onRefresh={async () => {
                await reloadGymData();
                await loadAdminData();
              }}
            />
          )}

          {section === "aiAndUpgrades" && (
            <div className="space-y-6">
              {/* Gym AI Governance Settings */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAiSettingsSaved("");
                  await saveGymAiSettings(activeGymId, aiSettingsDraft);
                  await reloadGymData();
                  setAiSettingsSaved("Gym AI controls & privacy limits updated.");
                  setTimeout(() => setAiSettingsSaved(""), 3500);
                }}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-emerald-400" />
                    <div>
                      <h3 className="text-sm font-semibold text-white">AI Fitness &amp; Business Assistant Controls</h3>
                      <p className="text-[11px] text-zinc-400">
                        Control member AI access, private discomfort image uploads, daily request limits, and admin analyst permissions.
                      </p>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400 cursor-pointer"
                  >
                    Save AI Settings
                  </button>
                </div>

                {aiSettingsSaved && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-300">
                    {aiSettingsSaved}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiSettingsDraft.memberAiEnabled}
                      onChange={(e) => setAiSettingsDraft({ ...aiSettingsDraft, memberAiEnabled: e.target.checked })}
                    />
                    <span>Enable Member AI Coach</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiSettingsDraft.allowInjuryImageUploads}
                      onChange={(e) =>
                        setAiSettingsDraft({ ...aiSettingsDraft, allowInjuryImageUploads: e.target.checked })
                      }
                    />
                    <span>Allow Consented Injury Photos</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiSettingsDraft.adminAiEnabled}
                      onChange={(e) => setAiSettingsDraft({ ...aiSettingsDraft, adminAiEnabled: e.target.checked })}
                    />
                    <span>Enable Admin Business AI</span>
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Daily Member AI Messages</span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={aiSettingsDraft.memberAiDailyLimit}
                      onChange={(e) =>
                        setAiSettingsDraft({
                          ...aiSettingsDraft,
                          memberAiDailyLimit: Number(e.target.value) || 25,
                        })
                      }
                      className="w-full min-h-[38px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 tabular-nums"
                    />
                  </label>
                </div>
              </form>

              {/* Fitness & Coaching Upgrade Tiers Manager */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Fitness &amp; Coaching Upgrade Tiers ({allUpgradeTiers.length})
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Members see these tiers on &quot;Upgrade Your Plan&quot; inside their Member Portal and checkout via UPI.
                    </p>
                  </div>
                </div>

                {tierNotice && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-300">
                    {tierNotice}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {allUpgradeTiers.map((tier) => (
                    <div
                      key={tier.id}
                      className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-white">{tier.name}</span>
                          <span className={tier.active ? "text-emerald-400 font-semibold" : "text-zinc-500"}>
                            {tier.active ? "Active" : "Hidden"}
                          </span>
                        </div>
                        <div className="font-display text-xl font-bold text-white tabular-nums">
                          {formatCurrency(tier.price, tier.currency)} / {tier.durationDays}d
                        </div>
                        {tier.tagline && <p className="text-zinc-400">{tier.tagline}</p>}
                        <div className="text-[11px] text-zinc-400 space-y-1">
                          <div>AI Assistant: {tier.aiEnabled ? "Included" : "No"}</div>
                          <div>1-on-1 Coach Review: {tier.trainerMonitoringEnabled ? "Included" : "No"}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
                        <button
                          type="button"
                          onClick={() =>
                            setTierForm({
                              id: tier.id,
                              name: tier.name,
                              tagline: tier.tagline || "",
                              price: String(tier.price),
                              durationDays: String(tier.durationDays),
                              featuresText: tier.features.join("\n"),
                              limitationsText: tier.limitations.join("\n"),
                              aiEnabled: tier.aiEnabled,
                              trainerMonitoringEnabled: tier.trainerMonitoringEnabled,
                              recommended: Boolean(tier.recommended),
                              active: tier.active,
                              order: String(tier.order ?? 1),
                            })
                          }
                          className="flex-1 min-h-[34px] rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteFitnessUpgradeTier(activeGymId, tier.id);
                            await loadAdminData();
                            await reloadGymData();
                          }}
                          className="p-2 text-rose-400 hover:bg-zinc-900 rounded-lg cursor-pointer"
                          aria-label="Delete tier"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const id = tierForm.id.trim() || `tier-${Date.now()}`;
                    await saveFitnessUpgradeTier(activeGymId, {
                      id,
                      name: tierForm.name.trim(),
                      tagline: tierForm.tagline.trim(),
                      price: Math.max(0, Number(tierForm.price) || 0),
                      currency: "INR",
                      durationDays: Math.max(1, Number(tierForm.durationDays) || 30),
                      features: tierForm.featuresText
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      limitations: tierForm.limitationsText
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      aiEnabled: tierForm.aiEnabled,
                      trainerMonitoringEnabled: tierForm.trainerMonitoringEnabled,
                      recommended: tierForm.recommended,
                      active: tierForm.active,
                      order: Number(tierForm.order) || 1,
                    });
                    setTierNotice(`Saved upgrade tier "${tierForm.name.trim()}".`);
                    setTierForm((prev) => ({ ...prev, id: "", name: "", tagline: "" }));
                    await loadAdminData();
                    await reloadGymData();
                  }}
                  className="pt-4 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <input
                    required
                    value={tierForm.name}
                    onChange={(e) => setTierForm({ ...tierForm, name: e.target.value })}
                    placeholder="Tier Name (e.g. AI Nutrition Pro)"
                    className="min-h-[40px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                  />
                  <input
                    value={tierForm.tagline}
                    onChange={(e) => setTierForm({ ...tierForm, tagline: e.target.value })}
                    placeholder="Short tagline"
                    className="min-h-[40px] rounded-xl px-3 bg-zinc-950 border border-zinc-800"
                  />
                  <input
                    type="number"
                    required
                    min={0}
                    value={tierForm.price}
                    onChange={(e) => setTierForm({ ...tierForm, price: e.target.value })}
                    placeholder="Price (INR)"
                    className="min-h-[40px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                  <input
                    type="number"
                    required
                    min={1}
                    value={tierForm.durationDays}
                    onChange={(e) => setTierForm({ ...tierForm, durationDays: e.target.value })}
                    placeholder="Duration (days)"
                    className="min-h-[40px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                  <textarea
                    rows={3}
                    value={tierForm.featuresText}
                    onChange={(e) => setTierForm({ ...tierForm, featuresText: e.target.value })}
                    placeholder="Included features (one per line)"
                    className="sm:col-span-2 rounded-xl p-3 bg-zinc-950 border border-zinc-800"
                  />
                  <textarea
                    rows={3}
                    value={tierForm.limitationsText}
                    onChange={(e) => setTierForm({ ...tierForm, limitationsText: e.target.value })}
                    placeholder="Limitations / Disclaimers (one per line)"
                    className="sm:col-span-2 rounded-xl p-3 bg-zinc-950 border border-zinc-800"
                  />
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tierForm.aiEnabled}
                      onChange={(e) => setTierForm({ ...tierForm, aiEnabled: e.target.checked })}
                    />
                    <span>Unlocks AI Coach</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tierForm.trainerMonitoringEnabled}
                      onChange={(e) =>
                        setTierForm({ ...tierForm, trainerMonitoringEnabled: e.target.checked })
                      }
                    />
                    <span>Unlocks Trainer Monitoring</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tierForm.recommended}
                      onChange={(e) => setTierForm({ ...tierForm, recommended: e.target.checked })}
                    />
                    <span>Highlight Recommended</span>
                  </label>
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-xl bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400 cursor-pointer"
                  >
                    {tierForm.id ? "Update Upgrade Tier" : "Add Upgrade Tier"}
                  </button>
                </form>
              </div>
            </div>
          )}

          {section === "notifications" && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-white">Automated Member Notification Rules</h3>
                  <p className="text-zinc-400">
                    Configure real event rules for expiries, pending payments, low attendance, and challenge milestones.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={scanBusy}
                    onClick={async () => {
                      setScanBusy(true);
                      setNotifNotice("");
                      try {
                        const res = await runNotificationAutomationScan({
                          gymId: activeGymId,
                          config: notifConfigDraft,
                          members,
                          payments,
                          attendance,
                          loyaltyConfig,
                        });
                        setNotifNotice(
                          `Automation scan complete: ${res.dispatched} notifications queued (Expiry: ${res.breakdown.expiry || 0}, Payments: ${res.breakdown.pendingPayment || 0}, Low Attendance: ${res.breakdown.lowAttendance || 0}, Rewards: ${res.breakdown.rewardEligibility || 0}).`
                        );
                      } finally {
                        setScanBusy(false);
                      }
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-emerald-300 font-semibold hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {scanBusy ? "Scanning..." : "Run Automation Scan Now"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await saveGymNotificationConfig(activeGymId, notifConfigDraft);
                      setNotifNotice("Notification automation rules saved.");
                    }}
                    className="min-h-[40px] rounded-xl bg-emerald-500 px-4 text-zinc-950 font-semibold hover:bg-emerald-400 cursor-pointer"
                  >
                    Save Rules
                  </button>
                </div>
              </div>

              {notifNotice && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-300">
                  {notifNotice}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {(
                  [
                    { key: "expiry30d", label: "30-Day Expiry Alert", desc: "Notify before monthly cycle ends" },
                    { key: "expiry7d", label: "7-Day Expiry Alert", desc: "Urgent renewal reminder window" },
                    { key: "expiry1d", label: "1-Day Final Alert", desc: "Day-before expiration alert" },
                    { key: "pendingPayment", label: "Pending Payment Reminder", desc: "Remind members with unpaid / pending proof" },
                    { key: "recentlyExpired", label: "Recently Expired Alert", desc: "Reactivation prompt after expiry" },
                    { key: "newRegistration", label: "New Registration Welcome", desc: "Onboarding welcome message" },
                    { key: "lowAttendance", label: "Low Attendance / Inactivity", desc: "Nudge inactive members after N days" },
                    { key: "rewardEligibility", label: "Challenge Milestone Alert", desc: "Alert when 90-day target is reached" },
                    { key: "newEnquiry", label: "New Website Enquiry Alert", desc: "Track new public leads for follow-up" },
                  ] as const
                ).map((rule) => {
                  const cfgRule = notifConfigDraft[rule.key];
                  return (
                    <div
                      key={rule.key}
                      className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3"
                    >
                      <label className="flex items-center justify-between font-semibold text-white cursor-pointer">
                        <span>{rule.label}</span>
                        <input
                          type="checkbox"
                          checked={cfgRule.enabled}
                          onChange={(e) =>
                            setNotifConfigDraft({
                              ...notifConfigDraft,
                              [rule.key]: { ...cfgRule, enabled: e.target.checked },
                            })
                          }
                        />
                      </label>
                      <p className="text-zinc-400 text-[11px]">{rule.desc}</p>
                      <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                        <span>Threshold (days)</span>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={cfgRule.daysThreshold}
                          onChange={(e) =>
                            setNotifConfigDraft({
                              ...notifConfigDraft,
                              [rule.key]: {
                                ...cfgRule,
                                daysThreshold: Math.max(0, Number(e.target.value) || 0),
                              },
                            })
                          }
                          className="w-20 min-h-[34px] rounded-lg px-2 bg-zinc-900 border border-zinc-800 text-white text-center tabular-nums"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          )}



          {section === "workouts" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const exercises = wExercises
                    .split("\n")
                    .map((line) => {
                      const [name, sets = "3", reps = "10", rest = "60s"] = line.split("|").map((s) => s.trim());
                      return { name, sets, reps, rest };
                    })
                    .filter((ex) => ex.name);
                  await saveWorkoutPlan(
                    activeGymId,
                    {
                      id: `wk-${Date.now()}`,
                      title: wTitle.trim(),
                      memberUid: wMemberUid,
                      trainerUid: user.uid,
                      exercises,
                    },
                    true
                  );
                  setWTitle("");
                  await loadAdminData();
                }}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
              >
                <h3 className="text-sm font-semibold">Assign Workout Plan</h3>
                <input
                  type="text"
                  required
                  value={wTitle}
                  onChange={(e) => setWTitle(e.target.value)}
                  placeholder="Workout Title (e.g. Upper/Lower Hypertrophy)"
                  className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                />
                <select
                  value={wMemberUid}
                  onChange={(e) => setWMemberUid(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                >
                  <option value="">Template (All Members)</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.uid}>{m.name}</option>
                  ))}
                </select>
                <textarea
                  rows={4}
                  value={wExercises}
                  onChange={(e) => setWExercises(e.target.value)}
                  placeholder="Exercise | Sets | Reps | Rest (one per line)"
                  className="w-full rounded-xl px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800"
                />
                <button type="submit" className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                  Save Workout Plan ({workouts.length} active)
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const meals = dMeals
                    .split("\n")
                    .map((line) => {
                      const [mealTime, items = "", macros = ""] = line.split("|").map((s) => s.trim());
                      return { mealTime, items, macros };
                    })
                    .filter((m) => m.mealTime);
                  await saveDietPlan(
                    activeGymId,
                    {
                      id: `diet-${Date.now()}`,
                      title: dTitle.trim(),
                      caloriesTarget: Number(dCals) || 2200,
                      proteinGrams: Number(dProtein) || 150,
                      memberUid: dMemberUid,
                      trainerUid: user.uid,
                      meals,
                    },
                    true
                  );
                  setDTitle("");
                  await loadAdminData();
                }}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
              >
                <h3 className="text-sm font-semibold">Assign Diet Plan</h3>
                <input
                  type="text"
                  required
                  value={dTitle}
                  onChange={(e) => setDTitle(e.target.value)}
                  placeholder="Diet Title (e.g. Lean Recomp 2400 kcal)"
                  className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={dCals}
                    onChange={(e) => setDCals(e.target.value)}
                    placeholder="Calories"
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                  <input
                    type="number"
                    value={dProtein}
                    onChange={(e) => setDProtein(e.target.value)}
                    placeholder="Protein (g)"
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                  <select
                    value={dMemberUid}
                    onChange={(e) => setDMemberUid(e.target.value)}
                    className="min-h-[40px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                  >
                    <option value="">Template</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.uid}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={4}
                  value={dMeals}
                  onChange={(e) => setDMeals(e.target.value)}
                  placeholder="Meal Time | Foods | Macros (one per line)"
                  className="w-full rounded-xl px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800"
                />
                <button type="submit" className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                  Save Diet Plan ({diets.length} active)
                </button>
              </form>
            </div>
          )}

          {section === "enquiries" && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 text-zinc-400">
                  <tr>
                    <th className="py-3.5 px-4">Lead</th>
                    <th className="py-3.5 px-4">Plan Interest</th>
                    <th className="py-3.5 px-4">Message</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {enquiries.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-zinc-500">
                        No website enquiries yet.
                      </td>
                    </tr>
                  ) : (
                    enquiries.map((e) => (
                      <tr key={e.id}>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold">{e.name}</div>
                          <div className="text-zinc-400">{e.email} {e.phone ? `· ${e.phone}` : ""}</div>
                        </td>
                        <td className="py-3.5 px-4">{e.interestedPlan || "General"}</td>
                        <td className="py-3.5 px-4 max-w-xs truncate">{e.message || "—"}</td>
                        <td className="py-3.5 px-4">
                          <select
                            value={e.status}
                            onChange={async (ev) => {
                              await updateEnquiryStatus(activeGymId, e.id, ev.target.value as GymEnquiry["status"]);
                              await loadAdminData();
                            }}
                            className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <option value="New">New</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Converted">Converted</option>
                            <option value="Archived">Archived</option>
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {section === "announcements" && (
            <div className="space-y-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await createGymAnnouncement(activeGymId, {
                    title: annTitle.trim(),
                    body: annBody.trim(),
                    audience: annAudience,
                    authorUid: user.uid,
                    authorName: user.displayName || "Admin",
                  });
                  setAnnTitle("");
                  setAnnBody("");
                  await loadAdminData();
                }}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
              >
                <h3 className="text-sm font-semibold">Broadcast Announcement</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Announcement Title"
                    className="sm:col-span-2 min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                  />
                  <select
                    value={annAudience}
                    onChange={(e) => setAnnAudience(e.target.value as "all" | "members" | "trainers")}
                    className="min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                  >
                    <option value="all">All Gym Users</option>
                    <option value="members">Members Only</option>
                    <option value="trainers">Trainers Only</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write update message..."
                  className="w-full rounded-xl px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
                />
                <button type="submit" className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                  Publish Announcement
                </button>
              </form>

              <div className="space-y-3">
                {announcements.map((a) => (
                  <div key={a.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-emerald-400 capitalize">{a.audience} · {a.authorName}</div>
                      <h4 className="text-sm font-semibold mt-0.5">{a.title}</h4>
                      <p className="text-xs text-zinc-400 mt-1">{a.body}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await deleteGymAnnouncement(activeGymId, a.id);
                        await loadAdminData();
                      }}
                      className="p-2 text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === "staff" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!inviteEmail.trim()) return;
                    setInviteBusy(true);
                    setInviteNotice("");
                    try {
                      const perms =
                        inviteRole === "gym_admin"
                          ? ["manage_members", "manage_payments", "manage_cms", "manage_attendance", "manage_workouts", "manage_staff"]
                          : inviteRole === "manager"
                          ? ["manage_members", "manage_payments", "manage_attendance"]
                          : ["manage_workouts", "view_assigned_members"];
                      const created = await createStaffInvite({
                        gymId: activeGymId,
                        gymName: activeGym.name,
                        email: inviteEmail.trim(),
                        role: inviteRole,
                        permissions: perms,
                        invitedByUid: user.uid,
                        invitedByName: user.displayName || user.email || "Gym Owner",
                      });
                      setInviteEmail("");
                      setInviteNotice(
                        `Invitation ${created.code} created for ${created.email}. Share the invite link below.`
                      );
                      await loadAdminData();
                    } finally {
                      setInviteBusy(false);
                    }
                  }}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-sm font-semibold">Invite Staff by Email</h3>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Generate a branch-scoped invitation verified against the staff member&apos;s exact sign-in email.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="staff@email.com"
                      className="sm:col-span-2 min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                    />
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as StaffRole)}
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                    >
                      <option value="trainer">Trainer</option>
                      <option value="manager">Manager</option>
                      <option value="gym_admin">Gym Admin</option>
                    </select>
                  </div>
                  {inviteNotice && <p className="text-xs text-emerald-400">{inviteNotice}</p>}
                  <button
                    type="submit"
                    disabled={inviteBusy}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {inviteBusy ? "Generating Invite..." : "Create Staff Invite"}
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await saveStaffMember(
                      activeGymId,
                      {
                        uid: staffUid.trim(),
                        gymId: activeGymId,
                        displayName: staffName.trim(),
                        email: staffEmail.trim(),
                        role: staffRole,
                        permissions:
                          staffRole === "gym_admin"
                            ? ["manage_members", "manage_payments", "manage_cms", "manage_attendance", "manage_workouts", "manage_staff"]
                            : staffRole === "manager"
                            ? ["manage_members", "manage_payments", "manage_attendance"]
                            : ["manage_workouts", "view_assigned_members"],
                        active: true,
                      },
                      true
                    );
                    setStaffUid("");
                    setStaffName("");
                    setStaffEmail("");
                    await loadAdminData();
                  }}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                >
                  <h3 className="text-sm font-semibold">Direct UID Role Assignment</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={staffUid}
                      onChange={(e) => setStaffUid(e.target.value)}
                      placeholder="Firebase User UID"
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 font-mono"
                    />
                    <input
                      type="text"
                      required
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="Staff Name"
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                    />
                    <input
                      type="email"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="Email"
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                    />
                    <select
                      value={staffRole}
                      onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                      className="min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                    >
                      <option value="trainer">Trainer</option>
                      <option value="manager">Manager</option>
                      <option value="gym_admin">Gym Admin</option>
                    </select>
                  </div>
                  <button type="submit" className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-700 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer">
                    Save Staff Role
                  </button>
                </form>
              </div>

              {/* Staff Invitations Table */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">
                    Staff Invitations ({staffInvites.length})
                  </span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3 px-4">Invited Email</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Expires</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {staffInvites.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 px-4 text-center text-zinc-500">
                          No staff invitations created yet.
                        </td>
                      </tr>
                    ) : (
                      staffInvites.map((inv) => {
                        const inviteUrl = `${window.location.origin}/accept-invite?gym=${encodeURIComponent(activeGymId)}&code=${encodeURIComponent(inv.code)}`;
                        return (
                          <tr key={inv.id}>
                            <td className="py-3 px-4 font-medium text-zinc-100">{inv.email}</td>
                            <td className="py-3 px-4 capitalize text-emerald-400">{inv.role.replace("_", " ")}</td>
                            <td className="py-3 px-4 font-mono text-zinc-300">{inv.code}</td>
                            <td className="py-3 px-4">
                              <span
                                className={
                                  inv.status === "Accepted"
                                    ? "text-emerald-400 font-semibold"
                                    : inv.status === "Revoked"
                                    ? "text-rose-400"
                                    : "text-amber-300 font-semibold"
                                }
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-zinc-400 tabular-nums">{inv.expiresAt}</td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              {inv.status === "Pending" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(inviteUrl).catch(() => undefined);
                                      setCopiedInviteCode(inv.code);
                                      setTimeout(() => setCopiedInviteCode(""), 2500);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-700 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" />
                                    {copiedInviteCode === inv.code ? "Copied" : "Copy Link"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await revokeStaffInvite(activeGymId, inv.code);
                                      await loadAdminData();
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-rose-500/30 text-[11px] text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                                  >
                                    Revoke
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-3.5 px-4">Staff Member</th>
                      <th className="py-3.5 px-4">Role</th>
                      <th className="py-3.5 px-4">Permissions</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {staffList.map((s) => (
                      <tr key={s.uid}>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold">{s.displayName}</div>
                          <div className="text-zinc-400 font-mono">{s.uid}</div>
                        </td>
                        <td className="py-3.5 px-4 capitalize font-medium text-emerald-400">{s.role.replace("_", " ")}</td>
                        <td className="py-3.5 px-4 text-zinc-400">{s.permissions.join(", ")}</td>
                        <td className="py-3.5 px-4 text-right">
                          {s.uid !== user.uid && (
                            <button
                              onClick={async () => {
                                await deleteStaffMember(activeGymId, s.uid);
                                await loadAdminData();
                              }}
                              className="p-1.5 text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "settings" && (() => {
            const deployment = resolveTenantDeployment(activeGym);
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await updateGymSettings(activeGymId, {
                        name: gymNameEdit,
                        city: gymCityEdit,
                        tagline: gymTaglineEdit,
                        branchName: branchNameEdit,
                        organizationId: orgIdEdit,
                        dataRetentionDays: Number(retentionDaysEdit) || 365,
                        autoPurgeExpiredLogs: autoPurgeEdit,
                      });
                      await reloadGymData();
                      setSettingsSaved(true);
                      setTimeout(() => setSettingsSaved(false), 3000);
                    }}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-sm font-semibold">Gym Profile, Branch &amp; Retention Policy</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Gym Name</label>
                        <input
                          type="text"
                          value={gymNameEdit}
                          onChange={(e) => setGymNameEdit(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Branch Label</label>
                        <input
                          type="text"
                          value={branchNameEdit}
                          onChange={(e) => setBranchNameEdit(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">City / Region</label>
                        <input
                          type="text"
                          value={gymCityEdit}
                          onChange={(e) => setGymCityEdit(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Organization Group ID</label>
                        <input
                          type="text"
                          value={orgIdEdit}
                          onChange={(e) => setOrgIdEdit(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Tagline</label>
                      <input
                        type="text"
                        value={gymTaglineEdit}
                        onChange={(e) => setGymTaglineEdit(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Data Retention Window (Days)</label>
                        <input
                          type="number"
                          min={30}
                          max={3650}
                          value={retentionDaysEdit}
                          onChange={(e) => setRetentionDaysEdit(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-zinc-300 pt-5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoPurgeEdit}
                          onChange={(e) => setAutoPurgeEdit(e.target.checked)}
                          className="rounded border-zinc-700"
                        />
                        Enable retention policy reminders
                      </label>
                    </div>
                    {settingsSaved && <p className="text-xs text-emerald-400">Tenant profile &amp; retention saved.</p>}
                    <div className="flex flex-wrap items-center gap-3">
                      <button type="submit" className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                        Save Tenant Settings
                      </button>
                      <button
                        type="button"
                        disabled={purgeBusy}
                        onClick={async () => {
                          setPurgeBusy(true);
                          setPurgeNotice("");
                          try {
                            const res = await runDataRetentionPurge(activeGymId, Number(retentionDaysEdit) || 365);
                            setPurgeNotice(
                              `Retention purge checked: ${res.purgedEnquiries} old archived leads & ${res.purgedNotifications} old read alerts removed.`
                            );
                            await loadAdminData();
                          } finally {
                            setPurgeBusy(false);
                          }
                        }}
                        className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5 text-amber-300" />
                        {purgeBusy ? "Purging..." : "Run Retention Purge Now"}
                      </button>
                    </div>
                    {purgeNotice && <p className="text-xs text-zinc-300">{purgeNotice}</p>}

                    {/* Deployment Mode Descriptor */}
                    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                          <Database className="w-3.5 h-3.5 text-emerald-400" />
                          SaaS Tenant Isolation Architecture
                        </span>
                        <span className="text-[11px] font-mono text-emerald-400">
                          {deployment.usesDedicatedProject ? "Dedicated Enterprise" : "Shared SaaS"}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400">
                        Namespace: <span className="font-mono text-zinc-200">{deployment.isolationNamespace}</span> · Project:{" "}
                        <span className="font-mono text-zinc-300">{deployment.projectId}</span> · Public URL:{" "}
                        <span className="font-mono text-zinc-300">/gym/{activeGym.slug}</span>
                      </p>
                    </div>
                  </form>

                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-sm font-semibold">Data Portability, Cloud Backups &amp; Restore</h3>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Every gym owns 100% of its data. Export server-verified JSON archives (all 27 tenant collections), save cloud recovery snapshots, or restore CMS &amp; plan configurations.
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-700 text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-400" />
                        Export Members CSV
                      </button>
                      <button
                        type="button"
                        disabled={exportApiBusy}
                        onClick={handleExportJsonBackup}
                        className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {exportApiBusy ? "Exporting..." : "Server-Verified Full JSON"}
                      </button>
                      <label className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-sky-400" />
                        Restore Config from JSON
                        <input
                          type="file"
                          accept="application/json,.json"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const text = await file.text();
                              const res = await restoreGymConfigBackup(activeGymId, text);
                              setBackupNotice(
                                `Restored ${res.restoredPlans} plans${res.restoredCms ? " and published CMS" : ""} from JSON.`
                              );
                              await reloadGymData();
                            } catch (err) {
                              setBackupNotice(err instanceof Error ? err.message : "Restore failed.");
                            }
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>

                    {/* Save Cloud Snapshot */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setBackupBusy(true);
                        setBackupNotice("");
                        try {
                          const snapshotObj = {
                            exportedAt: new Date().toISOString(),
                            gym: activeGym,
                            publishedCms,
                            plans,
                            trainers,
                            loyaltyConfig,
                            members: members.slice(0, 200),
                            payments: payments.slice(0, 200),
                            workouts: workouts.slice(0, 50),
                            diets: diets.slice(0, 50),
                          };
                          await createGymBackupSnapshot({
                            gymId: activeGymId,
                            label: backupLabel.trim() || `Snapshot ${todayISO}`,
                            createdByUid: user.uid,
                            createdByName: user.displayName || user.email || "Admin",
                            summary: {
                              membersCount: members.length,
                              paymentsCount: payments.length,
                              expensesCount: 0,
                              plansCount: plans.length,
                              attendanceCount: attendance.length,
                            },
                            snapshotObj,
                          });
                          setBackupLabel("");
                          setBackupNotice("Cloud recovery snapshot saved inside /gyms/{gymId}/backups.");
                          await loadAdminData();
                        } catch (err) {
                          setBackupNotice(err instanceof Error ? err.message : "Backup failed.");
                        } finally {
                          setBackupBusy(false);
                        }
                      }}
                      className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-zinc-800"
                    >
                      <input
                        type="text"
                        value={backupLabel}
                        onChange={(e) => setBackupLabel(e.target.value)}
                        placeholder={`Snapshot label (e.g. Pre-price update ${todayISO})`}
                        className="flex-1 min-h-[40px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
                      />
                      <button
                        type="submit"
                        disabled={backupBusy}
                        className="min-h-[40px] px-4 rounded-xl bg-zinc-800 text-zinc-100 text-xs font-semibold hover:bg-zinc-700 cursor-pointer whitespace-nowrap"
                      >
                        {backupBusy ? "Saving..." : "Save Cloud Snapshot"}
                      </button>
                    </form>

                    {backupNotice && <p className="text-xs text-emerald-400">{backupNotice}</p>}

                    {/* Cloud Backups List */}
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {backups.length === 0 ? (
                        <p className="text-xs text-zinc-500">No cloud snapshots saved yet.</p>
                      ) : (
                        backups.map((b) => (
                          <div
                            key={b.id}
                            className="rounded-xl bg-zinc-950 border border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-zinc-100">{b.label}</div>
                              <div className="text-[11px] text-zinc-400 tabular-nums">
                                {b.summary.membersCount} members · {b.summary.plansCount} plans · {(b.sizeBytes / 1024).toFixed(1)} KB
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const blob = new Blob([b.snapshotJson], { type: "application/json" });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement("a");
                                  a.href = url;
                                  a.download = `${activeGym.slug}-${b.id}.json`;
                                  a.click();
                                  URL.revokeObjectURL(url);
                                }}
                                className="px-2.5 py-1 rounded-lg border border-zinc-700 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                              >
                                Download
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await restoreGymConfigBackup(activeGymId, b.snapshotJson);
                                  setBackupNotice(
                                    `Restored ${res.restoredPlans} plans${res.restoredCms ? " + CMS" : ""} from "${b.label}".`
                                  );
                                  await reloadGymData();
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-[11px] text-emerald-300 font-semibold cursor-pointer"
                              >
                                Restore Config
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteGymBackupSnapshot(activeGymId, b.id);
                                  await loadAdminData();
                                }}
                                className="p-1.5 text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Tenant Account Closure & Permanent Deletion */}
                <div className="bg-zinc-900 border border-rose-500/30 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-rose-400" />
                    <h3 className="text-sm font-semibold text-white">Tenant Account Closure &amp; Secure Deletion</h3>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Download your full server-verified JSON export first. Closing a gym suspends public booking and directory visibility immediately; only closed tenants can be permanently purged.
                  </p>
                  {tenantLifecycleError && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                      {tenantLifecycleError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
                      <div className="text-xs font-semibold text-zinc-200">
                        Step 1: Close Gym Account
                      </div>
                      <input
                        type="text"
                        value={closureReasonInput}
                        onChange={(e) => setClosureReasonInput(e.target.value)}
                        placeholder="Optional closure note"
                        disabled={activeGym.subscriptionStatus === "closed"}
                        className="w-full min-h-[40px] rounded-xl px-3 text-xs bg-zinc-900 border border-zinc-800 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={closingBusy || activeGym.subscriptionStatus === "closed"}
                        onClick={async () => {
                          setClosingBusy(true);
                          setTenantLifecycleError("");
                          try {
                            await closeGymAccount(activeGymId, closureReasonInput);
                            await reloadGymData();
                          } catch (err) {
                            setTenantLifecycleError(err instanceof Error ? err.message : "Failed closing gym.");
                          } finally {
                            setClosingBusy(false);
                          }
                        }}
                        className="min-h-[40px] px-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {activeGym.subscriptionStatus === "closed"
                          ? "Gym Status: Closed"
                          : closingBusy
                          ? "Closing..."
                          : "Close Gym Account"}
                      </button>
                    </div>

                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-4 space-y-3">
                      <div className="text-xs font-semibold text-rose-300">
                        Step 2: Permanently Delete Closed Tenant
                      </div>
                      <input
                        type="text"
                        value={deleteConfirmSlug}
                        onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                        placeholder={`Type "${activeGym.slug}" to confirm`}
                        disabled={activeGym.subscriptionStatus !== "closed"}
                        className="w-full min-h-[40px] rounded-xl px-3 text-xs bg-zinc-900 border border-zinc-800 font-mono disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={
                          deletingGymBusy ||
                          activeGym.subscriptionStatus !== "closed" ||
                          deleteConfirmSlug.trim() !== activeGym.slug
                        }
                        onClick={async () => {
                          setDeletingGymBusy(true);
                          setTenantLifecycleError("");
                          try {
                            await secureDeleteClosedGym(activeGymId);
                            const remaining = managedGyms.filter((g) => g.id !== activeGymId);
                            if (remaining.length > 0) {
                              selectGym(remaining[0].id);
                              await reloadGymData();
                            } else {
                              await reloadGymData();
                              navigate("/onboarding");
                            }
                          } catch (err) {
                            setTenantLifecycleError(err instanceof Error ? err.message : "Permanent deletion failed.");
                          } finally {
                            setDeletingGymBusy(false);
                          }
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                      >
                        {deletingGymBusy ? "Deleting Tenant Data..." : "Permanently Delete Closed Gym"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {section === "saasBilling" && (() => {
            const selectedUpgradePlan =
              saasPlans.find((p) => p.id === upgradePlanId) || activeSaasPlan;
            const upgradeBasePrice =
              upgradeCycle === "annual"
                ? selectedUpgradePlan.annualPrice
                : selectedUpgradePlan.monthlyPrice;
            const upgradeFinalPrice = saasCouponPreview?.valid
              ? saasCouponPreview.finalAmount
              : upgradeBasePrice;

            return (
              <div className="space-y-6">
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs text-zinc-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">
                      SaaS Subscription Billing — 100% Separate from Gym Member Payments
                    </p>
                    <p className="text-zinc-400 mt-0.5">
                      Payments submitted here cover your {platformSettings.platformName} software license only. Member fees collected at your gym continue to go directly to your gym&apos;s UPI/accounts.
                    </p>
                  </div>
                </div>

                {/* Current Subscription Status & Quotas */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
                    <p className="text-xs text-zinc-400">Current SaaS Plan</p>
                    <p className="font-display text-xl font-bold text-white">
                      {saasSub?.planName || activeSaasPlan.name}
                    </p>
                    <p className="text-xs capitalize text-emerald-400 font-semibold">
                      {saasSub?.status?.replace("_", " ") || activeGym.subscriptionStatus} ·{" "}
                      {saasSub?.billingCycle || "monthly"}
                    </p>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
                    <p className="text-xs text-zinc-400">Trial / Period Ends</p>
                    <p className="font-display text-xl font-bold text-white tabular-nums">
                      {saasSub?.currentPeriodEnd || saasSub?.trialEndsAt || "14-Day Trial"}
                    </p>
                    <p className="text-xs text-zinc-400">Managed per gym tenant</p>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
                    <p className="text-xs text-zinc-400">Member Capacity</p>
                    <p className="font-display text-xl font-bold text-white tabular-nums">
                      {members.length} / {maxMembersAllowed.toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {memberLimitReached ? "Limit reached — upgrade below" : "Capacity available"}
                    </p>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1">
                    <p className="text-xs text-zinc-400">Branch &amp; AI Quota</p>
                    <p className="font-display text-xl font-bold text-white tabular-nums">
                      {managedGyms.length} / {maxBranchesAllowed} branches
                    </p>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      AI credits: {(saasSub?.aiMonthlyLimit ?? activeSaasPlan.aiMonthlyLimit).toLocaleString("en-IN")}/mo
                    </p>
                  </div>
                </div>

                {/* Upgrade / Submit Verified Payment Proof */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSaasPayError("");
                      setSaasPayNotice("");
                      if (!saasPayRef.trim() && !saasPayProofUrl) {
                        setSaasPayError("Provide your transaction UTR / bank reference or upload a payment screenshot.");
                        return;
                      }
                      setSaasPayBusy(true);
                      try {
                        await submitSaasPaymentProof({
                          gymId: activeGymId,
                          gymName: activeGym.name,
                          ownerUid: user.uid,
                          ownerName: user.displayName || activeGym.ownerName || "Gym Owner",
                          ownerEmail: user.email || activeGym.ownerEmail || "",
                          plan: selectedUpgradePlan,
                          billingCycle: upgradeCycle,
                          discountAmount: saasCouponPreview?.valid ? saasCouponPreview.discountAmount : 0,
                          couponCode: saasCouponPreview?.valid ? saasCouponInput.trim() : undefined,
                          method: saasPayMethod,
                          referenceCode: saasPayRef.trim(),
                          proofImageDataUrl: saasPayProofUrl || undefined,
                          notes: saasPayNotes.trim() || undefined,
                        });
                        setSaasPayRef("");
                        setSaasPayProofUrl("");
                        setSaasPayNotes("");
                        setSaasPayNotice(
                          "SaaS payment proof submitted as Pending. Super Admin verification will activate your paid period."
                        );
                        await loadAdminData();
                      } catch (err) {
                        setSaasPayError(err instanceof Error ? err.message : "Failed submitting SaaS payment proof.");
                      } finally {
                        setSaasPayBusy(false);
                      }
                    }}
                    className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">Upgrade or Renew SaaS Plan</h3>
                        <p className="text-xs text-zinc-400">
                          All SaaS payments remain Pending until verified by the platform Super Admin.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setUpgradeCycle("monthly");
                            setSaasCouponPreview(null);
                          }}
                          className={`min-h-[32px] px-3 rounded-md font-medium cursor-pointer ${
                            upgradeCycle === "monthly" ? "bg-emerald-500 text-zinc-950" : "text-zinc-400"
                          }`}
                        >
                          Monthly
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUpgradeCycle("annual");
                            setSaasCouponPreview(null);
                          }}
                          className={`min-h-[32px] px-3 rounded-md font-medium cursor-pointer ${
                            upgradeCycle === "annual" ? "bg-emerald-500 text-zinc-950" : "text-zinc-400"
                          }`}
                        >
                          Annual
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      {saasPlans.map((plan) => {
                        const selected = selectedUpgradePlan.id === plan.id;
                        const price = upgradeCycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => {
                              setUpgradePlanId(plan.id);
                              setSaasCouponPreview(null);
                            }}
                            className={`rounded-xl border p-3.5 text-left cursor-pointer ${
                              selected
                                ? "border-emerald-500 bg-emerald-500/10"
                                : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                            }`}
                          >
                            <div className="font-semibold text-xs text-white">{plan.name}</div>
                            <div className="mt-1 font-mono text-base font-bold text-emerald-400 tabular-nums">
                              {formatCurrency(price, plan.currency)}
                            </div>
                            <div className="mt-1 text-[11px] text-zinc-400 tabular-nums">
                              {plan.maxMembers.toLocaleString("en-IN")} members · {plan.maxBranches} branches
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={saasCouponInput}
                        onChange={(e) => setSaasCouponInput(e.target.value.toUpperCase())}
                        placeholder="SaaS coupon code (optional)"
                        className="flex-1 min-w-[180px] min-h-[40px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={saasCouponBusy || !saasCouponInput.trim()}
                        onClick={async () => {
                          setSaasCouponBusy(true);
                          try {
                            const res = await validateSaasCouponViaApi(
                              saasCouponInput.trim(),
                              selectedUpgradePlan.id,
                              upgradeBasePrice
                            );
                            setSaasCouponPreview({
                              valid: res.valid,
                              discountAmount: res.discountAmount,
                              finalAmount: res.finalAmount,
                              message: res.valid
                                ? `${res.couponName || saasCouponInput} applied (-${formatCurrency(res.discountAmount, selectedUpgradePlan.currency)})`
                                : res.error || "Invalid coupon code.",
                            });
                          } finally {
                            setSaasCouponBusy(false);
                          }
                        }}
                        className="min-h-[40px] px-4 rounded-xl border border-zinc-700 text-xs font-semibold hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
                      >
                        {saasCouponBusy ? "Checking..." : "Apply Coupon"}
                      </button>
                    </div>
                    {saasCouponPreview && (
                      <p className={`text-xs ${saasCouponPreview.valid ? "text-emerald-400" : "text-rose-400"}`}>
                        {saasCouponPreview.message}
                      </p>
                    )}

                    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-zinc-400">
                          Payable to {platformSettings.platformName || "AK Lifting Club"}
                        </span>
                        <span className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                          {formatCurrency(upgradeFinalPrice, selectedUpgradePlan.currency)}
                        </span>
                      </div>
                      {platformSettings.saasPaymentUpiId ? (
                        <p className="text-zinc-300 break-all">
                          Platform UPI ID:{" "}
                          <span className="font-mono text-white">{platformSettings.saasPaymentUpiId}</span>{" "}
                          ({platformSettings.saasPaymentAccountName || platformSettings.platformName || "AK Lifting Club"})
                        </p>
                      ) : (
                        <p className="text-zinc-300">
                          Recipient Account:{" "}
                          <span className="font-semibold text-white">
                            {platformSettings.saasPaymentAccountName || platformSettings.platformName || "AK Lifting Club"}
                          </span>{" "}
                          — Scan the official payment QR below.
                        </p>
                      )}
                      {platformSettings.saasBillingInstructions && (
                        <p className="text-[11px] text-zinc-400 leading-relaxed">
                          {platformSettings.saasBillingInstructions}
                        </p>
                      )}
                      {platformSettings.saasPaymentQrUrl ? (
                        <div className="pt-1">
                          <img
                            src={platformSettings.saasPaymentQrUrl}
                            alt="AK Lifting Club SaaS Payment QR"
                            className="h-44 w-44 max-w-full rounded-xl border border-zinc-800 object-contain bg-white p-1.5"
                          />
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-zinc-800 px-3 py-2 text-[11px] text-zinc-400">
                          Platform QR not configured yet. Contact Super Admin ({platformSettings.supportEmail}) for billing instructions.
                        </div>
                      )}
                    </div>

                    {platformSettings.manualUpiEnabled === false ? (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                        Manual UPI / payment proof submissions are currently paused by platform administrators. Contact{" "}
                        <span className="font-mono">{platformSettings.supportEmail}</span> for assistance.
                      </div>
                    ) : (
                      <>
                        <div className="grid sm:grid-cols-2 gap-3 text-xs">
                          <select
                            value={saasPayMethod}
                            onChange={(e) => setSaasPayMethod(e.target.value)}
                            className="min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3"
                          >
                            <option value="UPI Transfer">UPI Transfer</option>
                            <option value="NEFT / IMPS Bank Transfer">NEFT / IMPS Bank Transfer</option>
                            <option value="Corporate Invoice">Corporate Invoice</option>
                          </select>
                          <input
                            type="text"
                            value={saasPayRef}
                            onChange={(e) => setSaasPayRef(e.target.value)}
                            placeholder="Transaction UTR / Reference ID"
                            className="min-h-[42px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 font-mono"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <label className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 cursor-pointer hover:bg-zinc-800">
                            <Upload className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{saasPayProofUrl ? "Replace Payment Screenshot" : "Upload Payment Screenshot"}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                  const out = await processImageUpload(file, "proof");
                                  setSaasPayProofUrl(out.dataUrl);
                                } catch (err) {
                                  setSaasPayError(err instanceof Error ? err.message : "Could not process screenshot.");
                                }
                              }}
                            />
                          </label>
                          {saasPayProofUrl && (
                            <span className="text-emerald-400 font-medium">Screenshot attached</span>
                          )}
                        </div>

                        <input
                          type="text"
                          value={saasPayNotes}
                          onChange={(e) => setSaasPayNotes(e.target.value)}
                          placeholder="Optional note for billing verification"
                          className="w-full min-h-[40px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs"
                        />

                        {saasPayError && <p className="text-xs text-rose-400">{saasPayError}</p>}
                        {saasPayNotice && <p className="text-xs text-emerald-400">{saasPayNotice}</p>}

                        <button
                          type="submit"
                          disabled={saasPayBusy}
                          className="min-h-[44px] px-5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
                        >
                          {saasPayBusy ? "Submitting Proof..." : "Submit Payment Proof for Verification"}
                        </button>
                      </>
                    )}
                  </form>

                  {/* Owner Platform Support Request */}
                  <div className="lg:col-span-5 space-y-5">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!ticketSubject.trim() || !ticketMessage.trim()) return;
                        setTicketBusy(true);
                        setTicketNotice("");
                        try {
                          await submitPlatformSupportTicket({
                            source: "gym_owner",
                            submitterUid: user.uid,
                            submitterName: user.displayName || activeGym.ownerName || "Gym Owner",
                            submitterEmail: user.email || activeGym.ownerEmail || "",
                            gymId: activeGymId,
                            gymName: activeGym.name,
                            subject: ticketSubject.trim(),
                            message: ticketMessage.trim(),
                            priority: ticketPriority,
                          });
                          setTicketSubject("");
                          setTicketMessage("");
                          setTicketNotice("Support request sent to Super Admin inbox.");
                          await loadAdminData();
                        } finally {
                          setTicketBusy(false);
                        }
                      }}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                    >
                      <h3 className="text-sm font-semibold text-white">Contact Platform Super Admin Support</h3>
                      <p className="text-xs text-zinc-400">
                        Need billing help, enterprise custom domain setup, or quota review?
                      </p>
                      <input
                        type="text"
                        required
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        placeholder="Subject (e.g. Custom Domain or Plan Renewal)"
                        className="w-full min-h-[40px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs"
                      />
                      <select
                        value={ticketPriority}
                        onChange={(e) => setTicketPriority(e.target.value as "Normal" | "High")}
                        className="w-full min-h-[40px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-xs"
                      >
                        <option value="Normal">Normal Priority</option>
                        <option value="High">High Priority</option>
                      </select>
                      <textarea
                        rows={3}
                        required
                        value={ticketMessage}
                        onChange={(e) => setTicketMessage(e.target.value)}
                        placeholder="Describe your request..."
                        className="w-full rounded-xl bg-zinc-950 border border-zinc-800 p-3 text-xs"
                      />
                      {ticketNotice && <p className="text-xs text-emerald-400">{ticketNotice}</p>}
                      <button
                        type="submit"
                        disabled={ticketBusy}
                        className="w-full min-h-[40px] rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25 cursor-pointer"
                      >
                        {ticketBusy ? "Sending..." : "Send Support Request"}
                      </button>
                    </form>

                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-white">Your Recent Support Tickets</h3>
                      {supportTickets.length === 0 ? (
                        <p className="text-xs text-zinc-500">No support requests submitted yet.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {supportTickets.map((t) => (
                            <div key={t.id} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-white truncate">{t.subject}</span>
                                <span className="text-[11px] font-mono text-emerald-400">{t.status}</span>
                              </div>
                              {t.adminNotes && (
                                <p className="text-[11px] text-zinc-400">Reply: {t.adminNotes}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* SaaS Payment History Table */}
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 overflow-x-auto">
                  <h3 className="text-sm font-semibold text-white">SaaS Billing Proof History</h3>
                  {saasPayments.length === 0 ? (
                    <p className="text-xs text-zinc-500">No SaaS billing submissions yet.</p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-800 text-zinc-400">
                        <tr>
                          <th className="py-2.5 pr-4">Gym &amp; Plan</th>
                          <th className="py-2.5 pr-4">Amount</th>
                          <th className="py-2.5 pr-4">Reference</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {saasPayments.map((sp) => (
                          <tr key={sp.id}>
                            <td className="py-2.5 pr-4">
                              <div className="font-semibold text-white">{sp.planName} ({sp.billingCycle})</div>
                              <div className="text-[11px] text-zinc-400">{sp.gymName}</div>
                            </td>
                            <td className="py-2.5 pr-4 font-mono tabular-nums text-zinc-200">
                              {formatCurrency(sp.finalAmount, sp.currency)}
                            </td>
                            <td className="py-2.5 pr-4 font-mono text-zinc-300">{sp.referenceCode || "Screenshot"}</td>
                            <td className="py-2.5 pr-4">
                              <span
                                className={
                                  sp.status === "Approved"
                                    ? "text-emerald-400 font-semibold"
                                    : sp.status === "Rejected"
                                      ? "text-rose-400 font-semibold"
                                      : "text-amber-300 font-semibold"
                                }
                              >
                                {sp.status}
                              </span>
                            </td>
                            <td className="py-2.5 text-zinc-400">{sp.rejectionReason || sp.notes || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            );
          })()}
        </main>
      </div>

      {/* Mobile Bottom Quick Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur grid grid-cols-5">
        {(
          [
            { id: "overview", label: "Home", icon: LayoutDashboard },
            { id: "members", label: "Members", icon: Users },
            { id: "payments", label: "Pay", icon: CreditCard },
            { id: "attendance", label: "QR", icon: QrCode },
            { id: "loyalty", label: "Loyalty", icon: Trophy },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => selectSection(item.id)}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-pointer ${
                active ? "text-emerald-400" : "text-zinc-400"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Add Member Modal */}
      {showAddMember && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Add Active Member</h3>
              <button
                onClick={() => setShowAddMember(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateMember} className="space-y-3">
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Full Name"
                className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="email"
                value={mEmail}
                onChange={(e) => setMEmail(e.target.value)}
                placeholder="Email"
                className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="tel"
                value={mPhone}
                onChange={(e) => setMPhone(e.target.value)}
                placeholder="Phone"
                className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
              />
              <select
                value={mPlanId}
                onChange={(e) => setMPlanId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
              >
                <option value="">Select Plan</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.durationDays}d · {formatCurrency(p.price, p.currency)})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={mGoal}
                onChange={(e) => setMGoal(e.target.value)}
                placeholder="Goal"
                className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Create Member
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Payment Screenshot Proof Inspection Modal */}
      {proofModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Payment Proof — {proofModal.payment.memberName}
                </h3>
                <p className="text-xs text-zinc-400">
                  {proofModal.payment.planName} · {formatCurrency(proofModal.payment.amount, proofModal.payment.currency)} · Ref:{" "}
                  <span className="font-mono text-zinc-200">{proofModal.payment.referenceCode || "—"}</span>
                </p>
              </div>
              <button
                onClick={() => setProofModal(null)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {proofModal.loading ? (
              <p className="text-xs text-zinc-400 py-10 text-center">Loading private payment screenshot...</p>
            ) : proofModal.proof?.screenshotDataUrl ? (
              <img
                src={proofModal.proof.screenshotDataUrl}
                alt="Customer payment screenshot"
                className="w-full max-h-[60vh] object-contain rounded-xl border border-zinc-800 bg-zinc-950"
              />
            ) : (
              <p className="text-xs text-zinc-500 py-8 text-center">No screenshot stored for this transaction.</p>
            )}
            {(proofModal.payment.status === "Pending" || proofModal.payment.status === "Outstanding") && (
              <div className="flex gap-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={async () => {
                    const p = proofModal.payment;
                    const plan = plans.find((pl) => pl.id === p.planId || pl.name === p.planName);
                    await approvePaymentAndActivateMember(activeGymId, p, plan?.durationDays || 30, {
                      uid: user.uid,
                      name: user.displayName || "Admin",
                    });
                    setProofModal(null);
                    await loadAdminData();
                  }}
                  className="flex-1 min-h-[42px] rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer"
                >
                  Approve &amp; Activate Membership
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = proofModal.payment;
                    setProofModal(null);
                    setRejectModalPayment(p);
                    setRejectReason("");
                  }}
                  className="min-h-[42px] px-4 rounded-xl border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer"
                >
                  Reject with Reason
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Payment Reason Modal */}
      {rejectModalPayment && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await rejectPaymentWithReason(
                activeGymId,
                rejectModalPayment,
                rejectReason || "Payment proof could not be verified.",
                { uid: user.uid, name: user.displayName || "Admin" }
              );
              setRejectModalPayment(null);
              setRejectReason("");
              await loadAdminData();
            }}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Reject Payment Proof</h3>
              <button
                type="button"
                onClick={() => setRejectModalPayment(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Let <strong>{rejectModalPayment.memberName}</strong> know why their {rejectModalPayment.planName} payment was rejected so they can resubmit.
            </p>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. UTR mismatch or screenshot cropped/blurry."
              className="w-full rounded-xl p-3 text-xs bg-zinc-950 border border-zinc-800 text-white"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setRejectModalPayment(null)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-700 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-rose-500 text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Payment Modal */}
      {refundModalPayment && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await refundPaymentRecord(
                activeGymId,
                refundModalPayment,
                Number(refundAmountInput) || refundModalPayment.amount,
                { uid: user.uid, name: user.displayName || "Admin" },
                refundNotesInput
              );
              setRefundModalPayment(null);
              await loadAdminData();
            }}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Issue Payment Refund</h3>
              <button
                type="button"
                onClick={() => setRefundModalPayment(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="block text-xs text-zinc-400">
                Refund Amount (max {formatCurrency(refundModalPayment.amount, refundModalPayment.currency)})
              </label>
              <input
                type="number"
                required
                min={0}
                max={refundModalPayment.amount}
                value={refundAmountInput}
                onChange={(e) => setRefundAmountInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl px-3 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
              />
            </div>
            <input
              type="text"
              value={refundNotesInput}
              onChange={(e) => setRefundNotesInput(e.target.value)}
              placeholder="Refund reason / bank ref (optional)"
              className="w-full min-h-[42px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setRefundModalPayment(null)}
                className="min-h-[40px] px-4 rounded-xl border border-zinc-700 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-amber-400 text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Record Refund
              </button>
            </div>
          </form>
        </div>
      )}

      <ReceiptModal
        payment={receiptPayment}
        gymName={activeGym.name}
        gymAddress={publishedCms.address}
        gymPhone={publishedCms.contactPhone}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
};
