export type StaffRole = "gym_admin" | "manager" | "trainer";
export type UserAccountRole = "gym_owner" | "member";
export type GymApprovalStatus = "pending_review" | "approved" | "rejected";

export type GymSubscriptionTier = "starter" | "growth" | "enterprise";
export type GymSubscriptionStatus = "active" | "trial" | "suspended" | "closed";
export type TenantDeploymentMode = "shared_saas" | "dedicated_enterprise";

export interface EnterpriseTenantConfig {
  mode: TenantDeploymentMode;
  dedicatedProjectId?: string;
  dedicatedDatabaseId?: string;
  customDomain?: string;
  provisionedAt?: string;
}

export type CmsSectionId =
  | "hero"
  | "facilities"
  | "offers"
  | "trainers"
  | "plans"
  | "gallery"
  | "testimonials"
  | "faqs"
  | "contact";

export interface CmsSectionConfig {
  id: CmsSectionId;
  label: string;
  heading: string;
  visible: boolean;
}

export interface FacilityItem {
  title: string;
  description: string;
  metric: string;
}

export type SaasBillingCycle = "monthly" | "annual";
export type SaasSubscriptionState =
  | "trial"
  | "active"
  | "past_due"
  | "expired"
  | "suspended"
  | "pending_verification";

export interface PlatformSettings {
  platformName: string;
  supportEmail: string;
  maintenanceMode: boolean;
  defaultTrialDays: number;
  allowSelfGymRegistration: boolean;
  saasPaymentUpiId?: string;
  saasPaymentAccountName?: string;
  saasPaymentQrUrl?: string;
  saasBillingInstructions?: string;
  manualUpiEnabled?: boolean;
  updatedAt?: unknown;
}

