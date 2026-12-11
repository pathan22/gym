import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  Dumbbell,
  Gift,
  Mail,
  MapPin,
  Menu,
  Palette,
  Phone,
  Play,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import { GymCmsConfig, GymSubscriptionTier, MembershipPlan } from "../types/saas";
import { SafeImage } from "../components/SafeImage";
import { AiCoachModal } from "../components/AiCoachModal";
import { AuthModal } from "../components/AuthModal";
import { GYM_ASSETS } from "../lib/assets";
import {
  formatCurrency,
  isValidEmail,
  isValidSafeUrl,
  sanitizeId,
  sanitizeSlug,
} from "../lib/validation";
import {
  createBuddyPair,
  createGymWithDefaults,
  createPaymentRecord,
  createReferralRecord,
  createSelfMember,
  joinBuddyPairByCode,
  lookupReferralCode,
  submitPublicEnquiry,
  updateSelfMemberProfile,
} from "../services/gymService";
import { applyGymDocumentMeta } from "../lib/themes";
import { FLAGSHIP_GYM_ID } from "../lib/defaultGymData";

interface PublicWebsiteProps {
  previewCms?: GymCmsConfig | null;
  onExitPreview?: () => void;
}

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  previewCms,
  onExitPreview,
}) => {
  const navigate = useNavigate();
  const { user, isSuperAdmin, signOut } = useAuth();
  const {
    platformSettings,
    gyms,
    activeGym,
    activeGymId,
    isProvisionedInFirestore,
    publishedCms,
    plans,
    trainers,
    offers,
    testimonials,
    faqs,
    gallery,
    loyaltyConfig,
    paymentSettings,
    staffRecord,
    memberRecord,
    selectGym,
    reloadGymData,
  } = useGym();

  const cms = previewCms || publishedCms;
  const isLight = cms.surfaceMode === "light";
  const accent = cms.primaryColor || "#10b981";
  const secondaryAccent = cms.secondaryColor || accent;
  const btnBg = cms.buttonColor || accent;
  const btnText = cms.buttonTextColor || (isLight ? "#ffffff" : "#09090b");
  const customBg = cms.backgroundColor || (isLight ? "#fafaf9" : "#09090b");
  const headingStyle = cms.headingFont ? { fontFamily: `'${cms.headingFont}', sans-serif` } : undefined;
  const bodyStyle = cms.bodyFont ? { fontFamily: `'${cms.bodyFont}', system-ui, sans-serif` } : undefined;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [galleryCategory, setGalleryCategory] = useState("All");
  const [openFaqId, setOpenFaqId] = useState<string | null>(faqs[0]?.id ?? null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [aiCoachOpen, setAiCoachOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Join / Checkout modal state
  const [joinOpen, setJoinOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<MembershipPlan | null>(null);
  const [joinName, setJoinName] = useState("");
  const [joinPhone, setJoinPhone] = useState("");
  const [joinAge, setJoinAge] = useState("26");
  const [joinWeight, setJoinWeight] = useState("72");
  const [joinHeight, setJoinHeight] = useState("175");
  const [joinGoal, setJoinGoal] = useState("Muscle Building");
  const [joinRefCode, setJoinRefCode] = useState("");
  const [joinReferralCode, setJoinReferralCode] = useState("");
  const [joinPromoCode, setJoinPromoCode] = useState("");
  const [buddyMode, setBuddyMode] = useState<"none" | "create" | "join">("none");
  const [buddyInviteCode, setBuddyInviteCode] = useState("");
  const [joinSubmitting, setJoinSubmitting] = useState(false);
  const [joinMessage, setJoinMessage] = useState<string | null>(null);
  const [createdBuddyCode, setCreatedBuddyCode] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    applyGymDocumentMeta(cms, activeGym.name);
  }, [cms, activeGym.name]);

  // Public Enquiry Form state
  const [enqName, setEnqName] = useState("");
  const [enqEmail, setEnqEmail] = useState("");
  const [enqPhone, setEnqPhone] = useState("");
  const [enqPlan, setEnqPlan] = useState(plans[0]?.name || "Basic");
  const [enqMessage, setEnqMessage] = useState("");
  const [enqSubmitting, setEnqSubmitting] = useState(false);
  const [enqSuccess, setEnqSuccess] = useState(false);
  const [enqError, setEnqError] = useState<string | null>(null);

  const [initializingDb, setInitializingDb] = useState(false);

  const galleryCategories = useMemo(() => {
    const cats = new Set<string>(["All"]);
    gallery.forEach((item) => {
      if (item.category) cats.add(item.category);
    });
    return Array.from(cats);
  }, [gallery]);

  const filteredGallery = useMemo(() => {
    if (galleryCategory === "All") return gallery;
    return gallery.filter((g) => g.category === galleryCategory);
  }, [gallery, galleryCategory]);

  // Compute discounted price preview for checkout
  const checkoutSummary = useMemo(() => {
    if (!selectedPlan) return { finalAmount: 0, discountApplied: "" };
    let price = selectedPlan.price;
    const notes: string[] = [];

    if (loyaltyConfig.buddyEnabled && buddyMode !== "none") {
      const pct = loyaltyConfig.buddyDiscountPercent;
      price = Math.round(price * (1 - pct / 100));
      notes.push(`Buddy ${pct}% Off`);
    }

    const cleanPromo = joinPromoCode.trim().toUpperCase();
    if (cleanPromo) {
      if (loyaltyConfig.comebackEnabled && cleanPromo === loyaltyConfig.comebackPromoCode.toUpperCase()) {
        const pct = loyaltyConfig.comebackDiscountPercent;
        price = Math.round(price * (1 - pct / 100));
        notes.push(`${cleanPromo} (${pct}% Off)`);
      } else {
        const matchedOffer = offers.find((o) => o.code?.toUpperCase() === cleanPromo);
        if (matchedOffer) {
          notes.push(`Offer ${matchedOffer.code} (${matchedOffer.discountText})`);
        }
      }
    }
    return { finalAmount: Math.max(0, price), discountApplied: notes.join(" + ") };
  }, [selectedPlan, buddyMode, joinPromoCode, loyaltyConfig, offers]);

  const openJoinModal = (plan?: MembershipPlan) => {
    setSelectedPlan(plan || plans[0] || null);
    setJoinName(user?.displayName || memberRecord?.name || "");
    setJoinPhone(memberRecord?.phone || "");
    setJoinMessage(null);
    setJoinError(null);
    setCreatedBuddyCode(null);
    setJoinOpen(true);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleInitializeFlagship = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setInitializingDb(true);
    try {
      await createGymWithDefaults({
        id: FLAGSHIP_GYM_ID,
        name: "Titan Fitness",
        slug: "titan-fitness",
        city: "Kadapa, Andhra Pradesh",
        ownerUid: user.uid,
        ownerName: user.displayName || "Admin",
        ownerEmail: user.email || "",
        subscriptionTier: "enterprise",
        subscriptionStatus: "active",
      });
      await reloadGymData();
    } catch (err) {
      console.error("Failed to initialize gym:", err);
    } finally {
      setInitializingDb(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinMessage(null);
    setCreatedBuddyCode(null);

    if (!isProvisionedInFirestore) {
      setJoinError("This gym workspace has not been initialized in Firestore yet.");
      return;
    }

    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    if (!joinName.trim()) {
      setJoinError("Please enter your full name.");
      return;
    }

    setJoinSubmitting(true);
    try {
      const plan = selectedPlan || plans[0];
      const qrToken = `GYM-${activeGymId.slice(0, 6).toUpperCase()}-${user.uid.slice(0, 8).toUpperCase()}`;

      let validReferrer: { code: string; referrerUid: string; referrerName: string } | null = null;
      if (loyaltyConfig.referralEnabled && joinReferralCode.trim()) {
        validReferrer = await lookupReferralCode(activeGymId, joinReferralCode.trim());
        if (!validReferrer) {
          setJoinError("Referral code was not recognized. Clear it or verify the exact code.");
          setJoinSubmitting(false);
          return;
        }
        if (validReferrer.referrerUid === user.uid) {
          setJoinError("Self-referral codes are not permitted.");
          setJoinSubmitting(false);
          return;
        }
      }

      if (!memberRecord) {
        await createSelfMember(activeGymId, {
          id: user.uid,
          uid: user.uid,
          name: joinName.trim(),
          email: user.email || "",
          phone: joinPhone.trim(),
          photoUrl: user.photoURL || "",
          planId: plan?.id || "",
          planName: plan?.name || "",
          status: "pending",
          qrToken,
          referredByCode: validReferrer?.code || "",
          goal: joinGoal,
          weightKg: Number(joinWeight) || 70,
          heightCm: Number(joinHeight) || 175,
          age: Number(joinAge) || 25,
        });
      }

      if (validReferrer) {
        await createReferralRecord(activeGymId, {
          referrerUid: validReferrer.referrerUid,
          referrerName: validReferrer.referrerName,
          refereeUid: user.uid,
          refereeName: joinName.trim(),
          referralCode: validReferrer.code,
          rewardDaysReferrer: loyaltyConfig.referralRewardDaysReferrer,
          rewardDaysReferee: loyaltyConfig.referralRewardDaysReferee,
        });
      }

      let buddyNote = "";
      if (loyaltyConfig.buddyEnabled && buddyMode === "create" && plan) {
        const pair = await createBuddyPair(activeGymId, {
          member1Uid: user.uid,
          member1Name: joinName.trim(),
          planName: plan.name,
          discountPercent: loyaltyConfig.buddyDiscountPercent,
        });
        setCreatedBuddyCode(pair.pairCode);
        buddyNote = ` | Buddy Invite Code: ${pair.pairCode}`;
        await updateSelfMemberProfile(activeGymId, user.uid, {
          name: joinName.trim(),
          phone: joinPhone.trim(),
          goal: joinGoal,
          weightKg: Number(joinWeight) || 70,
          heightCm: Number(joinHeight) || 175,
          age: Number(joinAge) || 25,
          buddyPairId: pair.id,
        });
      } else if (loyaltyConfig.buddyEnabled && buddyMode === "join" && buddyInviteCode.trim()) {
        const joinedPair = await joinBuddyPairByCode(
          activeGymId,
          buddyInviteCode.trim(),
          user.uid,
          joinName.trim()
        );
        buddyNote = ` | Linked Buddy Pass: ${joinedPair.pairCode}`;
        await updateSelfMemberProfile(activeGymId, user.uid, {
          name: joinName.trim(),
          phone: joinPhone.trim(),
          goal: joinGoal,
          weightKg: Number(joinWeight) || 70,
          heightCm: Number(joinHeight) || 175,
          age: Number(joinAge) || 25,
          buddyPairId: joinedPair.id,
        });
      }

      if (plan) {
        await createPaymentRecord(activeGymId, {
          id: `pay-${user.uid.slice(0, 8)}-${Date.now()}`,
          memberUid: user.uid,
          memberName: joinName.trim(),
          planId: plan.id,
          planName: plan.name,
          amount: checkoutSummary.finalAmount,
          currency: plan.currency,
          method: "UPI / QR",
          referenceCode: joinRefCode.trim() || "PENDING-VERIFICATION",
          discountApplied: checkoutSummary.discountApplied,
          status: "Pending",
          notes: `Online signup (${plan.name})${buddyNote}`,
        });
      }

      await reloadGymData();
      setJoinMessage(
        "Registration and payment reference submitted! Your membership & any referral bonuses activate once admin verifies payment."
      );
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Could not complete registration.");
    } finally {
      setJoinSubmitting(false);
    }
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqError(null);
    setEnqSuccess(false);

    if (!enqName.trim() || !isValidEmail(enqEmail)) {
      setEnqError("Please enter your name and a valid email address.");
      return;
    }

    if (!isProvisionedInFirestore) {
      setEnqError("Initialize the gym workspace in Firestore first to capture live enquiries.");
      return;
    }

    setEnqSubmitting(true);
    try {
      await submitPublicEnquiry(activeGymId, {
        name: enqName,
        email: enqEmail,
        phone: enqPhone,
        interestedPlan: enqPlan,
        message: enqMessage,
      });
      setEnqSuccess(true);
      setEnqName("");
      setEnqEmail("");
      setEnqPhone("");
      setEnqMessage("");
    } catch (err) {
      setEnqError(err instanceof Error ? err.message : "Unable to submit enquiry.");
    } finally {
      setEnqSubmitting(false);
    }
  };

  const primaryPortalRoute = isSuperAdmin
    ? "/super-admin"
    : staffRecord?.role === "trainer"
    ? "/trainer"
    : staffRecord?.role === "gym_admin" || staffRecord?.role === "manager"
    ? "/admin"
    : "/member";

  const surfaceBg = isLight ? "bg-zinc-50 text-zinc-900" : "bg-zinc-950 text-zinc-100";
  const cardBg = isLight
    ? "bg-white border border-zinc-200 text-zinc-900"
    : "bg-zinc-900 border border-zinc-800 text-zinc-100";
  const mutedText = isLight ? "text-zinc-600" : "text-zinc-400";
  const subtleBg = isLight ? "bg-zinc-100/80" : "bg-zinc-900/60";
  const borderHairline = isLight ? "border-zinc-200" : "border-zinc-800";

  const renderSection = (sectionId: string, sectionHeading: string) => {
    switch (sectionId) {
      case "hero":
        return (
          <section key="hero" className="pt-12 pb-12 sm:pt-16 lg:pt-24 lg:pb-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-between py-2 lg:py-6 space-y-6 sm:space-y-8">
                  <div className="space-y-4 sm:space-y-5">
                    <p className={`text-xs sm:text-sm font-medium ${mutedText}`}>
                      {activeGym.city || "Performance Club"} · Strength, Conditioning &amp; Coaching
                    </p>
                    <h1
                      className="font-display font-bold tracking-tight leading-[1.03] text-balance"
                      style={{ fontSize: "clamp(2.2rem, 5vw, 4.1rem)", ...headingStyle }}
                    >
                      {cms.heroHeadline}
                    </h1>
                    <p className={`text-sm sm:text-base lg:text-lg leading-relaxed max-w-xl ${mutedText}`}>
                      {cms.heroSubheadline}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                    <button
                      onClick={() => {
                        const chosen = plans.find((p) => p.featured) || plans[0];
                        if (!previewCms && chosen) {
                          navigate(`/checkout?plan=${chosen.id}&gym=${activeGymId}`);
                        } else {
                          openJoinModal(chosen);
                        }
                      }}
                      style={{ backgroundColor: btnBg, color: btnText }}
                      className="min-h-[46px] inline-flex items-center gap-2 px-6 py-3 rounded-lg font-semibold text-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {cms.heroCtaText || "Start Membership"}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setAiCoachOpen(true)}
                      className={`min-h-[46px] inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-medium border ${borderHairline} hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer`}
                    >
                      <Sparkles className="w-4 h-4" style={{ color: secondaryAccent }} />
                      Try AI Coach
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className={`relative rounded-xl overflow-hidden border ${borderHairline} h-72 sm:h-96 lg:h-full lg:min-h-[440px]`}>
                    <SafeImage
                      src={cms.heroImageUrl && isValidSafeUrl(cms.heroImageUrl) ? cms.heroImageUrl : GYM_ASSETS.heroFacility}
                      alt={`${cms.brandName} training floor`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white">
                      <div>
                        <p className="text-xs text-zinc-300">{cms.brandName}</p>
                        <p className="text-sm font-medium">{activeGym.tagline || "Strength & Conditioning Facility"}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`mt-10 pt-8 border-t ${borderHairline} grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6`}>
                {(cms.facilities || []).slice(0, 4).map((f, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="text-xl sm:text-2xl font-display font-bold tabular-nums" style={{ color: accent }}>
                      {f.metric}
                    </div>
                    <div className="text-sm font-semibold">{f.title}</div>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>{f.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "facilities":
        return (
          <section key="facilities" id="facilities" className={`py-14 lg:py-20 border-t ${borderHairline}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className={`lg:col-span-5 relative rounded-xl overflow-hidden border ${borderHairline} min-h-[280px] sm:min-h-[320px]`}>
                  <SafeImage
                    src={GYM_ASSETS.cardioRecovery}
                    alt="Conditioning and recovery floor"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <button
                    type="button"
                    onClick={() => setVideoOpen(true)}
                    className="min-h-[44px] absolute bottom-4 left-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-950/85 border border-zinc-700 text-white text-xs font-semibold hover:bg-zinc-900 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" style={{ color: accent }} />
                    Watch Facility Reel
                  </button>
                </div>
                <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
                  <div className="space-y-3">
                    <p className="text-xs font-medium" style={{ color: accent }}>
                      {sectionHeading}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-balance">
                      {cms.aboutTitle || "Built Around Measurable Strength & Consistency"}
                    </h2>
                    <p className={`text-sm sm:text-base leading-relaxed ${mutedText}`}>
                      {cms.aboutBody}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(cms.facilities || []).map((item, i) => (
                      <div key={i} className={`rounded-xl p-5 ${cardBg}`}>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-sm font-semibold">0{i + 1}. {item.title}</span>
                          <span className="text-xs font-mono tabular-nums" style={{ color: accent }}>
                            {item.metric}
                          </span>
                        </div>
                        <p className={`text-xs leading-relaxed ${mutedText}`}>{item.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case "offers":
        if (offers.length === 0) return null;
        return (
          <section key="offers" id="offers" className={`py-12 border-t ${borderHairline} ${subtleBg}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
                <div>
                  <p className="text-xs font-medium" style={{ color: accent }}>Promotions</p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{sectionHeading}</h2>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {offers.map((offer) => (
                  <div
                    key={offer.id}
                    className={`rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardBg}`}
                  >
                    <div className="space-y-1.5">
                      <div className="text-xs font-mono font-medium" style={{ color: accent }}>
                        {offer.discountText}
                      </div>
                      <h3 className="text-lg font-semibold">{offer.title}</h3>
                      <p className={`text-sm ${mutedText}`}>{offer.description}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {offer.code && (
                        <button
                          onClick={() => handleCopyCode(offer.code!)}
                          className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border ${borderHairline} text-xs font-mono cursor-pointer`}
                        >
                          {copiedCode === offer.code ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          {offer.code}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const featured = plans.find((p) => p.featured) || plans[0];
                          if (!previewCms && featured) {
                            const couponQuery = offer.code ? `&coupon=${encodeURIComponent(offer.code)}` : "";
                            navigate(`/checkout?plan=${featured.id}&gym=${activeGymId}${couponQuery}`);
                          } else {
                            if (offer.code) setJoinPromoCode(offer.code);
                            openJoinModal(featured);
                          }
                        }}
                        style={{ backgroundColor: btnBg, color: btnText }}
                        className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Claim Offer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "trainers":
        return (
          <section key="trainers" id="trainers" className={`py-14 lg:py-20 border-t ${borderHairline}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="max-w-2xl mb-8 sm:mb-10 space-y-2">
                <p className="text-xs font-medium" style={{ color: accent }}>Coaching Staff</p>
                <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight" style={headingStyle}>{sectionHeading}</h2>
                <p className={`text-sm lg:text-base ${mutedText}`}>
                  Dedicated strength and nutrition specialists overseeing member programming and progress.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {trainers.map((t) => (
                  <div key={t.id} className={`rounded-xl overflow-hidden ${cardBg}`}>
                    <div className="aspect-square w-full overflow-hidden">
                      <SafeImage
                        src={t.photoUrl && isValidSafeUrl(t.photoUrl) ? t.photoUrl : GYM_ASSETS.trainerMale}
                        alt={t.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 space-y-2">
                      <div className="text-xs font-semibold" style={{ color: secondaryAccent }}>
                        {t.designation || t.specialty}
                      </div>
                      <h3 className="text-lg font-semibold">{t.name}</h3>
                      <div className={`text-xs ${mutedText}`}>
                        {t.specialty} · {t.experienceYears ?? 5} yrs experience
                      </div>
                      <p className={`text-sm leading-relaxed ${mutedText}`}>{t.bio}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "plans":
        return (
          <section key="plans" id="plans" className={`py-14 lg:py-20 border-t ${borderHairline} ${subtleBg}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="max-w-2xl space-y-2">
                  <p className="text-xs font-medium" style={{ color: accent }}>Memberships</p>
                  <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">{sectionHeading}</h2>
                  <p className={`text-sm lg:text-base ${mutedText}`}>
                    Flexible 1, 3, 6 &amp; 12-month memberships plus trial passes, reward points, and duo discounts.
                  </p>
                </div>
                {loyaltyConfig.buddyEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setBuddyMode("create");
                      openJoinModal(plans.find((p) => p.featured) || plans[0]);
                    }}
                    className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border ${borderHairline} px-4 py-2 text-xs font-semibold hover:opacity-85 cursor-pointer self-start`}
                  >
                    <Users className="w-4 h-4" style={{ color: accent }} />
                    {loyaltyConfig.buddyTitle}: Save {loyaltyConfig.buddyDiscountPercent}% Together
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    className={`rounded-xl p-6 flex flex-col justify-between ${cardBg}`}
                    style={plan.featured ? { borderColor: accent } : undefined}
                  >
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xl font-semibold">{plan.name}</h3>
                          {(plan.featured || plan.discountLabel) && (
                            <span className="text-xs font-semibold" style={{ color: accent }}>
                              {plan.discountLabel || "Most Popular"}
                            </span>
                          )}
                        </div>
                        <p className={`text-xs ${mutedText}`}>{plan.audience || `${plan.durationDays} days access`}</p>
                      </div>

                      <div className="flex items-baseline gap-2">
                        <span className="font-display text-3xl sm:text-4xl font-bold tabular-nums">
                          {formatCurrency(plan.price, plan.currency)}
                        </span>
                        <span className={`text-xs ${mutedText}`}>/ {plan.billingLabel || `${plan.durationDays} days`}</span>
                      </div>

                      <ul className="space-y-2 pt-2 border-t border-zinc-800/30">
                        {plan.features.map((feat, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 text-sm">
                            <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      onClick={() => {
                        if (!previewCms) {
                          navigate(`/checkout?plan=${plan.id}&gym=${activeGymId}`);
                        } else {
                          openJoinModal(plan);
                        }
                      }}
                      style={plan.featured ? { backgroundColor: btnBg, color: btnText } : undefined}
                      className={`mt-6 min-h-[44px] w-full py-3 px-4 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90 cursor-pointer ${
                        plan.featured
                          ? ""
                          : isLight
                          ? "bg-zinc-900 text-white"
                          : "bg-zinc-800 text-zinc-100"
                      }`}
                    >
                      {plan.isTrial ? `Start ${plan.name}` : `Select ${plan.name}`}
                    </button>
                  </div>
                ))}
              </div>

              {(loyaltyConfig.consistencyEnabled || loyaltyConfig.referralEnabled || loyaltyConfig.streakEnabled) && (
                <div className={`rounded-xl p-5 sm:p-6 ${cardBg} grid grid-cols-1 md:grid-cols-3 gap-5`}>
                  {loyaltyConfig.consistencyEnabled && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: accent }}>
                        <Gift className="w-4 h-4" />
                        Consistency Challenge
                      </div>
                      <p className="text-sm font-semibold">
                        {loyaltyConfig.consistencyTargetVisits} Visits in {loyaltyConfig.consistencyWindowDays} Days = +{loyaltyConfig.consistencyRewardDays} Free Days
                      </p>
                      <p className={`text-xs ${mutedText}`}>Tracked automatically via daily QR check-in.</p>
                    </div>
                  )}
                  {loyaltyConfig.referralEnabled && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: accent }}>
                        <Users className="w-4 h-4" />
                        Refer a Friend
                      </div>
                      <p className="text-sm font-semibold">
                        +{loyaltyConfig.referralRewardDaysReferrer}d You · +{loyaltyConfig.referralRewardDaysReferee}d Your Friend
                      </p>
                      <p className={`text-xs ${mutedText}`}>Unlocked automatically upon plan activation.</p>
                    </div>
                  )}
                  {loyaltyConfig.streakEnabled && (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: accent }}>
                        <Sparkles className="w-4 h-4" />
                        Attendance Streak Points
                      </div>
                      <p className="text-sm font-semibold">
                        {loyaltyConfig.pointsPerVisit} pts/visit · +{loyaltyConfig.monthlyBonusPoints} Monthly Bonus
                      </p>
                      <p className={`text-xs ${mutedText}`}>Redeem points for free extensions &amp; coaching.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        );

      case "gallery":
        return (
          <section key="gallery" id="gallery" className={`py-14 lg:py-20 border-t ${borderHairline}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div className="space-y-1">
                  <p className="text-xs font-medium" style={{ color: accent }}>Spaces</p>
                  <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">{sectionHeading}</h2>
                </div>
                <div className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg ${subtleBg} border ${borderHairline}`}>
                  {galleryCategories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setGalleryCategory(cat)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        galleryCategory === cat
                          ? isLight
                            ? "bg-white text-zinc-900 shadow-sm"
                            : "bg-zinc-800 text-zinc-100"
                          : mutedText
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {filteredGallery.map((item) => (
                  <div key={item.id} className={`rounded-xl overflow-hidden ${cardBg}`}>
                    <div className="aspect-[4/3] overflow-hidden">
                      <SafeImage
                        src={item.imageUrl && isValidSafeUrl(item.imageUrl) ? item.imageUrl : GYM_ASSETS.galleryFloor}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4">
                      <p className={`text-xs ${mutedText}`}>{item.category || "Facility"}</p>
                      <h3 className="text-sm font-semibold mt-0.5">{item.title}</h3>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "testimonials":
        if (testimonials.length === 0) return null;
        return (
          <section key="testimonials" className={`py-14 border-t ${borderHairline} ${subtleBg}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="mb-8 space-y-1">
                <p className="text-xs font-medium" style={{ color: accent }}>Member Results</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{sectionHeading}</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {testimonials.map((t) => (
                  <div key={t.id} className={`rounded-xl p-6 space-y-4 ${cardBg}`}>
                    {t.outcome && (
                      <div className="text-xs font-mono font-medium tabular-nums" style={{ color: accent }}>
                        {t.outcome}
                      </div>
                    )}
                    <p className="text-sm lg:text-base leading-relaxed">"{t.quote}"</p>
                    <div className={`text-xs ${mutedText}`}>
                      <span className="font-semibold text-current">{t.authorName}</span>
                      {t.role ? ` · ${t.role}` : ""}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case "faqs":
        if (faqs.length === 0) return null;
        return (
          <section key="faqs" id="faqs" className={`py-14 border-t ${borderHairline}`}>
            <div className="max-w-4xl mx-auto px-4 sm:px-6">
              <div className="mb-8 space-y-1">
                <p className="text-xs font-medium" style={{ color: accent }}>Support</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{sectionHeading}</h2>
              </div>
              <div className="space-y-3">
                {faqs.map((faq) => {
                  const isOpen = openFaqId === faq.id;
                  return (
                    <div key={faq.id} className={`rounded-xl ${cardBg}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                        className="w-full min-h-[48px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                      >
                        <span className="text-sm font-semibold">{faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className={`px-5 pb-4 text-sm leading-relaxed ${mutedText}`}>
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case "contact":
        return (
          <section key="contact" id="contact" className={`py-14 lg:py-20 border-t ${borderHairline} ${subtleBg}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-6">
                  <div className="space-y-2">
                    <p className="text-xs font-medium" style={{ color: accent }}>Get In Touch</p>
                    <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">{sectionHeading}</h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      Book a facility walkthrough, ask about corporate or buddy memberships, or submit an online joining enquiry.
                    </p>
                  </div>

                  <div className={`rounded-xl p-6 space-y-4 ${cardBg}`}>
                    {cms.address && (
                      <div className="flex items-start gap-3 text-sm">
                        <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
                        <span>{cms.address}</span>
                      </div>
                    )}
                    {cms.contactPhone && (
                      <div className="flex items-start gap-3 text-sm">
                        <Phone className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
                        <span className="tabular-nums">{cms.contactPhone}</span>
                      </div>
                    )}
                    {cms.contactEmail && (
                      <div className="flex items-start gap-3 text-sm">
                        <Mail className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accent }} />
                        <span>{cms.contactEmail}</span>
                      </div>
                    )}
                    {(cms.instagramUrl || cms.youtubeUrl || cms.whatsappNumber) && (
                      <div className={`pt-3 border-t ${borderHairline} flex flex-wrap gap-4 text-xs font-medium`}>
                        {cms.instagramUrl && isValidSafeUrl(cms.instagramUrl) && (
                          <a href={cms.instagramUrl} target="_blank" rel="noreferrer" className="hover:underline" style={{ color: accent }}>
                            Instagram
                          </a>
                        )}
                        {cms.youtubeUrl && isValidSafeUrl(cms.youtubeUrl) && (
                          <a href={cms.youtubeUrl} target="_blank" rel="noreferrer" className="hover:underline" style={{ color: accent }}>
                            YouTube
                          </a>
                        )}
                        {cms.whatsappNumber && (
                          <span className={mutedText}>WhatsApp: +{cms.whatsappNumber.replace(/[^0-9]/g, "")}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className={`lg:col-span-7 rounded-xl p-5 sm:p-6 lg:p-8 ${cardBg}`}>
                  <h3 className="text-lg font-semibold mb-4">Membership Enquiry</h3>
                  <form onSubmit={handleEnquirySubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1.5">Full Name</label>
                        <input
                          type="text"
                          required
                          value={enqName}
                          onChange={(e) => setEnqName(e.target.value)}
                          placeholder="Your name"
                          className={`w-full min-h-[44px] rounded-lg px-3.5 py-2.5 text-sm border ${borderHairline} bg-transparent focus:outline-none`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1.5">Email Address</label>
                        <input
                          type="email"
                          required
                          value={enqEmail}
                          onChange={(e) => setEnqEmail(e.target.value)}
                          placeholder="you@example.com"
                          className={`w-full min-h-[44px] rounded-lg px-3.5 py-2.5 text-sm border ${borderHairline} bg-transparent focus:outline-none`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1.5">Phone Number</label>
                        <input
                          type="tel"
                          value={enqPhone}
                          onChange={(e) => setEnqPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className={`w-full min-h-[44px] rounded-lg px-3.5 py-2.5 text-sm border ${borderHairline} bg-transparent focus:outline-none`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1.5">Interested Plan</label>
                        <select
                          value={enqPlan}
                          onChange={(e) => setEnqPlan(e.target.value)}
                          className={`w-full min-h-[44px] rounded-lg px-3.5 py-2.5 text-sm border ${borderHairline} ${
                            isLight ? "bg-white text-zinc-900" : "bg-zinc-900 text-zinc-100"
                          } focus:outline-none`}
                        >
                          {plans.map((p) => (
                            <option key={p.id} value={p.name}>
                              {p.name} ({formatCurrency(p.price, p.currency)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1.5">Fitness Goals / Questions</label>
                      <textarea
                        rows={3}
                        value={enqMessage}
                        onChange={(e) => setEnqMessage(e.target.value)}
                        placeholder="Tell us what training schedule or coaching support you're looking for..."
                        className={`w-full rounded-lg px-3.5 py-2.5 text-sm border ${borderHairline} bg-transparent focus:outline-none`}
                      />
                    </div>
                    {enqError && <p className="text-xs text-red-500">{enqError}</p>}
                    {enqSuccess && (
                      <p className="text-xs text-emerald-500 font-medium">
                        Enquiry received. Our team will reach out shortly.
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={enqSubmitting}
                      style={{ backgroundColor: accent }}
                      className="min-h-[44px] w-full sm:w-auto px-6 py-3 rounded-lg text-zinc-950 text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                    >
                      {enqSubmitting ? "Sending..." : "Submit Enquiry"}
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className={`min-h-screen overflow-x-hidden ${surfaceBg}`}
      style={{ backgroundColor: customBg, ...bodyStyle }}
    >
      {previewCms && (
        <div className="sticky top-0 z-50 bg-amber-500 text-zinc-950 px-4 py-2 text-xs font-semibold flex items-center justify-between">
          <span>CMS Draft Preview Mode — Changes shown here are not published live yet.</span>
          {onExitPreview && (
            <button
              onClick={onExitPreview}
              className="px-3 py-1 rounded bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
            >
              Exit Preview
            </button>
          )}
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header
        className={`sticky ${previewCms ? "top-8" : "top-0"} z-40 border-b ${borderHairline} backdrop-blur-md ${
          isLight ? "bg-zinc-50/90" : "bg-zinc-950/90"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="flex items-center gap-2.5 font-display text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap shrink-0" style={headingStyle}>
            {cms.logoUrl && isValidSafeUrl(cms.logoUrl) && (
              <img src={cms.logoUrl} alt={cms.brandName} className="w-8 h-8 rounded-lg object-cover" referrerPolicy="no-referrer" />
            )}
            <span>{cms.brandName}</span>
          </a>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium">
            <a href="#facilities" className={`${mutedText} hover:text-current transition-colors whitespace-nowrap shrink-0`}>
              Facilities
            </a>
            <a href="#trainers" className={`${mutedText} hover:text-current transition-colors whitespace-nowrap shrink-0`}>
              Trainers
            </a>
            <a href="#plans" className={`${mutedText} hover:text-current transition-colors whitespace-nowrap shrink-0`}>
              Plans
            </a>
            <a href="#gallery" className={`${mutedText} hover:text-current transition-colors whitespace-nowrap shrink-0`}>
              Gallery
            </a>
            <a href="#contact" className={`${mutedText} hover:text-current transition-colors whitespace-nowrap shrink-0`}>
              Contact
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2 shrink-0">
            {user ? (
              <>
                <Link
                  to="/profile"
                  className={`min-h-[40px] inline-flex items-center px-3 py-2 rounded-lg border ${borderHairline} text-xs font-medium hover:opacity-80 whitespace-nowrap shrink-0`}
                >
                  Profile
                </Link>
                <button
                  onClick={() => navigate(primaryPortalRoute)}
                  style={{ backgroundColor: btnBg, color: btnText }}
                  className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Portal
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={`min-h-[40px] inline-flex items-center px-3 py-2 rounded-lg border ${borderHairline} text-xs font-medium hover:opacity-80 whitespace-nowrap shrink-0`}
                >
                  Member Login
                </Link>
                <button
                  onClick={() => {
                    const chosen = plans.find((p) => p.featured) || plans[0];
                    if (!previewCms && chosen) {
                      navigate(`/gym/${activeGym.slug}/checkout?plan=${chosen.id}&gym=${activeGymId}`);
                    } else {
                      openJoinModal(chosen);
                    }
                  }}
                  style={{ backgroundColor: btnBg, color: btnText }}
                  className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join Gym
                </button>
              </>
            )}
          </div>

          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-zinc-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className={`md:hidden border-t ${borderHairline} px-4 py-4 space-y-3`}>
            <div className="flex flex-col space-y-1 text-sm">
              <a href="#facilities" onClick={() => setMobileMenuOpen(false)} className="py-2">Facilities</a>
              <a href="#trainers" onClick={() => setMobileMenuOpen(false)} className="py-2">Trainers</a>
              <a href="#plans" onClick={() => setMobileMenuOpen(false)} className="py-2">Plans</a>
              <a href="#gallery" onClick={() => setMobileMenuOpen(false)} className="py-2">Gallery</a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="py-2">Contact</a>
              {user && <Link to="/profile" onClick={() => setMobileMenuOpen(false)} className="py-2">My Profile</Link>}
            </div>
            <div className="pt-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (user) navigate(primaryPortalRoute);
                  else navigate("/login");
                }}
                className={`min-h-[44px] rounded-lg border ${borderHairline} text-xs font-semibold`}
              >
                {user ? "Open Portal" : "Member Login"}
              </button>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  const chosen = plans.find((p) => p.featured) || plans[0];
                  if (!previewCms && chosen) {
                    navigate(`/gym/${activeGym.slug}/checkout?plan=${chosen.id}&gym=${activeGymId}`);
                  } else {
                    openJoinModal(chosen);
                  }
                }}
                style={{ backgroundColor: btnBg, color: btnText }}
                className="min-h-[44px] rounded-lg text-xs font-semibold"
              >
                Join Gym
              </button>
            </div>
          </div>
        )}
      </header>

      {/* First-Run Firestore Provisioning Prompt */}
      {!isProvisionedInFirestore && !previewCms && (
        <div className={`border-b ${borderHairline} ${subtleBg}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className={mutedText}>
              Firestore is ready. Initialize the flagship gym workspace to enable live CMS publishing, member registration, and QR attendance.
            </span>
            <button
              onClick={handleInitializeFlagship}
              disabled={initializingDb}
              style={{ backgroundColor: accent }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-md text-zinc-950 font-semibold cursor-pointer disabled:opacity-50"
            >
              {initializingDb ? "Initializing..." : "Initialize Flagship Gym Workspace"}
            </button>
          </div>
        </div>
      )}

      <main id="top">
        {cms.sections
          .filter((s) => s.visible)
          .map((s) => renderSection(s.id, s.heading))}
      </main>

      {/* Gym Storefront Footer */}
      <footer className={`border-t ${borderHairline} py-12`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Dumbbell className="w-5 h-5" style={{ color: accent }} />
              <span className="font-display text-lg font-bold">{cms.brandName}</span>
            </div>
            <p className={`text-xs ${mutedText}`}>
              © {new Date().getFullYear()} {cms.brandName} · Powered by{" "}
              <Link to="/" className="underline underline-offset-4 hover:text-current">
                {platformSettings.platformName}
              </Link>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-5 text-xs font-medium">
            {gyms.length > 1 && (
              <select
                aria-label="Switch Gym Location"
                value={activeGymId}
                onChange={(e) => {
                  const next = gyms.find((g) => g.id === e.target.value);
                  if (next) {
                    selectGym(next.id);
                    navigate(`/gym/${next.slug}`);
                  }
                }}
                className={`min-h-[38px] rounded-md px-2.5 py-1.5 border ${borderHairline} ${
                  isLight ? "bg-white text-zinc-900" : "bg-zinc-900 text-zinc-100"
                }`}
              >
                {gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.city || g.slug})
                  </option>
                ))}
              </select>
            )}
            <Link to="/login" className="hover:underline">Member Login</Link>
            <Link to="/member" className="hover:underline">Member Portal</Link>
            <Link to="/trainer" className="hover:underline">Trainer Portal</Link>
            <Link to="/admin" className="hover:underline">Admin Console</Link>
            {user ? (
              <button onClick={signOut} className={`${mutedText} hover:text-current cursor-pointer`}>
                Sign Out ({user.email})
              </button>
            ) : (
              <button onClick={() => setAuthModalOpen(true)} className="hover:underline cursor-pointer">
                Sign In / Register
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Online Join & Payment Modal */}
      {joinOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 text-zinc-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">Join {cms.brandName}</h3>
                <p className="text-xs text-zinc-400">
                  Complete your profile, apply referral or buddy perks, and submit payment reference.
                </p>
              </div>
              <button
                onClick={() => setJoinOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!user && (
              <div className="rounded-xl p-4 bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-zinc-300">
                  Sign in with Google or email to bind your membership pass and QR token.
                </div>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  style={{ backgroundColor: btnBg, color: btnText }}
                  className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Sign In / Register
                </button>
              </div>
            )}

            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Membership Plan</label>
                <select
                  value={selectedPlan?.id || ""}
                  onChange={(e) => {
                    const found = plans.find((p) => p.id === e.target.value) || null;
                    setSelectedPlan(found);
                  }}
                  className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 text-zinc-100"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatCurrency(p.price, p.currency)} ({p.billingLabel || `${p.durationDays}d`})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={joinPhone}
                    onChange={(e) => setJoinPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Age</label>
                  <input
                    type="number"
                    value={joinAge}
                    onChange={(e) => setJoinAge(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    value={joinWeight}
                    onChange={(e) => setJoinWeight(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Height (cm)</label>
                  <input
                    type="number"
                    value={joinHeight}
                    onChange={(e) => setJoinHeight(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Primary Goal</label>
                  <select
                    value={joinGoal}
                    onChange={(e) => setJoinGoal(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
                  >
                    <option value="Muscle Building">Muscle Building</option>
                    <option value="Fat Loss">Fat Loss</option>
                    <option value="Weight Gain">Weight Gain</option>
                    <option value="General Fitness">General Fitness</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Promo / Offer Code</label>
                  <input
                    type="text"
                    value={joinPromoCode}
                    onChange={(e) => setJoinPromoCode(e.target.value)}
                    placeholder="e.g. COMEBACK25 or TITAN15"
                    className="w-full min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 uppercase"
                  />
                </div>
              </div>

              {(loyaltyConfig.referralEnabled || loyaltyConfig.buddyEnabled) && (
                <div className="rounded-xl p-3.5 bg-zinc-950 border border-zinc-800 space-y-3">
                  {loyaltyConfig.referralEnabled && (
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        Friend Referral Code (Optional · +{loyaltyConfig.referralRewardDaysReferee} Free Days)
                      </label>
                      <input
                        type="text"
                        value={joinReferralCode}
                        onChange={(e) => setJoinReferralCode(e.target.value)}
                        placeholder="e.g. REF-AB123"
                        className="w-full min-h-[42px] rounded-lg px-3 py-2 text-xs bg-zinc-900 border border-zinc-800 uppercase"
                      />
                    </div>
                  )}

                  {loyaltyConfig.buddyEnabled && (
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-zinc-300">
                        {loyaltyConfig.buddyTitle} ({loyaltyConfig.buddyDiscountPercent}% Group Discount)
                      </label>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {(
                          [
                            { id: "none", label: "Solo Pass" },
                            { id: "create", label: "Start Duo" },
                            { id: "join", label: "Join Partner" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBuddyMode(opt.id)}
                            className={`min-h-[38px] rounded-lg border font-medium cursor-pointer ${
                              buddyMode === opt.id
                                ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                                : "border-zinc-800 bg-zinc-900 text-zinc-400"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {buddyMode === "join" && (
                        <input
                          type="text"
                          required
                          value={buddyInviteCode}
                          onChange={(e) => setBuddyInviteCode(e.target.value)}
                          placeholder="Enter partner's Buddy Invite Code (e.g. BUD-XXXXX)"
                          className="w-full min-h-[42px] rounded-lg px-3 py-2 text-xs bg-zinc-900 border border-zinc-800 uppercase"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {selectedPlan && (
                <div className="rounded-xl p-4 bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row items-center gap-4">
                  {(isValidSafeUrl(paymentSettings.qrImageUrl || "") || isValidSafeUrl(cms.paymentQrUrl || "")) ? (
                    <div className="w-24 h-24 rounded-lg overflow-hidden bg-white p-1 shrink-0">
                      <SafeImage
                        src={
                          isValidSafeUrl(paymentSettings.qrImageUrl || "")
                            ? paymentSettings.qrImageUrl
                            : cms.paymentQrUrl
                        }
                        alt="Gym Payment QR"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-24 h-24 rounded-lg border border-dashed border-zinc-700 bg-zinc-900 p-2 flex items-center justify-center text-center text-[10px] text-zinc-400 shrink-0">
                      QR not set by gym
                    </div>
                  )}
                  <div className="flex-1 space-y-2 w-full">
                    <div className="text-xs text-zinc-300">
                      Pay{" "}
                      <strong className="text-white tabular-nums text-sm">
                        {formatCurrency(checkoutSummary.finalAmount, selectedPlan.currency)}
                      </strong>{" "}
                      {checkoutSummary.discountApplied && (
                        <span className="text-emerald-400 font-medium">({checkoutSummary.discountApplied})</span>
                      )}{" "}
                      via UPI / QR and enter transaction reference:
                    </div>
                    <input
                      type="text"
                      value={joinRefCode}
                      onChange={(e) => setJoinRefCode(e.target.value)}
                      placeholder="UPI Ref / UTR Number (optional)"
                      className="w-full min-h-[42px] rounded-lg px-3 py-2 text-xs bg-zinc-900 border border-zinc-800"
                    />
                  </div>
                </div>
              )}

              {joinError && <p className="text-xs text-red-400">{joinError}</p>}
              {joinMessage && (
                <div className="rounded-xl p-3.5 bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 space-y-2">
                  <p>{joinMessage}</p>
                  {createdBuddyCode && (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950 px-3 py-2">
                      <span>Share Buddy Code: <strong className="font-mono text-white">{createdBuddyCode}</strong></span>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(createdBuddyCode)}
                        className="underline font-semibold"
                      >
                        {copiedCode === createdBuddyCode ? "Copied!" : "Copy"}
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setJoinOpen(false);
                      navigate("/member");
                    }}
                    className="underline font-semibold cursor-pointer"
                  >
                    Go to Member Portal →
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={joinSubmitting}
                style={{ backgroundColor: accent }}
                className="min-h-[46px] w-full py-3 rounded-xl text-zinc-950 text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {joinSubmitting ? "Submitting..." : "Submit Registration & Payment"}
              </button>
            </form>
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          if (!joinOpen) {
            navigate("/member");
          }
        }}
      />
      <AiCoachModal open={aiCoachOpen} onClose={() => setAiCoachOpen(false)} />

      {videoOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-sm font-semibold text-zinc-100">{cms.brandName} — Facility Tour</span>
              <button onClick={() => setVideoOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <video src={GYM_ASSETS.promoVideo} controls autoPlay playsInline className="w-full max-h-[75vh] bg-black" />
          </div>
        </div>
      )}
    </div>
  );
};
