import {
  Gym,
  GymCmsConfig,
  GymPaymentSettings,
  MembershipPlan,
  GymTrainer,
  GymOffer,
  GymTestimonial,
  GymFaq,
  GymGalleryItem,
  LoyaltyConfig,
  PlatformSettings,
  AttendanceSettings,
  FitnessUpgradeTier,
  GymNotificationConfig,
  GymAiSettings,
} from "../types/saas";
import { GYM_ASSETS } from "./assets";

export const FLAGSHIP_GYM_ID = "titan-fitness-kadapa";

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  platformName: "AK Lifting Club",
  supportEmail: "pathanadil2004@gmail.com",
  maintenanceMode: false,
  defaultTrialDays: 14,
  allowSelfGymRegistration: true,
  saasPaymentUpiId: "",
  saasPaymentAccountName: "AK Lifting Club",
  saasPaymentQrUrl: "/static/qr.png",
  saasBillingInstructions:
    "Scan the AK Lifting Club UPI QR code below using any UPI app, then upload your payment screenshot and UTR reference. Your subscription activates once Super Admin verifies payment.",
  manualUpiEnabled: true,
};

export const DEFAULT_PAYMENT_SETTINGS: GymPaymentSettings = {
  id: "config",
  upiEnabled: true,
  upiId: "",
  accountHolderName: "",
  qrImageUrl: "",
  instructions:
    "Pay using the gym's configured UPI QR code or payment instructions, then upload your payment screenshot and UTR reference below.",
  acceptedMethods: ["UPI / QR", "Cash", "Card", "Bank Transfer"],
};

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  id: "config",
  branchName: "Main Branch",
  qrRotationSeconds: 90,
  allowStaticTokenFallback: false,
  requireActiveMembership: true,
  allowManualAdminOverride: true,
  fingerprintSupportEnabled: false,
  biometricProviderName: "",
  biometricConsentRequired: true,
  deviceAdapterType: "qr_only",
};

export const DEFAULT_AI_SETTINGS: GymAiSettings = {
  id: "config",
  memberAiEnabled: true,
  allowInjuryImageUploads: true,
  memberAiDailyLimit: 25,
  adminAiEnabled: true,
  adminAiAllowedRoles: ["gym_admin", "manager"],
};

export const DEFAULT_NOTIFICATION_CONFIG: GymNotificationConfig = {
  id: "settings",
  expiry30d: { enabled: true, daysThreshold: 30 },
  expiry7d: { enabled: true, daysThreshold: 7 },
  expiry1d: { enabled: true, daysThreshold: 1 },
  pendingPayment: { enabled: true, daysThreshold: 0 },
  recentlyExpired: { enabled: true, daysThreshold: 3 },
  newRegistration: { enabled: true, daysThreshold: 1 },
  lowAttendance: { enabled: true, daysThreshold: 14 },
  rewardEligibility: { enabled: true, daysThreshold: 0 },
  newEnquiry: { enabled: true, daysThreshold: 0 },
};

