import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Globe,
  Lock,
  Mail,
  MapPin,
  Palette,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { useAuth, formatFirebaseAuthError } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  fetchOnboardingWizardDraft,
  fetchSaasPlans,
  provisionGymViaApi,
  registerGymOwnerProfileViaApi,
  saveOnboardingWizardDraft,
  validateSaasCouponViaApi,
} from "../services/gymService";
import { DEFAULT_SAAS_PLANS } from "../lib/saasDefaults";
import { GYM_THEME_PRESETS } from "../lib/themes";
import { processImageUpload } from "../lib/imageUpload";
import { formatCurrency, sanitizeSlug } from "../lib/validation";
import {
  GymSubscriptionTier,
  OnboardingPlanDraft,
  OnboardingWizardDraft,
  SaasBillingCycle,
  SaasPlan,
} from "../types/saas";

const DEFAULT_WIZARD_PLANS: OnboardingPlanDraft[] = [
  {
    id: "plan-trial",
    name: "7-Day Trial Pass",
    price: 299,
    durationDays: 7,
    currency: "INR",
    billingLabel: "7 Days",
    featuresText: "Full gym floor access, 1 form check, Digital QR pass",
    featured: false,
  },
  {
    id: "plan-basic",
    name: "Monthly Basic",
    price: 1299,
    durationDays: 30,
    currency: "INR",
    billingLabel: "1 Month",
    featuresText: "All-zone strength & cardio, Digital QR check-in, Streak points",
    featured: false,
  },
  {
    id: "plan-pro",
    name: "Quarterly Pro",
    price: 2999,
    durationDays: 90,
    currency: "INR",
    billingLabel: "3 Months",
    featuresText: "Everything in Monthly Basic, Trainer workout & diet plan, AI Fitness Coach",
    featured: true,
  },
];