export interface SaasPlan {
  id: string;
  tierKey: GymSubscriptionTier;
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  trialDays: number;
  maxMembers: number;
  maxBranches: number;
  aiMonthlyLimit: number;
  websiteBuilderEnabled: boolean;
  multiBranchEnabled: boolean;
  financeReportsEnabled: boolean;
  aiAssistantEnabled: boolean;
  features: string[];
  featured?: boolean;
  active: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface SaasSubscription {
  gymId: string;
  gymName: string;
  ownerUid: string;
  ownerName?: string;
  ownerEmail?: string;
  planId: string;
  planName: string;
  tierKey: GymSubscriptionTier;
  billingCycle: SaasBillingCycle;
  status: SaasSubscriptionState;
  trialEndsAt?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  priceAmount: number;
  currency: string;
  pendingPlanId?: string;
  pendingBillingCycle?: SaasBillingCycle;
  couponCode?: string;
  discountAmount?: number;
  aiUsageThisMonth?: number;
  aiUsageMonthKey?: string;
  maxMembers: number;
  maxBranches: number;
  aiMonthlyLimit: number;
  autoRenew?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaasCoupon {
  id: string;
  code: string;
  name: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  applicablePlanIds: string[];
  expiryDate?: string;
  maxRedemptions?: number;
  usedCount: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaasPaymentRecord {
  id: string;
  gymId: string;
  gymName: string;
  ownerUid: string;
  ownerName?: string;
  ownerEmail?: string;
  planId: string;
  planName: string;
  billingCycle: SaasBillingCycle;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  currency: string;
  couponCode?: string;
  method: string;
  referenceCode?: string;
  proofImageDataUrl?: string;
  notes?: string;
  status: "Pending" | "Approved" | "Rejected" | "Refunded";
  rejectionReason?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformExpense {
  id: string;
  title: string;
  category: string;
  amount: number;
  currency: string;
  expenseDate: string;
  vendor?: string;
  status: "Paid" | "Pending";
  notes?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformSupportTicket {
  id: string;
  source: "landing_contact" | "gym_owner";
  submitterUid?: string;
  submitterName: string;
  submitterEmail: string;
  submitterPhone?: string;
  gymId?: string;
  gymName?: string;
  subject: string;
  message: string;
  priority: "Normal" | "High";
  status: "New" | "In Progress" | "Resolved" | "Closed";
  adminNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformAuditLog {
  id: string;
  action: string;
  actorUid: string;
  actorEmail?: string;
  actorName?: string;
  targetType:
    | "gym"
    | "owner"
    | "plan"
    | "subscription"
    | "payment"
    | "coupon"
    | "support"
    | "settings";
  targetId: string;
  summary: string;
  metadataJson?: string;
  createdAt?: unknown;
}

export interface PlatformAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  roleLabel?: string;
  addedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserAccount {
  uid: string;
  displayName: string;
  role?: UserAccountRole;
  phone?: string;
  photoUrl?: string;
  primaryGymId?: string;
  joinedGymIds?: string[];
  ownerOnboardingCompleted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OnboardingPlanDraft {
  id: string;
  name: string;
  price: number;
  durationDays: number;
  currency: string;
  billingLabel: string;
  featuresText: string;
  featured?: boolean;
}

export interface OnboardingWizardDraft {
  step: number;
  gymName: string;
  branchName: string;
  slug: string;
  city: string;
  address: string;
  tagline: string;
  contactPhone: string;
  contactEmail: string;
  subscriptionTier: GymSubscriptionTier;
  saasPlanId?: string;
  billingCycle?: SaasBillingCycle;
  saasCouponCode?: string;
  parentGymId?: string;
  logoUrl?: string;
  themePreset: string;
  plans: OnboardingPlanDraft[];
  idempotencyKey: string;
  updatedAt?: unknown;
}

export interface Gym {
  id: string;
  slug: string;
  name: string;
  tagline?: string;
  city?: string;
  address?: string;
  contactPhone?: string;
  contactEmail?: string;
  ownerUid: string;
  ownerName?: string;
  ownerEmail?: string;
  organizationId?: string;
  branchName?: string;
  parentGymId?: string;
  subscriptionTier: GymSubscriptionTier;
  subscriptionStatus: GymSubscriptionStatus;
  approvalStatus?: GymApprovalStatus;
  idempotencyKey?: string;
  dataRetentionDays?: number;
  autoPurgeExpiredLogs?: boolean;
  closedAt?: string;
  closureReason?: string;
  enterpriseConfig?: EnterpriseTenantConfig;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymCmsConfig {
  brandName: string;
  logoText?: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor: string;
  secondaryColor?: string;
  backgroundColor?: string;
  buttonColor?: string;
  buttonTextColor?: string;
  surfaceMode: "dark" | "light";
  themePreset?: string;
  headingFont?: string;
  bodyFont?: string;
  heroHeadline: string;
  heroSubheadline?: string;
  heroCtaText?: string;
  heroImageUrl?: string;
  aboutTitle?: string;
  aboutBody?: string;
  facilities?: FacilityItem[];
  sections: CmsSectionConfig[];
  contactPhone?: string;
  contactEmail?: string;
  address?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  whatsappNumber?: string;
  paymentQrUrl?: string;
  publishedAt?: unknown;
  updatedAt?: unknown;
}

export interface GymPaymentSettings {
  id: string;
  upiEnabled: boolean;
  upiId: string;
  accountHolderName?: string;
  qrImageUrl?: string;
  instructions?: string;
  acceptedMethods: string[];
  updatedAt?: unknown;
}

export interface GymStaff {
  uid: string;
  gymId: string;
  displayName: string;
  email?: string;
  role: StaffRole;
  permissions: string[];
  active: boolean;
  inviteCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffInvite {
  id: string;
  code: string;
  gymId: string;
  gymName: string;
  email: string;
  role: StaffRole;
  permissions: string[];
  invitedByUid: string;
  invitedByName: string;
  status: "Pending" | "Accepted" | "Revoked";
  acceptedByUid?: string;
  acceptedAt?: string;
  expiresAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymBackupRecord {
  id: string;
  gymId: string;
  label: string;
  createdByUid: string;
  createdByName: string;
  summary: {
    membersCount: number;
    paymentsCount: number;
    expensesCount: number;
    plansCount: number;
    attendanceCount: number;
  };
  snapshotJson: string;
  sizeBytes: number;
  createdAt?: unknown;
}

export interface CombinedBranchReport {
  asOfDate: string;
  branchCount: number;
  totals: {
    totalMembers: number;
    activeMembers: number;
    pendingMembers: number;
    expiringIn30Days: number;
    approvedRevenue: number;
    currentMonthRevenue: number;
    paidExpenses: number;
    currentMonthExpenses: number;
    netProfit: number;
    pendingPaymentsCount: number;
    pendingPaymentsAmount: number;
    todayCheckIns: number;
    currentMonthCheckIns: number;
  };
  branches: Array<{
    gymId: string;
    gymName: string;
    branchName: string;
    city: string;
    subscriptionStatus: string;
    totalMembers: number;
    activeMembers: number;
    approvedRevenue: number;
    currentMonthRevenue: number;
    paidExpenses: number;
    netProfit: number;
    pendingPaymentsCount: number;
    todayCheckIns: number;
    currentMonthCheckIns: number;
  }>;
}

export interface MembershipPlan {
  id: string;
  name: string;
  audience?: string;
  price: number;
  currency: string;
  durationDays: number;
  billingLabel?: string;
  discountLabel?: string;
  isTrial?: boolean;
  features: string[];
  featured?: boolean;
  active: boolean;
  updatedAt?: unknown;
}

export interface GymTrainer {
  id: string;
  uid?: string;
  name: string;
  designation?: string;
  specialty: string;
  experienceYears?: number;
  bio?: string;
  photoUrl?: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface GymMember {
  id: string;
  uid: string;
  name: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  planId?: string;
  planName?: string;
  status: "pending" | "active" | "expired" | "paused";
  startDate?: string;
  expiryDate?: string;
  assignedTrainerUid?: string;
  qrToken: string;
  referralCode?: string;
  referredByCode?: string;
  buddyPairId?: string;
  goal?: string;
  experienceLevel?: string;
  trainerNotes?: string;
  activeUpgradeTierId?: string;
  activeUpgradeTierName?: string;
  upgradeExpiryDate?: string;
  biometricEnrolled?: boolean;
  biometricConsentAt?: string;
  biometricDeviceRef?: string;
  weightKg?: number;
  heightCm?: number;
  age?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymPayment {
  id: string;
  memberUid: string;
  memberName: string;
  planId?: string;
  planName: string;
  amount: number;
  originalAmount?: number;
  currency?: string;
  method?: string;
  referenceCode?: string;
  receiptNumber?: string;
  discountApplied?: string;
  couponId?: string;
  couponCode?: string;
  couponDiscountAmount?: number;
  hasScreenshot?: boolean;
  proofId?: string;
  rejectionReason?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  refundAmount?: number;
  refundedAt?: string;
  isRenewal?: boolean;
  status: "Pending" | "Approved" | "Rejected" | "Outstanding" | "Refunded";
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentProof {
  id: string;
  paymentId: string;
  memberUid: string;
  memberName: string;
  screenshotDataUrl: string;
  mimeType: string;
  sizeBytes: number;
  createdAt?: unknown;
}

export interface GymCoupon {
  id: string;
  code: string;
  name: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minPurchaseAmount?: number;
  expiryDate?: string;
  maxRedemptions?: number;
  perCustomerLimit?: number;
  usedCount: number;
  totalDiscountGiven: number;
  planIds: string[];
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CouponRedemption {
  id: string;
  couponId: string;
  couponCode: string;
  memberUid: string;
  memberName: string;
  paymentId: string;
  planId?: string;
  planName: string;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
  status: "Pending" | "Applied" | "Rejected" | "Refunded";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymExpense {
  id: string;
  title: string;
  category: string;
  amount: number;
  currency: string;
  expenseDate: string;
  status: "Paid" | "Pending";
  vendor?: string;
  notes?: string;
  createdByUid: string;
  createdByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  memberUid: string;
  memberName: string;
  dateKey: string;
  timestampISO?: string;
  branchName?: string;
  method: "qr" | "manual_correction" | "biometric_future" | "manual";
  checkedInByUid?: string;
  scannerName?: string;
  qrNonce?: string;
  correctionReason?: string;
  createdAt?: unknown;
}

export interface AttendanceSettings {
  id: string;
  branchName: string;
  qrRotationSeconds: number;
  allowStaticTokenFallback: boolean;
  requireActiveMembership: boolean;
  allowManualAdminOverride: boolean;
  fingerprintSupportEnabled: boolean;
  biometricProviderName?: string;
  biometricConsentRequired: boolean;
  deviceAdapterType: "qr_only" | "qr_and_biometric";
  updatedAt?: unknown;
}

export interface AttendanceAuditLog {
  id: string;
  memberUid: string;
  memberName: string;
  action: "manual_add" | "manual_remove" | "scanner_override";
  dateKey: string;
  method: string;
  reason: string;
  branchName?: string;
  performedByUid: string;
  performedByName: string;
  createdAt?: unknown;
}

export interface RewardCatalogItem {
  id: string;
  title: string;
  pointsCost: number;
  extensionDays: number;
  description: string;
}

export interface LoyaltyConfig {
  consistencyEnabled: boolean;
  consistencyTargetVisits: number;
  consistencyWindowDays: number;
  consistencyRewardDays: number;
  challengeStartDate?: string;
  challengeEndDate?: string;
  challengeRewardType?: "none" | "free_days" | "points" | "discount_coupon";
  challengeRewardValue?: number;
  challengeEligibility?: "all" | "active_paid" | "selected_plans";
  challengeMaxParticipants?: number;
  challengeRewardExpiryDays?: number;
  referralEnabled: boolean;
  referralRewardDaysReferrer: number;
  referralRewardDaysReferee: number;
  comebackEnabled: boolean;
  comebackDiscountPercent: number;
  comebackPromoCode: string;
  comebackInactiveDays: number;
  buddyEnabled: boolean;
  buddyDiscountPercent: number;
  buddyTitle: string;
  streakEnabled: boolean;
  monthlyTargetVisits: number;
  pointsEnabled?: boolean;
  pointsPerVisit: number;
  monthlyBonusPoints: number;
  pointsForReferral?: number;
  pointsForActivity?: number;
  pointsRedemptionValue?: number;
  minRedemptionThreshold?: number;
  pointsExpiryDays?: number;
  rewardCatalog: RewardCatalogItem[];
  updatedAt?: unknown;
}

export interface PointsTransaction {
  id: string;
  memberUid: string;
  memberName: string;
  type:
    | "earned_attendance"
    | "earned_referral"
    | "earned_activity"
    | "redeemed"
    | "admin_add"
    | "admin_deduct"
    | "expired";
  points: number;
  reason: string;
  performedByUid?: string;
  performedByName?: string;
  createdAt?: unknown;
}

export interface LoyaltyClaim {
  id: string;
  memberUid: string;
  memberName: string;
  type: "consistency" | "monthly_streak";
  cycleKey: string;
  qualifyingVisits: number;
  rewardDays: number;
  bonusPoints: number;
  status: "Pending" | "Approved" | "Rejected";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymReferral {
  id: string;
  referrerUid: string;
  referrerName: string;
  refereeUid: string;
  refereeName: string;
  referralCode: string;
  rewardDaysReferrer: number;
  rewardDaysReferee: number;
  status: "PendingPayment" | "Rewarded" | "Rejected";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BuddyPair {
  id: string;
  pairCode: string;
  member1Uid: string;
  member1Name: string;
  member2Uid?: string;
  member2Name?: string;
  member2Email?: string;
  planName: string;
  discountPercent: number;
  status: "PendingPartner" | "Active" | "Completed";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RewardRedemption {
  id: string;
  memberUid: string;
  memberName: string;
  rewardId: string;
  rewardTitle: string;
  pointsCost: number;
  extensionDays: number;
  status: "Pending" | "Fulfilled" | "Rejected";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberNotification {
  id: string;
  memberUid: string;
  title: string;
  body: string;
  type:
    | "expiry"
    | "comeback"
    | "reward"
    | "general"
    | "payment"
    | "onboarding"
    | "attendance"
    | "enquiry";
  read: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExerciseItem {
  name: string;
  sets: string;
  reps: string;
  rest: string;
}

export interface WorkoutPlan {
  id: string;
  title: string;
  goal?: string;
  memberUid?: string;
  trainerUid: string;
  exercises: ExerciseItem[];
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MealItem {
  mealTime: string;
  items: string;
  macros: string;
}

export interface DietPlan {
  id: string;
  title: string;
  caloriesTarget?: number;
  proteinGrams?: number;
  memberUid?: string;
  trainerUid: string;
  meals: MealItem[];
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberProgressTask {
  id: string;
  memberUid: string;
  trainerUid: string;
  taskTitle: string;
  taskDone: boolean;
  weightKg?: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymEnquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  interestedPlan?: string;
  message?: string;
  status: "New" | "Contacted" | "Converted" | "Archived";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GymAnnouncement {
  id: string;
  title: string;
  body: string;
  audience: "all" | "members" | "trainers";
  authorUid: string;
  authorName?: string;
  createdAt?: unknown;
}

export interface GymOffer {
  id: string;
  title: string;
  code?: string;
  discountText: string;
  description?: string;
  discountType?: "percent" | "fixed";
  discountValue?: number;
  minDurationDays?: number;
  maxRedemptions?: number;
  expiryDate?: string;
  eligibility?: string;
  redemptionCount?: number;
  revenueGenerated?: number;
  totalDiscountCost?: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface FitnessUpgradeTier {
  id: string;
  name: string;
  tagline?: string;
  price: number;
  currency: string;
  durationDays: number;
  features: string[];
  limitations: string[];
  aiEnabled: boolean;
  trainerMonitoringEnabled: boolean;
  recommended?: boolean;
  active: boolean;
  order: number;
  updatedAt?: unknown;
}

export interface MemberPrivateHealthNote {
  id: string;
  memberUid: string;
  injuryDescription: string;
  photoDataUrl?: string;
  consentAccepted: boolean;
  consentAt: string;
  aiGuidanceSummary?: string;
  createdAt?: unknown;
}

export interface NotificationRuleConfig {
  enabled: boolean;
  daysThreshold: number;
}

export interface GymNotificationConfig {
  id: string;
  expiry30d: NotificationRuleConfig;
  expiry7d: NotificationRuleConfig;
  expiry1d: NotificationRuleConfig;
  pendingPayment: NotificationRuleConfig;
  recentlyExpired: NotificationRuleConfig;
  newRegistration: NotificationRuleConfig;
  lowAttendance: NotificationRuleConfig;
  rewardEligibility: NotificationRuleConfig;
  newEnquiry: NotificationRuleConfig;
  updatedAt?: unknown;
}

export interface GymAiSettings {
  id: string;
  memberAiEnabled: boolean;
  allowInjuryImageUploads: boolean;
  memberAiDailyLimit: number;
  adminAiEnabled: boolean;
  adminAiAllowedRoles: StaffRole[];
  updatedAt?: unknown;
}

export interface GymTestimonial {
  id: string;
  authorName: string;
  role?: string;
  quote: string;
  outcome?: string;
  published: boolean;
  updatedAt?: unknown;
}

export interface GymFaq {
  id: string;
  question: string;
  answer: string;
  order: number;
  updatedAt?: unknown;
}

export interface GymGalleryItem {
  id: string;
  title: string;
  category?: string;
  imageUrl: string;
  order: number;
  updatedAt?: unknown;
}