export const DEFAULT_FIT_UPGRADE_TIERS: FitnessUpgradeTier[] = [
  {
    id: "tier-basic-free",
    name: "Basic Plan (Included)",
    tagline: "Essential gym access & self-guided workout logs",
    price: 0,
    currency: "INR",
    durationDays: 30,
    features: [
      "View gym-assigned starter workout & diet templates",
      "Check-in attendance calendar & 90-day challenge tracking",
      "Standard progress task tracking",
    ],
    limitations: [
      "No AI personalized plan adjustments",
      "No weekly coach form & nutrition check-ins",
    ],
    aiEnabled: false,
    trainerMonitoringEnabled: false,
    recommended: false,
    active: true,
    order: 1,
  },
  {
    id: "tier-ai-fitness",
    name: "AI Fitness Tier",
    tagline: "24/7 AI Workout & Nutrition Guidance tailored to your profile",
    price: 499,
    currency: "INR",
    durationDays: 30,
    features: [
      "Personalized AI workout & meal guidance based on your body metrics",
      "Goal-focused split recommendations & macro tips",
      "Optional private injury-aware safe modification guidance",
    ],
    limitations: [
      "AI guidance is educational only — not medical care",
      "Does not include 1-on-1 live coach reviews",
    ],
    aiEnabled: true,
    trainerMonitoringEnabled: false,
    recommended: true,
    active: true,
    order: 2,
  },
  {
    id: "tier-premium-coaching",
    name: "Premium Coaching Tier",
    tagline: "Dedicated trainer programming + AI Fitness Assistant",
    price: 1999,
    currency: "INR",
    durationDays: 30,
    features: [
      "Custom workout & nutrition plan reviewed weekly by your assigned coach",
      "Full AI Fitness Assistant & private progress review",
      "Priority trainer notes & bi-weekly body composition check-ins",
    ],
    limitations: [
      "Requires active base gym membership",
      "Subject to coach scheduling windows",
    ],
    aiEnabled: true,
    trainerMonitoringEnabled: true,
    recommended: false,
    active: true,
    order: 3,
  },
];

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  consistencyEnabled: false,
  consistencyTargetVisits: 90,
  consistencyWindowDays: 90,
  consistencyRewardDays: 0,
  challengeStartDate: "",
  challengeEndDate: "",
  challengeRewardType: "none",
  challengeRewardValue: 0,
  challengeEligibility: "active_paid",
  challengeMaxParticipants: 100,
  challengeRewardExpiryDays: 30,
  referralEnabled: false,
  referralRewardDaysReferrer: 0,
  referralRewardDaysReferee: 0,
  comebackEnabled: false,
  comebackDiscountPercent: 0,
  comebackPromoCode: "COMEBACK",
  comebackInactiveDays: 14,
  buddyEnabled: false,
  buddyDiscountPercent: 0,
  buddyTitle: "Workout Partner Duo Pass",
  streakEnabled: true,
  monthlyTargetVisits: 20,
  pointsEnabled: false,
  pointsPerVisit: 10,
  monthlyBonusPoints: 0,
  pointsForReferral: 50,
  pointsForActivity: 20,
  pointsRedemptionValue: 1,
  minRedemptionThreshold: 100,
  pointsExpiryDays: 180,
  rewardCatalog: [
    {
      id: "rew-pt-session",
      title: "1-on-1 Personal Coaching Session",
      pointsCost: 350,
      extensionDays: 0,
      description: "Redeem at the front desk for a 45-minute coach assessment (requires admin approval).",
    },
  ],
};

export function buildDefaultGym(
  ownerUid: string,
  id = FLAGSHIP_GYM_ID,
  name = "Titan Fitness",
  slug = "titan-fitness",
  city = "Kadapa, Andhra Pradesh"
): Gym {
  return {
    id,
    slug,
    name,
    tagline: "Strength, Conditioning & Guided Nutrition Studio",
    city,
    ownerUid,
    organizationId: `org-${ownerUid}`,
    branchName: "Main Branch",
    subscriptionTier: "enterprise",
    subscriptionStatus: "active",
    dataRetentionDays: 365,
    autoPurgeExpiredLogs: false,
    enterpriseConfig: {
      mode: "shared_saas",
    },
  };
}

