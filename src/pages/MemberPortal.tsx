import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowUpRight,
  Award,
  Bell,
  CalendarCheck,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  CreditCard,
  Dumbbell,
  ExternalLink,
  Eye,
  Flame,
  Gift,
  Home,
  KeyRound,
  MapPin,
  Receipt,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  AttendanceRecord,
  BuddyPair,
  DietPlan,
  FitnessUpgradeTier,
  GymAnnouncement,
  GymPayment,
  GymReferral,
  LoyaltyClaim,
  MemberNotification,
  MemberProgressTask,
  MembershipPlan,
  PaymentProof,
  PointsTransaction,
  RewardRedemption,
  WorkoutPlan,
} from "../types/saas";
import {
  computeAttendanceAnalytics,
  computeMemberPointsSummary,
  createBuddyPair,
  createPaymentRecord,
  createReferralRecord,
  createSelfMember,
  fetchBuddyPairs,
  fetchGymAnnouncements,
  fetchGymAttendance,
  fetchGymDiets,
  fetchGymPayments,
  fetchGymReferrals,
  fetchGymWorkouts,
  fetchLoyaltyClaims,
  fetchMemberNotifications,
  fetchMemberProgressTasks,
  fetchPaymentProof,
  fetchPointsTransactions,
  fetchRewardRedemptions,
  joinBuddyPairByCode,
  lookupReferralCode,
  markNotificationRead,
  requestRewardRedemption,
  submitLoyaltyClaim,
  toggleProgressTaskDone,
  updateSelfMemberProfile,
} from "../services/gymService";
import {
  daysUntilISO,
  formatCurrency,
  formatDateISO,
  isValidSafeUrl,
} from "../lib/validation";
import { AiCoachModal } from "../components/AiCoachModal";
import { AuthModal } from "../components/AuthModal";
import { ReceiptModal } from "../components/ReceiptModal";
import { SafeImage } from "../components/SafeImage";
import { GYM_ASSETS } from "../lib/assets";

type MemberTab = "home" | "training" | "rewards" | "billing";