function createStableIdempotencyKey(): string {
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const GymOwnerOnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const modeParam = searchParams.get("mode");
  const planParam = searchParams.get("plan");
  const billingParam = searchParams.get("billing");
  const isAddingBranch = modeParam === "branch";

  const {
    user,
    userAccount,
    isSuperAdmin,
    signInWithGoogle,
    signInWithEmail,
    registerGymOwnerWithEmail,
    refreshUserAccount,
    signOut,
  } = useAuth();
  const { managedGyms, platformSettings, selectGym, reloadGymData } = useGym();

  // Owner Auth Gate State
  const [authMode, setAuthMode] = useState<"register" | "login">(
    modeParam === "login" ? "login" : "register"
  );
  const [ownerNameInput, setOwnerNameInput] = useState("");
  const [ownerPhoneInput, setOwnerPhoneInput] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Confirm Owner Details after Google Sign-In if role or phone missing
  const [profileStepNeeded, setProfileStepNeeded] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  // Live SaaS Plans & Billing Selection
  const [saasPlans, setSaasPlans] = useState<SaasPlan[]>(DEFAULT_SAAS_PLANS);
  const [saasPlanId, setSaasPlanId] = useState<string>(planParam || "starter");
  const [billingCycle, setBillingCycle] = useState<SaasBillingCycle>(
    billingParam === "annual" ? "annual" : "monthly"
  );
  const [saasCouponCode, setSaasCouponCode] = useState("");
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{
    valid: boolean;
    discountAmount: number;
    finalAmount: number;
    message: string;
  } | null>(null);

  // 5-Step Guided Wizard State
  const [step, setStep] = useState(1);
  const [gymName, setGymName] = useState("");
  const [branchName, setBranchName] = useState(isAddingBranch ? "Branch 2" : "Main Branch");
  const [tagline, setTagline] = useState("Strength, Conditioning & Guided Coaching");
  const [subscriptionTier, setSubscriptionTier] = useState<GymSubscriptionTier>("starter");
  const [parentGymId, setParentGymId] = useState<string>("");

  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [slugInput, setSlugInput] = useState("");

  const [logoUrl, setLogoUrl] = useState("");
  const [logoUploading, setLogoUploading] = useState(false);
  const [themePreset, setThemePreset] = useState<string>(GYM_THEME_PRESETS[0].id);

  const [wizardPlans, setWizardPlans] = useState<OnboardingPlanDraft[]>(DEFAULT_WIZARD_PLANS);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(createStableIdempotencyKey);

  const [draftLoadedForUid, setDraftLoadedForUid] = useState<string>("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedNotice, setDraftSavedNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (modeParam === "login") setAuthMode("login");
  }, [modeParam]);

  useEffect(() => {
    let active = true;
    fetchSaasPlans(false).then((list) => {
      if (!active || list.length === 0) return;
      setSaasPlans(list);
      if (planParam) {
        const matched = list.find((p) => p.id === planParam || p.tierKey === planParam);
        if (matched) {
          setSaasPlanId(matched.id);
          setSubscriptionTier(matched.tierKey);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [planParam]);

  // Check if signed-in Google user needs to confirm owner phone/name & lock role=gym_owner
  useEffect(() => {
    if (!user) {
      setProfileStepNeeded(false);
      setDraftLoadedForUid("");
      return;
    }
    setOwnerNameInput((prev) => prev || userAccount?.displayName || user.displayName || "");
    setOwnerPhoneInput((prev) => prev || userAccount?.phone || "");
    setContactEmail((prev) => prev || user.email || "");
    setContactPhone((prev) => prev || userAccount?.phone || "");

    const needsProfileConfirmation =
      userAccount?.role !== "gym_owner" || !userAccount?.phone;
    setProfileStepNeeded(needsProfileConfirmation);
  }, [user, userAccount]);

  // Load saved wizard draft (Firestore primary, localStorage fallback) once per signed-in user
  useEffect(() => {
    if (!user || draftLoadedForUid === user.uid) return;
    let active = true;

    const loadDraft = async () => {
      setDraftLoadedForUid(user.uid);
      const localKey = `titan_onboarding_draft_${user.uid}`;
      let loaded: OnboardingWizardDraft | null = await fetchOnboardingWizardDraft(user.uid);

      if (!loaded) {
        try {
          const raw = localStorage.getItem(localKey);
          if (raw) loaded = JSON.parse(raw) as OnboardingWizardDraft;
        } catch {
          loaded = null;
        }
      }

      if (!active) return;

      if (loaded && loaded.gymName) {
        setStep(Math.min(5, Math.max(1, Number(loaded.step) || 1)));
        setGymName(loaded.gymName || "");
        setBranchName(loaded.branchName || (isAddingBranch ? "Branch 2" : "Main Branch"));
        setSlugInput(loaded.slug || "");
        setCity(loaded.city || "");
        setAddress(loaded.address || "");
        setTagline(loaded.tagline || "Strength, Conditioning & Guided Coaching");
        setContactPhone(loaded.contactPhone || userAccount?.phone || "");
        setContactEmail(loaded.contactEmail || user.email || "");
        if (!planParam && loaded.saasPlanId) {
          setSaasPlanId(loaded.saasPlanId);
        }
        if (!planParam && loaded.subscriptionTier) {
          setSubscriptionTier(loaded.subscriptionTier);
        }
        if (!billingParam && loaded.billingCycle) {
          setBillingCycle(loaded.billingCycle);
        }
        if (loaded.saasCouponCode) {
          setSaasCouponCode(loaded.saasCouponCode);
        }
        setParentGymId(loaded.parentGymId || "");
        setLogoUrl(loaded.logoUrl || "");
        setThemePreset(loaded.themePreset || GYM_THEME_PRESETS[0].id);
        if (Array.isArray(loaded.plans) && loaded.plans.length > 0) {
          setWizardPlans(loaded.plans);
        }
        if (loaded.idempotencyKey) {
          setIdempotencyKey(loaded.idempotencyKey);
        }
      } else if (isAddingBranch && managedGyms.length > 0) {
        setParentGymId(managedGyms[0].id);
      }
    };

    loadDraft();
    return () => {
      active = false;
    };
  }, [user, draftLoadedForUid, isAddingBranch, managedGyms, userAccount?.phone, planParam, billingParam]);

  const selectedSaasPlan = useMemo(
    () => saasPlans.find((p) => p.id === saasPlanId) || saasPlans[0] || DEFAULT_SAAS_PLANS[0],
    [saasPlans, saasPlanId]
  );

  const planBaseAmount = useMemo(
    () => (billingCycle === "annual" ? selectedSaasPlan.annualPrice : selectedSaasPlan.monthlyPrice),
    [selectedSaasPlan, billingCycle]
  );

  const computedSlug = useMemo(() => {
    const raw = slugInput.trim() || gymName.trim();
    return raw ? sanitizeSlug(raw) : "your-gym";
  }, [slugInput, gymName]);

  const selectedTheme = useMemo(
    () => GYM_THEME_PRESETS.find((t) => t.id === themePreset) || GYM_THEME_PRESETS[0],
    [themePreset]
  );

  const buildCurrentDraft = (overrideStep?: number): OnboardingWizardDraft => ({
    step: overrideStep ?? step,
    gymName: gymName.trim(),
    branchName: branchName.trim() || "Main Branch",
    slug: slugInput.trim() || computedSlug,
    city: city.trim(),
    address: address.trim(),
    tagline: tagline.trim(),
    contactPhone: contactPhone.trim(),
    contactEmail: contactEmail.trim(),
    subscriptionTier: selectedSaasPlan.tierKey,
    saasPlanId: selectedSaasPlan.id,
    billingCycle,
    saasCouponCode: saasCouponCode.trim(),
    parentGymId,
    logoUrl,
    themePreset,
    plans: wizardPlans,
    idempotencyKey,
  });

  const handleSaveProgress = async (silent = false, overrideStep?: number) => {
    if (!user) return;
    const draft = buildCurrentDraft(overrideStep);
    try {
      localStorage.setItem(`titan_onboarding_draft_${user.uid}`, JSON.stringify(draft));
    } catch {
      // Ignore storage quota errors
    }
    if (!silent) {
      setSavingDraft(true);
      setDraftSavedNotice("");
    }
    try {
      await saveOnboardingWizardDraft(user.uid, draft);
      if (!silent) {
        setDraftSavedNotice("Progress saved. You can close this tab and resume anytime.");
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : "Could not save onboarding progress.");
      }
    } finally {
      if (!silent) setSavingDraft(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAuthBusy(true);
    try {
      if (authMode === "register") {
        if (!ownerNameInput.trim() || !ownerPhoneInput.trim()) {
          setError("Please enter your full name and phone number.");
          return;
        }
        await registerGymOwnerWithEmail(
          ownerNameInput.trim(),
          authEmail.trim(),
          ownerPhoneInput.trim(),
          authPassword
        );
        setProfileStepNeeded(false);
      } else {
        await signInWithEmail(authEmail.trim(), authPassword);
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setAuthBusy(true);
    try {
      const signedUser = await signInWithGoogle();
      if (signedUser) {
        await refreshUserAccount();
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleConfirmOwnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!ownerNameInput.trim() || !ownerPhoneInput.trim()) {
      setError("Owner full name and phone number are required.");
      return;
    }
    setError(null);
    setProfileSaving(true);
    try {
      await registerGymOwnerProfileViaApi({
        name: ownerNameInput.trim(),
        email: user.email || authEmail.trim(),
        phone: ownerPhoneInput.trim(),
      });
      await refreshUserAccount();
      setContactPhone((prev) => prev || ownerPhoneInput.trim());
      setProfileStepNeeded(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed saving owner profile.");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setLogoUploading(true);
    try {
      const uploaded = await processImageUpload(file, "logo");
      setLogoUrl(uploaded.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed processing logo image.");
    } finally {
      setLogoUploading(false);
    }
  };

  const handleNextStep = async () => {
    setError(null);
    if (step === 1) {
      if (gymName.trim().length < 2) {
        setError("Enter a gym brand name (at least 2 characters).");
        return;
      }
      if (branchName.trim().length < 2) {
        setError("Enter a branch name (e.g. Main Branch).");
        return;
      }
    }
    if (step === 2) {
      if (!city.trim()) {
        setError("Enter your gym city or region.");
        return;
      }
      if (!contactPhone.trim()) {
        setError("Enter a public contact phone number for your storefront.");
        return;
      }
    }
    const next = Math.min(5, step + 1);
    setStep(next);
    await handleSaveProgress(true, next);
  };

  const handleValidateSaasCoupon = async () => {
    const code = saasCouponCode.trim();
    if (!code) {
      setCouponFeedback(null);
      return;
    }
    setValidatingCoupon(true);
    try {
      const res = await validateSaasCouponViaApi(code, selectedSaasPlan.id, planBaseAmount);
      if (res.valid) {
        setCouponFeedback({
          valid: true,
          discountAmount: res.discountAmount,
          finalAmount: res.finalAmount,
          message: `${res.couponName || code} applied (-${formatCurrency(res.discountAmount, selectedSaasPlan.currency)}).`,
        });
      } else {
        setCouponFeedback({
          valid: false,
          discountAmount: 0,
          finalAmount: planBaseAmount,
          message: res.error || "Invalid SaaS coupon code.",
        });
      }
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleCreateGym = async () => {
    if (!user) return;
    if (!platformSettings.allowSelfGymRegistration && !isSuperAdmin) {
      setError("Self-service gym registration is temporarily paused by platform administrators.");
      return;
    }
    setError(null);
    setCreating(true);
    try {
      const parentGym = managedGyms.find((g) => g.id === parentGymId);
      const res = await provisionGymViaApi({
        gymName: gymName.trim(),
        branchName: branchName.trim() || "Main Branch",
        slug: computedSlug,
        city: city.trim() || "India",
        address: address.trim(),
        tagline: tagline.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim() || user.email || "",
        ownerName: ownerNameInput.trim() || userAccount?.displayName || user.displayName || "Gym Owner",
        subscriptionTier: selectedSaasPlan.tierKey || subscriptionTier,
        saasPlanId: selectedSaasPlan.id,
        billingCycle,
        saasCouponCode: couponFeedback?.valid ? saasCouponCode.trim() : undefined,
        parentGymId: parentGym?.id,
        logoUrl,
        themePreset,
        plans: wizardPlans.filter((p) => p.name.trim().length > 0),
        idempotencyKey,
      });

      try {
        localStorage.removeItem(`titan_onboarding_draft_${user.uid}`);
      } catch {
        // Ignore storage error
      }

      selectGym(res.gym.id);
      await reloadGymData();
      navigate(`/admin?welcome=${encodeURIComponent(res.gym.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create gym tenant.");
    } finally {
      setCreating(false);
    }
  };

  const wizardSteps = [
    { num: 1, title: "Business Info" },
    { num: 2, title: "Location & Contact" },
    { num: 3, title: "Logo & Theme" },
    { num: 4, title: "Plans (Optional)" },
    { num: 5, title: "Review & Launch" },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-zinc-950">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-white truncate">
                {platformSettings.platformName || "AK Lifting Club"}
              </p>
              <p className="text-xs text-zinc-400 truncate">Gym Owner Registration &amp; Setup</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {managedGyms.length > 0 && (
              <Link
                to="/admin"
                className="min-h-[40px] inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 hover:border-zinc-500 whitespace-nowrap"
              >
                Admin Dashboard ({managedGyms.length})
              </Link>
            )}
            <Link
              to="/login"
              className="min-h-[40px] inline-flex items-center rounded-lg border border-zinc-800 px-3 text-xs font-medium text-zinc-300 hover:text-white whitespace-nowrap"
            >
              Member Login
            </Link>
            <Link
              to="/"
              className="min-h-[40px] inline-flex items-center rounded-lg border border-zinc-800 px-3 text-xs font-medium text-zinc-400 hover:text-white whitespace-nowrap"
            >
              Storefront
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-xs text-zinc-300">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Multi-tenant isolation: your gym receives a unique{" "}
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-emerald-300">gymId</code>, isolated Firestore security rules, and its own storefront URL.
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
            Trial Window: {platformSettings.defaultTrialDays} days
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {draftSavedNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{draftSavedNotice}</span>
          </div>
        )}

        {/* PHASE 1: Owner Sign-In / Registration */}
        {!user && (
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 lg:col-span-3 space-y-5">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {authMode === "register" ? "Register as a Gym Owner" : "Gym Owner Sign In"}
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  {authMode === "register"
                    ? "Create your owner profile first, then launch your gym in 5 guided steps."
                    : "Sign in to resume onboarding or open your gym dashboard."}
                </p>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="min-h-[46px] flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-xs text-zinc-500">
                <span className="h-px flex-1 bg-zinc-800" />
                <span>or email &amp; password</span>
                <span className="h-px flex-1 bg-zinc-800" />
              </div>

              <div className="flex gap-2 border-b border-zinc-800 pb-3">
                <button
                  type="button"
                  onClick={() => setAuthMode("register")}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    authMode === "register" ? "bg-emerald-500 text-zinc-950" : "bg-zinc-800 text-zinc-300"
                  }`}
                >
                  New Gym Owner
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    authMode === "login" ? "bg-emerald-500 text-zinc-950" : "bg-zinc-800 text-zinc-300"
                  }`}
                >
                  Existing Owner Login
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authMode === "register" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-zinc-300">Owner Full Name *</span>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input
                          type="text"
                          required
                          value={ownerNameInput}
                          onChange={(e) => setOwnerNameInput(e.target.value)}
                          placeholder="e.g. Rahul Sharma"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-zinc-300">Owner Phone Number *</span>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input
                          type="tel"
                          required
                          value={ownerPhoneInput}
                          onChange={(e) => setOwnerPhoneInput(e.target.value)}
                          placeholder="+91 98765 43210"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    </label>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-zinc-300">Owner Email *</span>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                    <input
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="owner@yourgym.com"
                      className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-zinc-300">Password *</span>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[46px] flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  {authBusy
                    ? "Authenticating..."
                    : authMode === "register"
                      ? "Create Owner Account & Start Setup"
                      : "Sign In as Gym Owner"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 lg:col-span-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                5-Step Guided Onboarding
              </h2>
              <ol className="space-y-3 text-sm text-zinc-300">
                <li className="flex gap-2.5">
                  <span className="font-mono text-xs text-emerald-400 mt-0.5">01</span>
                  <span>Enter gym name, branch, and SaaS plan tier</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono text-xs text-emerald-400 mt-0.5">02</span>
                  <span>Set street address, city, contact info, and URL slug</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono text-xs text-emerald-400 mt-0.5">03</span>
                  <span>Upload your logo and choose a website theme</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono text-xs text-emerald-400 mt-0.5">04</span>
                  <span>Customize initial membership plans (or use defaults)</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="font-mono text-xs text-emerald-400 mt-0.5">05</span>
                  <span>Review &amp; launch your isolated gym workspace</span>
                </li>
              </ol>
              <div className="border-t border-zinc-800 pt-4 text-xs text-zinc-400">
                Looking for your member pass instead?{" "}
                <Link to="/login" className="text-emerald-400 font-medium hover:underline">
                  Open Member Login
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 1B: Confirm Owner Name & Phone (after Google Sign-In) */}
        {user && profileStepNeeded && (
          <form
            onSubmit={handleConfirmOwnerProfile}
            className="mx-auto max-w-xl rounded-2xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Owner Profile Verification
              </p>
              <h1 className="font-display text-2xl font-bold text-white">
                Complete Your Gym Owner Details
              </h1>
              <p className="text-xs text-zinc-400">
                Signed in as <span className="text-white font-medium">{user.email}</span>. Confirm your name and contact phone so we can register your{" "}
                <code className="text-emerald-300">gym_owner</code> profile.
              </p>
            </div>

            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Owner Full Name *</span>
                <input
                  type="text"
                  required
                  value={ownerNameInput}
                  onChange={(e) => setOwnerNameInput(e.target.value)}
                  placeholder="Your full name"
                  className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-zinc-300">Owner Phone Number *</span>
                <input
                  type="tel"
                  required
                  value={ownerPhoneInput}
                  onChange={(e) => setOwnerPhoneInput(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={signOut}
                className="text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Use a different account
              </button>
              <button
                type="submit"
                disabled={profileSaving}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                {profileSaving ? "Saving Profile..." : "Save & Start 5-Step Setup"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* PHASE 2: 5-Step Guided Gym Creation Wizard */}
        {user && !profileStepNeeded && (
          <div className="space-y-6">
            {/* Step Progress Indicator */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {wizardSteps.map((s) => {
                const done = step > s.num;
                const current = step === s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => {
                      if (s.num <= step || gymName.trim().length >= 2) {
                        setStep(s.num);
                      }
                    }}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      done
                        ? "border-emerald-500/40 bg-emerald-950/20"
                        : current
                          ? "border-emerald-500 bg-zinc-900"
                          : "border-zinc-800 bg-zinc-900/50 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-emerald-400 tabular-nums">
                        Step {s.num}/5
                      </span>
                      {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-white truncate">{s.title}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 lg:col-span-8 space-y-6">
                {/* Step 1: Gym Name & Business Information */}
                {step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-white">
                        Step 1: Gym Name &amp; Business Information
                      </h1>
                      <p className="mt-1 text-xs text-zinc-400">
                        Signed in as{" "}
                        <span className="font-semibold text-white">
                          {userAccount?.displayName || user.displayName || user.email}
                        </span>{" "}
                        ({userAccount?.role || "gym_owner"})
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">Gym Brand Name *</span>
                        <input
                          type="text"
                          required
                          value={gymName}
                          onChange={(e) => setGymName(e.target.value)}
                          placeholder="e.g. IronCore Athletics"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </label>
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">Branch Name *</span>
                        <input
                          type="text"
                          required
                          value={branchName}
                          onChange={(e) => setBranchName(e.target.value)}
                          placeholder="e.g. Main Branch"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-zinc-300">Studio Tagline / Description</span>
                      <input
                        type="text"
                        value={tagline}
                        onChange={(e) => setTagline(e.target.value)}
                        placeholder="Strength, Conditioning & Guided Coaching"
                        className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                      />
                    </label>

                    <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            Choose Your SaaS Software Plan ({selectedSaasPlan.trialDays}-Day Free Trial)
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            Start free today. Upgrade or submit verified SaaS billing inside Admin Dashboard anytime.
                          </p>
                        </div>
                        <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setBillingCycle("monthly");
                              setCouponFeedback(null);
                            }}
                            className={`min-h-[30px] rounded-md px-2.5 font-medium cursor-pointer ${
                              billingCycle === "monthly" ? "bg-emerald-500 text-zinc-950" : "text-zinc-400"
                            }`}
                          >
                            Monthly
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBillingCycle("annual");
                              setCouponFeedback(null);
                            }}
                            className={`min-h-[30px] rounded-md px-2.5 font-medium cursor-pointer ${
                              billingCycle === "annual" ? "bg-emerald-500 text-zinc-950" : "text-zinc-400"
                            }`}
                          >
                            Annual
                          </button>
                        </div>
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-3">
                        {saasPlans.map((plan) => {
                          const selected = selectedSaasPlan.id === plan.id;
                          const price = billingCycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
                          return (
                            <button
                              key={plan.id}
                              type="button"
                              onClick={() => {
                                setSaasPlanId(plan.id);
                                setSubscriptionTier(plan.tierKey);
                                setCouponFeedback(null);
                              }}
                              className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                                selected
                                  ? "border-emerald-500 bg-emerald-500/10"
                                  : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white">{plan.name}</span>
                                {selected && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                              </div>
                              <p className="mt-1 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                                {formatCurrency(price, plan.currency)}
                                <span className="text-[10px] font-normal text-zinc-400">
                                  /{billingCycle === "annual" ? "yr" : "mo"}
                                </span>
                              </p>
                              <p className="mt-1 text-[11px] text-zinc-400 tabular-nums">
                                Up to {plan.maxMembers.toLocaleString("en-IN")} members · {plan.maxBranches}{" "}
                                {plan.maxBranches === 1 ? "branch" : "branches"}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <div className="relative flex-1 min-w-[200px]">
                          <Tag className="pointer-events-none absolute left-3 top-3 h-3.5 w-3.5 text-zinc-500" />
                          <input
                            type="text"
                            value={saasCouponCode}
                            onChange={(e) => setSaasCouponCode(e.target.value.toUpperCase())}
                            placeholder="Optional SaaS promo coupon code"
                            className="w-full min-h-[38px] rounded-lg border border-zinc-800 bg-zinc-900 pl-8 pr-3 text-xs font-mono text-white outline-none focus:border-emerald-500"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={validatingCoupon || !saasCouponCode.trim()}
                          onClick={handleValidateSaasCoupon}
                          className="min-h-[38px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 hover:border-zinc-500 disabled:opacity-40 cursor-pointer"
                        >
                          {validatingCoupon ? "Checking..." : "Apply SaaS Coupon"}
                        </button>
                      </div>
                      {couponFeedback && (
                        <p
                          className={`text-[11px] ${
                            couponFeedback.valid ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {couponFeedback.message}
                        </p>
                      )}
                    </div>

                    {managedGyms.length > 0 && (
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">
                          Parent Brand / Organization (Optional)
                        </span>
                        <select
                          value={parentGymId}
                          onChange={(e) => setParentGymId(e.target.value)}
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                        >
                          <option value="">Standalone Gym Brand</option>
                          {managedGyms.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.branchName || g.city || g.id})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}

                {/* Step 2: Address, Contact Details & Location */}
                {step === 2 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-white">
                        Step 2: Address, Contact Details &amp; URL
                      </h1>
                      <p className="mt-1 text-xs text-zinc-400">
                        Displayed on your customer storefront footer, enquiry page, and receipts.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">City &amp; State / Region *</span>
                        <input
                          type="text"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Bengaluru, Karnataka"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </label>
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">Public Website URL Slug</span>
                        <input
                          type="text"
                          value={slugInput}
                          onChange={(e) => setSlugInput(e.target.value)}
                          placeholder={sanitizeSlug(gymName || "ironcore-athletics")}
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm font-mono text-white outline-none focus:border-emerald-500"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-zinc-300">Street Address</span>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Floor, Building Name, Landmark, PIN Code"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    </label>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">Contact Phone *</span>
                        <input
                          type="tel"
                          required
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </label>
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-zinc-300">Public Support Email</span>
                        <input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="frontdesk@yourgym.com"
                          className="w-full min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Step 3: Upload Gym Logo & Choose Website Theme */}
                {step === 3 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-white">
                        Step 3: Upload Gym Logo &amp; Choose Theme
                      </h1>
                      <p className="mt-1 text-xs text-zinc-400">
                        You can update colors, fonts, hero banners, and gallery photos anytime in Admin Dashboard.
                      </p>
                    </div>

                    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt="Uploaded gym logo preview"
                              className="h-14 w-14 rounded-xl border border-zinc-700 object-cover"
                            />
                          ) : (
                            <div
                              className="flex h-14 w-14 items-center justify-center rounded-xl border border-zinc-800 text-zinc-950"
                              style={{ backgroundColor: selectedTheme.primaryColor }}
                            >
                              <Building2 className="h-6 w-6" />
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-semibold text-white">Gym Brand Logo</p>
                            <p className="text-xs text-zinc-400">
                              PNG, JPG, or WebP — compressed automatically for fast loading.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700 cursor-pointer">
                            <Upload className="h-3.5 w-3.5 text-emerald-400" />
                            {logoUploading ? "Uploading..." : logoUrl ? "Replace Logo" : "Upload Logo"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleLogoFileChange}
                            />
                          </label>
                          {logoUrl && (
                            <button
                              type="button"
                              onClick={() => setLogoUrl("")}
                              className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-zinc-700 px-3 text-xs text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                        <Palette className="h-4 w-4 text-emerald-400" />
                        Select Storefront Theme Preset
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {GYM_THEME_PRESETS.map((preset) => {
                          const selected = themePreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setThemePreset(preset.id)}
                              className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                                selected
                                  ? "border-emerald-500 bg-emerald-500/10"
                                  : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-white">{preset.name}</span>
                                {selected && <Check className="h-4 w-4 text-emerald-400" />}
                              </div>
                              <p className="mt-1 text-xs text-zinc-400">
                                {preset.headingFont} + {preset.bodyFont} · {preset.surfaceMode}
                              </p>
                              <div className="mt-3 flex items-center gap-2">
                                <span
                                  className="h-5 w-5 rounded-md border border-white/15"
                                  style={{ backgroundColor: preset.backgroundColor }}
                                  title="Background"
                                />
                                <span
                                  className="h-5 w-5 rounded-md border border-white/15"
                                  style={{ backgroundColor: preset.primaryColor }}
                                  title="Primary Accent"
                                />
                                <span
                                  className="h-5 w-5 rounded-md border border-white/15"
                                  style={{ backgroundColor: preset.secondaryColor }}
                                  title="Secondary Accent"
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 4: Initial Membership Plans (Optional) */}
                {step === 4 && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h1 className="font-display text-2xl font-bold text-white">
                          Step 4: Initial Membership Plans (Optional)
                        </h1>
                        <p className="mt-1 text-xs text-zinc-400">
                          Customize your starter memberships or skip ahead to launch with default plans.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setWizardPlans((prev) => [
                            ...prev,
                            {
                              id: `plan-${Date.now().toString(36)}`,
                              name: "Custom Pass",
                              price: 1999,
                              durationDays: 30,
                              currency: "INR",
                              billingLabel: "1 Month",
                              featuresText: "Full gym access, QR check-in",
                              featured: false,
                            },
                          ])
                        }
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-xs font-semibold text-white hover:border-zinc-500 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 text-emerald-400" />
                        Add Plan
                      </button>
                    </div>

                    <div className="space-y-3">
                      {wizardPlans.map((plan, idx) => (
                        <div
                          key={plan.id}
                          className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-300">
                              Plan {idx + 1}
                            </span>
                            <div className="flex items-center gap-3">
                              <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(plan.featured)}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setWizardPlans((prev) =>
                                      prev.map((p, i) =>
                                        i === idx ? { ...p, featured: checked } : p
                                      )
                                    );
                                  }}
                                />
                                Featured
                              </label>
                              {wizardPlans.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWizardPlans((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-3">
                            <label className="block space-y-1">
                              <span className="text-[11px] text-zinc-400">Plan Name</span>
                              <input
                                type="text"
                                value={plan.name}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setWizardPlans((prev) =>
                                    prev.map((p, i) => (i === idx ? { ...p, name: val } : p))
                                  );
                                }}
                                className="w-full min-h-[40px] rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-white"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="text-[11px] text-zinc-400">Price (INR)</span>
                              <input
                                type="number"
                                min={0}
                                value={plan.price}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  setWizardPlans((prev) =>
                                    prev.map((p, i) => (i === idx ? { ...p, price: val } : p))
                                  );
                                }}
                                className="w-full min-h-[40px] rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-white tabular-nums"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="text-[11px] text-zinc-400">Duration (Days)</span>
                              <input
                                type="number"
                                min={1}
                                max={3650}
                                value={plan.durationDays}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 30;
                                  setWizardPlans((prev) =>
                                    prev.map((p, i) => (i === idx ? { ...p, durationDays: val } : p))
                                  );
                                }}
                                className="w-full min-h-[40px] rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-white tabular-nums"
                              />
                            </label>
                          </div>

                          <label className="block space-y-1">
                            <span className="text-[11px] text-zinc-400">
                              Features (comma-separated)
                            </span>
                            <input
                              type="text"
                              value={plan.featuresText}
                              onChange={(e) => {
                                const val = e.target.value;
                                setWizardPlans((prev) =>
                                  prev.map((p, i) => (i === idx ? { ...p, featuresText: val } : p))
                                );
                              }}
                              className="w-full min-h-[40px] rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-white"
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Step 5: Review & Create Gym */}
                {step === 5 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-white">
                        Step 5: Review &amp; Create Your Gym
                      </h1>
                      <p className="mt-1 text-xs text-zinc-400">
                        Confirm your gym configuration. Your dashboard and live public URL will open immediately upon launch.
                      </p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 text-xs">
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
                        <p className="text-zinc-500">Business Identity &amp; SaaS Plan</p>
                        <p className="text-sm font-semibold text-white">{gymName}</p>
                        <p className="text-zinc-300">
                          {branchName} · {selectedSaasPlan.name} ({billingCycle === "annual" ? "Annual" : "Monthly"} ·{" "}
                          {selectedSaasPlan.trialDays}d trial)
                        </p>
                        {couponFeedback?.valid && (
                          <p className="text-emerald-400">
                            Coupon {saasCouponCode}: {formatCurrency(couponFeedback.finalAmount, selectedSaasPlan.currency)} after trial
                          </p>
                        )}
                        <p className="text-zinc-400">{tagline}</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
                        <p className="text-zinc-500">Location &amp; Storefront</p>
                        <p className="text-sm font-semibold text-white">{city}</p>
                        <p className="text-zinc-300">{address || "Address can be added in Website Customization"}</p>
                        <p className="font-mono text-emerald-400">/gym/{computedSlug}</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
                        <p className="text-zinc-500">Owner &amp; Support Contact</p>
                        <p className="text-zinc-200">{ownerNameInput || user.displayName}</p>
                        <p className="text-zinc-300 tabular-nums">{contactPhone}</p>
                        <p className="text-zinc-400">{contactEmail || user.email}</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1.5">
                        <p className="text-zinc-500">Brand &amp; Starter Plans</p>
                        <p className="text-zinc-200">Theme: {selectedTheme.name}</p>
                        <p className="text-zinc-300">
                          Logo: {logoUrl ? "Uploaded" : "Default brand icon (can upload later)"}
                        </p>
                        <p className="text-zinc-400 tabular-nums">
                          {wizardPlans.filter((p) => p.name.trim()).length} membership plans ready
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2 text-xs">
                      <p className="font-semibold text-zinc-200">Included Plans Preview</p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {wizardPlans
                          .filter((p) => p.name.trim())
                          .map((p) => (
                            <div key={p.id} className="rounded-lg border border-zinc-800 bg-zinc-900 p-2.5">
                              <p className="font-semibold text-white truncate">{p.name}</p>
                              <p className="text-emerald-400 tabular-nums font-mono">
                                {formatCurrency(p.price, p.currency)} / {p.durationDays}d
                              </p>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Navigation & Save Progress Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-5">
                  <div className="flex items-center gap-2">
                    {step > 1 && (
                      <button
                        type="button"
                        onClick={() => setStep((s) => Math.max(1, s - 1))}
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingDraft}
                      onClick={() => handleSaveProgress(false)}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5 text-emerald-400" />
                      {savingDraft ? "Saving..." : "Save & Continue Later"}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {step === 4 && (
                      <button
                        type="button"
                        onClick={() => setStep(5)}
                        className="min-h-[42px] rounded-xl border border-zinc-700 px-4 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Skip to Review
                      </button>
                    )}
                    {step < 5 ? (
                      <button
                        type="button"
                        onClick={handleNextStep}
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                      >
                        Continue
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={creating}
                        onClick={handleCreateGym}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {creating ? "Creating Gym Workspace..." : "Create Gym & Open Dashboard"}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Live Tenant Preview */}
              <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 lg:col-span-4 h-fit">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Live Storefront Preview
                </h2>
                <div
                  className="rounded-xl border border-zinc-800 p-4 space-y-3"
                  style={{
                    backgroundColor: selectedTheme.backgroundColor,
                    color: selectedTheme.surfaceMode === "light" ? "#18181b" : "#f4f4f5",
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt="Logo preview"
                        className="h-9 w-9 rounded-lg object-cover border border-white/15"
                      />
                    ) : (
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-950"
                        style={{ backgroundColor: selectedTheme.primaryColor }}
                      >
                        <Building2 className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">
                        {gymName.trim() || "Your Gym Brand"}
                      </p>
                      <p className="text-[11px] opacity-75 truncate">
                        {branchName || "Main Branch"} · {city || "City"}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs opacity-80 leading-relaxed">{tagline}</p>
                  <div
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: selectedTheme.buttonColor,
                      color: selectedTheme.buttonTextColor,
                    }}
                  >
                    Start Membership
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-xs">
                  <div>
                    <p className="text-zinc-500">Public Website URL</p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-emerald-400 break-all">
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                      /gym/{computedSlug}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">SaaS Trial &amp; Billing Separation</p>
                    <p className="mt-0.5 text-zinc-200">
                      {selectedSaasPlan.name} ({selectedSaasPlan.trialDays}-day free trial) · Member payments stay 100% separate
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Idempotency Guard</p>
                    <p className="mt-0.5 font-mono text-[11px] text-zinc-400 truncate">
                      {idempotencyKey}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