export function buildDefaultCms(brandName = "Titan Fitness"): GymCmsConfig {
  return {
    brandName,
    logoText: brandName,
    logoUrl: "",
    faviconUrl: "",
    primaryColor: "#10b981",
    secondaryColor: "#14b8a6",
    backgroundColor: "#09090b",
    buttonColor: "#10b981",
    buttonTextColor: "#09090b",
    surfaceMode: "dark",
    themePreset: "obsidian-volt",
    headingFont: "Barlow Condensed",
    bodyFont: "Plus Jakarta Sans",
    heroHeadline: "Precision Strength & Conditioning Built for Real Results",
    heroSubheadline:
      "Train with calibrated Olympic equipment, structured coaching programs, and daily progress tracking inside a climate-controlled athletic club.",
    heroCtaText: "Start Membership",
    heroImageUrl: GYM_ASSETS.heroFacility,
    aboutTitle: "Built Around Measurable Strength & Consistency",
    aboutBody:
      "Every zone at our club is engineered for focused training—from calibrated barbell platforms and free-weight turf to guided nutrition planning and QR check-in accountability.",
    facilities: [
      {
        title: "Strength & Power Racks",
        description: "Calibrated Olympic barbells, deadlift platforms, and 50+ commercial machines.",
        metric: "50+ Stations",
      },
      {
        title: "Conditioning & Turf Zone",
        description: "Curved sprint treadmills, Concept2 rowers, and 25m sled turf lane.",
        metric: "4,800 sq ft",
      },
      {
        title: "Guided Coaching & Nutrition",
        description: "1-on-1 programming, body composition tracking, and tailored meal plans.",
        metric: "15+ Coaches",
      },
      {
        title: "Climate & Locker Comfort",
        description: "Full HVAC air-conditioning, filtered hydration stations, and digital lockers.",
        metric: "Open 5 AM – 10 PM",
      },
    ],
    sections: [
      { id: "hero", label: "Hero Banner", heading: "Hero", visible: true },
      { id: "facilities", label: "Facilities & Equipment", heading: "Training Floors & Equipment", visible: true },
      { id: "offers", label: "Active Offers", heading: "Seasonal Membership Offers", visible: true },
      { id: "trainers", label: "Coaching Team", heading: "Certified Performance Coaches", visible: true },
      { id: "plans", label: "Membership Plans", heading: "Transparent Membership Tiers", visible: true },
      { id: "gallery", label: "Facility Gallery", heading: "Inside the Club", visible: true },
      { id: "testimonials", label: "Member Outcomes", heading: "Real Member Transformations", visible: true },
      { id: "faqs", label: "FAQs", heading: "Frequently Asked Questions", visible: true },
      { id: "contact", label: "Contact & Enquiry", heading: "Visit or Enquire Online", visible: true },
    ],
    contactPhone: "+91 8639943613, +91 7989114508",
    contactEmail: "pathanadil2004@gmail.com",
    address: "Nagrajpet Upper Floor, Tharun Scientific Area, Kadapa, Andhra Pradesh",
    instagramUrl: "https://instagram.com",
    youtubeUrl: "https://youtube.com",
    whatsappNumber: "918639943613",
    paymentQrUrl: "",
  };
}

export const DEFAULT_PLANS: MembershipPlan[] = [
  {
    id: "plan-trial",
    name: "7-Day Trial Pass",
    audience: "First-time visitors evaluating the studio",
    price: 299,
    currency: "INR",
    durationDays: 7,
    billingLabel: "7 Days",
    discountLabel: "Starter Trial",
    isTrial: true,
    features: [
      "Full 7-day access to strength & cardio floors",
      "1 complimentary onboarding form check",
      "Digital QR pass & portal preview",
    ],
    featured: false,
    active: true,
  },
  {
    id: "plan-basic",
    name: "Monthly Basic",
    audience: "For daily self-guided training",
    price: 1299,
    currency: "INR",
    durationDays: 30,
    billingLabel: "1 Month",
    features: [
      "Full gym floor & free weights access",
      "Cardio & turf conditioning zone",
      "Digital QR check-in & reward points",
      "Consistency Challenge eligibility",
    ],
    featured: false,
    active: true,
  },
  {
    id: "plan-premium",
    name: "Quarterly Pro",
    audience: "For structured 90-day transformation",
    price: 2999,
    currency: "INR",
    durationDays: 90,
    billingLabel: "3 Months",
    discountLabel: "Save 23%",
    features: [
      "Everything in Monthly Basic",
      "Assigned trainer workout & diet plan",
      "Bi-weekly body composition check-ins",
      "AI Fitness Coach 24/7 guidance",
    ],
    featured: true,
    active: true,
  },
  {
    id: "plan-biannual",
    name: "6-Month Athletic",
    audience: "For serious strength & conditioning blocks",
    price: 5499,
    currency: "INR",
    durationDays: 180,
    billingLabel: "6 Months",
    discountLabel: "Save 29%",
    features: [
      "6 months unlimited all-zone training",
      "2 nutrition macro resets included",
      "Buddy pass & referral bonus eligible",
      "Priority trainer task feedback",
    ],
    featured: false,
    active: true,
  },
  {
    id: "plan-elite",
    name: "Annual Elite",
    audience: "For year-round athletic coaching",
    price: 9999,
    currency: "INR",
    durationDays: 365,
    billingLabel: "12 Months",
    discountLabel: "Best Value",
    features: [
      "Unlimited 12-month all-zone access",
      "Dedicated personal coach oversight",
      "Custom macro & supplement blueprint",
      "Priority renewal & double loyalty bonus",
    ],
    featured: false,
    active: true,
  },
];