export const MemberPortal: React.FC = () => {
  const navigate = useNavigate();
  const { user, resetPassword, signOut } = useAuth();
  const {
    gyms,
    activeGym,
    activeGymId,
    isProvisionedInFirestore,
    publishedCms,
    paymentSettings,
    plans,
    trainers,
    offers,
    loyaltyConfig,
    attendanceSettings,
    upgradeTiers,
    memberRecord,
    selectGym,
    reloadGymData,
  } = useGym();

  const [tab, setTab] = useState<MemberTab>("home");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [proofModal, setProofModal] = useState<{ payment: GymPayment; proof: PaymentProof | null; loading: boolean } | null>(null);

  const [payments, setPayments] = useState<GymPayment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [diets, setDiets] = useState<DietPlan[]>([]);
  const [tasks, setTasks] = useState<MemberProgressTask[]>([]);
  const [announcements, setAnnouncements] = useState<GymAnnouncement[]>([]);
  const [loyaltyClaims, setLoyaltyClaims] = useState<LoyaltyClaim[]>([]);
  const [referrals, setReferrals] = useState<GymReferral[]>([]);
  const [buddyPairs, setBuddyPairs] = useState<BuddyPair[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [pointsTransactions, setPointsTransactions] = useState<PointsTransaction[]>([]);
  const [notifications, setNotifications] = useState<MemberNotification[]>([]);

  const [aiOpen, setAiOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [selectedUpgradePreview, setSelectedUpgradePreview] = useState<FitnessUpgradeTier | null>(null);
  const [upgradeAck, setUpgradeAck] = useState(false);
  const [upgradeNotice, setUpgradeNotice] = useState<string | null>(null);

  const [renewOpen, setRenewOpen] = useState(false);
  const [renewPlan, setRenewPlan] = useState<MembershipPlan | null>(plans[0] || null);
  const [renewRef, setRenewRef] = useState("");
  const [renewPromo, setRenewPromo] = useState("");
  const [receiptPayment, setReceiptPayment] = useState<GymPayment | null>(null);

  // Rotating anti-screenshot QR pass state
  const [rotatingQrToken, setRotatingQrToken] = useState<string>("");
  const [qrExpiresAt, setQrExpiresAt] = useState<number>(0);
  const [qrSecondsLeft, setQrSecondsLeft] = useState<number>(0);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  const [rewardMsg, setRewardMsg] = useState<string | null>(null);
  const [rewardErr, setRewardErr] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Registration referral field
  const [regReferralCode, setRegReferralCode] = useState("");
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState("");

  // Buddy join/create state
  const [buddyPartnerEmail, setBuddyPartnerEmail] = useState("");
  const [buddyJoinCode, setBuddyJoinCode] = useState("");
  const [buddyPlanName, setBuddyPlanName] = useState(plans[1]?.name || plans[0]?.name || "Pro");

  // Profile form
  const [pName, setPName] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pPhoto, setPPhoto] = useState("");
  const [pGoal, setPGoal] = useState("Muscle Building");
  const [pWeight, setPWeight] = useState("70");
  const [pHeight, setPHeight] = useState("175");
  const [pAge, setPAge] = useState("25");
  const [profileSaved, setProfileSaved] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState("");

  const loadMemberData = useCallback(async () => {
    if (!user || !isProvisionedInFirestore || !memberRecord) return;
    try {
      const [pay, att, wk, dt, tk, ann, claims, refs, buddies, reds, ptTx, notifs] = await Promise.all([
        fetchGymPayments(activeGymId, user.uid),
        fetchGymAttendance(activeGymId, user.uid),
        fetchGymWorkouts(activeGymId, user.uid),
        fetchGymDiets(activeGymId, user.uid),
        fetchMemberProgressTasks(activeGymId, user.uid),
        fetchGymAnnouncements(activeGymId, true),
        fetchLoyaltyClaims(activeGymId, user.uid),
        fetchGymReferrals(activeGymId, user.uid),
        fetchBuddyPairs(activeGymId, user.uid),
        fetchRewardRedemptions(activeGymId, user.uid),
        fetchPointsTransactions(activeGymId, user.uid).catch(() => []),
        fetchMemberNotifications(activeGymId, user.uid),
      ]);
      setPayments(pay);
      setAttendance(
        [...att].sort((a, b) => (b.dateKey || "").localeCompare(a.dateKey || ""))
      );
      setWorkouts(wk);
      setDiets(dt);
      setTasks(tk);
      setAnnouncements(ann);
      setLoyaltyClaims(claims);
      setReferrals(refs);
      setBuddyPairs(buddies);
      setRedemptions(reds);
      setPointsTransactions(ptTx);
      setNotifications(notifs);
    } catch (err) {
      console.error("Failed loading member portal:", err);
    }
  }, [user, isProvisionedInFirestore, memberRecord, activeGymId]);

  const refreshRotatingQr = useCallback(async () => {
    if (!user || !isProvisionedInFirestore || !memberRecord) return;
    setQrLoading(true);
    setQrError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/qr/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ gymId: activeGymId }),
      });
      const data = await res.json();
      if (res.ok && data.token) {
        setRotatingQrToken(data.token);
        const exp = Number(data.expiresAt || Date.now() + 90_000);
        setQrExpiresAt(exp);
        setQrSecondsLeft(Math.max(1, Math.round((exp - Date.now()) / 1000)));
      } else {
        setQrError(data.error || "Unable to refresh live QR pass.");
      }
    } catch {
      setQrError("Offline or unavailable — using static pass identifier.");
    } finally {
      setQrLoading(false);
    }
  }, [user, isProvisionedInFirestore, memberRecord, activeGymId]);

  useEffect(() => {
    if (memberRecord) {
      setPName(memberRecord.name);
      setPPhone(memberRecord.phone || "");
      setPPhoto(memberRecord.photoUrl || "");
      setPGoal(memberRecord.goal || "Muscle Building");
      setPWeight(String(memberRecord.weightKg ?? 70));
      setPHeight(String(memberRecord.heightCm ?? 175));
      setPAge(String(memberRecord.age ?? 25));
    }
  }, [memberRecord]);

  useEffect(() => {
    loadMemberData();
  }, [loadMemberData]);

  useEffect(() => {
    void refreshRotatingQr();
  }, [refreshRotatingQr]);

  useEffect(() => {
    if (!qrExpiresAt) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.round((qrExpiresAt - Date.now()) / 1000));
      setQrSecondsLeft(left);
      if (left <= 5 && !qrLoading) {
        void refreshRotatingQr();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [qrExpiresAt, qrLoading, refreshRotatingQr]);

  // Derived dates, attendance analytics, calendar & deterministic points
  const todayIso = formatDateISO(new Date());
  const currentMonthKey = todayIso.slice(0, 7); // YYYY-MM
  const currentQuarter = Math.floor(new Date().getMonth() / 3) + 1;
  const currentCycleKey = `${new Date().getFullYear()}-Q${currentQuarter}`;

  const attAnalytics = useMemo(
    () => computeAttendanceAnalytics(attendance, loyaltyConfig),
    [attendance, loyaltyConfig]
  );

  const consistencyVisits = attAnalytics.challengeCompletedDays;
  const monthlyVisits = attAnalytics.currentMonthVisits;

  const calendarDays = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const visitedSet = new Set(attAnalytics.uniqueDays);
    const cells: Array<{ day: number | null; dateKey?: string; visited?: boolean; isToday?: boolean }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({
        day: d,
        dateKey,
        visited: visitedSet.has(dateKey),
        isToday: dateKey === todayIso,
      });
    }
    return {
      monthLabel: now.toLocaleDateString([], { month: "long", year: "numeric" }),
      cells,
    };
  }, [attAnalytics.uniqueDays, todayIso]);

  const pointsSummary = useMemo(
    () =>
      computeMemberPointsSummary(
        attendance.length,
        loyaltyConfig.pointsEnabled ? loyaltyConfig.pointsPerVisit : 0,
        loyaltyClaims.filter((c) => c.type === "monthly_streak"),
        redemptions,
        pointsTransactions
      ),
    [attendance.length, loyaltyConfig.pointsEnabled, loyaltyConfig.pointsPerVisit, loyaltyClaims, redemptions, pointsTransactions]
  );

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard blocked in sandboxed browser; ignore gracefully
    }
  };

  const hasActiveBuddyDiscount = useMemo(
    () => buddyPairs.some((b) => b.status === "Active"),
    [buddyPairs]
  );

  const renewPricing = useMemo(() => {
    if (!renewPlan) return { finalAmount: 0, discountLabel: "" };
    const code = renewPromo.trim().toUpperCase();
    let discountPct = 0;
    let label = "";

    if (
      loyaltyConfig.comebackEnabled &&
      code &&
      code === loyaltyConfig.comebackPromoCode.toUpperCase()
    ) {
      discountPct = loyaltyConfig.comebackDiscountPercent;
      label = `Comeback ${code} (-${discountPct}%)`;
    } else if (
      loyaltyConfig.buddyEnabled &&
      hasActiveBuddyDiscount &&
      !code
    ) {
      discountPct = loyaltyConfig.buddyDiscountPercent;
      label = `Buddy Duo (-${discountPct}%)`;
    } else if (code) {
      const matchedOffer = offers.find(
        (o) => o.active && o.code && o.code.toUpperCase() === code
      );
      if (matchedOffer) {
        const pctMatch = matchedOffer.discountText.match(/(\d+)\s*%/);
        if (pctMatch) {
          discountPct = Math.min(90, Number(pctMatch[1]));
        }
        label = `Promo ${code} (${matchedOffer.discountText})`;
      }
    }

    const finalAmount = Math.max(
      0,
      Math.round(renewPlan.price * (1 - discountPct / 100))
    );
    return { finalAmount, discountLabel: label };
  }, [renewPlan, renewPromo, loyaltyConfig, hasActiveBuddyDiscount, offers]);

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <User className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold text-white">Member Portal</h1>
            <p className="text-sm text-zinc-400 mt-1.5">
              Sign in with Google or your email to view your QR pass, loyalty streaks, workouts, diet plan, and receipts.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link
              to="/login?next=/member"
              className="min-h-[46px] flex-1 inline-flex items-center justify-center py-3 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold hover:bg-emerald-400 transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register?next=/member"
              className="min-h-[46px] flex-1 inline-flex items-center justify-center py-3 rounded-xl border border-zinc-700 text-zinc-200 text-sm font-semibold hover:bg-zinc-800 transition-colors"
            >
              Register
            </Link>
          </div>
          <button
            onClick={() => setAuthModalOpen(true)}
            className="text-xs text-emerald-400 hover:underline cursor-pointer"
          >
            Quick Google Sign-In
          </button>
          <Link to="/" className="block text-xs text-zinc-400 hover:text-zinc-200 hover:underline py-1">
            Back to {activeGym.name}
          </Link>
        </div>
        <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      </div>
    );
  }

  if (!memberRecord) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold">Complete Member Registration</h1>
          <p className="text-xs text-zinc-400">
            Create your member profile at {activeGym.name} to receive your personal QR pass, referral code, and portal access.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!isProvisionedInFirestore) return;
              setRegError("");
              setRegBusy(true);
              try {
                const displayName = pName.trim() || user.displayName || "Member";
                let validRef: { code: string; referrerUid: string; referrerName: string } | null = null;
                if (regReferralCode.trim() && loyaltyConfig.referralEnabled) {
                  const found = await lookupReferralCode(activeGymId, regReferralCode);
                  if (!found) {
                    setRegError("Referral code not found at this gym. Check the code or leave it blank.");
                    setRegBusy(false);
                    return;
                  }
                  if (found.referrerUid === user.uid) {
                    setRegError("Self-referrals are not permitted.");
                    setRegBusy(false);
                    return;
                  }
                  validRef = found;
                }

                await createSelfMember(activeGymId, {
                  id: user.uid,
                  uid: user.uid,
                  name: displayName,
                  email: user.email || "",
                  phone: pPhone,
                  photoUrl: user.photoURL || "",
                  status: "pending",
                  qrToken: `GYM-${activeGymId.slice(0, 6).toUpperCase()}-${user.uid.slice(0, 8).toUpperCase()}`,
                  referredByCode: validRef ? validRef.code : "",
                  goal: pGoal,
                  weightKg: Number(pWeight) || 70,
                  heightCm: Number(pHeight) || 175,
                  age: Number(pAge) || 25,
                });

                if (validRef) {
                  await createReferralRecord(activeGymId, {
                    referrerUid: validRef.referrerUid,
                    referrerName: validRef.referrerName,
                    refereeUid: user.uid,
                    refereeName: displayName,
                    referralCode: validRef.code,
                    rewardDaysReferrer: loyaltyConfig.referralRewardDaysReferrer,
                    rewardDaysReferee: loyaltyConfig.referralRewardDaysReferee,
                  });
                }

                await reloadGymData();
              } catch (err) {
                setRegError(err instanceof Error ? err.message : "Could not create member profile.");
              } finally {
                setRegBusy(false);
              }
            }}
            className="space-y-3"
          >
            <input
              type="text"
              required
              value={pName || user.displayName || ""}
              onChange={(e) => setPName(e.target.value)}
              placeholder="Full Name"
              className="w-full min-h-[44px] rounded-xl px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 focus:border-emerald-500 focus:outline-none"
            />
            <input
              type="tel"
              required
              value={pPhone}
              onChange={(e) => setPPhone(e.target.value)}
              placeholder="Phone Number"
              className="w-full min-h-[44px] rounded-xl px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={pGoal}
              onChange={(e) => setPGoal(e.target.value)}
              className="w-full min-h-[44px] rounded-xl px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 focus:border-emerald-500 focus:outline-none"
            >
              <option value="Muscle Building">Goal: Muscle Building</option>
              <option value="Fat Loss">Goal: Fat Loss</option>
              <option value="Weight Gain">Goal: Weight Gain</option>
              <option value="General Fitness">Goal: General Fitness</option>
            </select>
            {loyaltyConfig.referralEnabled && (
              <input
                type="text"
                value={regReferralCode}
                onChange={(e) => setRegReferralCode(e.target.value.toUpperCase())}
                placeholder="Friend's Referral Code (optional, e.g. REF-AB12C)"
                className="w-full min-h-[44px] rounded-xl px-3.5 py-2 text-sm font-mono bg-zinc-950 border border-zinc-800 focus:border-emerald-500 focus:outline-none"
              />
            )}
            {regError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                {regError}
              </div>
            )}
            <button
              type="submit"
              disabled={!isProvisionedInFirestore || regBusy}
              className="w-full min-h-[46px] py-2.5 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {regBusy ? "Creating Profile..." : "Create Member Profile"}
            </button>
          </form>
          <div className="flex items-center justify-between pt-1 text-xs text-zinc-400">
            <Link to="/" className="hover:underline">Return to Website</Link>
            <button onClick={signOut} className="hover:text-white cursor-pointer">Sign Out</button>
          </div>
        </div>
      </div>
    );
  }

  const bmi =
    memberRecord.weightKg && memberRecord.heightCm
      ? (memberRecord.weightKg / Math.pow(memberRecord.heightCm / 100, 2)).toFixed(1)
      : "—";

  const daysRemaining = daysUntilISO(memberRecord.expiryDate);
  const assignedTrainer = memberRecord.assignedTrainerUid
    ? trainers.find(
        (t) => t.uid === memberRecord.assignedTrainerUid || t.id === memberRecord.assignedTrainerUid
      )
    : undefined;
  const consistencyClaimThisCycle = loyaltyClaims.find(
    (c) => c.type === "consistency" && c.cycleKey === currentCycleKey
  );
  const streakClaimThisMonth = loyaltyClaims.find(
    (c) => c.type === "monthly_streak" && c.cycleKey === currentMonthKey
  );

  const handleClaimConsistency = async () => {
    setRewardMsg(null);
    setRewardErr(null);
    try {
      await submitLoyaltyClaim(activeGymId, {
        memberUid: user.uid,
        memberName: memberRecord.name,
        type: "consistency",
        cycleKey: currentCycleKey,
        qualifyingVisits: consistencyVisits,
        rewardDays: loyaltyConfig.consistencyRewardDays,
        bonusPoints: 0,
      });
      setRewardMsg(
        `Consistency claim submitted for ${currentCycleKey}! Admin approval will add +${loyaltyConfig.consistencyRewardDays} free days.`
      );
      await loadMemberData();
    } catch (err) {
      setRewardErr(err instanceof Error ? err.message : "Failed submitting claim.");
    }
  };

  const handleClaimMonthlyStreak = async () => {
    setRewardMsg(null);
    setRewardErr(null);
    try {
      await submitLoyaltyClaim(activeGymId, {
        memberUid: user.uid,
        memberName: memberRecord.name,
        type: "monthly_streak",
        cycleKey: currentMonthKey,
        qualifyingVisits: monthlyVisits,
        rewardDays: 0,
        bonusPoints: loyaltyConfig.monthlyBonusPoints,
      });
      setRewardMsg(
        `Monthly streak bonus claim (+${loyaltyConfig.monthlyBonusPoints} pts) submitted for ${currentMonthKey}.`
      );
      await loadMemberData();
    } catch (err) {
      setRewardErr(err instanceof Error ? err.message : "Failed submitting streak claim.");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-24 md:pb-10 overflow-x-hidden">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Dumbbell className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm sm:text-lg font-bold truncate leading-tight">
              {activeGym.name}
            </div>
            <div className="text-[10px] sm:text-[11px] text-zinc-400 truncate">Member Portal</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {gyms.length > 1 && (
            <select
              value={activeGymId}
              onChange={(e) => selectGym(e.target.value)}
              aria-label="Switch Gym"
              className="hidden sm:block min-h-[38px] rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-xs text-zinc-200"
            >
              {gyms.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          )}
          <button
            onClick={() => setTab("home")}
            className="relative min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 hover:bg-zinc-900 cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifs > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded bg-emerald-500 text-zinc-950 text-[10px] font-bold tabular-nums">
                {unreadNotifs}
              </span>
            )}
          </button>
          <Link
            to="/profile"
            className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-zinc-800 text-xs text-zinc-200 hover:bg-zinc-900"
            aria-label="Profile"
          >
            <User className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Profile</span>
          </Link>
          <button
            onClick={() => setAiOpen(true)}
            className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer"
            aria-label="AI Coach"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AI Coach</span>
          </button>
          <Link
            to="/"
            className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-900"
            aria-label="Website"
          >
            <span className="hidden sm:inline">Website</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            onClick={signOut}
            className="min-h-[38px] sm:min-h-[40px] px-1.5 sm:px-2.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
          >
            Out
          </button>
        </div>
      </header>

      {/* Desktop Tabs */}
      <div className="hidden md:block border-b border-zinc-800/80 bg-zinc-900/40">
        <div className="max-w-7xl mx-auto px-6 flex items-center gap-2">
          {(
            [
              { id: "home", label: "Pass & Check-In", icon: Home },
              { id: "training", label: "Workouts & Diet", icon: Dumbbell },
              { id: "rewards", label: "Loyalty & Rewards", icon: Trophy },
              { id: "billing", label: "Billing & Profile", icon: CreditCard },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`min-h-[46px] inline-flex items-center gap-2 px-4 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-emerald-500 text-emerald-400"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6">
        {tab === "home" && (
          <div className="space-y-6">
            {/* Digital Membership Card + QR Pass */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-xl bg-zinc-800 border border-zinc-700 overflow-hidden shrink-0 flex items-center justify-center">
                      {memberRecord.photoUrl && isValidSafeUrl(memberRecord.photoUrl) ? (
                        <SafeImage
                          src={memberRecord.photoUrl}
                          alt={memberRecord.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-display text-xl font-bold text-emerald-400">
                          {memberRecord.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-400 truncate">
                        {memberRecord.name} · {memberRecord.email || memberRecord.phone}
                      </p>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold mt-0.5 text-white">
                        {memberRecord.planName ? `${memberRecord.planName} Plan` : "Pending Activation"}
                      </h1>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs">
                        <span
                          className={`font-semibold capitalize ${
                            memberRecord.status === "active"
                              ? "text-emerald-400"
                              : memberRecord.status === "pending"
                              ? "text-amber-400"
                              : "text-rose-400"
                          }`}
                        >
                          Status: {memberRecord.status}
                        </span>
                        <span className="inline-flex items-center gap-1 text-zinc-400">
                          <MapPin className="w-3 h-3 text-emerald-400" />
                          {attendanceSettings.branchName || activeGym.name}
                        </span>
                        {memberRecord.startDate && (
                          <span className="text-zinc-400 tabular-nums">
                            Started: {memberRecord.startDate}
                          </span>
                        )}
                        <span className="text-zinc-300 tabular-nums">
                          Expiry: {memberRecord.expiryDate || "Awaiting activation"}
                        </span>
                        {daysRemaining !== null && (
                          <span
                            className={`font-semibold tabular-nums ${
                              daysRemaining > 7
                                ? "text-emerald-400"
                                : daysRemaining >= 0
                                ? "text-amber-400"
                                : "text-rose-400"
                            }`}
                          >
                            {daysRemaining > 0
                              ? `${daysRemaining} days left`
                              : daysRemaining === 0
                              ? "Expires today"
                              : `Expired ${Math.abs(daysRemaining)}d ago`}
                          </span>
                        )}
                      </div>
                      {memberRecord.activeUpgradeTierName && (
                        <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                          <Sparkles className="w-3 h-3" />
                          Active Upgrade: {memberRecord.activeUpgradeTierName}
                          {memberRecord.upgradeExpiryDate ? ` (until ${memberRecord.upgradeExpiryDate})` : ""}
                        </div>
                      )}
                    </div>
                  </div>

                  <Link
                    to={`/checkout?gym=${activeGymId}`}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {memberRecord.status === "active" ? "Renew / Upgrade" : "Activate Plan"}
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-zinc-800">
                  <div className="rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
                    <p className="text-[11px] text-zinc-400">Primary Goal</p>
                    <p className="text-sm font-semibold mt-0.5 truncate">{memberRecord.goal || "Fitness"}</p>
                  </div>
                  <div className="rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
                    <p className="text-[11px] text-zinc-400">Weight · BMI</p>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {memberRecord.weightKg ?? "—"} kg · {bmi}
                    </p>
                  </div>
                  <div className="rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
                    <p className="text-[11px] text-zinc-400">This Month / Streak</p>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {attAnalytics.currentMonthVisits} · {attAnalytics.streakDays}d
                    </p>
                  </div>
                  <div className="rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3">
                    <p className="text-[11px] text-zinc-400">Reward Points</p>
                    <p className="text-sm font-semibold tabular-nums text-emerald-400 mt-0.5">
                      {pointsSummary.available} pts
                    </p>
                  </div>
                </div>

                {/* Assigned Trainer Card */}
                {assignedTrainer && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5 flex items-center gap-3">
                    <SafeImage
                      src={isValidSafeUrl(assignedTrainer.photoUrl || "") ? assignedTrainer.photoUrl : GYM_ASSETS.trainerMale}
                      alt={assignedTrainer.name}
                      className="h-11 w-11 rounded-xl object-cover border border-zinc-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
                        Assigned Coach
                      </p>
                      <p className="text-sm font-semibold text-white truncate">
                        {assignedTrainer.name} · {assignedTrainer.designation || assignedTrainer.specialty}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("training")}
                      className="min-h-[36px] px-3 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800 shrink-0 cursor-pointer"
                    >
                      View Plan
                    </button>
                  </div>
                )}
              </div>

              {/* Rotating Staff-Verified Digital QR Pass (Zero Self Check-In) */}
              <div className="lg:col-span-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col items-center justify-between text-center gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-emerald-400 text-[11px] font-semibold uppercase tracking-wider mb-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Staff-Verified Pass
                  </div>
                  <h2 className="text-sm font-semibold text-white">Live Gym Entry Pass</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Share your Pass ID or rotating code with reception staff at check-in. Codes rotate automatically.
                  </p>
                </div>
                <div className="bg-white p-3 rounded-xl shadow-inner">
                  <QRCodeSVG value={rotatingQrToken || memberRecord.qrToken} size={140} />
                </div>
                <div className="w-full space-y-2">
                  <div className="flex items-center justify-center gap-2 text-xs text-zinc-300 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    {rotatingQrToken ? (
                      <span>
                        Live token rotates in <strong className="text-emerald-400">{qrSecondsLeft}s</strong>
                      </span>
                    ) : (
                      <span>Pass ID: {memberRecord.qrToken}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={qrLoading}
                    onClick={() => void refreshRotatingQr()}
                    className="min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-200 text-xs font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${qrLoading ? "animate-spin" : ""}`} />
                    {qrLoading ? "Refreshing..." : "Refresh Live QR"}
                  </button>
                  {qrError && (
                    <p className="text-[11px] text-amber-300">
                      {qrError}
                      {attendanceSettings.allowStaticTokenFallback ? ` (Fallback: ${memberRecord.qrToken})` : ""}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Attendance Calendar + Strict 90-Day Challenge Progress */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white">Monthly Attendance Calendar</h2>
                    <p className="text-xs text-zinc-400">
                      {calendarDays.monthLabel} · {attAnalytics.currentMonthVisits} visits this month vs{" "}
                      {attAnalytics.previousMonthVisits} last month
                    </p>
                  </div>
                  <span className="text-xs font-mono text-emerald-400 tabular-nums">
                    Total: {attAnalytics.totalVisits} verified visits
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-zinc-500">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                    <div key={d} className="py-1 font-medium">
                      {d}
                    </div>
                  ))}
                  {calendarDays.cells.map((cell, idx) =>
                    cell.day === null ? (
                      <div key={`empty-${idx}`} className="h-9" />
                    ) : (
                      <div
                        key={cell.dateKey}
                        title={cell.visited ? `Checked in on ${cell.dateKey}` : cell.dateKey}
                        className={`h-9 rounded-lg flex items-center justify-center text-xs font-medium tabular-nums border ${
                          cell.visited
                            ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 font-bold"
                            : cell.isToday
                            ? "bg-zinc-950 border-zinc-600 text-white"
                            : "bg-zinc-950/60 border-zinc-800/80 text-zinc-500"
                        }`}
                      >
                        {cell.day}
                      </div>
                    )
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <h2 className="text-sm font-semibold text-white">90-Day Attendance Tracker</h2>
                        <p className="text-xs text-zinc-400">
                          {attAnalytics.challengeStartKey} → {attAnalytics.challengeEndKey}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-emerald-400 tabular-nums">
                      {attAnalytics.challengeCompletedDays}/{attAnalytics.challengeTargetDays} days
                    </span>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-zinc-950 overflow-hidden border border-zinc-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${attAnalytics.challengeProgressPercent}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                      <p className="text-zinc-400">Verified Challenge Days</p>
                      <p className="font-bold text-white tabular-nums mt-0.5">
                        {attAnalytics.challengeCompletedDays} of {attAnalytics.challengeTargetDays}
                      </p>
                    </div>
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-3">
                      <p className="text-zinc-400">Days Remaining</p>
                      <p className="font-bold text-white tabular-nums mt-0.5">
                        {attAnalytics.challengeDaysRemaining} days
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-400">
                  {loyaltyConfig.consistencyEnabled &&
                  (loyaltyConfig.consistencyRewardDays > 0 || (loyaltyConfig.challengeRewardValue ?? 0) > 0) ? (
                    <span>
                      <strong className="text-emerald-400">Active Challenge Reward:</strong> Complete{" "}
                      {attAnalytics.challengeTargetDays} verified visits within {loyaltyConfig.consistencyWindowDays} days
                      to unlock{" "}
                      {loyaltyConfig.challengeRewardType === "points"
                        ? `+${loyaltyConfig.challengeRewardValue ?? 0} points`
                        : `+${loyaltyConfig.consistencyRewardDays || loyaltyConfig.challengeRewardValue || 0} free days`}
                      .
                    </span>
                  ) : (
                    <span>
                      Tracking consecutive &amp; 90-day verified gym visits automatically via authorized staff check-ins.
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Notifications & Verified Check-In Log */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold">Alerts &amp; Reminders</h2>
                  </div>
                  <span className="text-xs text-zinc-400 tabular-nums">{unreadNotifs} unread</span>
                </div>

                {notifications.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No targeted alerts yet. Expiry reminders, payment updates, and gym notices appear here.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                          n.read
                            ? "bg-zinc-950/60 border-zinc-800 text-zinc-400"
                            : "bg-emerald-500/5 border-emerald-500/30 text-zinc-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-white">{n.title}</span>
                          {!n.read && (
                            <button
                              onClick={async () => {
                                await markNotificationRead(activeGymId, n.id);
                                await loadMemberData();
                              }}
                              className="text-[11px] font-semibold text-emerald-400 hover:underline shrink-0 cursor-pointer"
                            >
                              Mark Read
                            </button>
                          )}
                        </div>
                        <p className="leading-relaxed">{n.body}</p>
                        {n.type === "comeback" && loyaltyConfig.comebackEnabled && (
                          <button
                            onClick={() => {
                              setRenewPromo(loyaltyConfig.comebackPromoCode);
                              setRenewPlan(plans[0] || null);
                              setRenewOpen(true);
                            }}
                            className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 cursor-pointer"
                          >
                            Apply {loyaltyConfig.comebackPromoCode} Now
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold">Verified Check-In History</h2>
                  </div>
                  <span className="text-xs text-zinc-400 tabular-nums">{monthlyVisits} this month</span>
                </div>
                {attendance.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No verified check-ins recorded yet. Show your live QR pass at the front desk scanner.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {attendance.map((a) => (
                      <div
                        key={a.id}
                        className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="tabular-nums font-medium text-white">
                            {a.dateKey}
                            {a.timestampISO
                              ? ` · ${new Date(a.timestampISO).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}`
                              : ""}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {a.branchName || attendanceSettings.branchName || activeGym.name}
                            {a.scannerName ? ` · Verified by ${a.scannerName}` : ""}
                          </div>
                        </div>
                        <span className="uppercase font-mono text-[11px] text-emerald-400 shrink-0">
                          {a.method === "manual_correction" ? "ADMIN ADJ" : a.method}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "training" && (
          <div className="space-y-5">
            {/* Upgrade Your Plan Banner */}
            <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-zinc-900 to-zinc-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                  <Sparkles className="w-4 h-4" />
                  Personal Coaching &amp; AI Nutrition Upgrades
                </div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  {memberRecord.activeUpgradeTierName
                    ? `Current Fitness Tier: ${memberRecord.activeUpgradeTierName}`
                    : "Looking for custom workout splits, nutrition adjustments & trainer monitoring?"}
                </h2>
                <p className="text-xs text-zinc-400">
                  Compare Free Basic Guidance, AI Fitness &amp; Nutrition Assistant, or 1-on-1 Premium Trainer Coaching.
                </p>
                {upgradeNotice && <p className="text-xs text-emerald-300 font-medium pt-1">{upgradeNotice}</p>}
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAiOpen(true)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-800 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  Ask AI Fitness Assistant
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUpgradePreview(upgradeTiers.find((t) => t.recommended) || upgradeTiers[0] || null);
                    setUpgradeAck(false);
                    setUpgradeModalOpen(true);
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Upgrade Your Plan
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {memberRecord.trainerNotes && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs space-y-1">
                <p className="font-semibold text-emerald-400">Trainer Coaching Notes</p>
                <p className="text-zinc-300 leading-relaxed">{memberRecord.trainerNotes}</p>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-emerald-400">
                  <Dumbbell className="w-4 h-4" />
                  <h2 className="text-sm font-semibold text-zinc-100">Assigned Workout Plans</h2>
                </div>
                {workouts.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No workout plan assigned yet. Ask your trainer or use AI Fitness Assistant for guidance.
                  </p>
                ) : (
                  workouts.map((w) => (
                    <div key={w.id} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                      <div className="text-sm font-semibold">{w.title}</div>
                      <div className="space-y-1.5">
                        {w.exercises.map((ex, i) => (
                          <div key={i} className="flex justify-between text-xs text-zinc-400">
                            <span>{ex.name}</span>
                            <span className="font-mono tabular-nums text-zinc-300">
                              {ex.sets}×{ex.reps}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-emerald-400">
                  <Utensils className="w-4 h-4" />
                  <h2 className="text-sm font-semibold text-zinc-100">Assigned Diet Plans</h2>
                </div>
                {diets.length === 0 ? (
                  <p className="text-xs text-zinc-500">No diet plan assigned yet.</p>
                ) : (
                  diets.map((d) => (
                    <div key={d.id} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-sm font-semibold">{d.title}</span>
                        <span className="text-xs font-mono text-emerald-400 tabular-nums shrink-0">
                          {d.caloriesTarget} kcal · {d.proteinGrams}g P
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {d.meals.map((m, i) => (
                          <div key={i} className="text-xs text-zinc-400">
                            <strong className="text-zinc-200">{m.mealTime}:</strong> {m.items} ({m.macros})
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <h2 className="text-sm font-semibold text-zinc-100">Coaching Tasks &amp; Club Notices</h2>
                </div>
                <div className="space-y-2.5">
                  {tasks.map((t) => (
                    <button
                      key={t.id}
                      onClick={async () => {
                        await toggleProgressTaskDone(activeGymId, t.id, !t.taskDone);
                        await loadMemberData();
                      }}
                      className="w-full min-h-[44px] flex items-start gap-2.5 p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-left text-xs cursor-pointer"
                    >
                      {t.taskDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                      )}
                      <span className={t.taskDone ? "line-through text-zinc-500" : "text-zinc-200"}>
                        {t.taskTitle}
                      </span>
                    </button>
                  ))}
                  {announcements.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                        <Bell className="w-3.5 h-3.5" />
                        {a.title}
                      </div>
                      <p className="text-xs text-zinc-400">{a.body}</p>
                    </div>
                  ))}
                  {tasks.length === 0 && announcements.length === 0 && (
                    <p className="text-xs text-zinc-500">No tasks or announcements yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "rewards" && (
          <div className="space-y-6">
            {rewardMsg && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
                {rewardMsg}
              </div>
            )}
            {rewardErr && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300">
                {rewardErr}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* System A: Consistency Challenge */}
              {loyaltyConfig.consistencyEnabled && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Trophy className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div>
                        <h2 className="text-sm font-semibold text-white">Consistency Challenge</h2>
                        <p className="text-xs text-zinc-400">
                          Hit {loyaltyConfig.consistencyTargetVisits} visits in {loyaltyConfig.consistencyWindowDays} days to unlock +{loyaltyConfig.consistencyRewardDays} free days.
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-emerald-400 tabular-nums shrink-0">
                      {consistencyVisits}/{loyaltyConfig.consistencyTargetVisits}
                    </span>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-zinc-950 overflow-hidden border border-zinc-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((consistencyVisits / Math.max(1, loyaltyConfig.consistencyTargetVisits)) * 100)
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-zinc-400">Cycle: {currentCycleKey}</span>
                    {consistencyClaimThisCycle ? (
                      <span className="text-xs font-semibold text-amber-300">
                        Cycle Claim: {consistencyClaimThisCycle.status}
                      </span>
                    ) : (
                      <button
                        disabled={consistencyVisits < loyaltyConfig.consistencyTargetVisits}
                        onClick={handleClaimConsistency}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                      >
                        {consistencyVisits >= loyaltyConfig.consistencyTargetVisits
                          ? `Claim +${loyaltyConfig.consistencyRewardDays} Free Days`
                          : `${loyaltyConfig.consistencyTargetVisits - consistencyVisits} More Visits Needed`}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* System B: Refer a Friend */}
              {loyaltyConfig.referralEnabled && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Share2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div>
                        <h2 className="text-sm font-semibold text-white">Refer a Friend</h2>
                        <p className="text-xs text-zinc-400">
                          You earn +{loyaltyConfig.referralRewardDaysReferrer} days &amp; your friend gets +{loyaltyConfig.referralRewardDaysReferee} days once they activate a paid plan.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                    <span className="flex-1 font-mono text-sm font-bold text-emerald-400">
                      {memberRecord.referralCode || "Generating..."}
                    </span>
                    {memberRecord.referralCode && (
                      <button
                        onClick={() => copyText("ref", memberRecord.referralCode || "")}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                      >
                        {copiedKey === "ref" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === "ref" ? "Copied" : "Copy"}
                      </button>
                    )}
                  </div>

                  {referrals.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-xs text-zinc-400">Your Referrals ({referrals.length})</p>
                      {referrals.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
                        >
                          <span>{r.refereeUid === user.uid ? `Invited by ${r.referrerName}` : r.refereeName}</span>
                          <span
                            className={`font-semibold ${
                              r.status === "Rewarded" ? "text-emerald-400" : "text-amber-300"
                            }`}
                          >
                            {r.status === "Rewarded" ? `+${r.rewardDaysReferrer}d Credited` : "Awaiting Payment"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* System D: Buddy Membership */}
              {loyaltyConfig.buddyEnabled && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <h2 className="text-sm font-semibold text-white">{loyaltyConfig.buddyTitle}</h2>
                      <p className="text-xs text-zinc-400">
                        Pair with a training buddy to unlock {loyaltyConfig.buddyDiscountPercent}% off renewals.
                      </p>
                    </div>
                  </div>

                  {buddyPairs.length > 0 && (
                    <div className="space-y-2">
                      {buddyPairs.map((bp) => (
                        <div key={bp.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold text-emerald-400">{bp.pairCode}</span>
                            <span className="text-zinc-300">{bp.status} · {bp.discountPercent}% Off</span>
                          </div>
                          <div className="text-zinc-400">
                            Partner 1: {bp.member1Name} · Partner 2: {bp.member2Name || "Waiting to join"}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setRewardErr(null);
                        setRewardMsg(null);
                        try {
                          const created = await createBuddyPair(activeGymId, {
                            member1Uid: user.uid,
                            member1Name: memberRecord.name,
                            member2Email: buddyPartnerEmail,
                            planName: buddyPlanName,
                            discountPercent: loyaltyConfig.buddyDiscountPercent,
                          });
                          await updateSelfMemberProfile(activeGymId, memberRecord.id, {
                            name: memberRecord.name,
                            phone: memberRecord.phone || "",
                            goal: memberRecord.goal || "Fitness",
                            weightKg: memberRecord.weightKg || 70,
                            heightCm: memberRecord.heightCm || 175,
                            age: memberRecord.age || 25,
                            buddyPairId: created.id,
                          });
                          setBuddyPartnerEmail("");
                          setRewardMsg(`Buddy pass created! Share code ${created.pairCode} with your friend.`);
                          await loadMemberData();
                        } catch (err) {
                          setRewardErr(err instanceof Error ? err.message : "Could not create buddy pass.");
                        }
                      }}
                      className="space-y-2 rounded-xl bg-zinc-950 border border-zinc-800 p-3"
                    >
                      <div className="text-xs font-semibold text-zinc-200">Create Buddy Invite</div>
                      <select
                        value={buddyPlanName}
                        onChange={(e) => setBuddyPlanName(e.target.value)}
                        className="w-full min-h-[38px] rounded-lg px-2.5 text-xs bg-zinc-900 border border-zinc-800"
                      >
                        {plans.map((pl) => (
                          <option key={pl.id} value={pl.name}>{pl.name}</option>
                        ))}
                      </select>
                      <input
                        type="email"
                        value={buddyPartnerEmail}
                        onChange={(e) => setBuddyPartnerEmail(e.target.value)}
                        placeholder="Partner email (optional)"
                        className="w-full min-h-[38px] rounded-lg px-2.5 text-xs bg-zinc-900 border border-zinc-800"
                      />
                      <button
                        type="submit"
                        className="w-full min-h-[38px] rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
                      >
                        Generate Buddy Code
                      </button>
                    </form>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setRewardErr(null);
                        setRewardMsg(null);
                        try {
                          const joined = await joinBuddyPairByCode(
                            activeGymId,
                            buddyJoinCode,
                            user.uid,
                            memberRecord.name
                          );
                          await updateSelfMemberProfile(activeGymId, memberRecord.id, {
                            name: memberRecord.name,
                            phone: memberRecord.phone || "",
                            goal: memberRecord.goal || "Fitness",
                            weightKg: memberRecord.weightKg || 70,
                            heightCm: memberRecord.heightCm || 175,
                            age: memberRecord.age || 25,
                            buddyPairId: joined.id,
                          });
                          setBuddyJoinCode("");
                          setRewardMsg(`Joined ${joined.member1Name}'s Buddy Pass (${joined.discountPercent}% off)!`);
                          await loadMemberData();
                        } catch (err) {
                          setRewardErr(err instanceof Error ? err.message : "Could not join buddy code.");
                        }
                      }}
                      className="space-y-2 rounded-xl bg-zinc-950 border border-zinc-800 p-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-zinc-200">Have a Buddy Code?</div>
                        <input
                          required
                          value={buddyJoinCode}
                          onChange={(e) => setBuddyJoinCode(e.target.value.toUpperCase())}
                          placeholder="Enter code (e.g. BUD-XY12Z)"
                          className="w-full min-h-[38px] rounded-lg px-2.5 text-xs font-mono bg-zinc-900 border border-zinc-800"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full min-h-[38px] rounded-lg border border-zinc-700 text-zinc-100 text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
                      >
                        Link Buddy Pass
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* System E: Monthly Streak & Reward Points */}
              {loyaltyConfig.streakEnabled && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Flame className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div>
                        <h2 className="text-sm font-semibold text-white">Streak &amp; Reward Points</h2>
                        <p className="text-xs text-zinc-400">
                          {loyaltyConfig.pointsPerVisit} pts/visit · Reach {loyaltyConfig.monthlyTargetVisits} visits in {currentMonthKey} for +{loyaltyConfig.monthlyBonusPoints} bonus pts.
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums shrink-0">
                      {pointsSummary.available} pts
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-2.5">
                      <div className="text-[11px] text-zinc-400">This Month</div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">
                        {monthlyVisits}/{loyaltyConfig.monthlyTargetVisits}
                      </div>
                    </div>
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-2.5">
                      <div className="text-[11px] text-zinc-400">Total Earned</div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">{pointsSummary.earned}</div>
                    </div>
                    <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-2.5">
                      <div className="text-[11px] text-zinc-400">Redeemed</div>
                      <div className="text-sm font-bold tabular-nums mt-0.5">{pointsSummary.spent}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-400">Monthly Streak Bonus</span>
                    {streakClaimThisMonth ? (
                      <span className="text-xs font-semibold text-amber-300">
                        {currentMonthKey}: {streakClaimThisMonth.status}
                      </span>
                    ) : (
                      <button
                        disabled={monthlyVisits < loyaltyConfig.monthlyTargetVisits}
                        onClick={handleClaimMonthlyStreak}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Claim +{loyaltyConfig.monthlyBonusPoints} pts
                      </button>
                    )}
                  </div>

                  {/* Reward Catalog */}
                  <div className="space-y-2 pt-2 border-t border-zinc-800">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                      <Gift className="w-3.5 h-3.5 text-emerald-400" />
                      Redeem Points
                    </div>
                    {loyaltyConfig.rewardCatalog.map((item) => {
                      const canAfford = pointsSummary.available >= item.pointsCost;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-100">{item.title}</div>
                            <div className="text-zinc-400">{item.description}</div>
                          </div>
                          <button
                            disabled={!canAfford}
                            onClick={async () => {
                              setRewardErr(null);
                              setRewardMsg(null);
                              try {
                                await requestRewardRedemption(activeGymId, {
                                  memberUid: user.uid,
                                  memberName: memberRecord.name,
                                  rewardId: item.id,
                                  rewardTitle: item.title,
                                  pointsCost: item.pointsCost,
                                  extensionDays: item.extensionDays,
                                });
                                setRewardMsg(`Redemption requested for "${item.title}" (${item.pointsCost} pts).`);
                                await loadMemberData();
                              } catch (err) {
                                setRewardErr(err instanceof Error ? err.message : "Failed to redeem reward.");
                              }
                            }}
                            className="min-h-[38px] shrink-0 px-3 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 font-semibold tabular-nums hover:bg-white disabled:opacity-35 cursor-pointer"
                          >
                            {item.pointsCost} pts
                          </button>
                        </div>
                      );
                    })}
                  </div>

                    {redemptions.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-zinc-800">
                      <div className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-emerald-400" />
                        Your Redemptions
                      </div>
                      {redemptions.map((red) => (
                        <div key={red.id} className="flex justify-between text-xs text-zinc-400">
                          <span>{red.rewardTitle}</span>
                          <span
                            className={`font-semibold ${
                              red.status === "Fulfilled"
                                ? "text-emerald-400"
                                : red.status === "Pending"
                                ? "text-amber-300"
                                : "text-rose-400"
                            }`}
                          >
                            {red.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Read-Only Points Ledger & Active Gym Offers */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold text-white">Points Activity Ledger (Read-Only)</h2>
                  </div>
                  <span className="text-xs font-mono text-emerald-400 tabular-nums">
                    Balance: {pointsSummary.available} pts
                  </span>
                </div>
                {pointsTransactions.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No points transactions recorded yet. Points are credited only via verified attendance or admin adjustments.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {pointsTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="text-zinc-200 font-medium truncate">{tx.reason}</p>
                          <p className="text-[11px] text-zinc-500">
                            {tx.type.replace(/_/g, " ")}
                            {tx.performedByName ? ` · By ${tx.performedByName}` : ""}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            tx.points >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {tx.points >= 0 ? `+${tx.points}` : tx.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {offers.length > 0 && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Gift className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold text-white">Active Gym Offers &amp; Promos</h2>
                  </div>
                  <div className="space-y-2">
                    {offers.map((off) => (
                      <div key={off.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-white">{off.title}</div>
                          <div className="text-zinc-400">{off.discountText} · {off.description}</div>
                        </div>
                        {off.code && (
                          <Link
                            to={`/checkout?gym=${activeGymId}&coupon=${encodeURIComponent(off.code)}`}
                            className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950"
                          >
                            Use {off.code}
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "billing" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Profile Editor */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateSelfMemberProfile(activeGymId, memberRecord.id, {
                  name: pName,
                  phone: pPhone,
                  photoUrl: pPhoto,
                  goal: pGoal,
                  weightKg: Number(pWeight) || 70,
                  heightCm: Number(pHeight) || 175,
                  age: Number(pAge) || 25,
                });
                await reloadGymData();
                setProfileSaved(true);
                setTimeout(() => setProfileSaved(false), 3000);
              }}
              className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
            >
              <h2 className="text-sm font-semibold">Profile, Photo &amp; Body Metrics</h2>
              <input
                type="text"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Full Name"
                className="w-full min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
              />
              <input
                type="tel"
                value={pPhone}
                onChange={(e) => setPPhone(e.target.value)}
                placeholder="Phone"
                className="w-full min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
              />
              <input
                type="url"
                value={pPhoto}
                onChange={(e) => setPPhoto(e.target.value)}
                placeholder="Profile Photo URL (https://...)"
                className="w-full min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[11px] text-zinc-400">Age</span>
                  <input
                    type="number"
                    value={pAge}
                    onChange={(e) => setPAge(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl px-2.5 py-2 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-zinc-400">Weight (kg)</span>
                  <input
                    type="number"
                    value={pWeight}
                    onChange={(e) => setPWeight(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl px-2.5 py-2 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-zinc-400">Height (cm)</span>
                  <input
                    type="number"
                    value={pHeight}
                    onChange={(e) => setPHeight(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl px-2.5 py-2 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                </div>
              </div>
              <select
                value={pGoal}
                onChange={(e) => setPGoal(e.target.value)}
                className="w-full min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
              >
                <option value="Muscle Building">Muscle Building</option>
                <option value="Fat Loss">Fat Loss</option>
                <option value="Weight Gain">Weight Gain</option>
                <option value="General Fitness">General Fitness</option>
              </select>
              {profileSaved && <p className="text-xs text-emerald-400">Profile saved.</p>}
              <button
                type="submit"
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer"
              >
                Save Profile
              </button>

              {user.email && (
                <div className="pt-3 border-t border-zinc-800 space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!user.email) return;
                      await resetPassword(user.email);
                      setResetSentMsg(`Password reset email sent to ${user.email}.`);
                    }}
                    className="min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Send Password Reset Link
                  </button>
                  {resetSentMsg && <p className="text-xs text-emerald-400">{resetSentMsg}</p>}
                </div>
              )}
            </form>

            {/* Payment History + Digital Receipts */}
            <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold">Payment History &amp; Verification</h2>
                </div>
                <Link
                  to={`/checkout?gym=${activeGymId}`}
                  className="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold"
                >
                  New Payment &amp; Screenshot
                </Link>
              </div>
              {payments.length === 0 ? (
                <p className="text-xs text-zinc-500">No payments recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-white">{p.planName}</div>
                          <div className="text-zinc-400 font-mono mt-0.5">
                            {p.receiptNumber || p.id.slice(-8).toUpperCase()} · {p.referenceCode || p.method}
                          </div>
                          {p.discountApplied && (
                            <div className="text-emerald-400 mt-0.5">{p.discountApplied}</div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                          <div className="sm:text-right">
                            <div className="font-mono font-semibold tabular-nums text-white">
                              {formatCurrency(p.amount, p.currency || "INR")}
                            </div>
                            <div
                              className={
                                p.status === "Approved"
                                  ? "text-emerald-400 font-semibold"
                                  : p.status === "Pending"
                                  ? "text-amber-400 font-semibold"
                                  : "text-rose-400 font-semibold"
                              }
                            >
                              {p.status === "Pending" ? "Pending Verification" : p.status}
                            </div>
                          </div>
                          {p.hasScreenshot && (
                            <button
                              type="button"
                              onClick={async () => {
                                setProofModal({ payment: p, proof: null, loading: true });
                                const proof = await fetchPaymentProof(activeGymId, p.id);
                                setProofModal({ payment: p, proof, loading: false });
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Proof
                            </button>
                          )}
                          <button
                            onClick={() => setReceiptPayment(p)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            Receipt
                          </button>
                        </div>
                      </div>
                      {p.status === "Rejected" && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-rose-200">
                            <strong>Rejected:</strong> {p.rejectionReason || "Proof could not be verified."}
                          </span>
                          <Link
                            to={`/checkout?plan=${encodeURIComponent(p.planId || "")}&gym=${activeGymId}`}
                            className="shrink-0 inline-flex items-center justify-center rounded-lg bg-rose-400 px-3 py-1.5 text-[11px] font-semibold text-zinc-950"
                          >
                            Resubmit Proof →
                          </Link>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur grid grid-cols-4">
        {(
          [
            { id: "home", label: "Pass", icon: Home },
            { id: "training", label: "Training", icon: Dumbbell },
            { id: "rewards", label: "Rewards", icon: Trophy },
            { id: "billing", label: "Account", icon: CreditCard },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[58px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
                active ? "text-emerald-400" : "text-zinc-400"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Renew / Upgrade Payment Modal */}
      {renewOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Renew / Upgrade Membership</h3>
              <button
                onClick={() => setRenewOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!renewPlan) return;
                await createPaymentRecord(activeGymId, {
                  id: `pay-${user.uid.slice(0, 8)}-${Date.now()}`,
                  memberUid: user.uid,
                  memberName: memberRecord.name,
                  planId: renewPlan.id,
                  planName: renewPlan.name,
                  amount: renewPricing.finalAmount,
                  currency: renewPlan.currency,
                  method: "UPI / QR",
                  referenceCode: renewRef || "PENDING-VERIFICATION",
                  discountApplied: renewPricing.discountLabel,
                  status: "Pending",
                  notes: "Member portal renewal request",
                });
                setRenewOpen(false);
                setRenewRef("");
                setRenewPromo("");
                setTab("billing");
                await loadMemberData();
              }}
              className="space-y-3.5"
            >
              <select
                value={renewPlan?.id || ""}
                onChange={(e) => setRenewPlan(plans.find((p) => p.id === e.target.value) || null)}
                className="w-full min-h-[44px] rounded-xl px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.durationDays}d) — {formatCurrency(p.price, p.currency)}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={renewPromo}
                onChange={(e) => setRenewPromo(e.target.value.toUpperCase())}
                placeholder={`Promo or Comeback Code (e.g. ${loyaltyConfig.comebackPromoCode})`}
                className="w-full min-h-[44px] rounded-xl px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800"
              />

              {renewPricing.discountLabel && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300 flex justify-between">
                  <span>{renewPricing.discountLabel}</span>
                  <span className="font-bold tabular-nums">
                    Pay {formatCurrency(renewPricing.finalAmount, renewPlan?.currency || "INR")}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                {(isValidSafeUrl(paymentSettings.qrImageUrl || "") || isValidSafeUrl(publishedCms.paymentQrUrl || "")) ? (
                  <div className="w-20 h-20 bg-white rounded-lg p-1 shrink-0">
                    <SafeImage
                      src={
                        isValidSafeUrl(paymentSettings.qrImageUrl || "")
                          ? paymentSettings.qrImageUrl
                          : publishedCms.paymentQrUrl
                      }
                      alt="Payment QR"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-20 h-20 rounded-lg border border-dashed border-zinc-700 bg-zinc-900 flex items-center justify-center p-2 text-center text-[10px] text-zinc-400 shrink-0">
                    QR not set by gym
                  </div>
                )}
                <div className="flex-1 space-y-1.5">
                  <div className="text-xs text-zinc-400">
                    Pay <strong className="text-white tabular-nums">{formatCurrency(renewPricing.finalAmount, renewPlan?.currency || "INR")}</strong>
                    {paymentSettings.upiId ? ` · ${paymentSettings.upiId}` : ""}
                  </div>
                  <input
                    type="text"
                    value={renewRef}
                    onChange={(e) => setRenewRef(e.target.value)}
                    placeholder="Enter UPI Ref / UTR"
                    className="w-full min-h-[40px] rounded-lg px-3 py-2 text-xs bg-zinc-900 border border-zinc-800"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] py-2.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer"
              >
                Submit Renewal Payment
              </button>
            </form>
          </div>
        </div>
      )}

      {proofModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">Uploaded Payment Proof</h3>
                <p className="text-xs text-zinc-400">
                  {proofModal.payment.planName} · {formatCurrency(proofModal.payment.amount, proofModal.payment.currency)}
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
              <p className="text-xs text-zinc-400 py-8 text-center">Loading screenshot...</p>
            ) : proofModal.proof?.screenshotDataUrl ? (
              <img
                src={proofModal.proof.screenshotDataUrl}
                alt="Your payment proof"
                className="w-full max-h-[60vh] object-contain rounded-xl border border-zinc-800 bg-zinc-950"
              />
            ) : (
              <p className="text-xs text-zinc-500 py-6 text-center">No screenshot stored for this transaction.</p>
            )}
          </div>
        </div>
      )}

      <ReceiptModal
        payment={receiptPayment}
        gymName={activeGym.name}
        gymAddress={publishedCms.address}
        gymPhone={publishedCms.contactPhone}
        onClose={() => setReceiptPayment(null)}
      />

      {/* Fitness Upgrade Tiers Comparison Modal */}
      {upgradeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-white">Upgrade Your Fitness &amp; Nutrition Plan</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Choose AI-powered workout &amp; nutrition support or 1-on-1 trainer coaching. Paid upgrades require payment confirmation &amp; admin approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {upgradeTiers.map((tier) => {
                const isSelected = selectedUpgradePreview?.id === tier.id;
                return (
                  <div
                    key={tier.id}
                    onClick={() => setSelectedUpgradePreview(tier)}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/10"
                        : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">{tier.name}</span>
                        {tier.recommended && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400">{tier.tagline}</p>
                      <div className="font-display text-2xl font-bold tabular-nums text-white">
                        {tier.price === 0 ? "Included" : formatCurrency(tier.price, tier.currency)}
                        {tier.price > 0 && (
                          <span className="text-xs font-normal text-zinc-400"> / {tier.durationDays} days</span>
                        )}
                      </div>
                      <ul className="space-y-1.5 pt-2 border-t border-zinc-800/80 text-xs text-zinc-200">
                        {tier.features.map((f, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                      {tier.limitations.length > 0 && (
                        <p className="text-[11px] text-zinc-500 pt-1">
                          Note: {tier.limitations.join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedUpgradePreview && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3 text-xs">
                <label className="flex items-start gap-2.5 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={upgradeAck}
                    onChange={(e) => setUpgradeAck(e.target.checked)}
                    className="mt-0.5 shrink-0"
                  />
                  <span>
                    I understand <strong>{selectedUpgradePreview.name}</strong> provides educational workout &amp; nutrition guidance only (not medical treatment or clinical diagnosis).
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setUpgradeModalOpen(false)}
                    className="min-h-[40px] px-4 rounded-xl border border-zinc-700 text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!upgradeAck}
                    onClick={() => {
                      if (!selectedUpgradePreview) return;
                      if (selectedUpgradePreview.price <= 0) {
                        setUpgradeNotice(`${selectedUpgradePreview.name} is active on your account.`);
                        setUpgradeModalOpen(false);
                        setAiOpen(true);
                      } else {
                        setUpgradeModalOpen(false);
                        navigate(`/checkout?upgradeTier=${encodeURIComponent(selectedUpgradePreview.id)}&gym=${activeGymId}`);
                      }
                    }}
                    className="min-h-[42px] px-5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                  >
                    {selectedUpgradePreview.price <= 0
                      ? "Continue with Basic Plan"
                      : `Proceed to Checkout (${formatCurrency(selectedUpgradePreview.price, selectedUpgradePreview.currency)})`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <AiCoachModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        memberWorkouts={workouts}
        memberDiets={diets}
      />
    </div>
  );
};
