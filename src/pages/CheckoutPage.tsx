import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Image as ImageIcon,
  ShieldAlert,
  Tag,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  ServerCouponValidationResult,
  submitCustomerCheckoutPayment,
  validateCouponOnServer,
} from "../services/gymService";
import { processImageUpload, ProcessedImageResult } from "../lib/imageUpload";
import { formatCurrency, isValidSafeUrl, sanitizeCouponCode } from "../lib/validation";
import { MembershipPlan } from "../types/saas";
import { SafeImage } from "../components/SafeImage";
import { AuthModal } from "../components/AuthModal";

export const CheckoutPage: React.FC = () => {
  const { gymSlug } = useParams<{ gymSlug?: string }>();
  const [searchParams] = useSearchParams();
  const planParam = searchParams.get("plan") || "";
  const upgradeTierParam = searchParams.get("upgradeTier") || "";
  const gymParam = searchParams.get("gym") || gymSlug || "";
  const couponParam = searchParams.get("coupon") || "";

  const { user, userAccount } = useAuth();
  const {
    gyms,
    activeGym,
    activeGymId,
    publishedCms,
    paymentSettings,
    plans,
    upgradeTiers,
    memberRecord,
    selectGym,
    reloadGymData,
  } = useGym();

  const [authOpen, setAuthOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [upgradeConfirmed, setUpgradeConfirmed] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<string>("UPI / QR");
  const [couponInput, setCouponInput] = useState(couponParam.toUpperCase());
  const [couponResult, setCouponResult] = useState<ServerCouponValidationResult | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState("");

  const [referenceCode, setReferenceCode] = useState("");
  const [phone, setPhone] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [notes, setNotes] = useState("");
  const [screenshot, setScreenshot] = useState<ProcessedImageResult | null>(null);
  const [uploadPct, setUploadPct] = useState(0);

  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submittedPaymentId, setSubmittedPaymentId] = useState<string | null>(null);

  useEffect(() => {
    if (gymParam) {
      selectGym(gymParam);
    }
  }, [gymParam, selectGym]);

  const isUpgradeMode = Boolean(upgradeTierParam);
  const paidUpgradeTiers = useMemo(
    () => upgradeTiers.filter((t) => t.active && t.price > 0),
    [upgradeTiers]
  );

  const upgradeAsPlans: MembershipPlan[] = useMemo(
    () =>
      paidUpgradeTiers.map((t) => ({
        id: t.id.startsWith("upgrade-") ? t.id : `upgrade-${t.id}`,
        name: `Upgrade: ${t.name}`,
        price: t.price,
        currency: t.currency,
        durationDays: t.durationDays,
        billingLabel: `${t.durationDays} Days Coaching Upgrade`,
        audience: t.tagline,
        features: t.features,
        featured: Boolean(t.recommended),
        active: t.active,
      })),
    [paidUpgradeTiers]
  );

  const activePlans = useMemo(
    () => (isUpgradeMode && upgradeAsPlans.length > 0 ? upgradeAsPlans : plans.filter((p) => p.active)),
    [isUpgradeMode, upgradeAsPlans, plans]
  );

  useEffect(() => {
    if (activePlans.length === 0) return;
    if (isUpgradeMode && upgradeTierParam) {
      const normalized = upgradeTierParam.startsWith("upgrade-")
        ? upgradeTierParam
        : `upgrade-${upgradeTierParam}`;
      const match = activePlans.find((p) => p.id === normalized || p.id === upgradeTierParam);
      if (match) {
        setSelectedPlanId(match.id);
        return;
      }
    }
    if (planParam && activePlans.some((p) => p.id === planParam)) {
      setSelectedPlanId(planParam);
    } else if (!selectedPlanId || !activePlans.some((p) => p.id === selectedPlanId)) {
      const featured = activePlans.find((p) => p.featured) || activePlans[0];
      setSelectedPlanId(featured.id);
    }
  }, [activePlans, isUpgradeMode, upgradeTierParam, planParam, selectedPlanId]);

  useEffect(() => {
    if (paymentSettings.acceptedMethods?.length) {
      setSelectedMethod(paymentSettings.acceptedMethods[0]);
    }
  }, [paymentSettings.acceptedMethods]);

  useEffect(() => {
    if (memberRecord?.phone && !phone) {
      setPhone(memberRecord.phone);
    }
  }, [memberRecord?.phone, phone]);

  // Clear applied coupon if user switches plan or gym
  useEffect(() => {
    setCouponResult(null);
    setCouponError("");
  }, [selectedPlanId, activeGymId]);

  const selectedPlan = useMemo(
    () => activePlans.find((p) => p.id === selectedPlanId) || activePlans[0] || null,
    [activePlans, selectedPlanId]
  );

  const selectedUpgradeTier = useMemo(() => {
    if (!isUpgradeMode || !selectedPlan) return null;
    const rawId = selectedPlan.id.startsWith("upgrade-") ? selectedPlan.id.slice(8) : selectedPlan.id;
    return paidUpgradeTiers.find((t) => t.id === rawId || `upgrade-${t.id}` === selectedPlan.id) || null;
  }, [isUpgradeMode, selectedPlan, paidUpgradeTiers]);

  const originalAmount = selectedPlan?.price ?? 0;
  const couponDiscount = couponResult?.valid ? couponResult.discountAmount || 0 : 0;
  const finalPayable = Math.max(0, originalAmount - couponDiscount);
  const qrSrc =
    isValidSafeUrl(paymentSettings.qrImageUrl || "")
      ? paymentSettings.qrImageUrl
      : isValidSafeUrl(publishedCms.paymentQrUrl || "")
        ? publishedCms.paymentQrUrl
        : "";

  const handleCopyUpi = async () => {
    if (!paymentSettings.upiId) return;
    try {
      await navigator.clipboard.writeText(paymentSettings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleApplyCoupon = async () => {
    if (!selectedPlan) return;
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const cleanCode = sanitizeCouponCode(couponInput);
    if (!cleanCode) {
      setCouponError("Enter a coupon code first.");
      return;
    }
    setValidatingCoupon(true);
    setCouponError("");
    try {
      const res = await validateCouponOnServer({
        gymId: activeGymId,
        code: cleanCode,
        planId: selectedPlan.id,
        amount: selectedPlan.price,
      });
      if (res.valid) {
        setCouponResult(res);
      } else {
        setCouponResult(null);
        setCouponError(res.error || "Coupon could not be applied.");
      }
    } catch {
      setCouponResult(null);
      setCouponError("Unable to validate coupon right now. Please try again.");
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleScreenshotChange = async (file?: File) => {
    if (!file) return;
    setSubmitError("");
    try {
      const processed = await processImageUpload(file, "proof", setUploadPct);
      setScreenshot(processed);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Invalid screenshot file.");
      setUploadPct(0);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    if (!user) {
      setAuthOpen(true);
      return;
    }
    if (isUpgradeMode && !upgradeConfirmed) {
      setSubmitError("Please confirm the upgrade scope and educational coaching disclaimer before submitting.");
      return;
    }
    if (selectedMethod.toLowerCase().includes("upi") && !screenshot && !referenceCode.trim()) {
      setSubmitError("Please upload your payment screenshot or enter your UTR / transaction reference ID.");
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const combinedNotes = selectedUpgradeTier
        ? `FITNESS_UPGRADE:${selectedUpgradeTier.id}${notes.trim() ? ` | ${notes.trim()}` : ""}`
        : notes.trim();
      const result = await submitCustomerCheckoutPayment({
        gymId: activeGymId,
        memberUid: user.uid,
        memberName: memberRecord?.name || userAccount?.displayName || user.displayName || "Member",
        memberEmail: user.email || "",
        memberPhone: phone.trim(),
        plan: selectedPlan,
        amount: finalPayable,
        originalAmount,
        method: selectedMethod,
        referenceCode: referenceCode.trim(),
        notes: combinedNotes,
        discountApplied: couponResult?.valid
          ? `Coupon ${couponResult.coupon?.code} (-${formatCurrency(couponDiscount, selectedPlan.currency)})`
          : undefined,
        couponId: couponResult?.valid ? couponResult.coupon?.id : undefined,
        couponCode: couponResult?.valid ? couponResult.coupon?.code : undefined,
        couponDiscountAmount: couponResult?.valid ? couponDiscount : undefined,
        isRenewal: Boolean(memberRecord && (memberRecord.status === "active" || memberRecord.status === "expired")),
        screenshot: screenshot
          ? {
              dataUrl: screenshot.dataUrl,
              mimeType: screenshot.mimeType,
              sizeBytes: screenshot.sizeBytes,
            }
          : null,
        existingMember: memberRecord,
        referredByCode: referralCode.trim().toUpperCase(),
      });
      await reloadGymData();
      setSubmittedPaymentId(result.paymentId);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not submit payment for verification.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedPaymentId) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-lg rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
            <Clock className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Pending Admin Verification
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Payment Proof Submitted!
            </h1>
            <p className="text-sm text-zinc-300">
              Your {selectedPlan?.name} payment of{" "}
              <strong className="tabular-nums text-white">
                {formatCurrency(finalPayable, selectedPlan?.currency || "INR")}
              </strong>{" "}
              for <strong>{publishedCms.brandName || activeGym.name}</strong> has been received.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-left text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-zinc-400">Verification Status</span>
              <span className="font-semibold text-amber-400">Pending Approval</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Submission ID</span>
              <span className="font-mono text-zinc-200">{submittedPaymentId}</span>
            </div>
            {couponResult?.valid && (
              <div className="flex justify-between">
                <span className="text-zinc-400">Coupon Applied</span>
                <span className="font-semibold text-emerald-400">
                  {couponResult.coupon?.code} (-{formatCurrency(couponDiscount, selectedPlan?.currency)})
                </span>
              </div>
            )}
            <p className="pt-2 border-t border-zinc-800 text-zinc-400">
              Your membership activates automatically as soon as the gym admin approves your payment proof.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/member"
              className="min-h-[46px] inline-flex items-center justify-center rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              Track Status in Member Portal
            </Link>
            <Link
              to="/"
              className="min-h-[46px] inline-flex items-center justify-center rounded-xl border border-zinc-700 px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Back to Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-16 overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex flex-wrap max-w-6xl items-center justify-between gap-2 px-3 sm:px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 px-3 text-xs font-medium text-zinc-300 hover:bg-zinc-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Website
            </Link>
            <div className="flex items-center gap-2.5">
              {publishedCms.logoUrl && (
                <img
                  src={publishedCms.logoUrl}
                  alt={publishedCms.brandName || activeGym.name}
                  className="h-8 w-8 rounded-lg object-cover border border-zinc-800"
                />
              )}
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                  {publishedCms.brandName || activeGym.name}
                </p>
                <h1 className="font-display text-base sm:text-lg font-bold text-white leading-tight">
                  {isUpgradeMode ? "Fitness Plan Upgrade & Verification" : "Membership Checkout & UPI Verification"}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {gyms.length > 1 && (
              <select
                value={activeGymId}
                onChange={(e) => selectGym(e.target.value)}
                aria-label="Select Gym Branch"
                className="hidden sm:block min-h-[38px] rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs text-white"
              >
                {gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
            {user ? (
              <Link
                to="/member"
                className="min-h-[38px] inline-flex items-center rounded-xl border border-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-900"
              >
                Member Portal
              </Link>
            ) : (
              <Link
                to={`/login?next=${encodeURIComponent(
                  isUpgradeMode
                    ? `/checkout?upgradeTier=${encodeURIComponent(upgradeTierParam)}&gym=${activeGymId}`
                    : `/checkout?plan=${selectedPlanId}&gym=${activeGymId}`
                )}`}
                className="min-h-[38px] inline-flex items-center rounded-xl bg-emerald-500 px-3.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                Login
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 grid gap-6 lg:grid-cols-12">
        {/* Left Column: Plan, Coupon, Summary */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                {isUpgradeMode ? "1. Selected Fitness Coaching Upgrade" : "1. Selected Membership Plan"}
              </h2>
              <span className="text-xs text-emerald-400 font-medium">
                {isUpgradeMode ? "Upgrade Add-On" : memberRecord ? "Renewal / Upgrade" : "New Pass"}
              </span>
            </div>

            <div className="space-y-2.5">
              {activePlans.map((plan) => {
                const isSelected = selectedPlan?.id === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-all ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/10"
                        : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white">{plan.name}</p>
                        <p className="text-xs text-zinc-400">
                          {plan.billingLabel || `${plan.durationDays} Days`} · {plan.audience || "All-zone access"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-lg font-bold tabular-nums text-white">
                          {formatCurrency(plan.price, plan.currency)}
                        </p>
                        {plan.discountLabel && (
                          <p className="text-[11px] font-medium text-emerald-400">{plan.discountLabel}</p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedUpgradeTier && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs space-y-2">
                <p className="font-semibold text-zinc-200">Included Benefits</p>
                <ul className="space-y-1 text-zinc-400">
                  {selectedUpgradeTier.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {selectedUpgradeTier.limitations.length > 0 && (
                  <p className="pt-1 text-[11px] text-amber-300/90">
                    Scope note: {selectedUpgradeTier.limitations.join(" · ")}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Coupon Code Section */}
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">2. Have a Coupon Code?</h2>
            </div>

            <div className="flex gap-2">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="e.g. WELCOME500"
                className="flex-1 min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm font-mono uppercase text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={validatingCoupon || !couponInput.trim()}
                onClick={handleApplyCoupon}
                className="min-h-[44px] rounded-xl bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-50"
              >
                {validatingCoupon ? "Checking..." : "Apply"}
              </button>
            </div>

            {couponError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {couponError}
              </div>
            )}

            {couponResult?.valid && couponResult.coupon && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                <div>
                  <p className="font-semibold">
                    {couponResult.coupon.code} applied ({couponResult.coupon.name})
                  </p>
                  <p className="text-[11px] text-emerald-200/80">
                    Saved {formatCurrency(couponDiscount, selectedPlan?.currency || "INR")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCouponResult(null);
                    setCouponInput("");
                  }}
                  className="p-1 text-emerald-200 hover:text-white"
                  aria-label="Remove coupon"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Price Breakdown */}
            <div className="border-t border-zinc-800 pt-3 space-y-2 text-xs">
              <div className="flex justify-between text-zinc-400">
                <span>Plan Price</span>
                <span className="tabular-nums text-zinc-200">
                  {formatCurrency(originalAmount, selectedPlan?.currency || "INR")}
                </span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Coupon Discount ({couponResult?.coupon?.code})</span>
                  <span className="tabular-nums">
                    -{formatCurrency(couponDiscount, selectedPlan?.currency || "INR")}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-zinc-800 pt-2 text-sm font-semibold text-white">
                <span>Final Payable Amount</span>
                <span className="font-display text-xl tabular-nums text-emerald-400">
                  {formatCurrency(finalPayable, selectedPlan?.currency || "INR")}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Gym UPI / QR + Proof Upload */}
        <section className="lg:col-span-7">
          <form
            onSubmit={handleSubmitPayment}
            className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-400" />
                3. Pay {publishedCms.brandName || activeGym.name} &amp; Upload Screenshot
              </h2>
              {!user && (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="text-xs font-semibold text-emerald-400 hover:underline"
                >
                  Sign in required to submit →
                </button>
              )}
            </div>

            {!user && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-100">
                    Sign in or create an account so your payment proof and membership pass stay permanently linked to you.
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Link
                    to={`/login?next=${encodeURIComponent(`/checkout?plan=${selectedPlanId}&gym=${activeGymId}`)}`}
                    className="min-h-[38px] inline-flex items-center rounded-xl bg-amber-400 px-3.5 text-xs font-semibold text-zinc-950"
                  >
                    Login
                  </Link>
                  <Link
                    to={`/register?next=${encodeURIComponent(`/checkout?plan=${selectedPlanId}&gym=${activeGymId}`)}`}
                    className="min-h-[38px] inline-flex items-center rounded-xl border border-amber-400/40 px-3.5 text-xs font-semibold text-amber-200"
                  >
                    Register
                  </Link>
                </div>
              </div>
            )}

            {/* Payment Method Selector */}
            <div className="space-y-1.5">
              <span className="text-xs text-zinc-400">Payment Method</span>
              <div className="flex flex-wrap gap-2">
                {(paymentSettings.acceptedMethods?.length
                  ? paymentSettings.acceptedMethods
                  : ["UPI / QR", "Cash", "Card"]
                ).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMethod(m)}
                    className={`min-h-[40px] rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                      selectedMethod === m
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic Per-Gym UPI / QR Card */}
            {paymentSettings.upiEnabled && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5 grid gap-4 sm:grid-cols-[160px_1fr] items-center">
                {qrSrc ? (
                  <div className="mx-auto sm:mx-0 w-40 h-40 rounded-xl bg-white p-2 flex items-center justify-center overflow-hidden">
                    <SafeImage
                      src={qrSrc}
                      alt={`${activeGym.name} UPI QR`}
                      className="w-full h-full object-contain"
                      fallbackLabel="QR Code"
                    />
                  </div>
                ) : (
                  <div className="mx-auto sm:mx-0 w-40 h-40 rounded-xl border border-dashed border-zinc-700 bg-zinc-900 p-3 flex items-center justify-center text-center text-xs text-zinc-400">
                    Gym admin has not uploaded a payment QR yet.
                  </div>
                )}
                <div className="space-y-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                      Payable to {paymentSettings.accountHolderName || publishedCms.brandName || activeGym.name}
                    </p>
                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                      <code className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-emerald-300">
                        {paymentSettings.upiId || "Ask gym reception for UPI ID"}
                      </code>
                      {paymentSettings.upiId && (
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 text-xs text-zinc-200 hover:bg-zinc-800"
                        >
                          {copiedUpi ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy UPI
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {paymentSettings.instructions ||
                      "Scan the QR code or pay via UPI, then upload a clear screenshot below for admin approval."}
                  </p>
                </div>
              </div>
            )}

            {/* Payment Screenshot Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  Upload Payment Screenshot (Private — visible only to you &amp; gym admin)
                </span>
                {screenshot && (
                  <button
                    type="button"
                    onClick={() => {
                      setScreenshot(null);
                      setUploadPct(0);
                    }}
                    className="text-xs text-rose-400 hover:underline"
                  >
                    Remove Screenshot
                  </button>
                )}
              </div>

              {screenshot ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-zinc-950 p-3 flex items-center gap-4">
                  <img
                    src={screenshot.dataUrl}
                    alt="Uploaded payment proof"
                    className="h-24 w-24 rounded-xl object-cover border border-zinc-800"
                  />
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      Screenshot Ready
                    </p>
                    <p className="text-zinc-400 tabular-nums">
                      {screenshot.width}×{screenshot.height}px · {Math.round(screenshot.sizeBytes / 1024)} KB
                    </p>
                    <label className="inline-block text-emerald-400 hover:underline cursor-pointer">
                      Replace image
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleScreenshotChange(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-6 text-center cursor-pointer hover:border-emerald-500/60 transition-colors">
                  <div className="h-10 w-10 rounded-xl bg-zinc-900 text-emerald-400 flex items-center justify-center">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Click to upload payment screenshot
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      PNG, JPG, or WebP up to 10 MB (automatically optimized)
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleScreenshotChange(e.target.files?.[0])}
                  />
                </label>
              )}

              {uploadPct > 0 && uploadPct < 100 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Uploading &amp; compressing…</span>
                    <span className="tabular-nums">{uploadPct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Transaction Ref + Phone + Notes */}
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs text-zinc-400">UTR / Transaction Reference ID</span>
                <input
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value)}
                  placeholder="e.g. 412908551234"
                  className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs text-zinc-400">Contact Phone</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </label>
              {!memberRecord && (
                <label className="space-y-1.5">
                  <span className="text-xs text-zinc-400">Friend Referral Code (Optional)</span>
                  <input
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="e.g. REF-94K21"
                    className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                  />
                </label>
              )}
              <label className={`space-y-1.5 ${memberRecord ? "sm:col-span-2" : ""}`}>
                <span className="text-xs text-zinc-400">Notes for Admin (Optional)</span>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Paid via GPay / PhonePe, preferred morning slot..."
                  className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </label>
            </div>

            {submitError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
                {submitError}
              </div>
            )}

            {isUpgradeMode && (
              <label className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={upgradeConfirmed}
                  onChange={(e) => setUpgradeConfirmed(e.target.checked)}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  I confirm this fitness &amp; nutrition upgrade provides workout/diet coaching and AI guidance only, and is not medical diagnosis or clinical care. Activation occurs once admin approves payment.
                </span>
              </label>
            )}

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 flex items-start gap-2.5 text-xs text-zinc-400">
              <ImageIcon className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
              <span>
                Submitting your screenshot creates a <strong>Pending</strong> verification request. Your {isUpgradeMode ? "upgrade" : "membership"} activates only after admin review.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedPlan}
              className="min-h-[48px] w-full rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
            >
              {submitting
                ? "Submitting Payment Proof..."
                : `Submit ${formatCurrency(finalPayable, selectedPlan?.currency || "INR")} for Verification`}
            </button>
          </form>
        </section>
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        title="Sign in to Complete Checkout"
        subtitle="Your coupon validation and payment verification proof are tied securely to your account."
      />
    </div>
  );
};