export const DEFAULT_TRAINERS: GymTrainer[] = [
  {
    id: "trainer-arjun",
    name: "Arjun Reddy",
    designation: "Head Strength Coach",
    specialty: "Strength & Hypertrophy Coach",
    experienceYears: 8,
    bio: "NSCA-certified strength specialist focused on compound barbell mechanics, progressive overload, and injury-resilient programming.",
    photoUrl: GYM_ASSETS.trainerMale,
    active: true,
  },
  {
    id: "trainer-meera",
    name: "Meera Nair",
    designation: "Lead Nutrition & Conditioning Coach",
    specialty: "Fat Loss & Sports Nutrition",
    experienceYears: 6,
    bio: "Precision nutrition strategist designing sustainable Indian and continental macro plans paired with metabolic conditioning.",
    photoUrl: GYM_ASSETS.trainerFemale,
    active: true,
  },
];

export const DEFAULT_OFFERS: GymOffer[] = [];

export const DEFAULT_TESTIMONIALS: GymTestimonial[] = [
  {
    id: "test-1",
    authorName: "Karthik Varma",
    role: "Software Engineer · 6-Month Member",
    quote: "Having my workout split, diet macros, and check-in streak in one member portal kept me consistent even during busy sprint weeks.",
    outcome: "-11.4 kg fat loss & +25 kg squat in 18 weeks",
    published: true,
  },
  {
    id: "test-2",
    authorName: "Sana Sheikh",
    role: "Architect · Annual Elite Member",
    quote: "Clean equipment, zero overcrowding, and trainers who actually review weekly progress notes instead of handing out generic sheets.",
    outcome: "Completed first 10K & gained lean strength",
    published: true,
  },
];

export const DEFAULT_FAQS: GymFaq[] = [
  {
    id: "faq-1",
    question: "How do I activate my membership after paying via QR or UPI?",
    answer: "Select a plan on our website or checkout page, upload your UPI screenshot and reference ID, and the gym admin verifies and activates your pass with an instant digital receipt.",
    order: 1,
  },
  {
    id: "faq-2",
    question: "How do the Consistency Challenge and Reward Points work?",
    answer: "Check in once per day using your QR pass. Every visit earns reward points toward free extensions, and hitting the consistency target unlocks bonus membership days.",
    order: 2,
  },
  {
    id: "faq-3",
    question: "Can two friends join together with Buddy Membership?",
    answer: "Yes. Enable Buddy Membership during checkout to generate a duo invite code, or share your invite code from the Member Portal for the group discount.",
    order: 3,
  },
];

export const DEFAULT_GALLERY: GymGalleryItem[] = [
  {
    id: "gal-1",
    title: "Calibrated Barbell & Rack Bays",
    category: "Strength",
    imageUrl: GYM_ASSETS.heroFacility,
    order: 1,
  },
  {
    id: "gal-2",
    title: "Oak Recovery & Conditioning Studio",
    category: "Conditioning",
    imageUrl: GYM_ASSETS.cardioRecovery,
    order: 2,
  },
  {
    id: "gal-3",
    title: "Free Weights & Turf Sled Lane",
    category: "Turf",
    imageUrl: GYM_ASSETS.galleryFloor,
    order: 3,
  },
];
