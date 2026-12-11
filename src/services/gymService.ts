import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  arrayUnion,
  increment,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import {
  PlatformSettings,
  UserAccount,
  Gym,
  GymCmsConfig,
  GymPaymentSettings,
  GymStaff,
  MembershipPlan,
  GymTrainer,
  GymMember,
  GymPayment,
  PaymentProof,
  GymCoupon,
  CouponRedemption,
  GymExpense,
  AttendanceRecord,
  LoyaltyConfig,
  LoyaltyClaim,
  GymReferral,
  BuddyPair,
  RewardRedemption,
  MemberNotification,
  WorkoutPlan,
  DietPlan,
  MemberProgressTask,
  GymEnquiry,
  GymAnnouncement,
  GymOffer,
  GymTestimonial,
  GymFaq,
  GymGalleryItem,
  AttendanceSettings,
  AttendanceAuditLog,
  PointsTransaction,
  FitnessUpgradeTier,
  MemberPrivateHealthNote,
  GymNotificationConfig,
  GymAiSettings,
  StaffInvite,
  GymBackupRecord,
  CombinedBranchReport,
  EnterpriseTenantConfig,
  UserAccountRole,
  GymApprovalStatus,
  OnboardingWizardDraft,
  SaasPlan,
  SaasSubscription,
  SaasCoupon,
  SaasPaymentRecord,
  PlatformExpense,
  PlatformSupportTicket,
  PlatformAuditLog,
  PlatformAdminRecord,
  SaasBillingCycle,
  SaasSubscriptionState,
} from "../types/saas";
import { DEFAULT_SAAS_PLANS } from "../lib/saasDefaults";
import {
  buildDefaultGym,
  buildDefaultCms,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_LOYALTY_CONFIG,
  DEFAULT_PLANS,
  DEFAULT_TRAINERS,
  DEFAULT_OFFERS,
  DEFAULT_TESTIMONIALS,
  DEFAULT_FAQS,
  DEFAULT_GALLERY,
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_FIT_UPGRADE_TIERS,
  DEFAULT_NOTIFICATION_CONFIG,
  DEFAULT_AI_SETTINGS,
} from "../lib/defaultGymData";
import {
  sanitizeId,
  sanitizeSlug,
  sanitizeCouponCode,
  clampStr,
  clampNum,
  addDaysFromDateISO,
  formatDateISO,
  generateShortCode,
} from "../lib/validation";

// ==================== PLATFORM SETTINGS ====================
export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, "platformConfig", "settings"));
    if (!snap.exists()) return DEFAULT_PLATFORM_SETTINGS;
    const raw = snap.data() as Partial<PlatformSettings> & Record<string, unknown>;
    const rawName = typeof raw.platformName === "string" ? raw.platformName.trim() : "";
    const normalizedName =
      !rawName || rawName === "Titan Fitness SaaS" || rawName === "TitanGym OS"
        ? DEFAULT_PLATFORM_SETTINGS.platformName
        : rawName;
    const hasExplicitQr = Object.prototype.hasOwnProperty.call(raw, "saasPaymentQrUrl");
    return {
      ...DEFAULT_PLATFORM_SETTINGS,
      ...raw,
      platformName: normalizedName,
      saasPaymentAccountName:
        typeof raw.saasPaymentAccountName === "string" && raw.saasPaymentAccountName.trim()
          ? raw.saasPaymentAccountName
          : DEFAULT_PLATFORM_SETTINGS.saasPaymentAccountName,
      saasPaymentQrUrl: hasExplicitQr
        ? typeof raw.saasPaymentQrUrl === "string"
          ? raw.saasPaymentQrUrl
          : ""
        : DEFAULT_PLATFORM_SETTINGS.saasPaymentQrUrl,
      manualUpiEnabled: raw.manualUpiEnabled !== false,
    };
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function savePlatformSettings(settings: PlatformSettings): Promise<void> {
  try {
    await setDoc(doc(db, "platformConfig", "settings"), {
      platformName: clampStr(settings.platformName || "AK Lifting Club", 120),
      supportEmail: clampStr(settings.supportEmail || "pathanadil2004@gmail.com", 200),
      maintenanceMode: Boolean(settings.maintenanceMode),
      defaultTrialDays: clampNum(settings.defaultTrialDays, 1, 365, 14),
      allowSelfGymRegistration: Boolean(settings.allowSelfGymRegistration),
      saasPaymentUpiId: clampStr(settings.saasPaymentUpiId || "", 160),
      saasPaymentAccountName: clampStr(settings.saasPaymentAccountName || "AK Lifting Club", 120),
      saasPaymentQrUrl: clampStr(settings.saasPaymentQrUrl ?? "", 350000),
      saasBillingInstructions: clampStr(settings.saasBillingInstructions || "", 800),
      manualUpiEnabled: settings.manualUpiEnabled !== false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "platformConfig/settings");
  }
}

export interface PlatformHealthStatus {
  status: string;
  aiProvider: string;
  aiConfigured: boolean;
  firebaseProjectId?: string;
  firestoreDatabaseId?: string;
  qrAssetPresent?: boolean;
  timestamp: string;
}

export async function fetchPlatformHealthStatus(): Promise<PlatformHealthStatus | null> {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return null;
    return (await res.json()) as PlatformHealthStatus;
  } catch {
    return null;
  }
}

// ==================== USER ACCOUNT & OWNER ONBOARDING ====================
export async function fetchUserAccount(uid: string): Promise<UserAccount | null> {
  try {
    const [snap, privSnap] = await Promise.all([
      getDoc(doc(db, "users", uid)),
      getDoc(doc(db, "users", uid, "private", "info")).catch(() => null),
    ]);
    if (!snap.exists()) return null;
    const base = snap.data() as UserAccount;
    const priv = privSnap && privSnap.exists() ? (privSnap.data() as { phone?: string }) : {};
    return {
      ...base,
      ...(priv.phone && !base.phone ? { phone: priv.phone } : {}),
    };
  } catch {
    return null;
  }
}

export async function ensureUserAccount(
  uid: string,
  displayName: string,
  email: string,
  photoUrl?: string,
  primaryGymId?: string,
  role?: UserAccountRole
): Promise<UserAccount | null> {
  const userRef = doc(db, "users", uid);
  try {
    const [snap, privSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(doc(db, "users", uid, "private", "info")).catch(() => null),
    ]);
    const cleanUid = sanitizeId(uid);
    const cleanGym = primaryGymId ? clampStr(primaryGymId, 128) : "";
    const safeRole: UserAccountRole = role === "gym_owner" ? "gym_owner" : "member";
    const existingPriv = privSnap && privSnap.exists() ? (privSnap.data() as { email?: string; phone?: string }) : {};

    if (!snap.exists()) {
      const payload = {
        uid: cleanUid,
        displayName: clampStr(displayName || "Gym Member", 120) || "Gym Member",
        role: safeRole,
        photoUrl: clampStr(photoUrl || "", 350000),
        primaryGymId: cleanGym,
        joinedGymIds: cleanGym ? [cleanGym] : [],
        ownerOnboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      if (email) {
        await setDoc(doc(db, "users", uid, "private", "info"), {
          uid: cleanUid,
          email: clampStr(email, 200),
          ...(existingPriv.phone ? { phone: existingPriv.phone } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      return {
        uid: cleanUid,
        displayName: payload.displayName,
        role: safeRole,
        photoUrl: payload.photoUrl,
        primaryGymId: payload.primaryGymId,
        joinedGymIds: payload.joinedGymIds,
        ownerOnboardingCompleted: false,
      };
    }

    const existing = snap.data() as UserAccount;
    const nextDisplayName = clampStr(
      displayName && displayName !== "Member" ? displayName : existing.displayName || displayName || "Gym Member",
      120
    );
    const nextPhotoUrl = clampStr(photoUrl || existing.photoUrl || "", 350000);
    const nextJoined = Array.isArray(existing.joinedGymIds) ? [...existing.joinedGymIds] : [];
    if (cleanGym && !nextJoined.includes(cleanGym)) {
      nextJoined.push(cleanGym);
    }
    const preservedRole: UserAccountRole | undefined =
      role === "gym_owner" || existing.role === "gym_owner"
        ? "gym_owner"
        : existing.role === "member" || role === "member"
          ? "member"
          : undefined;

    await updateDoc(userRef, {
      displayName: nextDisplayName,
      photoUrl: nextPhotoUrl,
      ...(preservedRole ? { role: preservedRole } : {}),
      ...(cleanGym ? { primaryGymId: cleanGym, joinedGymIds: nextJoined.slice(0, 50) } : {}),
      updatedAt: serverTimestamp(),
    });

    if (email) {
      await setDoc(doc(db, "users", uid, "private", "info"), {
        uid: cleanUid,
        email: clampStr(email, 200),
        ...(existingPriv.phone ? { phone: existingPriv.phone } : {}),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...existing,
      displayName: nextDisplayName,
      ...(preservedRole ? { role: preservedRole } : {}),
      ...(existingPriv.phone ? { phone: existingPriv.phone } : {}),
      photoUrl: nextPhotoUrl,
      primaryGymId: cleanGym || existing.primaryGymId,
      joinedGymIds: nextJoined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfileSummary(
  uid: string,
  updates: {
    displayName?: string;
    photoUrl?: string;
    primaryGymId?: string;
    joinedGymId?: string;
    phone?: string;
    email?: string;
    role?: UserAccountRole;
    ownerOnboardingCompleted?: boolean;
  }
): Promise<void> {
  const userRef = doc(db, "users", uid);
  try {
    const snap = await getDoc(userRef);
    const existing = snap.exists() ? (snap.data() as UserAccount) : null;
    const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) {
      patch.displayName = clampStr(updates.displayName || "Gym Member", 120);
    }
    if (updates.photoUrl !== undefined) {
      patch.photoUrl = clampStr(updates.photoUrl, 350000);
    }
    if (updates.primaryGymId !== undefined) {
      patch.primaryGymId = clampStr(updates.primaryGymId, 128);
    }
    if (updates.joinedGymId) {
      patch.joinedGymIds = arrayUnion(clampStr(updates.joinedGymId, 128));
    }
    if (updates.role === "gym_owner" || updates.role === "member") {
      patch.role = updates.role;
    }
    if (updates.ownerOnboardingCompleted !== undefined) {
      patch.ownerOnboardingCompleted = Boolean(updates.ownerOnboardingCompleted);
    }

    if (existing) {
      await updateDoc(userRef, patch);
    } else {
      await setDoc(userRef, {
        uid: sanitizeId(uid),
        displayName: clampStr(updates.displayName || "Gym Member", 120),
        role: updates.role === "gym_owner" ? "gym_owner" : "member",
        photoUrl: clampStr(updates.photoUrl || "", 350000),
        primaryGymId: clampStr(updates.primaryGymId || "", 128),
        joinedGymIds: updates.joinedGymId ? [clampStr(updates.joinedGymId, 128)] : [],
        ownerOnboardingCompleted: Boolean(updates.ownerOnboardingCompleted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (updates.phone !== undefined || updates.email !== undefined) {
      const privRef = doc(db, "users", uid, "private", "info");
      const privSnap = await getDoc(privRef);
      const prevPriv = privSnap.exists() ? (privSnap.data() as { email?: string; phone?: string }) : {};
      await setDoc(privRef, {
        uid: sanitizeId(uid),
        email: clampStr(updates.email ?? prevPriv.email ?? auth.currentUser?.email ?? "", 200),
        phone: clampStr(updates.phone ?? prevPriv.phone ?? "", 40),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function registerGymOwnerProfileViaApi(params: {
  name: string;
  email: string;
  phone?: string;
}): Promise<{ uid: string; displayName: string; role: "gym_owner"; email: string; phone: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in first to complete gym owner registration.");
  const idToken = await user.getIdToken();
  const res = await fetch("/api/owners/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      name: params.name,
      email: params.email,
      phone: params.phone || "",
    }),
  });
  const payload = (await res.json()) as {
    ok?: boolean;
    error?: string;
    profile?: { uid: string; displayName: string; role: "gym_owner"; email: string; phone: string };
  };
  if (!res.ok || !payload.profile) {
    throw new Error(payload.error || "Unable to register gym owner profile.");
  }
  return payload.profile;
}

export async function fetchOnboardingWizardDraft(uid: string): Promise<OnboardingWizardDraft | null> {
  try {
    const snap = await getDoc(doc(db, "users", sanitizeId(uid), "onboarding", "wizard"));
    return snap.exists() ? (snap.data() as OnboardingWizardDraft) : null;
  } catch {
    return null;
  }
}

export async function saveOnboardingWizardDraft(uid: string, draft: OnboardingWizardDraft): Promise<void> {
  const cleanUid = sanitizeId(uid);
  try {
    await setDoc(doc(db, "users", cleanUid, "onboarding", "wizard"), {
      step: clampNum(draft.step, 1, 5, 1),
      gymName: clampStr(draft.gymName || "", 120),
      branchName: clampStr(draft.branchName || "Main Branch", 120),
      slug: clampStr(draft.slug || "", 80),
      city: clampStr(draft.city || "", 100),
      address: clampStr(draft.address || "", 300),
      tagline: clampStr(draft.tagline || "", 200),
      contactPhone: clampStr(draft.contactPhone || "", 40),
      contactEmail: clampStr(draft.contactEmail || "", 200),
      subscriptionTier:
        draft.subscriptionTier === "growth" || draft.subscriptionTier === "enterprise"
          ? draft.subscriptionTier
          : "starter",
      saasPlanId: clampStr(draft.saasPlanId || "starter", 80),
      billingCycle: draft.billingCycle === "annual" ? "annual" : "monthly",
      saasCouponCode: clampStr(draft.saasCouponCode || "", 40),
      parentGymId: clampStr(draft.parentGymId || "", 128),
      logoUrl: clampStr(draft.logoUrl || "", 350000),
      themePreset: clampStr(draft.themePreset || "obsidian-volt", 60),
      plans: (draft.plans || []).slice(0, 10).map((p) => ({
        id: sanitizeId(p.id || `plan-${Date.now()}`),
        name: clampStr(p.name || "", 80),
        price: clampNum(p.price, 0, 1000000, 0),
        durationDays: clampNum(p.durationDays, 1, 3650, 30),
        currency: clampStr(p.currency || "INR", 10),
        billingLabel: clampStr(p.billingLabel || "", 40),
        featuresText: clampStr(p.featuresText || "", 600),
        featured: Boolean(p.featured),
      })),
      idempotencyKey: clampStr(draft.idempotencyKey || "", 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${cleanUid}/onboarding/wizard`);
  }
}

export async function provisionGymViaApi(params: {
  gymName: string;
  branchName: string;
  slug?: string;
  city: string;
  address?: string;
  tagline?: string;
  contactPhone?: string;
  contactEmail?: string;
  ownerName?: string;
  subscriptionTier?: Gym["subscriptionTier"];
  saasPlanId?: string;
  billingCycle?: SaasBillingCycle;
  saasCouponCode?: string;
  parentGymId?: string;
  logoUrl?: string;
  themePreset?: string;
  plans?: OnboardingWizardDraft["plans"];
  idempotencyKey: string;
}): Promise<{ gym: Gym; publicUrl: string; deduplicated: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in required before creating a gym.");
  const idToken = await user.getIdToken();
  const res = await fetch("/api/tenants/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });
  const payload = (await res.json()) as {
    ok?: boolean;
    deduplicated?: boolean;
    gym?: Gym;
    publicUrl?: string;
    error?: string;
  };
  if (!res.ok || !payload.gym) {
    throw new Error(payload.error || "Unable to create gym tenant.");
  }
  return {
    gym: payload.gym,
    publicUrl: payload.publicUrl || `/g/${payload.gym.slug}`,
    deduplicated: Boolean(payload.deduplicated),
  };
}

// ==================== GYMS & TENANCY ====================
export async function fetchPublicGyms(): Promise<Gym[]> {
  try {
    const q = query(
      collection(db, "gyms"),
      where("subscriptionStatus", "in", ["active", "trial"]),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Gym);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "gyms");
  }
}

export async function fetchAllGymsForSuperAdmin(): Promise<Gym[]> {
  try {
    const snap = await getDocs(query(collection(db, "gyms"), limit(100)));
    return snap.docs.map((d) => d.data() as Gym);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "gyms");
  }
}

export async function fetchManagedGyms(
  uid: string,
  isSuperAdmin: boolean,
  candidateGyms: Gym[] = [],
  joinedGymIds: string[] = []
): Promise<Gym[]> {
  if (!uid) return [];
  if (isSuperAdmin) {
    return fetchAllGymsForSuperAdmin();
  }
  const byId = new Map<string, Gym>();
  try {
    const ownerSnap = await getDocs(
      query(collection(db, "gyms"), where("ownerUid", "==", sanitizeId(uid)), limit(50))
    );
    ownerSnap.docs.forEach((d) => {
      const g = d.data() as Gym;
      byId.set(g.id, g);
    });
  } catch {
    // Continue to staff probe fallback
  }

  const candidateIds = Array.from(
    new Set([
      ...candidateGyms.map((g) => g.id),
      ...joinedGymIds.filter((id) => typeof id === "string" && id.trim().length > 0),
    ])
  ).filter((id) => !byId.has(id));

  await Promise.all(
    candidateIds.slice(0, 40).map(async (gid) => {
      try {
        const staffSnap = await getDoc(doc(db, "gyms", gid, "staff", uid));
        if (!staffSnap.exists()) return;
        const staffData = staffSnap.data() as GymStaff;
        if (!staffData.active) return;
        const known = candidateGyms.find((g) => g.id === gid);
        if (known) {
          byId.set(gid, known);
        } else {
          const gymSnap = await getDoc(doc(db, "gyms", gid));
          if (gymSnap.exists()) {
            byId.set(gid, gymSnap.data() as Gym);
          }
        }
      } catch {
        // Skip unauthorized branches cleanly
      }
    })
  );

  return Array.from(byId.values());
}

export async function createGymWithDefaults(params: {
  id: string;
  name: string;
  slug: string;
  city: string;
  address?: string;
  contactPhone?: string;
  contactEmail?: string;
  tagline?: string;
  branchName?: string;
  organizationId?: string;
  parentGymId?: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  subscriptionTier?: Gym["subscriptionTier"];
  subscriptionStatus?: "active" | "trial";
  approvalStatus?: GymApprovalStatus;
  dataRetentionDays?: number;
}): Promise<Gym> {
  const gymId = sanitizeId(params.id);
  const ownerUid = sanitizeId(params.ownerUid);
  const gymData = buildDefaultGym(
    ownerUid,
    gymId,
    clampStr(params.name, 120),
    sanitizeSlug(params.slug),
    clampStr(params.city, 100)
  );
  if (params.tagline) gymData.tagline = clampStr(params.tagline, 200);
  if (params.branchName) gymData.branchName = clampStr(params.branchName, 120);
  if (params.address) gymData.address = clampStr(params.address, 300);
  if (params.contactPhone) gymData.contactPhone = clampStr(params.contactPhone, 40);
  if (params.contactEmail) gymData.contactEmail = clampStr(params.contactEmail, 200);
  if (params.organizationId) gymData.organizationId = sanitizeId(params.organizationId);
  if (params.parentGymId) gymData.parentGymId = sanitizeId(params.parentGymId);
  if (params.subscriptionTier) gymData.subscriptionTier = params.subscriptionTier;
  if (params.subscriptionStatus) gymData.subscriptionStatus = params.subscriptionStatus;
  gymData.approvalStatus =
    params.approvalStatus ?? (gymData.subscriptionStatus === "active" ? "approved" : "pending_review");
  if (params.dataRetentionDays) {
    gymData.dataRetentionDays = clampNum(params.dataRetentionDays, 30, 3650, 365);
  }
  gymData.ownerName = clampStr(params.ownerName || "Gym Owner", 120);
  gymData.ownerEmail = clampStr(params.ownerEmail || "", 200);

  try {
    await setDoc(doc(db, "gyms", gymId), {
      ...gymData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    batch.set(doc(db, "gyms", gymId, "staff", ownerUid), {
      uid: ownerUid,
      gymId,
      displayName: clampStr(params.ownerName || "Gym Owner", 120),
      email: clampStr((params.ownerEmail || "").toLowerCase(), 200),
      role: "gym_admin",
      permissions: [
        "manage_members",
        "manage_payments",
        "manage_cms",
        "manage_attendance",
        "manage_workouts",
        "manage_staff",
        "manage_finance",
        "manage_backups",
      ],
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const defaultCms = buildDefaultCms(gymData.name);
    defaultCms.contactEmail = clampStr(params.ownerEmail || defaultCms.contactEmail || "", 160);
    batch.set(doc(db, "gyms", gymId, "cms", "published"), {
      ...defaultCms,
      publishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "gyms", gymId, "cms", "draft"), {
      ...defaultCms,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, "gyms", gymId, "loyalty", "config"), {
      ...DEFAULT_LOYALTY_CONFIG,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, "gyms", gymId, "paymentSettings", "config"), {
      ...DEFAULT_PAYMENT_SETTINGS,
      accountHolderName: gymData.name,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, "gyms", gymId, "attendanceSettings", "config"), {
      ...DEFAULT_ATTENDANCE_SETTINGS,
      branchName: gymData.branchName || "Main Branch",
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, "gyms", gymId, "aiSettings", "config"), {
      ...DEFAULT_AI_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, "gyms", gymId, "notificationConfig", "settings"), {
      ...DEFAULT_NOTIFICATION_CONFIG,
      updatedAt: serverTimestamp(),
    });

    for (const tier of DEFAULT_FIT_UPGRADE_TIERS) {
      batch.set(doc(db, "gyms", gymId, "fitnessUpgradeTiers", tier.id), {
        ...tier,
        updatedAt: serverTimestamp(),
      });
    }

    for (const plan of DEFAULT_PLANS) {
      batch.set(doc(db, "gyms", gymId, "plans", plan.id), {
        ...plan,
        updatedAt: serverTimestamp(),
      });
    }
    for (const trainer of DEFAULT_TRAINERS) {
      batch.set(doc(db, "gyms", gymId, "trainers", trainer.id), {
        ...trainer,
        updatedAt: serverTimestamp(),
      });
    }
    for (const offer of DEFAULT_OFFERS) {
      batch.set(doc(db, "gyms", gymId, "offers", offer.id), {
        ...offer,
        updatedAt: serverTimestamp(),
      });
    }
    for (const t of DEFAULT_TESTIMONIALS) {
      batch.set(doc(db, "gyms", gymId, "testimonials", t.id), {
        ...t,
        updatedAt: serverTimestamp(),
      });
    }
    for (const f of DEFAULT_FAQS) {
      batch.set(doc(db, "gyms", gymId, "faqs", f.id), {
        ...f,
        updatedAt: serverTimestamp(),
      });
    }
    for (const g of DEFAULT_GALLERY) {
      batch.set(doc(db, "gyms", gymId, "gallery", g.id), {
        ...g,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    await updateUserProfileSummary(ownerUid, {
      displayName: gymData.ownerName,
      email: gymData.ownerEmail,
      primaryGymId: gymId,
      joinedGymId: gymId,
    }).catch(() => undefined);

    return gymData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}`);
  }
}

export async function updateGymSettings(
  gymId: string,
  updates: Partial<
    Pick<
      Gym,
      | "name"
      | "slug"
      | "tagline"
      | "city"
      | "address"
      | "contactPhone"
      | "contactEmail"
      | "organizationId"
      | "branchName"
      | "dataRetentionDays"
      | "autoPurgeExpiredLogs"
      | "subscriptionStatus"
      | "subscriptionTier"
      | "approvalStatus"
      | "closedAt"
      | "closureReason"
      | "enterpriseConfig"
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId), {
      ...(updates.name !== undefined ? { name: clampStr(updates.name, 120) } : {}),
      ...(updates.slug !== undefined ? { slug: sanitizeSlug(updates.slug) } : {}),
      ...(updates.tagline !== undefined ? { tagline: clampStr(updates.tagline, 200) } : {}),
      ...(updates.city !== undefined ? { city: clampStr(updates.city, 100) } : {}),
      ...(updates.address !== undefined ? { address: clampStr(updates.address, 300) } : {}),
      ...(updates.contactPhone !== undefined ? { contactPhone: clampStr(updates.contactPhone, 40) } : {}),
      ...(updates.contactEmail !== undefined ? { contactEmail: clampStr(updates.contactEmail, 200) } : {}),
      ...(updates.organizationId !== undefined ? { organizationId: sanitizeId(updates.organizationId) } : {}),
      ...(updates.branchName !== undefined ? { branchName: clampStr(updates.branchName, 120) } : {}),
      ...(updates.dataRetentionDays !== undefined
        ? { dataRetentionDays: clampNum(updates.dataRetentionDays, 30, 3650, 365) }
        : {}),
      ...(updates.autoPurgeExpiredLogs !== undefined
        ? { autoPurgeExpiredLogs: Boolean(updates.autoPurgeExpiredLogs) }
        : {}),
      ...(updates.subscriptionStatus !== undefined ? { subscriptionStatus: updates.subscriptionStatus } : {}),
      ...(updates.subscriptionTier !== undefined ? { subscriptionTier: updates.subscriptionTier } : {}),
      ...(updates.approvalStatus !== undefined ? { approvalStatus: updates.approvalStatus } : {}),
      ...(updates.closedAt !== undefined ? { closedAt: clampStr(updates.closedAt, 60) } : {}),
      ...(updates.closureReason !== undefined ? { closureReason: clampStr(updates.closureReason, 400) } : {}),
      ...(updates.enterpriseConfig !== undefined
        ? { enterpriseConfig: sanitizeEnterpriseConfig(updates.enterpriseConfig) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}`);
  }
}

function sanitizeEnterpriseConfig(cfg: EnterpriseTenantConfig): EnterpriseTenantConfig {
  const mode = cfg.mode === "dedicated_enterprise" ? "dedicated_enterprise" : "shared_saas";
  const next: EnterpriseTenantConfig = { mode };
  if (cfg.dedicatedProjectId) next.dedicatedProjectId = clampStr(cfg.dedicatedProjectId, 128);
  if (cfg.dedicatedDatabaseId) next.dedicatedDatabaseId = clampStr(cfg.dedicatedDatabaseId, 128);
  if (cfg.customDomain) next.customDomain = clampStr(cfg.customDomain, 200);
  if (cfg.provisionedAt) next.provisionedAt = clampStr(cfg.provisionedAt, 60);
  return next;
}

// ==================== CMS ====================
export async function fetchCmsDoc(gymId: string, docId: "published" | "draft"): Promise<GymCmsConfig | null> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "cms", docId));
    return snap.exists() ? (snap.data() as GymCmsConfig) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `gyms/${gymId}/cms/${docId}`);
  }
}

export async function saveCmsDraft(gymId: string, cms: GymCmsConfig): Promise<void> {
  try {
    const payload = buildSafeCmsPayload(cms, false);
    await setDoc(doc(db, "gyms", gymId, "cms", "draft"), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/cms/draft`);
  }
}

export async function publishCmsConfig(gymId: string, cms: GymCmsConfig): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "gyms", gymId, "cms", "draft"), buildSafeCmsPayload(cms, false));
    batch.set(doc(db, "gyms", gymId, "cms", "published"), buildSafeCmsPayload(cms, true));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/cms/published`);
  }
}

function buildSafeCmsPayload(cms: GymCmsConfig, isPublish: boolean) {
  return {
    brandName: clampStr(cms.brandName || "Titan Fitness", 120),
    logoText: clampStr(cms.logoText || cms.brandName || "Titan Fitness", 80),
    logoUrl: clampStr(cms.logoUrl || "", 350000),
    faviconUrl: clampStr(cms.faviconUrl || "", 120000),
    primaryColor: clampStr(cms.primaryColor || "#10b981", 20),
    secondaryColor: clampStr(cms.secondaryColor || "#14b8a6", 20),
    backgroundColor: clampStr(cms.backgroundColor || (cms.surfaceMode === "light" ? "#fafaf9" : "#09090b"), 20),
    buttonColor: clampStr(cms.buttonColor || cms.primaryColor || "#10b981", 20),
    buttonTextColor: clampStr(cms.buttonTextColor || "#09090b", 20),
    surfaceMode: cms.surfaceMode === "light" ? "light" : "dark",
    themePreset: clampStr(cms.themePreset || "obsidian-volt", 60),
    headingFont: clampStr(cms.headingFont || "Barlow Condensed", 80),
    bodyFont: clampStr(cms.bodyFont || "Plus Jakarta Sans", 80),
    heroHeadline: clampStr(cms.heroHeadline || "Train With Purpose", 180),
    heroSubheadline: clampStr(cms.heroSubheadline || "", 500),
    heroCtaText: clampStr(cms.heroCtaText || "Start Membership", 60),
    heroImageUrl: clampStr(cms.heroImageUrl || "", 350000),
    aboutTitle: clampStr(cms.aboutTitle || "", 160),
    aboutBody: clampStr(cms.aboutBody || "", 2000),
    facilities: (cms.facilities || []).slice(0, 20),
    sections: (cms.sections || []).slice(0, 20),
    contactPhone: clampStr(cms.contactPhone || "", 60),
    contactEmail: clampStr(cms.contactEmail || "", 160),
    address: clampStr(cms.address || "", 300),
    instagramUrl: clampStr(cms.instagramUrl || "", 300),
    youtubeUrl: clampStr(cms.youtubeUrl || "", 300),
    whatsappNumber: clampStr(cms.whatsappNumber || "", 40),
    paymentQrUrl: clampStr(cms.paymentQrUrl || "", 350000),
    ...(isPublish ? { publishedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };
}

// ==================== PAYMENT SETTINGS ====================
export async function fetchPaymentSettings(gymId: string): Promise<GymPaymentSettings> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "paymentSettings", "config"));
    if (snap.exists()) {
      return snap.data() as GymPaymentSettings;
    }
    return DEFAULT_PAYMENT_SETTINGS;
  } catch {
    return DEFAULT_PAYMENT_SETTINGS;
  }
}

export async function savePaymentSettings(gymId: string, settings: GymPaymentSettings): Promise<void> {
  try {
    await setDoc(doc(db, "gyms", gymId, "paymentSettings", "config"), {
      id: "config",
      upiEnabled: Boolean(settings.upiEnabled),
      upiId: clampStr(settings.upiId || "", 160),
      accountHolderName: clampStr(settings.accountHolderName || "", 120),
      qrImageUrl: clampStr(settings.qrImageUrl || "", 350000),
      instructions: clampStr(settings.instructions || "", 800),
      acceptedMethods:
        settings.acceptedMethods && settings.acceptedMethods.length > 0
          ? settings.acceptedMethods.slice(0, 12).map((m) => clampStr(m, 40))
          : ["UPI / QR"],
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/paymentSettings/config`);
  }
}

// ==================== STAFF ====================
export async function fetchStaffRecord(gymId: string, uid: string): Promise<GymStaff | null> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "staff", uid));
    return snap.exists() ? (snap.data() as GymStaff) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `gyms/${gymId}/staff/${uid}`);
  }
}

export async function fetchAllStaff(gymId: string): Promise<GymStaff[]> {
  try {
    const snap = await getDocs(query(collection(db, "gyms", gymId, "staff"), limit(50)));
    return snap.docs.map((d) => d.data() as GymStaff);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/staff`);
  }
}

export async function saveStaffMember(
  gymId: string,
  staff: Omit<GymStaff, "createdAt" | "updatedAt">,
  isNew: boolean
): Promise<void> {
  const staffUid = sanitizeId(staff.uid);
  try {
    if (isNew) {
      await setDoc(doc(db, "gyms", gymId, "staff", staffUid), {
        uid: staffUid,
        gymId: sanitizeId(gymId),
        displayName: clampStr(staff.displayName, 120),
        email: clampStr(staff.email || "", 200),
        role: staff.role,
        permissions: staff.permissions.slice(0, 25),
        active: staff.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, "gyms", gymId, "staff", staffUid), {
        displayName: clampStr(staff.displayName, 120),
        email: clampStr(staff.email || "", 200),
        role: staff.role,
        permissions: staff.permissions.slice(0, 25),
        active: staff.active,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/staff/${staffUid}`);
  }
}

export async function deleteStaffMember(gymId: string, staffUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "staff", staffUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/staff/${staffUid}`);
  }
}

// ==================== PUBLIC WEBSITE COLLECTIONS ====================
export async function fetchGymPlans(gymId: string, includeInactive = false): Promise<MembershipPlan[]> {
  try {
    const q = includeInactive
      ? query(collection(db, "gyms", gymId, "plans"), limit(50))
      : query(collection(db, "gyms", gymId, "plans"), where("active", "==", true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MembershipPlan).sort((a, b) => a.price - b.price);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/plans`);
  }
}

export async function saveGymPlan(gymId: string, plan: MembershipPlan): Promise<void> {
  const id = sanitizeId(plan.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "plans", id), {
      id,
      name: clampStr(plan.name, 80),
      audience: clampStr(plan.audience || "", 100),
      price: clampNum(plan.price, 0, 1000000),
      currency: clampStr(plan.currency || "INR", 10),
      durationDays: clampNum(plan.durationDays, 1, 3650, 30),
      billingLabel: clampStr(plan.billingLabel || "", 40),
      discountLabel: clampStr(plan.discountLabel || "", 40),
      isTrial: Boolean(plan.isTrial),
      features: plan.features.slice(0, 20).map((f) => clampStr(f, 160)),
      featured: Boolean(plan.featured),
      active: Boolean(plan.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/plans/${id}`);
  }
}

export async function deleteGymPlan(gymId: string, planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "plans", planId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/plans/${planId}`);
  }
}

export async function fetchGymTrainers(gymId: string, includeInactive = false): Promise<GymTrainer[]> {
  try {
    const q = includeInactive
      ? query(collection(db, "gyms", gymId, "trainers"), limit(50))
      : query(collection(db, "gyms", gymId, "trainers"), where("active", "==", true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymTrainer);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/trainers`);
  }
}

export async function saveGymTrainer(gymId: string, trainer: GymTrainer): Promise<void> {
  const id = sanitizeId(trainer.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "trainers", id), {
      id,
      ...(trainer.uid ? { uid: sanitizeId(trainer.uid) } : {}),
      name: clampStr(trainer.name, 120),
      designation: clampStr(trainer.designation || trainer.specialty || "Coach", 120),
      specialty: clampStr(trainer.specialty, 120),
      experienceYears: clampNum(trainer.experienceYears ?? 2, 0, 80),
      bio: clampStr(trainer.bio || "", 600),
      photoUrl: clampStr(trainer.photoUrl || "", 350000),
      active: Boolean(trainer.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/trainers/${id}`);
  }
}

export async function deleteGymTrainer(gymId: string, trainerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "trainers", trainerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/trainers/${trainerId}`);
  }
}

export async function fetchGymOffers(gymId: string, includeInactive = false): Promise<GymOffer[]> {
  try {
    const q = includeInactive
      ? query(collection(db, "gyms", gymId, "offers"), limit(30))
      : query(collection(db, "gyms", gymId, "offers"), where("active", "==", true), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymOffer);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/offers`);
  }
}

export async function saveGymOffer(gymId: string, offer: GymOffer): Promise<void> {
  const id = sanitizeId(offer.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "offers", id), {
      id,
      title: clampStr(offer.title, 120),
      code: clampStr(offer.code || "", 40),
      discountText: clampStr(offer.discountText, 60),
      description: clampStr(offer.description || "", 400),
      active: Boolean(offer.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/offers/${id}`);
  }
}

export async function deleteGymOffer(gymId: string, offerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "offers", offerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/offers/${offerId}`);
  }
}

export async function fetchGymTestimonials(gymId: string, includeUnpublished = false): Promise<GymTestimonial[]> {
  try {
    const q = includeUnpublished
      ? query(collection(db, "gyms", gymId, "testimonials"), limit(30))
      : query(collection(db, "gyms", gymId, "testimonials"), where("published", "==", true), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymTestimonial);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/testimonials`);
  }
}

export async function saveGymTestimonial(gymId: string, item: GymTestimonial): Promise<void> {
  const id = sanitizeId(item.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "testimonials", id), {
      id,
      authorName: clampStr(item.authorName, 100),
      role: clampStr(item.role || "", 100),
      quote: clampStr(item.quote, 600),
      outcome: clampStr(item.outcome || "", 140),
      published: Boolean(item.published),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/testimonials/${id}`);
  }
}

export async function deleteGymTestimonial(gymId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "testimonials", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/testimonials/${id}`);
  }
}

export async function fetchGymFaqs(gymId: string): Promise<GymFaq[]> {
  try {
    const q = query(
      collection(db, "gyms", gymId, "faqs"),
      where("order", ">=", 0),
      orderBy("order", "asc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymFaq);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/faqs`);
  }
}

export async function saveGymFaq(gymId: string, faq: GymFaq): Promise<void> {
  const id = sanitizeId(faq.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "faqs", id), {
      id,
      question: clampStr(faq.question, 240),
      answer: clampStr(faq.answer, 1000),
      order: clampNum(faq.order, 0, 500, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/faqs/${id}`);
  }
}

export async function deleteGymFaq(gymId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "faqs", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/faqs/${id}`);
  }
}

export async function fetchGymGallery(gymId: string): Promise<GymGalleryItem[]> {
  try {
    const q = query(
      collection(db, "gyms", gymId, "gallery"),
      where("order", ">=", 0),
      orderBy("order", "asc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymGalleryItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/gallery`);
  }
}

export async function saveGymGalleryItem(gymId: string, item: GymGalleryItem): Promise<void> {
  const id = sanitizeId(item.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "gallery", id), {
      id,
      title: clampStr(item.title, 120),
      category: clampStr(item.category || "Facility", 60),
      imageUrl: clampStr(item.imageUrl, 350000),
      order: clampNum(item.order, 0, 500, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/gallery/${id}`);
  }
}

export async function deleteGymGalleryItem(gymId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "gallery", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/gallery/${id}`);
  }
}

// ==================== MEMBERS ====================
export async function fetchMemberRecord(gymId: string, uid: string): Promise<GymMember | null> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "members", uid));
    return snap.exists() ? (snap.data() as GymMember) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `gyms/${gymId}/members/${uid}`);
  }
}

export async function fetchGymMembers(gymId: string): Promise<GymMember[]> {
  try {
    const snap = await getDocs(query(collection(db, "gyms", gymId, "members"), limit(200)));
    return snap.docs.map((d) => d.data() as GymMember);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/members`);
  }
}

export async function fetchAssignedMembers(gymId: string, trainerUid: string): Promise<GymMember[]> {
  try {
    const q = query(
      collection(db, "gyms", gymId, "members"),
      where("assignedTrainerUid", "==", trainerUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymMember);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/members`);
  }
}

export async function createSelfMember(
  gymId: string,
  member: Omit<GymMember, "createdAt" | "updatedAt">
): Promise<string> {
  const id = sanitizeId(member.id);
  const referralCode = sanitizeId(member.referralCode || generateShortCode("REF", 5));
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "gyms", gymId, "members", id), {
      id,
      uid: sanitizeId(member.uid),
      name: clampStr(member.name, 120),
      email: clampStr(member.email || "", 200),
      phone: clampStr(member.phone || "", 40),
      photoUrl: clampStr(member.photoUrl || "", 350000),
      planId: clampStr(member.planId || "", 128),
      planName: clampStr(member.planName || "", 80),
      status: "pending",
      startDate: clampStr(member.startDate || "", 40),
      expiryDate: clampStr(member.expiryDate || "", 40),
      assignedTrainerUid: clampStr(member.assignedTrainerUid || "", 128),
      qrToken: clampStr(member.qrToken, 128),
      referralCode,
      referredByCode: clampStr(member.referredByCode || "", 40),
      buddyPairId: clampStr(member.buddyPairId || "", 128),
      goal: clampStr(member.goal || "Fitness", 100),
      weightKg: clampNum(member.weightKg ?? 70, 0, 500),
      heightCm: clampNum(member.heightCm ?? 170, 0, 300),
      age: clampNum(member.age ?? 25, 0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "gyms", gymId, "referralCodes", referralCode), {
      code: referralCode,
      referrerUid: sanitizeId(member.uid),
      referrerName: clampStr(member.name, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    // Persist joined gym in users/{uid}
    await updateUserProfileSummary(member.uid, {
      primaryGymId: gymId,
      joinedGymId: gymId,
      phone: member.phone || "",
      email: member.email || "",
    }).catch(() => {});

    return referralCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/members/${id}`);
  }
}

export async function upsertMemberByAdmin(
  gymId: string,
  member: Omit<GymMember, "createdAt" | "updatedAt">,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(member.id);
  const referralCode = sanitizeId(member.referralCode || generateShortCode("REF", 5));
  try {
    if (isNew) {
      const batch = writeBatch(db);
      batch.set(doc(db, "gyms", gymId, "members", id), {
        id,
        uid: sanitizeId(member.uid),
        name: clampStr(member.name, 120),
        email: clampStr(member.email || "", 200),
        phone: clampStr(member.phone || "", 40),
        photoUrl: clampStr(member.photoUrl || "", 350000),
        planId: clampStr(member.planId || "", 128),
        planName: clampStr(member.planName || "", 80),
        status: member.status,
        startDate: clampStr(member.startDate || formatDateISO(new Date()), 40),
        expiryDate: clampStr(member.expiryDate || "", 40),
        assignedTrainerUid: clampStr(member.assignedTrainerUid || "", 128),
        qrToken: clampStr(member.qrToken, 128),
        referralCode,
        referredByCode: clampStr(member.referredByCode || "", 40),
        buddyPairId: clampStr(member.buddyPairId || "", 128),
        goal: clampStr(member.goal || "Fitness", 100),
        ...(member.experienceLevel ? { experienceLevel: clampStr(member.experienceLevel, 60) } : {}),
        ...(member.trainerNotes ? { trainerNotes: clampStr(member.trainerNotes, 1200) } : {}),
        ...(member.activeUpgradeTierId
          ? { activeUpgradeTierId: clampStr(member.activeUpgradeTierId, 128) }
          : {}),
        ...(member.activeUpgradeTierName
          ? { activeUpgradeTierName: clampStr(member.activeUpgradeTierName, 120) }
          : {}),
        ...(member.upgradeExpiryDate
          ? { upgradeExpiryDate: clampStr(member.upgradeExpiryDate, 40) }
          : {}),
        weightKg: clampNum(member.weightKg ?? 70, 0, 500),
        heightCm: clampNum(member.heightCm ?? 170, 0, 300),
        age: clampNum(member.age ?? 25, 0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, "gyms", gymId, "referralCodes", referralCode), {
        code: referralCode,
        referrerUid: sanitizeId(member.uid),
        referrerName: clampStr(member.name, 120),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, "gyms", gymId, "members", id), {
        name: clampStr(member.name, 120),
        email: clampStr(member.email || "", 200),
        phone: clampStr(member.phone || "", 40),
        photoUrl: clampStr(member.photoUrl || "", 350000),
        planId: clampStr(member.planId || "", 128),
        planName: clampStr(member.planName || "", 120),
        status: member.status,
        startDate: clampStr(member.startDate || "", 40),
        expiryDate: clampStr(member.expiryDate || "", 40),
        assignedTrainerUid: clampStr(member.assignedTrainerUid || "", 128),
        qrToken: clampStr(member.qrToken, 128),
        referralCode,
        referredByCode: clampStr(member.referredByCode || "", 40),
        buddyPairId: clampStr(member.buddyPairId || "", 128),
        goal: clampStr(member.goal || "Fitness", 100),
        ...(member.experienceLevel !== undefined
          ? { experienceLevel: clampStr(member.experienceLevel || "", 60) }
          : {}),
        ...(member.trainerNotes !== undefined
          ? { trainerNotes: clampStr(member.trainerNotes || "", 1200) }
          : {}),
        ...(member.activeUpgradeTierId !== undefined
          ? { activeUpgradeTierId: clampStr(member.activeUpgradeTierId || "", 128) }
          : {}),
        ...(member.activeUpgradeTierName !== undefined
          ? { activeUpgradeTierName: clampStr(member.activeUpgradeTierName || "", 120) }
          : {}),
        ...(member.upgradeExpiryDate !== undefined
          ? { upgradeExpiryDate: clampStr(member.upgradeExpiryDate || "", 40) }
          : {}),
        weightKg: clampNum(member.weightKg ?? 70, 0, 500),
        heightCm: clampNum(member.heightCm ?? 170, 0, 300),
        age: clampNum(member.age ?? 25, 0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/members/${id}`);
  }
}

export async function updateSelfMemberProfile(
  gymId: string,
  memberId: string,
  updates: {
    name: string;
    phone: string;
    photoUrl?: string;
    goal: string;
    experienceLevel?: string;
    weightKg: number;
    heightCm: number;
    age: number;
    buddyPairId?: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId, "members", memberId), {
      name: clampStr(updates.name, 120),
      phone: clampStr(updates.phone, 40),
      ...(updates.photoUrl !== undefined ? { photoUrl: clampStr(updates.photoUrl, 350000) } : {}),
      ...(updates.buddyPairId !== undefined ? { buddyPairId: clampStr(updates.buddyPairId, 128) } : {}),
      ...(updates.experienceLevel !== undefined
        ? { experienceLevel: clampStr(updates.experienceLevel, 60) }
        : {}),
      goal: clampStr(updates.goal, 100),
      weightKg: clampNum(updates.weightKg, 0, 500),
      heightCm: clampNum(updates.heightCm, 0, 300),
      age: clampNum(updates.age, 0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/members/${memberId}`);
  }
}

export async function deleteGymMember(gymId: string, memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "members", memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/members/${memberId}`);
  }
}

// ==================== PAYMENTS & REFERRAL ACTIVATION ====================
export async function fetchGymPayments(gymId: string, memberUid?: string): Promise<GymPayment[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "payments"), where("memberUid", "==", memberUid), limit(50))
      : query(collection(db, "gyms", gymId, "payments"), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymPayment);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/payments`);
  }
}

export async function createPaymentRecord(
  gymId: string,
  payment: Omit<GymPayment, "createdAt" | "updatedAt">
): Promise<void> {
  const id = sanitizeId(payment.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "payments", id), {
      id,
      memberUid: sanitizeId(payment.memberUid),
      memberName: clampStr(payment.memberName, 120),
      planId: clampStr(payment.planId || "", 128),
      planName: clampStr(payment.planName, 80),
      amount: clampNum(payment.amount, 0, 1000000),
      ...(payment.originalAmount !== undefined
        ? { originalAmount: clampNum(payment.originalAmount, 0, 1000000) }
        : {}),
      currency: clampStr(payment.currency || "INR", 10),
      method: clampStr(payment.method || "UPI / QR", 40),
      referenceCode: clampStr(payment.referenceCode || "", 120),
      receiptNumber: clampStr(payment.receiptNumber || `RCP-${Date.now().toString().slice(-6)}`, 60),
      discountApplied: clampStr(payment.discountApplied || "", 120),
      ...(payment.couponId ? { couponId: sanitizeCouponCode(payment.couponId) } : {}),
      ...(payment.couponCode ? { couponCode: sanitizeCouponCode(payment.couponCode) } : {}),
      ...(payment.couponDiscountAmount !== undefined
        ? { couponDiscountAmount: clampNum(payment.couponDiscountAmount, 0, 1000000) }
        : {}),
      ...(payment.hasScreenshot !== undefined ? { hasScreenshot: Boolean(payment.hasScreenshot) } : {}),
      ...(payment.proofId ? { proofId: sanitizeId(payment.proofId) } : {}),
      ...(payment.isRenewal !== undefined ? { isRenewal: Boolean(payment.isRenewal) } : {}),
      status: payment.status,
      notes: clampStr(payment.notes || "", 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/payments/${id}`);
  }
}

export async function fetchPaymentProof(gymId: string, paymentId: string): Promise<PaymentProof | null> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "paymentProofs", paymentId));
    return snap.exists() ? (snap.data() as PaymentProof) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `gyms/${gymId}/paymentProofs/${paymentId}`);
  }
}

export async function submitCustomerCheckoutPayment(params: {
  gymId: string;
  memberUid: string;
  memberName: string;
  memberEmail: string;
  memberPhone?: string;
  plan: MembershipPlan;
  amount: number;
  originalAmount: number;
  method: string;
  referenceCode?: string;
  notes?: string;
  discountApplied?: string;
  couponId?: string;
  couponCode?: string;
  couponDiscountAmount?: number;
  isRenewal: boolean;
  screenshot?: { dataUrl: string; mimeType: string; sizeBytes: number } | null;
  existingMember: GymMember | null;
  referredByCode?: string;
}): Promise<{ paymentId: string }> {
  const { gymId, memberUid, memberName, memberEmail, memberPhone, plan } = params;
  const paymentId = sanitizeId(`pay-${Date.now()}-${memberUid.slice(0, 6)}`);

  try {
    // Ensure a member record exists (pending if brand new) without ever activating membership
    if (!params.existingMember) {
      await createSelfMember(gymId, {
        id: sanitizeId(memberUid),
        uid: sanitizeId(memberUid),
        name: memberName,
        email: memberEmail,
        phone: memberPhone || "",
        planId: plan.id,
        planName: plan.name,
        status: "pending",
        qrToken: `TITAN-${memberUid.slice(0, 8)}-${Date.now().toString(36).toUpperCase()}`,
        referredByCode: params.referredByCode || "",
        goal: "Fitness",
      });
    }

    const batch = writeBatch(db);
    const hasScreenshot = Boolean(params.screenshot?.dataUrl);

    batch.set(doc(db, "gyms", gymId, "payments", paymentId), {
      id: paymentId,
      memberUid: sanitizeId(memberUid),
      memberName: clampStr(memberName, 120),
      planId: sanitizeId(plan.id),
      planName: clampStr(plan.name, 80),
      amount: clampNum(params.amount, 0, 1000000),
      originalAmount: clampNum(params.originalAmount, 0, 1000000),
      currency: clampStr(plan.currency || "INR", 10),
      method: clampStr(params.method || "UPI / QR", 40),
      referenceCode: clampStr(params.referenceCode || "", 120),
      receiptNumber: clampStr(`RCP-${Date.now().toString().slice(-6)}`, 60),
      discountApplied: clampStr(params.discountApplied || "", 120),
      ...(params.couponId ? { couponId: sanitizeCouponCode(params.couponId) } : {}),
      ...(params.couponCode ? { couponCode: sanitizeCouponCode(params.couponCode) } : {}),
      ...(params.couponDiscountAmount !== undefined
        ? { couponDiscountAmount: clampNum(params.couponDiscountAmount, 0, 1000000) }
        : {}),
      hasScreenshot,
      ...(hasScreenshot ? { proofId: paymentId } : {}),
      isRenewal: Boolean(params.isRenewal),
      status: "Pending",
      notes: clampStr(params.notes || "Submitted via customer checkout", 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.screenshot?.dataUrl) {
      batch.set(doc(db, "gyms", gymId, "paymentProofs", paymentId), {
        id: paymentId,
        paymentId,
        memberUid: sanitizeId(memberUid),
        memberName: clampStr(memberName, 120),
        screenshotDataUrl: clampStr(params.screenshot.dataUrl, 450000),
        mimeType: clampStr(params.screenshot.mimeType || "image/jpeg", 40),
        sizeBytes: clampNum(params.screenshot.sizeBytes, 1, 600000, 1000),
        createdAt: serverTimestamp(),
      });
    }

    if (params.couponId && params.couponCode) {
      const redemptionId = sanitizeId(`red-${paymentId}`);
      batch.set(doc(db, "gyms", gymId, "couponRedemptions", redemptionId), {
        id: redemptionId,
        couponId: sanitizeCouponCode(params.couponId),
        couponCode: sanitizeCouponCode(params.couponCode),
        memberUid: sanitizeId(memberUid),
        memberName: clampStr(memberName, 120),
        paymentId,
        planId: sanitizeId(plan.id),
        planName: clampStr(plan.name, 80),
        originalAmount: clampNum(params.originalAmount, 0, 1000000),
        discountAmount: clampNum(params.couponDiscountAmount ?? 0, 0, 1000000),
        finalAmount: clampNum(params.amount, 0, 1000000),
        status: "Pending",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    await updateUserProfileSummary(memberUid, {
      primaryGymId: gymId,
      joinedGymId: gymId,
      phone: memberPhone,
      email: memberEmail,
    }).catch(() => {});

    return { paymentId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/payments/${paymentId}`);
  }
}

export async function approvePaymentAndActivateMember(
  gymId: string,
  payment: GymPayment,
  durationDays: number,
  reviewer?: { uid: string; name: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const receiptNumber = payment.receiptNumber || `RCP-${Date.now().toString().slice(-6)}`;
    const reviewedAt = new Date().toISOString();
    batch.update(doc(db, "gyms", gymId, "payments", payment.id), {
      status: "Approved",
      receiptNumber: clampStr(receiptNumber, 60),
      reviewedByUid: sanitizeId(reviewer?.uid || auth.currentUser?.uid || "admin"),
      reviewedByName: clampStr(reviewer?.name || auth.currentUser?.displayName || "Admin", 120),
      reviewedAt,
      updatedAt: serverTimestamp(),
    });

    const memberRef = doc(db, "gyms", gymId, "members", payment.memberUid);
    const memberSnap = await getDoc(memberRef);
    const todayIso = formatDateISO(new Date());

    // Check for any pending referral tied to this member
    const refSnap = await getDocs(
      query(
        collection(db, "gyms", gymId, "referrals"),
        where("refereeUid", "==", payment.memberUid),
        where("status", "==", "PendingPayment"),
        limit(5)
      )
    );

    let refereeBonusDays = 0;
    for (const rDoc of refSnap.docs) {
      const refData = rDoc.data() as GymReferral;
      refereeBonusDays += refData.rewardDaysReferee;
      batch.update(rDoc.ref, {
        status: "Rewarded",
        updatedAt: serverTimestamp(),
      });

      const referrerRef = doc(db, "gyms", gymId, "members", refData.referrerUid);
      const referrerSnap = await getDoc(referrerRef);
      if (referrerSnap.exists()) {
        const referrerMember = referrerSnap.data() as GymMember;
        const nextReferrerExpiry = addDaysFromDateISO(
          referrerMember.expiryDate,
          refData.rewardDaysReferrer
        );
        batch.update(referrerRef, {
          status: "active",
          expiryDate: nextReferrerExpiry,
          updatedAt: serverTimestamp(),
        });
        const notifId = sanitizeId(`notif-ref-${refData.id}`);
        batch.set(doc(db, "gyms", gymId, "notifications", notifId), {
          id: notifId,
          memberUid: refData.referrerUid,
          title: "Referral Reward Unlocked!",
          body: `${refData.refereeName} activated their plan. +${refData.rewardDaysReferrer} free days added (new expiry: ${nextReferrerExpiry}).`,
          type: "reward",
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (memberSnap.exists()) {
      const existingMember = memberSnap.data() as GymMember;
      const isFitnessUpgrade =
        Boolean(payment.planId && payment.planId.startsWith("upgrade-")) ||
        Boolean(payment.notes && payment.notes.includes("FITNESS_UPGRADE:"));

      if (isFitnessUpgrade) {
        const upgradeTierId = payment.planId?.startsWith("upgrade-")
          ? payment.planId.slice(8)
          : payment.notes?.split("FITNESS_UPGRADE:")[1]?.trim() || payment.planId || "";
        const upgradeExpiry = addDaysFromDateISO(existingMember.upgradeExpiryDate, durationDays);
        batch.update(memberRef, {
          activeUpgradeTierId: clampStr(upgradeTierId, 128),
          activeUpgradeTierName: clampStr(payment.planName.replace(/^Upgrade:\s*/i, ""), 120),
          upgradeExpiryDate: upgradeExpiry,
          updatedAt: serverTimestamp(),
        });

        const upgradeNotifId = sanitizeId(`notif-upg-${payment.id}`);
        batch.set(doc(db, "gyms", gymId, "notifications", upgradeNotifId), {
          id: upgradeNotifId,
          memberUid: payment.memberUid,
          title: "Fitness Plan Upgrade Activated!",
          body: `Your ${payment.planName} payment (${receiptNumber}) is verified. Upgrade active until ${upgradeExpiry}.`,
          type: "reward",
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const expiryDate = addDaysFromDateISO(existingMember.expiryDate, durationDays + refereeBonusDays);
        batch.update(memberRef, {
          planId: clampStr(payment.planId || "", 128),
          planName: clampStr(payment.planName, 120),
          status: "active",
          startDate: existingMember.startDate || todayIso,
          expiryDate,
          updatedAt: serverTimestamp(),
        });

        const approvalNotifId = sanitizeId(`notif-pay-${payment.id}`);
        batch.set(doc(db, "gyms", gymId, "notifications", approvalNotifId), {
          id: approvalNotifId,
          memberUid: payment.memberUid,
          title: "Membership Payment Approved!",
          body: `Your ${payment.planName} payment (${receiptNumber}) is verified. Membership active until ${expiryDate}.`,
          type: "payment",
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Finalize coupon redemption & increment usage counters if coupon was attached
    if (payment.couponCode || payment.couponId) {
      const code = sanitizeCouponCode(payment.couponCode || payment.couponId || "");
      if (code) {
        const couponRef = doc(db, "gyms", gymId, "coupons", code);
        const couponSnap = await getDoc(couponRef);
        if (couponSnap.exists()) {
          batch.update(couponRef, {
            usedCount: increment(1),
            totalDiscountGiven: increment(clampNum(payment.couponDiscountAmount ?? 0, 0, 1000000)),
            updatedAt: serverTimestamp(),
          });
        }
        const redemptionRef = doc(db, "gyms", gymId, "couponRedemptions", sanitizeId(`red-${payment.id}`));
        const redemptionSnap = await getDoc(redemptionRef);
        if (redemptionSnap.exists()) {
          batch.update(redemptionRef, {
            status: "Applied",
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/payments/${payment.id}`);
  }
}

export async function rejectPaymentWithReason(
  gymId: string,
  payment: GymPayment,
  rejectionReason: string,
  reviewer?: { uid: string; name: string }
): Promise<void> {
  const cleanReason = clampStr(rejectionReason || "Payment proof could not be verified.", 400);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "gyms", gymId, "payments", payment.id), {
      status: "Rejected",
      rejectionReason: cleanReason,
      reviewedByUid: sanitizeId(reviewer?.uid || auth.currentUser?.uid || "admin"),
      reviewedByName: clampStr(reviewer?.name || auth.currentUser?.displayName || "Admin", 120),
      reviewedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });

    if (payment.couponCode || payment.couponId) {
      const redemptionRef = doc(db, "gyms", gymId, "couponRedemptions", sanitizeId(`red-${payment.id}`));
      const redemptionSnap = await getDoc(redemptionRef);
      if (redemptionSnap.exists()) {
        batch.update(redemptionRef, {
          status: "Rejected",
          updatedAt: serverTimestamp(),
        });
      }
    }

    const notifId = sanitizeId(`notif-rej-${payment.id}`);
    batch.set(doc(db, "gyms", gymId, "notifications", notifId), {
      id: notifId,
      memberUid: payment.memberUid,
      title: "Payment Proof Needs Resubmission",
      body: `Your payment for ${payment.planName} was rejected: "${cleanReason}". Please re-upload a clear screenshot from Checkout.`,
      type: "general",
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/payments/${payment.id}`);
  }
}

export async function refundPaymentRecord(
  gymId: string,
  payment: GymPayment,
  refundAmount: number,
  reviewer?: { uid: string; name: string },
  notes?: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "gyms", gymId, "payments", payment.id), {
      status: "Refunded",
      refundAmount: clampNum(refundAmount, 0, payment.amount),
      refundedAt: new Date().toISOString(),
      reviewedByUid: sanitizeId(reviewer?.uid || auth.currentUser?.uid || "admin"),
      reviewedByName: clampStr(reviewer?.name || auth.currentUser?.displayName || "Admin", 120),
      reviewedAt: new Date().toISOString(),
      ...(notes ? { notes: clampStr(notes, 400) } : {}),
      updatedAt: serverTimestamp(),
    });

    const redemptionRef = doc(db, "gyms", gymId, "couponRedemptions", sanitizeId(`red-${payment.id}`));
    const redemptionSnap = await getDoc(redemptionRef);
    if (redemptionSnap.exists()) {
      batch.update(redemptionRef, {
        status: "Refunded",
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/payments/${payment.id}`);
  }
}

export async function updatePaymentStatus(
  gymId: string,
  paymentId: string,
  status: GymPayment["status"],
  notes?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId, "payments", paymentId), {
      status,
      ...(notes !== undefined ? { notes: clampStr(notes, 400) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/payments/${paymentId}`);
  }
}

// ==================== COUPONS & DISCOUNTS ====================
export async function fetchGymCoupons(gymId: string): Promise<GymCoupon[]> {
  try {
    const snap = await getDocs(query(collection(db, "gyms", gymId, "coupons"), limit(150)));
    return snap.docs.map((d) => d.data() as GymCoupon);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/coupons`);
  }
}

export async function saveGymCoupon(
  gymId: string,
  coupon: Omit<GymCoupon, "createdAt" | "updatedAt">,
  isNew: boolean
): Promise<void> {
  const code = sanitizeCouponCode(coupon.code || coupon.id);
  if (code.length < 2) {
    throw new Error("Coupon code must be at least 2 alphanumeric characters.");
  }
  const ref = doc(db, "gyms", gymId, "coupons", code);
  try {
    const payload = {
      id: code,
      code,
      name: clampStr(coupon.name || code, 120),
      discountType: coupon.discountType === "fixed" ? "fixed" : "percent",
      discountValue: clampNum(
        coupon.discountValue,
        1,
        coupon.discountType === "fixed" ? 1000000 : 100,
        10
      ),
      ...(coupon.minPurchaseAmount !== undefined && coupon.minPurchaseAmount > 0
        ? { minPurchaseAmount: clampNum(coupon.minPurchaseAmount, 0, 1000000) }
        : {}),
      ...(coupon.expiryDate ? { expiryDate: clampStr(coupon.expiryDate, 40) } : {}),
      ...(coupon.maxRedemptions !== undefined && coupon.maxRedemptions > 0
        ? { maxRedemptions: clampNum(coupon.maxRedemptions, 1, 1000000) }
        : {}),
      ...(coupon.perCustomerLimit !== undefined && coupon.perCustomerLimit > 0
        ? { perCustomerLimit: clampNum(coupon.perCustomerLimit, 1, 1000) }
        : {}),
      usedCount: clampNum(coupon.usedCount ?? 0, 0, 1000000, 0),
      totalDiscountGiven: clampNum(coupon.totalDiscountGiven ?? 0, 0, 100000000, 0),
      planIds: (coupon.planIds || []).slice(0, 50).map((p) => sanitizeId(p)),
      active: Boolean(coupon.active),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      await setDoc(ref, {
        ...payload,
        createdAt: snap.exists() ? snap.data().createdAt || serverTimestamp() : serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/coupons/${code}`);
  }
}

export async function deleteGymCoupon(gymId: string, couponId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "coupons", sanitizeCouponCode(couponId)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/coupons/${couponId}`);
  }
}

export async function fetchCouponRedemptions(
  gymId: string,
  memberUid?: string
): Promise<CouponRedemption[]> {
  try {
    const q = memberUid
      ? query(
          collection(db, "gyms", gymId, "couponRedemptions"),
          where("memberUid", "==", memberUid),
          limit(100)
        )
      : query(collection(db, "gyms", gymId, "couponRedemptions"), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CouponRedemption);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/couponRedemptions`);
  }
}

export interface ServerCouponValidationResult {
  valid: boolean;
  error?: string;
  coupon?: {
    id: string;
    code: string;
    name: string;
    discountType: "percent" | "fixed";
    discountValue: number;
  };
  originalAmount?: number;
  discountAmount?: number;
  finalAmount?: number;
  currency?: string;
}

export async function validateCouponOnServer(params: {
  gymId: string;
  code: string;
  planId: string;
  amount: number;
}): Promise<ServerCouponValidationResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return { valid: false, error: "Please sign in to apply a coupon." };
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch("/api/validate-coupon", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      gymId: params.gymId,
      code: sanitizeCouponCode(params.code),
      planId: params.planId,
      amount: params.amount,
    }),
  });
  const data = (await res.json()) as ServerCouponValidationResult;
  if (!res.ok && !data.error) {
    return { valid: false, error: "Could not validate coupon." };
  }
  return data;
}

// ==================== BUSINESS EXPENSES (ADMIN / FINANCE ONLY) ====================
export async function fetchGymExpenses(gymId: string): Promise<GymExpense[]> {
  try {
    const snap = await getDocs(query(collection(db, "gyms", gymId, "expenses"), limit(300)));
    return snap.docs.map((d) => d.data() as GymExpense);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/expenses`);
  }
}

export async function saveGymExpense(
  gymId: string,
  expense: Omit<GymExpense, "createdAt" | "updatedAt">,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(expense.id);
  try {
    if (isNew) {
      await setDoc(doc(db, "gyms", gymId, "expenses", id), {
        id,
        title: clampStr(expense.title, 140),
        category: clampStr(expense.category || "Rent", 80),
        amount: clampNum(expense.amount, 0, 100000000, 0),
        currency: clampStr(expense.currency || "INR", 10),
        expenseDate: clampStr(expense.expenseDate || formatDateISO(new Date()), 20),
        status: expense.status === "Pending" ? "Pending" : "Paid",
        vendor: clampStr(expense.vendor || "", 120),
        notes: clampStr(expense.notes || "", 500),
        createdByUid: sanitizeId(expense.createdByUid),
        createdByName: clampStr(expense.createdByName || "Admin", 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, "gyms", gymId, "expenses", id), {
        title: clampStr(expense.title, 140),
        category: clampStr(expense.category || "Rent", 80),
        amount: clampNum(expense.amount, 0, 100000000, 0),
        currency: clampStr(expense.currency || "INR", 10),
        expenseDate: clampStr(expense.expenseDate || formatDateISO(new Date()), 20),
        status: expense.status === "Pending" ? "Pending" : "Paid",
        vendor: clampStr(expense.vendor || "", 120),
        notes: clampStr(expense.notes || "", 500),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/expenses/${id}`);
  }
}

export async function deleteGymExpense(gymId: string, expenseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "expenses", expenseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/expenses/${expenseId}`);
  }
}

// ==================== ATTENDANCE (VERIFIED STAFF SCANNER + AUDIT) ====================
export async function fetchAttendanceSettings(gymId: string): Promise<AttendanceSettings> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "attendanceSettings", "config"));
    return snap.exists()
      ? { ...DEFAULT_ATTENDANCE_SETTINGS, ...(snap.data() as Partial<AttendanceSettings>) }
      : DEFAULT_ATTENDANCE_SETTINGS;
  } catch {
    return DEFAULT_ATTENDANCE_SETTINGS;
  }
}

export async function saveAttendanceSettings(
  gymId: string,
  settings: AttendanceSettings
): Promise<void> {
  try {
    await setDoc(doc(db, "gyms", gymId, "attendanceSettings", "config"), {
      id: "config",
      branchName: clampStr(settings.branchName || "Main Branch", 120),
      qrRotationSeconds: clampNum(settings.qrRotationSeconds, 30, 600, 90),
      allowStaticTokenFallback: Boolean(settings.allowStaticTokenFallback),
      requireActiveMembership: Boolean(settings.requireActiveMembership),
      allowManualAdminOverride: Boolean(settings.allowManualAdminOverride),
      fingerprintSupportEnabled: Boolean(settings.fingerprintSupportEnabled),
      biometricProviderName: clampStr(settings.biometricProviderName || "", 120),
      biometricConsentRequired: Boolean(settings.biometricConsentRequired),
      deviceAdapterType: settings.deviceAdapterType === "qr_and_biometric" ? "qr_and_biometric" : "qr_only",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/attendanceSettings/config`);
  }
}

export async function fetchGymAttendance(gymId: string, memberUid?: string): Promise<AttendanceRecord[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "attendance"), where("memberUid", "==", memberUid), limit(365))
      : query(collection(db, "gyms", gymId, "attendance"), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AttendanceRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/attendance`);
  }
}

export async function fetchAttendanceAuditLogs(gymId: string): Promise<AttendanceAuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, "gyms", gymId, "attendanceAuditLogs"), limit(200)));
    return snap.docs.map((d) => d.data() as AttendanceAuditLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/attendanceAuditLogs`);
  }
}

export async function recordVerifiedScannerAttendance(params: {
  gymId: string;
  member: GymMember;
  scannerUid: string;
  scannerName: string;
  branchName: string;
  method: "qr" | "biometric_future";
  qrNonce?: string;
  requireActiveMembership?: boolean;
  awardPointsIfEnabled?: LoyaltyConfig | null;
}): Promise<AttendanceRecord> {
  const { gymId, member, scannerUid, scannerName, branchName, method, qrNonce, requireActiveMembership, awardPointsIfEnabled } = params;
  if (requireActiveMembership !== false) {
    if (member.status !== "active") {
      throw new Error(
        `Membership status is "${member.status.toUpperCase()}". Active membership is required for check-in.`
      );
    }
    if (member.expiryDate) {
      const todayKey = formatDateISO(new Date());
      if (member.expiryDate.slice(0, 10) < todayKey) {
        throw new Error(`Membership expired on ${member.expiryDate}. Please renew before check-in.`);
      }
    }
  }

  const cleanMemberUid = sanitizeId(member.uid || member.id);
  const dateKey = formatDateISO(new Date());
  const timestampISO = new Date().toISOString();
  const id = sanitizeId(`att-${cleanMemberUid}-${dateKey}`);
  const attRef = doc(db, "gyms", gymId, "attendance", id);

  try {
    const existingSnap = await getDoc(attRef);
    if (existingSnap.exists()) {
      throw new Error(`${member.name} already checked in today (${dateKey}). Duplicate daily attendance blocked.`);
    }

    const record: AttendanceRecord = {
      id,
      memberUid: cleanMemberUid,
      memberName: clampStr(member.name, 120),
      dateKey,
      timestampISO,
      branchName: clampStr(branchName || "Main Branch", 120),
      method,
      checkedInByUid: sanitizeId(scannerUid),
      scannerName: clampStr(scannerName || "Staff Scanner", 120),
      ...(qrNonce ? { qrNonce: clampStr(qrNonce, 128) } : {}),
    };

    const batch = writeBatch(db);
    batch.set(attRef, {
      ...record,
      createdAt: serverTimestamp(),
    });

    if (awardPointsIfEnabled?.pointsEnabled && (awardPointsIfEnabled.pointsPerVisit || 0) > 0) {
      const txId = sanitizeId(`pt-att-${cleanMemberUid}-${dateKey}`);
      batch.set(doc(db, "gyms", gymId, "pointsTransactions", txId), {
        id: txId,
        memberUid: cleanMemberUid,
        memberName: clampStr(member.name, 120),
        type: "earned_attendance",
        points: clampNum(awardPointsIfEnabled.pointsPerVisit, 1, 1000, 10),
        reason: `Verified ${method.toUpperCase()} attendance on ${dateKey} (${branchName || "Main Branch"})`,
        performedByUid: sanitizeId(scannerUid),
        performedByName: clampStr(scannerName || "Staff Scanner", 120),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return record;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes("already checked in") ||
        err.message.includes("Membership") ||
        err.message.includes("expired"))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/attendance/${id}`);
  }
}

export async function recordAdminAttendanceCorrection(params: {
  gymId: string;
  member: GymMember;
  dateKey: string;
  reason: string;
  branchName: string;
  adminUid: string;
  adminName: string;
  remove?: boolean;
}): Promise<void> {
  const cleanReason = clampStr(params.reason.trim(), 400);
  if (cleanReason.length < 3) {
    throw new Error("A mandatory reason (at least 3 characters) is required for manual attendance corrections.");
  }
  const cleanMemberUid = sanitizeId(params.member.uid || params.member.id);
  const dateKey = clampStr(params.dateKey || formatDateISO(new Date()), 20);
  const attId = sanitizeId(`att-${cleanMemberUid}-${dateKey}`);
  const logId = sanitizeId(`audit-${Date.now()}-${cleanMemberUid.slice(0, 6)}`);
  const attRef = doc(db, "gyms", params.gymId, "attendance", attId);

  try {
    const batch = writeBatch(db);
    if (params.remove) {
      batch.delete(attRef);
    } else {
      const existingSnap = await getDoc(attRef);
      if (existingSnap.exists()) {
        throw new Error(`Attendance already exists for ${params.member.name} on ${dateKey}.`);
      }
      batch.set(attRef, {
        id: attId,
        memberUid: cleanMemberUid,
        memberName: clampStr(params.member.name, 120),
        dateKey,
        timestampISO: new Date().toISOString(),
        branchName: clampStr(params.branchName || "Main Branch", 120),
        method: "manual_correction",
        checkedInByUid: sanitizeId(params.adminUid),
        scannerName: clampStr(params.adminName || "Admin", 120),
        correctionReason: cleanReason,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, "gyms", params.gymId, "attendanceAuditLogs", logId), {
      id: logId,
      memberUid: cleanMemberUid,
      memberName: clampStr(params.member.name, 120),
      action: params.remove ? "manual_remove" : "manual_add",
      dateKey,
      method: "manual_correction",
      reason: cleanReason,
      branchName: clampStr(params.branchName || "Main Branch", 120),
      performedByUid: sanitizeId(params.adminUid),
      performedByName: clampStr(params.adminName || "Admin", 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    if (err instanceof Error && err.message.includes("already exists")) throw err;
    handleFirestoreError(err, OperationType.WRITE, `gyms/${params.gymId}/attendance/${attId}`);
  }
}

export function computeAttendanceAnalytics(
  attendance: AttendanceRecord[],
  loyaltyConfig: LoyaltyConfig
) {
  const uniqueDayMap = new Map<string, AttendanceRecord>();
  for (const r of attendance) {
    if (r.dateKey && !uniqueDayMap.has(r.dateKey)) {
      uniqueDayMap.set(r.dateKey, r);
    }
  }
  const sortedDays = Array.from(uniqueDayMap.keys()).sort();
  const now = new Date();
  const todayKey = formatDateISO(now);
  const currentMonthKey = todayKey.slice(0, 7);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, "0")}`;

  const currentMonthVisits = sortedDays.filter((d) => d.startsWith(currentMonthKey)).length;
  const previousMonthVisits = sortedDays.filter((d) => d.startsWith(prevMonthKey)).length;

  // Consecutive daily streak ending today or yesterday
  let streakDays = 0;
  const daySet = new Set(sortedDays);
  const cursor = new Date(`${todayKey}T00:00:00Z`);
  if (!daySet.has(todayKey)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (daySet.has(cursor.toISOString().slice(0, 10))) {
    streakDays += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  // Strict 90-day challenge window (defaults to 90 distinct days in 90 days)
  const windowDays = loyaltyConfig.consistencyWindowDays || 90;
  const targetDays = loyaltyConfig.consistencyTargetVisits || 90;
  const startKey =
    loyaltyConfig.challengeStartDate && loyaltyConfig.challengeStartDate.trim()
      ? loyaltyConfig.challengeStartDate.trim().slice(0, 10)
      : formatDateISO(new Date(Date.now() - (windowDays - 1) * 86_400_000));
  const endKey =
    loyaltyConfig.challengeEndDate && loyaltyConfig.challengeEndDate.trim()
      ? loyaltyConfig.challengeEndDate.trim().slice(0, 10)
      : addDaysFromDateISO(startKey, windowDays - 1);

  const verifiedChallengeDays = sortedDays.filter(
    (d) =>
      d >= startKey &&
      d <= endKey &&
      (uniqueDayMap.get(d)?.method === "qr" ||
        uniqueDayMap.get(d)?.method === "manual_correction" ||
        uniqueDayMap.get(d)?.method === "biometric_future" ||
        uniqueDayMap.get(d)?.method === "manual")
  );

  const msRemaining = Math.max(
    0,
    new Date(`${endKey}T23:59:59Z`).getTime() - Date.now()
  );
  const challengeDaysRemaining = Math.ceil(msRemaining / 86_400_000);

  return {
    totalVisits: sortedDays.length,
    currentMonthVisits,
    previousMonthVisits,
    streakDays,
    uniqueDays: sortedDays,
    challengeStartKey: startKey,
    challengeEndKey: endKey,
    challengeCompletedDays: verifiedChallengeDays.length,
    challengeTargetDays: targetDays,
    challengeDaysRemaining,
    challengeProgressPercent: Math.min(
      100,
      Math.round((verifiedChallengeDays.length / Math.max(1, targetDays)) * 100)
    ),
  };
}

// ==================== LOYALTY CONFIG, POINTS LEDGER & 5 SYSTEMS ====================
export async function fetchLoyaltyConfig(gymId: string): Promise<LoyaltyConfig> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "loyalty", "config"));
    return snap.exists()
      ? { ...DEFAULT_LOYALTY_CONFIG, ...(snap.data() as Partial<LoyaltyConfig>) }
      : DEFAULT_LOYALTY_CONFIG;
  } catch {
    return DEFAULT_LOYALTY_CONFIG;
  }
}

export async function saveLoyaltyConfig(gymId: string, config: LoyaltyConfig): Promise<void> {
  try {
    await setDoc(doc(db, "gyms", gymId, "loyalty", "config"), {
      consistencyEnabled: Boolean(config.consistencyEnabled),
      consistencyTargetVisits: clampNum(config.consistencyTargetVisits, 1, 365, 90),
      consistencyWindowDays: clampNum(config.consistencyWindowDays, 7, 365, 90),
      consistencyRewardDays: clampNum(config.consistencyRewardDays, 0, 365, 0),
      challengeStartDate: clampStr(config.challengeStartDate || "", 40),
      challengeEndDate: clampStr(config.challengeEndDate || "", 40),
      challengeRewardType: config.challengeRewardType || "none",
      challengeRewardValue: clampNum(config.challengeRewardValue ?? 0, 0, 100000, 0),
      challengeEligibility: config.challengeEligibility || "active_paid",
      challengeMaxParticipants: clampNum(config.challengeMaxParticipants ?? 100, 0, 100000, 100),
      challengeRewardExpiryDays: clampNum(config.challengeRewardExpiryDays ?? 30, 1, 365, 30),
      referralEnabled: Boolean(config.referralEnabled),
      referralRewardDaysReferrer: clampNum(config.referralRewardDaysReferrer, 0, 365, 0),
      referralRewardDaysReferee: clampNum(config.referralRewardDaysReferee, 0, 365, 0),
      comebackEnabled: Boolean(config.comebackEnabled),
      comebackDiscountPercent: clampNum(config.comebackDiscountPercent, 0, 100, 0),
      comebackPromoCode: clampStr(config.comebackPromoCode || "COMEBACK", 40),
      comebackInactiveDays: clampNum(config.comebackInactiveDays, 3, 365, 14),
      buddyEnabled: Boolean(config.buddyEnabled),
      buddyDiscountPercent: clampNum(config.buddyDiscountPercent, 0, 100, 0),
      buddyTitle: clampStr(config.buddyTitle || "Workout Partner Duo Pass", 100),
      streakEnabled: Boolean(config.streakEnabled),
      monthlyTargetVisits: clampNum(config.monthlyTargetVisits, 1, 31, 20),
      pointsEnabled: Boolean(config.pointsEnabled),
      pointsPerVisit: clampNum(config.pointsPerVisit, 0, 1000, 10),
      monthlyBonusPoints: clampNum(config.monthlyBonusPoints, 0, 10000, 0),
      pointsForReferral: clampNum(config.pointsForReferral ?? 50, 0, 10000, 50),
      pointsForActivity: clampNum(config.pointsForActivity ?? 20, 0, 10000, 20),
      pointsRedemptionValue: clampNum(config.pointsRedemptionValue ?? 1, 0, 10000, 1),
      minRedemptionThreshold: clampNum(config.minRedemptionThreshold ?? 100, 0, 100000, 100),
      pointsExpiryDays: clampNum(config.pointsExpiryDays ?? 180, 1, 3650, 180),
      rewardCatalog: (config.rewardCatalog || []).slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/loyalty/config`);
  }
}

export async function fetchPointsTransactions(
  gymId: string,
  memberUid?: string
): Promise<PointsTransaction[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "pointsTransactions"), where("memberUid", "==", memberUid), limit(200))
      : query(collection(db, "gyms", gymId, "pointsTransactions"), limit(400));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PointsTransaction);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/pointsTransactions`);
  }
}

export async function adjustMemberPointsByAdmin(params: {
  gymId: string;
  memberUid: string;
  memberName: string;
  deltaPoints: number;
  reason: string;
  adminUid: string;
  adminName: string;
}): Promise<void> {
  const reason = clampStr(params.reason.trim(), 300);
  if (reason.length < 2) {
    throw new Error("A reason is required to adjust member reward points.");
  }
  if (!Number.isFinite(params.deltaPoints) || params.deltaPoints === 0) {
    throw new Error("Points adjustment must be non-zero.");
  }
  const id = sanitizeId(`pt-adm-${Date.now()}-${params.memberUid.slice(0, 6)}`);
  try {
    await setDoc(doc(db, "gyms", params.gymId, "pointsTransactions", id), {
      id,
      memberUid: sanitizeId(params.memberUid),
      memberName: clampStr(params.memberName, 120),
      type: params.deltaPoints > 0 ? "admin_add" : "admin_deduct",
      points: clampNum(params.deltaPoints, -100000, 100000, 0),
      reason,
      performedByUid: sanitizeId(params.adminUid),
      performedByName: clampStr(params.adminName || "Admin", 120),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${params.gymId}/pointsTransactions/${id}`);
  }
}

export async function fetchLoyaltyClaims(gymId: string, memberUid?: string): Promise<LoyaltyClaim[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "loyaltyClaims"), where("memberUid", "==", memberUid), limit(50))
      : query(collection(db, "gyms", gymId, "loyaltyClaims"), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LoyaltyClaim);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/loyaltyClaims`);
  }
}

export async function submitLoyaltyClaim(
  gymId: string,
  params: Omit<LoyaltyClaim, "id" | "status" | "createdAt" | "updatedAt">
): Promise<void> {
  const cleanMemberUid = sanitizeId(params.memberUid);
  const cleanCycle = sanitizeId(params.cycleKey);
  const id = sanitizeId(`claim-${params.type}-${cleanMemberUid}-${cleanCycle}`);
  const claimRef = doc(db, "gyms", gymId, "loyaltyClaims", id);
  try {
    const existing = await getDoc(claimRef);
    if (existing.exists()) {
      throw new Error("You have already submitted a claim for this reward cycle.");
    }
    await setDoc(claimRef, {
      id,
      memberUid: cleanMemberUid,
      memberName: clampStr(params.memberName, 120),
      type: params.type,
      cycleKey: cleanCycle,
      qualifyingVisits: clampNum(params.qualifyingVisits, 1, 500, 1),
      rewardDays: clampNum(params.rewardDays, 0, 365, 0),
      bonusPoints: clampNum(params.bonusPoints, 0, 50000, 0),
      status: "Pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes("already submitted")) throw err;
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/loyaltyClaims/${id}`);
  }
}

export async function resolveLoyaltyClaim(
  gymId: string,
  claim: LoyaltyClaim,
  approve: boolean
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "gyms", gymId, "loyaltyClaims", claim.id), {
      status: approve ? "Approved" : "Rejected",
      updatedAt: serverTimestamp(),
    });

    if (approve && claim.rewardDays > 0) {
      const memberRef = doc(db, "gyms", gymId, "members", claim.memberUid);
      const memberSnap = await getDoc(memberRef);
      if (memberSnap.exists()) {
        const m = memberSnap.data() as GymMember;
        const nextExpiry = addDaysFromDateISO(m.expiryDate, claim.rewardDays);
        batch.update(memberRef, {
          status: "active",
          expiryDate: nextExpiry,
          updatedAt: serverTimestamp(),
        });
        const notifId = sanitizeId(`notif-claim-${claim.id}`);
        batch.set(doc(db, "gyms", gymId, "notifications", notifId), {
          id: notifId,
          memberUid: claim.memberUid,
          title: "Consistency Reward Approved!",
          body: `+${claim.rewardDays} free days were added to your membership (new expiry: ${nextExpiry}).`,
          type: "reward",
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (approve && claim.bonusPoints > 0) {
      const notifId = sanitizeId(`notif-streak-${claim.id}`);
      batch.set(doc(db, "gyms", gymId, "notifications", notifId), {
        id: notifId,
        memberUid: claim.memberUid,
        title: "Monthly Streak Bonus Credited!",
        body: `+${claim.bonusPoints} bonus reward points approved for cycle ${claim.cycleKey}.`,
        type: "reward",
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/loyaltyClaims/${claim.id}`);
  }
}

// Referrals
export async function lookupReferralCode(
  gymId: string,
  code: string
): Promise<{ code: string; referrerUid: string; referrerName: string } | null> {
  const cleanCode = sanitizeId(code.trim().toUpperCase());
  if (!cleanCode) return null;
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "referralCodes", cleanCode));
    return snap.exists()
      ? (snap.data() as { code: string; referrerUid: string; referrerName: string })
      : null;
  } catch {
    return null;
  }
}

export async function fetchGymReferrals(gymId: string, memberUid?: string): Promise<GymReferral[]> {
  try {
    if (!memberUid) {
      const snap = await getDocs(query(collection(db, "gyms", gymId, "referrals"), limit(150)));
      return snap.docs.map((d) => d.data() as GymReferral);
    }
    const [asReferrer, asReferee] = await Promise.all([
      getDocs(query(collection(db, "gyms", gymId, "referrals"), where("referrerUid", "==", memberUid), limit(50))),
      getDocs(query(collection(db, "gyms", gymId, "referrals"), where("refereeUid", "==", memberUid), limit(20))),
    ]);
    const map = new Map<string, GymReferral>();
    for (const d of asReferrer.docs) map.set(d.id, d.data() as GymReferral);
    for (const d of asReferee.docs) map.set(d.id, d.data() as GymReferral);
    return Array.from(map.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/referrals`);
  }
}

export async function createReferralRecord(
  gymId: string,
  params: Omit<GymReferral, "id" | "status" | "createdAt" | "updatedAt">
): Promise<void> {
  const id = sanitizeId(`ref-${params.referrerUid}-${params.refereeUid}`);
  try {
    await setDoc(doc(db, "gyms", gymId, "referrals", id), {
      id,
      referrerUid: sanitizeId(params.referrerUid),
      referrerName: clampStr(params.referrerName, 120),
      refereeUid: sanitizeId(params.refereeUid),
      refereeName: clampStr(params.refereeName, 120),
      referralCode: clampStr(params.referralCode, 40),
      rewardDaysReferrer: clampNum(params.rewardDaysReferrer, 0, 365, 15),
      rewardDaysReferee: clampNum(params.rewardDaysReferee, 0, 365, 10),
      status: "PendingPayment",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/referrals/${id}`);
  }
}

// Buddy Pairs
export async function fetchBuddyPairs(gymId: string, memberUid?: string): Promise<BuddyPair[]> {
  try {
    if (!memberUid) {
      const snap = await getDocs(query(collection(db, "gyms", gymId, "buddyPairs"), limit(100)));
      return snap.docs.map((d) => d.data() as BuddyPair);
    }
    const [asM1, asM2] = await Promise.all([
      getDocs(query(collection(db, "gyms", gymId, "buddyPairs"), where("member1Uid", "==", memberUid), limit(20))),
      getDocs(query(collection(db, "gyms", gymId, "buddyPairs"), where("member2Uid", "==", memberUid), limit(20))),
    ]);
    const map = new Map<string, BuddyPair>();
    for (const d of asM1.docs) map.set(d.id, d.data() as BuddyPair);
    for (const d of asM2.docs) map.set(d.id, d.data() as BuddyPair);
    return Array.from(map.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/buddyPairs`);
  }
}

export async function createBuddyPair(
  gymId: string,
  params: {
    member1Uid: string;
    member1Name: string;
    member2Email?: string;
    planName: string;
    discountPercent: number;
  }
): Promise<BuddyPair> {
  const pairCode = sanitizeId(generateShortCode("BUD", 5));
  const id = sanitizeId(`buddy-${pairCode}`);
  const pair: BuddyPair = {
    id,
    pairCode,
    member1Uid: sanitizeId(params.member1Uid),
    member1Name: clampStr(params.member1Name, 120),
    member2Email: clampStr(params.member2Email || "", 200),
    planName: clampStr(params.planName, 80),
    discountPercent: clampNum(params.discountPercent, 0, 100, 20),
    status: "PendingPartner",
  };
  try {
    await setDoc(doc(db, "gyms", gymId, "buddyPairs", id), {
      ...pair,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return pair;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/buddyPairs/${id}`);
  }
}

export async function joinBuddyPairByCode(
  gymId: string,
  pairCode: string,
  member2Uid: string,
  member2Name: string
): Promise<BuddyPair> {
  const cleanCode = sanitizeId(pairCode.trim().toUpperCase());
  const id = cleanCode.startsWith("BUDDY-") ? cleanCode : sanitizeId(`buddy-${cleanCode}`);
  const pairRef = doc(db, "gyms", gymId, "buddyPairs", id);
  try {
    const snap = await getDoc(pairRef);
    if (!snap.exists()) {
      throw new Error("Buddy invite code not found.");
    }
    const pair = snap.data() as BuddyPair;
    if (pair.status !== "PendingPartner") {
      throw new Error("This buddy pass already has two partners.");
    }
    if (pair.member1Uid === member2Uid) {
      throw new Error("You cannot join your own buddy invite as partner.");
    }
    await updateDoc(pairRef, {
      member2Uid: sanitizeId(member2Uid),
      member2Name: clampStr(member2Name, 120),
      status: "Active",
      updatedAt: serverTimestamp(),
    });
    return { ...pair, member2Uid, member2Name, status: "Active" };
  } catch (err) {
    if (err instanceof Error && (err.message.includes("Buddy") || err.message.includes("partner"))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/buddyPairs/${id}`);
  }
}

export async function updateBuddyPairStatus(
  gymId: string,
  pairId: string,
  status: BuddyPair["status"]
): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId, "buddyPairs", pairId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/buddyPairs/${pairId}`);
  }
}

// Reward Redemptions & Deterministic Points Computation
export function computeMemberPointsSummary(
  attendanceCount: number,
  pointsPerVisit: number,
  approvedStreakClaims: LoyaltyClaim[],
  redemptions: RewardRedemption[],
  ledgerTransactions: PointsTransaction[] = []
): { earned: number; spent: number; available: number } {
  const visitPoints = attendanceCount * pointsPerVisit;
  const attendanceLedgerPoints = ledgerTransactions
    .filter((t) => t.type === "earned_attendance")
    .reduce((acc, t) => acc + Math.max(0, t.points || 0), 0);
  const otherEarnedLedger = ledgerTransactions
    .filter((t) => t.type === "admin_add" || t.type === "earned_referral" || t.type === "earned_activity")
    .reduce((acc, t) => acc + Math.max(0, t.points || 0), 0);
  const bonusPoints = approvedStreakClaims
    .filter((c) => c.status === "Approved")
    .reduce((acc, c) => acc + (c.bonusPoints || 0), 0);

  const earned = Math.max(visitPoints, attendanceLedgerPoints) + bonusPoints + otherEarnedLedger;
  const redemptionSpent = redemptions
    .filter((r) => r.status === "Pending" || r.status === "Fulfilled")
    .reduce((acc, r) => acc + (r.pointsCost || 0), 0);
  const ledgerDeducted = ledgerTransactions
    .filter((t) => t.type === "admin_deduct" || t.type === "expired")
    .reduce((acc, t) => acc + Math.abs(t.points || 0), 0);
  const spent = redemptionSpent + ledgerDeducted;
  return {
    earned,
    spent,
    available: Math.max(0, earned - spent),
  };
}

export async function fetchRewardRedemptions(
  gymId: string,
  memberUid?: string
): Promise<RewardRedemption[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "rewardRedemptions"), where("memberUid", "==", memberUid), limit(50))
      : query(collection(db, "gyms", gymId, "rewardRedemptions"), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RewardRedemption);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/rewardRedemptions`);
  }
}

export async function requestRewardRedemption(
  gymId: string,
  params: Omit<RewardRedemption, "id" | "status" | "createdAt" | "updatedAt">
): Promise<void> {
  const id = sanitizeId(`red-${params.memberUid}-${Date.now()}`);
  try {
    await setDoc(doc(db, "gyms", gymId, "rewardRedemptions", id), {
      id,
      memberUid: sanitizeId(params.memberUid),
      memberName: clampStr(params.memberName, 120),
      rewardId: clampStr(params.rewardId, 80),
      rewardTitle: clampStr(params.rewardTitle, 140),
      pointsCost: clampNum(params.pointsCost, 1, 100000, 100),
      extensionDays: clampNum(params.extensionDays, 0, 365, 0),
      status: "Pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/rewardRedemptions/${id}`);
  }
}

export async function resolveRewardRedemption(
  gymId: string,
  redemption: RewardRedemption,
  fulfill: boolean
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "gyms", gymId, "rewardRedemptions", redemption.id), {
      status: fulfill ? "Fulfilled" : "Rejected",
      updatedAt: serverTimestamp(),
    });

    if (fulfill) {
      let bodyText = `Your reward "${redemption.rewardTitle}" has been fulfilled.`;
      if (redemption.extensionDays > 0) {
        const memberRef = doc(db, "gyms", gymId, "members", redemption.memberUid);
        const mSnap = await getDoc(memberRef);
        if (mSnap.exists()) {
          const m = mSnap.data() as GymMember;
          const nextExpiry = addDaysFromDateISO(m.expiryDate, redemption.extensionDays);
          batch.update(memberRef, {
            status: "active",
            expiryDate: nextExpiry,
            updatedAt: serverTimestamp(),
          });
          bodyText += ` +${redemption.extensionDays} free days added (new expiry: ${nextExpiry}).`;
        }
      }
      const notifId = sanitizeId(`notif-red-${redemption.id}`);
      batch.set(doc(db, "gyms", gymId, "notifications", notifId), {
        id: notifId,
        memberUid: redemption.memberUid,
        title: "Reward Redeemed!",
        body: bodyText,
        type: "reward",
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/rewardRedemptions/${redemption.id}`);
  }
}

// Member Notifications
export async function fetchMemberNotifications(
  gymId: string,
  memberUid?: string
): Promise<MemberNotification[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "notifications"), where("memberUid", "==", memberUid), limit(50))
      : query(collection(db, "gyms", gymId, "notifications"), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MemberNotification);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/notifications`);
  }
}

export async function sendMemberNotification(
  gymId: string,
  notif: Omit<MemberNotification, "id" | "read" | "createdAt" | "updatedAt">
): Promise<void> {
  const id = sanitizeId(`notif-${notif.memberUid}-${Date.now()}`);
  try {
    await setDoc(doc(db, "gyms", gymId, "notifications", id), {
      id,
      memberUid: sanitizeId(notif.memberUid),
      title: clampStr(notif.title, 140),
      body: clampStr(notif.body, 600),
      type: notif.type,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/notifications/${id}`);
  }
}

export async function markNotificationRead(gymId: string, notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId, "notifications", notifId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/notifications/${notifId}`);
  }
}

// ==================== WORKOUTS & DIETS ====================
export async function fetchGymWorkouts(gymId: string, memberUid?: string): Promise<WorkoutPlan[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "workouts"), where("memberUid", "==", memberUid), limit(50))
      : query(collection(db, "gyms", gymId, "workouts"), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WorkoutPlan);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/workouts`);
  }
}

export async function saveWorkoutPlan(
  gymId: string,
  plan: Omit<WorkoutPlan, "createdAt" | "updatedAt">,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(plan.id);
  try {
    if (isNew) {
      await setDoc(doc(db, "gyms", gymId, "workouts", id), {
        id,
        title: clampStr(plan.title, 120),
        goal: clampStr(plan.goal || "", 100),
        memberUid: clampStr(plan.memberUid || "", 128),
        trainerUid: sanitizeId(plan.trainerUid),
        exercises: plan.exercises.slice(0, 30),
        notes: clampStr(plan.notes || "", 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, "gyms", gymId, "workouts", id), {
        title: clampStr(plan.title, 120),
        goal: clampStr(plan.goal || "", 100),
        memberUid: clampStr(plan.memberUid || "", 128),
        trainerUid: sanitizeId(plan.trainerUid),
        exercises: plan.exercises.slice(0, 30),
        notes: clampStr(plan.notes || "", 1000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/workouts/${id}`);
  }
}

export async function deleteWorkoutPlan(gymId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "workouts", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/workouts/${id}`);
  }
}

export async function fetchGymDiets(gymId: string, memberUid?: string): Promise<DietPlan[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "diets"), where("memberUid", "==", memberUid), limit(50))
      : query(collection(db, "gyms", gymId, "diets"), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DietPlan);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/diets`);
  }
}

export async function saveDietPlan(
  gymId: string,
  plan: Omit<DietPlan, "createdAt" | "updatedAt">,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(plan.id);
  try {
    if (isNew) {
      await setDoc(doc(db, "gyms", gymId, "diets", id), {
        id,
        title: clampStr(plan.title, 120),
        caloriesTarget: clampNum(plan.caloriesTarget ?? 2200, 0, 15000),
        proteinGrams: clampNum(plan.proteinGrams ?? 150, 0, 1000),
        memberUid: clampStr(plan.memberUid || "", 128),
        trainerUid: sanitizeId(plan.trainerUid),
        meals: plan.meals.slice(0, 20),
        notes: clampStr(plan.notes || "", 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, "gyms", gymId, "diets", id), {
        title: clampStr(plan.title, 120),
        caloriesTarget: clampNum(plan.caloriesTarget ?? 2200, 0, 15000),
        proteinGrams: clampNum(plan.proteinGrams ?? 150, 0, 1000),
        memberUid: clampStr(plan.memberUid || "", 128),
        trainerUid: sanitizeId(plan.trainerUid),
        meals: plan.meals.slice(0, 20),
        notes: clampStr(plan.notes || "", 1000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/diets/${id}`);
  }
}

export async function deleteDietPlan(gymId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "diets", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/diets/${id}`);
  }
}

// ==================== PROGRESS & TASKS ====================
export async function fetchMemberProgressTasks(
  gymId: string,
  memberUid?: string
): Promise<MemberProgressTask[]> {
  try {
    const q = memberUid
      ? query(collection(db, "gyms", gymId, "progress"), where("memberUid", "==", memberUid), limit(50))
      : query(collection(db, "gyms", gymId, "progress"), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MemberProgressTask);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/progress`);
  }
}

export async function saveProgressTask(
  gymId: string,
  item: Omit<MemberProgressTask, "createdAt" | "updatedAt">,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(item.id);
  try {
    if (isNew) {
      await setDoc(doc(db, "gyms", gymId, "progress", id), {
        id,
        memberUid: sanitizeId(item.memberUid),
        trainerUid: sanitizeId(item.trainerUid),
        taskTitle: clampStr(item.taskTitle, 160),
        taskDone: Boolean(item.taskDone),
        weightKg: clampNum(item.weightKg ?? 0, 0, 500),
        notes: clampStr(item.notes || "", 600),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, "gyms", gymId, "progress", id), {
        taskTitle: clampStr(item.taskTitle, 160),
        taskDone: Boolean(item.taskDone),
        weightKg: clampNum(item.weightKg ?? 0, 0, 500),
        notes: clampStr(item.notes || "", 600),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/progress/${id}`);
  }
}

export async function toggleProgressTaskDone(gymId: string, id: string, taskDone: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId, "progress", id), {
      taskDone,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/progress/${id}`);
  }
}

// ==================== ENQUIRIES & ANNOUNCEMENTS ====================
export async function submitPublicEnquiry(
  gymId: string,
  enquiry: { name: string; email: string; phone?: string; interestedPlan?: string; message?: string }
): Promise<void> {
  const id = sanitizeId(`enq-${Date.now()}`);
  try {
    await setDoc(doc(db, "gyms", gymId, "enquiries", id), {
      id,
      name: clampStr(enquiry.name, 120),
      email: clampStr(enquiry.email, 200),
      phone: clampStr(enquiry.phone || "", 40),
      interestedPlan: clampStr(enquiry.interestedPlan || "", 80),
      message: clampStr(enquiry.message || "", 1000),
      status: "New",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/enquiries/${id}`);
  }
}

export async function fetchGymEnquiries(gymId: string): Promise<GymEnquiry[]> {
  try {
    const snap = await getDocs(query(collection(db, "gyms", gymId, "enquiries"), limit(150)));
    return snap.docs.map((d) => d.data() as GymEnquiry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/enquiries`);
  }
}

export async function updateEnquiryStatus(
  gymId: string,
  id: string,
  status: GymEnquiry["status"]
): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId, "enquiries", id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/enquiries/${id}`);
  }
}

export async function fetchGymAnnouncements(
  gymId: string,
  forMemberOnly = false
): Promise<GymAnnouncement[]> {
  try {
    const q = forMemberOnly
      ? query(
          collection(db, "gyms", gymId, "announcements"),
          where("audience", "in", ["all", "members"]),
          limit(30)
        )
      : query(collection(db, "gyms", gymId, "announcements"), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GymAnnouncement);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/announcements`);
  }
}

export async function createGymAnnouncement(
  gymId: string,
  announcement: Omit<GymAnnouncement, "id" | "createdAt">
): Promise<void> {
  const id = sanitizeId(`ann-${Date.now()}`);
  try {
    await setDoc(doc(db, "gyms", gymId, "announcements", id), {
      id,
      title: clampStr(announcement.title, 140),
      body: clampStr(announcement.body, 1000),
      audience: announcement.audience,
      authorUid: sanitizeId(announcement.authorUid),
      authorName: clampStr(announcement.authorName || "", 120),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/announcements/${id}`);
  }
}

export async function deleteGymAnnouncement(gymId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "announcements", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/announcements/${id}`);
  }
}

// ==================== FITNESS UPGRADE TIERS ====================
export async function fetchFitnessUpgradeTiers(
  gymId: string,
  includeInactive = false
): Promise<FitnessUpgradeTier[]> {
  try {
    const q = includeInactive
      ? query(collection(db, "gyms", gymId, "fitnessUpgradeTiers"), limit(30))
      : query(
          collection(db, "gyms", gymId, "fitnessUpgradeTiers"),
          where("active", "==", true),
          limit(30)
        );
    const snap = await getDocs(q);
    if (snap.empty) return DEFAULT_FIT_UPGRADE_TIERS;
    return snap.docs
      .map((d) => d.data() as FitnessUpgradeTier)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch {
    return DEFAULT_FIT_UPGRADE_TIERS;
  }
}

export async function saveFitnessUpgradeTier(
  gymId: string,
  tier: Omit<FitnessUpgradeTier, "updatedAt">
): Promise<void> {
  const id = sanitizeId(tier.id);
  try {
    await setDoc(doc(db, "gyms", gymId, "fitnessUpgradeTiers", id), {
      id,
      name: clampStr(tier.name, 100),
      tagline: clampStr(tier.tagline || "", 180),
      price: clampNum(tier.price, 0, 1000000, 0),
      currency: clampStr(tier.currency || "INR", 10),
      durationDays: clampNum(tier.durationDays, 1, 3650, 30),
      features: (tier.features || []).slice(0, 20),
      limitations: (tier.limitations || []).slice(0, 20),
      aiEnabled: Boolean(tier.aiEnabled),
      trainerMonitoringEnabled: Boolean(tier.trainerMonitoringEnabled),
      recommended: Boolean(tier.recommended),
      active: Boolean(tier.active),
      order: clampNum(tier.order ?? 0, 0, 100, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/fitnessUpgradeTiers/${id}`);
  }
}

export async function deleteFitnessUpgradeTier(gymId: string, tierId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "fitnessUpgradeTiers", tierId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/fitnessUpgradeTiers/${tierId}`);
  }
}

// ==================== OWNER-ONLY PRIVATE MEMBER HEALTH NOTES ====================
export async function fetchPrivateHealthNotes(
  gymId: string,
  memberUid: string
): Promise<MemberPrivateHealthNote[]> {
  try {
    const snap = await getDocs(
      query(collection(db, "gyms", gymId, "members", memberUid, "privateHealth"), limit(30))
    );
    return snap.docs.map((d) => d.data() as MemberPrivateHealthNote);
  } catch {
    return [];
  }
}

export async function savePrivateHealthNote(
  gymId: string,
  memberUid: string,
  note: Omit<MemberPrivateHealthNote, "id" | "createdAt">
): Promise<MemberPrivateHealthNote> {
  const id = sanitizeId(`phn-${Date.now()}`);
  const payload = {
    id,
    memberUid: sanitizeId(memberUid),
    injuryDescription: clampStr(note.injuryDescription, 1500),
    ...(note.photoDataUrl ? { photoDataUrl: clampStr(note.photoDataUrl, 450000) } : {}),
    consentAccepted: true as const,
    consentAt: clampStr(note.consentAt || new Date().toISOString(), 60),
    ...(note.aiGuidanceSummary ? { aiGuidanceSummary: clampStr(note.aiGuidanceSummary, 3000) } : {}),
  };
  try {
    await setDoc(doc(db, "gyms", gymId, "members", memberUid, "privateHealth", id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/members/${memberUid}/privateHealth/${id}`);
  }
}

export async function deletePrivateHealthNote(
  gymId: string,
  memberUid: string,
  noteId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "members", memberUid, "privateHealth", noteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/members/${memberUid}/privateHealth/${noteId}`);
  }
}

// ==================== NOTIFICATION AUTOMATION & AI SETTINGS ====================
export async function fetchGymNotificationConfig(gymId: string): Promise<GymNotificationConfig> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "notificationConfig", "settings"));
    return snap.exists()
      ? { ...DEFAULT_NOTIFICATION_CONFIG, ...(snap.data() as Partial<GymNotificationConfig>) }
      : DEFAULT_NOTIFICATION_CONFIG;
  } catch {
    return DEFAULT_NOTIFICATION_CONFIG;
  }
}

export async function saveGymNotificationConfig(
  gymId: string,
  cfg: GymNotificationConfig
): Promise<void> {
  try {
    await setDoc(doc(db, "gyms", gymId, "notificationConfig", "settings"), {
      id: "settings",
      expiry30d: cfg.expiry30d,
      expiry7d: cfg.expiry7d,
      expiry1d: cfg.expiry1d,
      pendingPayment: cfg.pendingPayment,
      recentlyExpired: cfg.recentlyExpired,
      newRegistration: cfg.newRegistration,
      lowAttendance: cfg.lowAttendance,
      rewardEligibility: cfg.rewardEligibility,
      newEnquiry: cfg.newEnquiry,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/notificationConfig/settings`);
  }
}

export async function fetchGymAiSettings(gymId: string): Promise<GymAiSettings> {
  try {
    const snap = await getDoc(doc(db, "gyms", gymId, "aiSettings", "config"));
    return snap.exists()
      ? { ...DEFAULT_AI_SETTINGS, ...(snap.data() as Partial<GymAiSettings>) }
      : DEFAULT_AI_SETTINGS;
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export async function saveGymAiSettings(gymId: string, settings: GymAiSettings): Promise<void> {
  try {
    await setDoc(doc(db, "gyms", gymId, "aiSettings", "config"), {
      id: "config",
      memberAiEnabled: Boolean(settings.memberAiEnabled),
      allowInjuryImageUploads: Boolean(settings.allowInjuryImageUploads),
      memberAiDailyLimit: clampNum(settings.memberAiDailyLimit, 1, 500, 25),
      adminAiEnabled: Boolean(settings.adminAiEnabled),
      adminAiAllowedRoles: (settings.adminAiAllowedRoles || ["gym_admin", "manager"]).slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/aiSettings/config`);
  }
}

export async function runNotificationAutomationScan(params: {
  gymId: string;
  config: GymNotificationConfig;
  members: GymMember[];
  payments: GymPayment[];
  attendance: AttendanceRecord[];
  loyaltyConfig: LoyaltyConfig;
}): Promise<{ dispatched: number; breakdown: Record<string, number> }> {
  const { gymId, config, members, payments, attendance, loyaltyConfig } = params;
  const todayKey = formatDateISO(new Date());
  const todayMs = new Date(`${todayKey}T00:00:00Z`).getTime();
  const dayMs = 86_400_000;

  const breakdown: Record<string, number> = {
    expiry: 0,
    pendingPayment: 0,
    lowAttendance: 0,
    rewardEligibility: 0,
  };

  const batch = writeBatch(db);
  let dispatched = 0;

  const queueNotif = (
    uniqueKey: string,
    memberUid: string,
    title: string,
    body: string,
    type: MemberNotification["type"],
    bucket: string
  ) => {
    if (dispatched >= 60) return;
    const id = sanitizeId(`auto-${uniqueKey}-${todayKey}`);
    batch.set(doc(db, "gyms", gymId, "notifications", id), {
      id,
      memberUid: sanitizeId(memberUid),
      title: clampStr(title, 140),
      body: clampStr(body, 600),
      type,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    dispatched += 1;
    breakdown[bucket] = (breakdown[bucket] || 0) + 1;
  };

  // Last visit lookup
  const lastVisitByUid = new Map<string, string>();
  const visitsByUid = new Map<string, number>();
  for (const a of attendance) {
    const prev = lastVisitByUid.get(a.memberUid) || "";
    if (a.dateKey > prev) lastVisitByUid.set(a.memberUid, a.dateKey);
    visitsByUid.set(a.memberUid, (visitsByUid.get(a.memberUid) || 0) + 1);
  }

  for (const m of members) {
    if (m.expiryDate && m.status === "active") {
      const diffDays = Math.ceil(
        (new Date(`${m.expiryDate.slice(0, 10)}T00:00:00Z`).getTime() - todayMs) / dayMs
      );
      if (config.expiry1d.enabled && diffDays === 1) {
        queueNotif(
          `exp1-${m.uid}`,
          m.uid,
          "Membership Expires Tomorrow",
          `Hi ${m.name}, your ${m.planName || "gym"} pass expires tomorrow (${m.expiryDate}). Renew to keep uninterrupted access.`,
          "expiry",
          "expiry"
        );
      } else if (config.expiry7d.enabled && diffDays > 1 && diffDays <= config.expiry7d.daysThreshold) {
        queueNotif(
          `exp7-${m.uid}`,
          m.uid,
          `Membership Expiring in ${diffDays} Days`,
          `Hi ${m.name}, renew your ${m.planName || "gym"} pass before ${m.expiryDate} to avoid check-in interruption.`,
          "expiry",
          "expiry"
        );
      } else if (config.expiry30d.enabled && diffDays > 7 && diffDays <= config.expiry30d.daysThreshold) {
        queueNotif(
          `exp30-${m.uid}`,
          m.uid,
          `Upcoming Renewal (${diffDays} Days Left)`,
          `Your ${m.planName || "gym"} plan expires on ${m.expiryDate}. Early renewal is available anytime.`,
          "expiry",
          "expiry"
        );
      }
    }

    if (config.recentlyExpired.enabled && m.status === "expired") {
      queueNotif(
        `expired-${m.uid}`,
        m.uid,
        "Your Membership Has Expired",
        `Hi ${m.name}, your pass expired on ${m.expiryDate || "recently"}. Visit Checkout to reactivate.`,
        "expiry",
        "expiry"
      );
    }

    if (config.lowAttendance.enabled && m.status === "active") {
      const last = lastVisitByUid.get(m.uid);
      if (last) {
        const inactiveDays = Math.floor(
          (todayMs - new Date(`${last}T00:00:00Z`).getTime()) / dayMs
        );
        if (inactiveDays >= (config.lowAttendance.daysThreshold || 14)) {
          queueNotif(
            `lowatt-${m.uid}`,
            m.uid,
            "We Miss Seeing You at the Gym!",
            `It's been ${inactiveDays} days since your last check-in (${last}). Stop by today to stay on track.`,
            "attendance",
            "lowAttendance"
          );
        }
      }
    }

    if (config.rewardEligibility.enabled && loyaltyConfig.consistencyEnabled) {
      const visits = visitsByUid.get(m.uid) || 0;
      if (visits >= loyaltyConfig.consistencyTargetVisits) {
        queueNotif(
          `rewelig-${m.uid}`,
          m.uid,
          "90-Day Challenge Milestone Reached!",
          `Congratulations ${m.name}! You completed ${visits} check-ins. Open Rewards to submit your claim for admin review.`,
          "reward",
          "rewardEligibility"
        );
      }
    }
  }

  if (config.pendingPayment.enabled) {
    for (const p of payments) {
      if (p.status === "Pending" || p.status === "Outstanding") {
        queueNotif(
          `paypend-${p.id}`,
          p.memberUid,
          "Pending Payment Reminder",
          `Your payment of ₹${p.amount} for ${p.planName} is marked ${p.status}. Complete or upload proof so admin can verify.`,
          "payment",
          "pendingPayment"
        );
      }
    }
  }

  if (dispatched > 0) {
    await batch.commit();
  }
  return { dispatched, breakdown };
}

// ==================== STAFF INVITATIONS ====================
export async function fetchStaffInvites(gymId: string): Promise<StaffInvite[]> {
  try {
    const snap = await getDocs(
      query(collection(db, "gyms", gymId, "staffInvites"), orderBy("createdAt", "desc"), limit(50))
    );
    return snap.docs.map((d) => d.data() as StaffInvite);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/staffInvites`);
  }
}

export async function createStaffInvite(params: {
  gymId: string;
  gymName: string;
  email: string;
  role: GymStaff["role"];
  permissions: string[];
  invitedByUid: string;
  invitedByName: string;
}): Promise<StaffInvite> {
  const code = generateShortCode("INV", 6);
  const cleanEmail = clampStr(params.email.trim().toLowerCase(), 200);
  const expiresAt = addDaysFromDateISO(undefined, 14);
  const payload = {
    id: code,
    code,
    gymId: sanitizeId(params.gymId),
    gymName: clampStr(params.gymName, 120),
    email: cleanEmail,
    role: params.role,
    permissions: params.permissions.slice(0, 25),
    invitedByUid: sanitizeId(params.invitedByUid),
    invitedByName: clampStr(params.invitedByName || "Gym Owner", 120),
    status: "Pending" as const,
    expiresAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "gyms", params.gymId, "staffInvites", code), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${params.gymId}/staffInvites/${code}`);
  }
}

export async function revokeStaffInvite(gymId: string, inviteCode: string): Promise<void> {
  try {
    await updateDoc(doc(db, "gyms", gymId, "staffInvites", sanitizeId(inviteCode)), {
      status: "Revoked",
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}/staffInvites/${inviteCode}`);
  }
}

export async function fetchStaffInviteForAcceptance(
  gymId: string,
  inviteCode: string
): Promise<StaffInvite | null> {
  try {
    const snap = await getDoc(doc(db, "gyms", sanitizeId(gymId), "staffInvites", sanitizeId(inviteCode)));
    return snap.exists() ? (snap.data() as StaffInvite) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `gyms/${gymId}/staffInvites/${inviteCode}`);
  }
}

export async function acceptStaffInviteAtomic(params: {
  gymId: string;
  inviteCode: string;
  uid: string;
  displayName: string;
  email: string;
}): Promise<StaffInvite> {
  const gymId = sanitizeId(params.gymId);
  const code = sanitizeId(params.inviteCode);
  const uid = sanitizeId(params.uid);
  const normalizedEmail = params.email.trim().toLowerCase();

  const inviteRef = doc(db, "gyms", gymId, "staffInvites", code);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) {
    throw new Error("Invitation not found or your signed-in email does not match this invite.");
  }
  const invite = inviteSnap.data() as StaffInvite;
  if (invite.status !== "Pending") {
    throw new Error(`This invitation is already ${invite.status}.`);
  }
  if (invite.email.toLowerCase() !== normalizedEmail) {
    throw new Error(`This invitation was issued for ${invite.email}. Sign in with that exact email address.`);
  }

  try {
    const batch = writeBatch(db);
    batch.update(inviteRef, {
      status: "Accepted",
      acceptedByUid: uid,
      acceptedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "gyms", gymId, "staff", uid), {
      uid,
      gymId,
      displayName: clampStr(params.displayName || normalizedEmail.split("@")[0] || "Staff", 120),
      email: clampStr(normalizedEmail, 200),
      role: invite.role,
      permissions: (invite.permissions || []).slice(0, 25),
      active: true,
      inviteCode: code,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await updateUserProfileSummary(uid, {
      displayName: params.displayName,
      email: normalizedEmail,
      primaryGymId: gymId,
      joinedGymId: gymId,
    }).catch(() => undefined);

    return { ...invite, status: "Accepted", acceptedByUid: uid };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}/staffInvites/${code}`);
  }
}

// ==================== MULTI-BRANCH COMBINED REPORTING & DATA PORTABILITY ====================
export async function fetchCombinedBranchReport(gymIds: string[]): Promise<CombinedBranchReport> {
  const user = auth.currentUser;
  if (!user) throw new Error("Authentication required for combined reporting.");
  const idToken = await user.getIdToken();
  const res = await fetch("/api/tenants/combined-report", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ gymIds }),
  });
  const payload = (await res.json()) as CombinedBranchReport & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || "Unable to fetch combined branch report.");
  }
  return payload;
}

export async function exportTenantBundleViaApi(gymId: string): Promise<Record<string, unknown>> {
  const user = auth.currentUser;
  if (!user) throw new Error("Authentication required for tenant export.");
  const idToken = await user.getIdToken();
  const res = await fetch("/api/tenants/export", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ gymId }),
  });
  const payload = (await res.json()) as Record<string, unknown> & { error?: string };
  if (!res.ok) {
    throw new Error(typeof payload.error === "string" ? payload.error : "Tenant export failed.");
  }
  return payload;
}

export async function fetchGymBackups(gymId: string): Promise<GymBackupRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, "gyms", gymId, "backups"), orderBy("createdAt", "desc"), limit(25))
    );
    return snap.docs.map((d) => d.data() as GymBackupRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `gyms/${gymId}/backups`);
  }
}

export async function createGymBackupSnapshot(params: {
  gymId: string;
  label: string;
  createdByUid: string;
  createdByName: string;
  summary: GymBackupRecord["summary"];
  snapshotObj: Record<string, unknown>;
}): Promise<GymBackupRecord> {
  const id = sanitizeId(`bkp-${Date.now()}`);
  const snapshotJson = JSON.stringify(params.snapshotObj);
  if (snapshotJson.length > 780_000) {
    throw new Error("Backup exceeds 780 KB snapshot cap. Download the full JSON export file instead.");
  }
  const payload = {
    id,
    gymId: sanitizeId(params.gymId),
    label: clampStr(params.label || `Snapshot ${formatDateISO(new Date())}`, 140),
    createdByUid: sanitizeId(params.createdByUid),
    createdByName: clampStr(params.createdByName || "Gym Admin", 120),
    summary: params.summary,
    snapshotJson,
    sizeBytes: snapshotJson.length,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "gyms", params.gymId, "backups", id), payload);
    return { ...payload, createdAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${params.gymId}/backups/${id}`);
  }
}

export async function deleteGymBackupSnapshot(gymId: string, backupId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "gyms", gymId, "backups", sanitizeId(backupId)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}/backups/${backupId}`);
  }
}

export async function restoreGymConfigBackup(
  gymId: string,
  snapshotJson: string
): Promise<{ restoredPlans: number; restoredCms: boolean }> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(snapshotJson) as Record<string, unknown>;
  } catch {
    throw new Error("Backup file is not valid JSON.");
  }

  const root =
    typeof parsed.data === "object" && parsed.data !== null
      ? (parsed.data as Record<string, unknown>)
      : parsed;

  const batch = writeBatch(db);
  let restoredCms = false;
  let restoredPlans = 0;

  const cmsArr = Array.isArray(root.cms) ? (root.cms as Array<Record<string, unknown>>) : [];
  const publishedCms = cmsArr.find((c) => c.id === "published") || (parsed.publishedCms as GymCmsConfig | undefined);
  if (publishedCms && typeof publishedCms === "object") {
    const clean = buildSafeCmsPayload(publishedCms as unknown as GymCmsConfig, true);
    batch.set(doc(db, "gyms", gymId, "cms", "published"), clean);
    batch.set(doc(db, "gyms", gymId, "cms", "draft"), buildSafeCmsPayload(publishedCms as unknown as GymCmsConfig, false));
    restoredCms = true;
  }

  const plansArr = Array.isArray(root.plans)
    ? (root.plans as MembershipPlan[])
    : Array.isArray(parsed.plans)
      ? (parsed.plans as MembershipPlan[])
      : [];
  for (const plan of plansArr.slice(0, 30)) {
    if (!plan?.id || !plan?.name) continue;
    const pid = sanitizeId(plan.id);
    batch.set(doc(db, "gyms", gymId, "plans", pid), {
      id: pid,
      name: clampStr(plan.name, 80),
      audience: clampStr(plan.audience || "", 100),
      price: clampNum(plan.price, 0, 1000000),
      currency: clampStr(plan.currency || "INR", 10),
      durationDays: clampNum(plan.durationDays, 1, 3650, 30),
      billingLabel: clampStr(plan.billingLabel || "", 40),
      discountLabel: clampStr(plan.discountLabel || "", 40),
      isTrial: Boolean(plan.isTrial),
      features: Array.isArray(plan.features) ? plan.features.slice(0, 20).map((f) => clampStr(String(f), 160)) : [],
      featured: Boolean(plan.featured),
      active: Boolean(plan.active),
      updatedAt: serverTimestamp(),
    });
    restoredPlans += 1;
  }

  try {
    await batch.commit();
    return { restoredPlans, restoredCms };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gyms/${gymId}`);
  }
}

export async function runDataRetentionPurge(
  gymId: string,
  retentionDays: number
): Promise<{ purgedEnquiries: number; purgedNotifications: number }> {
  const days = clampNum(retentionDays, 30, 3650, 365);
  const cutoffMs = Date.now() - days * 86_400_000;
  let purgedEnquiries = 0;
  let purgedNotifications = 0;

  try {
    const [enqSnap, notifSnap] = await Promise.all([
      getDocs(query(collection(db, "gyms", gymId, "enquiries"), limit(200))),
      getDocs(query(collection(db, "gyms", gymId, "notifications"), limit(200))),
    ]);

    const batch = writeBatch(db);
    let ops = 0;

    for (const d of enqSnap.docs) {
      if (ops >= 400) break;
      const data = d.data() as GymEnquiry;
      if (data.status !== "Archived" && data.status !== "Converted") continue;
      const ts = (data.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.();
      if (ts && ts < cutoffMs) {
        batch.delete(d.ref);
        purgedEnquiries += 1;
        ops += 1;
      }
    }

    for (const d of notifSnap.docs) {
      if (ops >= 400) break;
      const data = d.data() as MemberNotification;
      const ts = (data.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.();
      if (data.read && ts && ts < cutoffMs) {
        batch.delete(d.ref);
        purgedNotifications += 1;
        ops += 1;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
    return { purgedEnquiries, purgedNotifications };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${gymId}`);
  }
}

export async function closeGymAccount(gymId: string, reason: string): Promise<void> {
  await updateGymSettings(gymId, {
    subscriptionStatus: "closed",
    closedAt: new Date().toISOString(),
    closureReason: clampStr(reason || "Owner requested tenant closure", 400),
  });
}

export async function secureDeleteClosedGym(gymId: string): Promise<{ deletedDocs: number }> {
  const cleanGymId = sanitizeId(gymId);
  const gymRef = doc(db, "gyms", cleanGymId);
  const gymSnap = await getDoc(gymRef);
  if (!gymSnap.exists()) {
    throw new Error("Gym record does not exist.");
  }
  const gymData = gymSnap.data() as Gym;
  if (gymData.subscriptionStatus !== "closed") {
    throw new Error("Gym account must be closed (status = 'closed') before permanent deletion.");
  }

  let deletedDocs = 0;
  const subcollections = [
    "enquiries",
    "announcements",
    "attendanceAuditLogs",
    "attendance",
    "pointsTransactions",
    "loyaltyClaims",
    "referrals",
    "referralCodes",
    "buddyPairs",
    "rewardRedemptions",
    "notifications",
    "couponRedemptions",
    "coupons",
    "paymentProofs",
    "payments",
    "expenses",
    "workouts",
    "diets",
    "progress",
    "plans",
    "trainers",
    "offers",
    "testimonials",
    "faqs",
    "gallery",
    "fitnessUpgradeTiers",
    "staffInvites",
    "backups",
    "cms",
    "paymentSettings",
    "attendanceSettings",
    "aiSettings",
    "notificationConfig",
    "loyalty",
  ];

  try {
    // Delete member subcollection + privateHealth first
    const membersSnap = await getDocs(query(collection(db, "gyms", cleanGymId, "members"), limit(500)));
    for (const mDoc of membersSnap.docs) {
      const phSnap = await getDocs(
        query(collection(db, "gyms", cleanGymId, "members", mDoc.id, "privateHealth"), limit(100))
      );
      if (!phSnap.empty) {
        const phBatch = writeBatch(db);
        phSnap.docs.forEach((p) => {
          phBatch.delete(p.ref);
          deletedDocs += 1;
        });
        await phBatch.commit();
      }
      await deleteDoc(mDoc.ref);
      deletedDocs += 1;
    }

    for (const sub of subcollections) {
      const snap = await getDocs(query(collection(db, "gyms", cleanGymId, sub), limit(500)));
      if (snap.empty) continue;
      for (let i = 0; i < snap.docs.length; i += 400) {
        const chunk = snap.docs.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((d) => {
          batch.delete(d.ref);
          deletedDocs += 1;
        });
        await batch.commit();
      }
    }

    // Delete staff records last before deleting root gym doc (so isClosedGymAdmin stays valid during cleanup)
    const staffSnap = await getDocs(query(collection(db, "gyms", cleanGymId, "staff"), limit(200)));
    if (!staffSnap.empty) {
      const batch = writeBatch(db);
      staffSnap.docs.forEach((d) => {
        batch.delete(d.ref);
        deletedDocs += 1;
      });
      await batch.commit();
    }

    await deleteDoc(gymRef);
    deletedDocs += 1;
    return { deletedDocs };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gyms/${cleanGymId}`);
  }
}

// ==================== COMMERCIAL SAAS PLANS, SUBSCRIPTIONS & GOVERNANCE ====================

export async function writePlatformAuditLog(entry: {
  action: string;
  actorUid: string;
  actorEmail?: string;
  actorName?: string;
  targetType: PlatformAuditLog["targetType"];
  targetId: string;
  summary: string;
  metadataJson?: string;
}): Promise<void> {
  const id = sanitizeId(`audit-${Date.now()}-${generateShortCode("AUD", 4)}`);
  try {
    await setDoc(doc(db, "platformAuditLogs", id), {
      id,
      action: clampStr(entry.action, 80),
      actorUid: sanitizeId(entry.actorUid),
      ...(entry.actorEmail ? { actorEmail: clampStr(entry.actorEmail, 200) } : {}),
      ...(entry.actorName ? { actorName: clampStr(entry.actorName, 120) } : {}),
      targetType: entry.targetType,
      targetId: clampStr(entry.targetId, 128),
      summary: clampStr(entry.summary, 400),
      ...(entry.metadataJson ? { metadataJson: clampStr(entry.metadataJson, 2000) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging should not crash primary UX flow
  }
}

export async function fetchPlatformAuditLogs(): Promise<PlatformAuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, "platformAuditLogs"), limit(200)));
    return snap.docs
      .map((d) => d.data() as PlatformAuditLog)
      .sort((a, b) => {
        const at = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const bt = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return bt - at;
      });
  } catch {
    return [];
  }
}

export async function fetchSaasPlans(includeInactive = false): Promise<SaasPlan[]> {
  try {
    const snap = await getDocs(query(collection(db, "saasPlans"), limit(30)));
    if (snap.empty) {
      return includeInactive ? DEFAULT_SAAS_PLANS : DEFAULT_SAAS_PLANS.filter((p) => p.active);
    }
    const items = snap.docs
      .map((d) => d.data() as SaasPlan)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
    return includeInactive ? items : items.filter((p) => p.active !== false);
  } catch {
    return includeInactive ? DEFAULT_SAAS_PLANS : DEFAULT_SAAS_PLANS.filter((p) => p.active);
  }
}

export async function seedDefaultSaasPlansIfEmpty(): Promise<number> {
  const existing = await getDocs(query(collection(db, "saasPlans"), limit(5)));
  if (!existing.empty) return 0;
  const batch = writeBatch(db);
  for (const plan of DEFAULT_SAAS_PLANS) {
    batch.set(doc(db, "saasPlans", plan.id), {
      ...plan,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return DEFAULT_SAAS_PLANS.length;
}

export async function saveSaasPlan(plan: SaasPlan): Promise<void> {
  const id = sanitizeId(plan.id || sanitizeSlug(plan.name));
  try {
    await setDoc(doc(db, "saasPlans", id), {
      id,
      tierKey: plan.tierKey,
      name: clampStr(plan.name, 80),
      tagline: clampStr(plan.tagline || "", 200),
      monthlyPrice: clampNum(plan.monthlyPrice, 0, 1000000, 499),
      annualPrice: clampNum(plan.annualPrice, 0, 10000000, 4990),
      currency: clampStr(plan.currency || "INR", 10),
      trialDays: clampNum(plan.trialDays, 0, 365, 14),
      maxMembers: clampNum(plan.maxMembers, 1, 1000000, 200),
      maxBranches: clampNum(plan.maxBranches, 1, 1000, 1),
      aiMonthlyLimit: clampNum(plan.aiMonthlyLimit, 0, 1000000, 100),
      websiteBuilderEnabled: Boolean(plan.websiteBuilderEnabled),
      multiBranchEnabled: Boolean(plan.multiBranchEnabled),
      financeReportsEnabled: Boolean(plan.financeReportsEnabled),
      aiAssistantEnabled: Boolean(plan.aiAssistantEnabled),
      features: (plan.features || []).slice(0, 20).map((f) => clampStr(f, 160)).filter(Boolean),
      featured: Boolean(plan.featured),
      active: Boolean(plan.active),
      sortOrder: clampNum(plan.sortOrder, 0, 1000, 1),
      updatedAt: serverTimestamp(),
    });
    if (auth.currentUser) {
      await writePlatformAuditLog({
        action: "saas_plan_saved",
        actorUid: auth.currentUser.uid,
        actorEmail: auth.currentUser.email || "",
        actorName: auth.currentUser.displayName || "Super Admin",
        targetType: "plan",
        targetId: id,
        summary: `Updated SaaS plan "${plan.name}" (₹${plan.monthlyPrice}/mo).`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saasPlans/${id}`);
  }
}

export async function deleteSaasPlan(planId: string): Promise<void> {
  const id = sanitizeId(planId);
  try {
    await deleteDoc(doc(db, "saasPlans", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `saasPlans/${id}`);
  }
}

export async function fetchSaasSubscription(gymId: string): Promise<SaasSubscription | null> {
  try {
    const snap = await getDoc(doc(db, "saasSubscriptions", sanitizeId(gymId)));
    return snap.exists() ? (snap.data() as SaasSubscription) : null;
  } catch {
    return null;
  }
}

export async function fetchAllSaasSubscriptionsForSuperAdmin(): Promise<SaasSubscription[]> {
  try {
    const snap = await getDocs(query(collection(db, "saasSubscriptions"), limit(300)));
    return snap.docs.map((d) => d.data() as SaasSubscription);
  } catch {
    return [];
  }
}

export async function updateSaasSubscriptionBySuperAdmin(
  gymId: string,
  updates: Partial<SaasSubscription> & {
    gymName?: string;
    ownerUid?: string;
    ownerName?: string;
    ownerEmail?: string;
  }
): Promise<void> {
  const cleanId = sanitizeId(gymId);
  const subRef = doc(db, "saasSubscriptions", cleanId);
  try {
    const snap = await getDoc(subRef);
    const gymSnap = snap.exists() ? null : await getDoc(doc(db, "gyms", cleanId));
    const gymData = gymSnap?.exists() ? (gymSnap.data() as Gym) : null;

    if (!snap.exists()) {
      const plan =
        DEFAULT_SAAS_PLANS.find((p) => p.id === updates.planId || p.tierKey === (updates.tierKey || gymData?.subscriptionTier)) ||
        DEFAULT_SAAS_PLANS[0];
      await setDoc(subRef, {
        gymId: cleanId,
        gymName: clampStr(updates.gymName || gymData?.name || "Gym Workspace", 120),
        ownerUid: sanitizeId(updates.ownerUid || gymData?.ownerUid || auth.currentUser?.uid || "owner"),
        ...(updates.ownerName || gymData?.ownerName
          ? { ownerName: clampStr(updates.ownerName || gymData?.ownerName || "", 120) }
          : {}),
        ...(updates.ownerEmail || gymData?.ownerEmail
          ? { ownerEmail: clampStr(updates.ownerEmail || gymData?.ownerEmail || "", 200) }
          : {}),
        planId: updates.planId || plan.id,
        planName: updates.planName || plan.name,
        tierKey: updates.tierKey || plan.tierKey,
        billingCycle: updates.billingCycle || "monthly",
        status: updates.status || "trial",
        trialEndsAt: updates.trialEndsAt || addDaysFromDateISO(undefined, 14),
        ...(updates.currentPeriodStart ? { currentPeriodStart: updates.currentPeriodStart } : {}),
        ...(updates.currentPeriodEnd ? { currentPeriodEnd: updates.currentPeriodEnd } : {}),
        priceAmount: updates.priceAmount ?? plan.monthlyPrice,
        currency: updates.currency || "INR",
        maxMembers: updates.maxMembers ?? plan.maxMembers,
        maxBranches: updates.maxBranches ?? plan.maxBranches,
        aiMonthlyLimit: updates.aiMonthlyLimit ?? plan.aiMonthlyLimit,
        autoRenew: updates.autoRenew ?? true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      const allowedKeys: Array<keyof SaasSubscription> = [
        "planId",
        "planName",
        "tierKey",
        "billingCycle",
        "status",
        "trialEndsAt",
        "currentPeriodStart",
        "currentPeriodEnd",
        "priceAmount",
        "maxMembers",
        "maxBranches",
        "aiMonthlyLimit",
        "pendingPlanId",
        "pendingBillingCycle",
        "autoRenew",
      ];
      for (const k of allowedKeys) {
        if (updates[k] !== undefined) {
          cleanPatch[k] = updates[k];
        }
      }
      await updateDoc(subRef, cleanPatch);
    }

    // Keep parent Gym document tier/status aligned for isolation/lifecycle consistency
    const gymPatch: Partial<Gym> = {};
    if (updates.tierKey) gymPatch.subscriptionTier = updates.tierKey;
    if (updates.status === "active") gymPatch.subscriptionStatus = "active";
    else if (updates.status === "trial") gymPatch.subscriptionStatus = "trial";
    else if (updates.status === "suspended" || updates.status === "expired") gymPatch.subscriptionStatus = "suspended";
    if (Object.keys(gymPatch).length > 0) {
      await updateGymSettings(cleanId, gymPatch).catch(() => {});
    }

    if (auth.currentUser) {
      await writePlatformAuditLog({
        action: "saas_subscription_updated",
        actorUid: auth.currentUser.uid,
        actorEmail: auth.currentUser.email || "",
        actorName: auth.currentUser.displayName || "Super Admin",
        targetType: "subscription",
        targetId: cleanId,
        summary: `Updated subscription for gym ${cleanId}${updates.status ? ` -> ${updates.status}` : ""}${updates.planName ? ` (${updates.planName})` : ""}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saasSubscriptions/${cleanId}`);
  }
}

export async function fetchAllSaasCoupons(): Promise<SaasCoupon[]> {
  try {
    const snap = await getDocs(query(collection(db, "saasCoupons"), limit(100)));
    return snap.docs.map((d) => d.data() as SaasCoupon);
  } catch {
    return [];
  }
}

export async function saveSaasCoupon(coupon: SaasCoupon): Promise<void> {
  const code = sanitizeCouponCode(coupon.code || coupon.id);
  const id = sanitizeId(code);
  try {
    const snap = await getDoc(doc(db, "saasCoupons", id));
    if (snap.exists()) {
      await updateDoc(doc(db, "saasCoupons", id), {
        code,
        name: clampStr(coupon.name || code, 120),
        discountType: coupon.discountType === "fixed" ? "fixed" : "percent",
        discountValue: clampNum(coupon.discountValue, 0, 1000000, 10),
        applicablePlanIds: (coupon.applicablePlanIds || []).slice(0, 20),
        expiryDate: clampStr(coupon.expiryDate || "", 40),
        maxRedemptions: clampNum(coupon.maxRedemptions, 0, 1000000, 0),
        active: Boolean(coupon.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, "saasCoupons", id), {
        id,
        code,
        name: clampStr(coupon.name || code, 120),
        discountType: coupon.discountType === "fixed" ? "fixed" : "percent",
        discountValue: clampNum(coupon.discountValue, 0, 1000000, 10),
        applicablePlanIds: (coupon.applicablePlanIds || []).slice(0, 20),
        expiryDate: clampStr(coupon.expiryDate || "", 40),
        maxRedemptions: clampNum(coupon.maxRedemptions, 0, 1000000, 0),
        usedCount: 0,
        active: Boolean(coupon.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saasCoupons/${id}`);
  }
}

export async function deleteSaasCoupon(couponId: string): Promise<void> {
  const id = sanitizeId(couponId);
  try {
    await deleteDoc(doc(db, "saasCoupons", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `saasCoupons/${id}`);
  }
}

export async function validateSaasCouponViaApi(
  code: string,
  planId: string,
  amount: number
): Promise<{
  valid: boolean;
  discountAmount: number;
  finalAmount: number;
  couponName?: string;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { valid: false, discountAmount: 0, finalAmount: amount, error: "Sign in to apply a coupon." };
  }
  const idToken = await user.getIdToken();
  const res = await fetch("/api/saas/validate-coupon", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ code, planId, amount }),
  });
  const data = (await res.json()) as {
    valid?: boolean;
    discountAmount?: number;
    finalAmount?: number;
    coupon?: { name?: string };
    error?: string;
  };
  if (!res.ok || !data.valid) {
    return {
      valid: false,
      discountAmount: 0,
      finalAmount: amount,
      error: data.error || "Invalid SaaS coupon.",
    };
  }
  return {
    valid: true,
    discountAmount: Number(data.discountAmount || 0),
    finalAmount: Number(data.finalAmount ?? amount),
    couponName: data.coupon?.name,
  };
}

export async function submitSaasPaymentProof(params: {
  gymId: string;
  gymName: string;
  ownerUid: string;
  ownerName?: string;
  ownerEmail?: string;
  plan: SaasPlan;
  billingCycle: SaasBillingCycle;
  discountAmount: number;
  couponCode?: string;
  method: string;
  referenceCode: string;
  proofImageDataUrl?: string;
  notes?: string;
}): Promise<SaasPaymentRecord> {
  const id = sanitizeId(`saas-pay-${Date.now()}-${generateShortCode("PAY", 4)}`);
  const cleanGymId = sanitizeId(params.gymId);
  const cleanOwnerUid = sanitizeId(params.ownerUid);
  const originalAmount =
    params.billingCycle === "annual" ? params.plan.annualPrice : params.plan.monthlyPrice;
  const discountAmount = Math.min(originalAmount, Math.max(0, Math.round(params.discountAmount || 0)));
  const finalAmount = Math.max(0, originalAmount - discountAmount);

  const record: SaasPaymentRecord = {
    id,
    gymId: cleanGymId,
    gymName: clampStr(params.gymName, 120),
    ownerUid: cleanOwnerUid,
    ownerName: clampStr(params.ownerName || "", 120),
    ownerEmail: clampStr(params.ownerEmail || "", 200),
    planId: params.plan.id,
    planName: params.plan.name,
    billingCycle: params.billingCycle,
    originalAmount,
    discountAmount,
    finalAmount,
    currency: params.plan.currency || "INR",
    ...(params.couponCode ? { couponCode: sanitizeCouponCode(params.couponCode) } : {}),
    method: clampStr(params.method || "UPI / Bank Transfer", 60),
    referenceCode: clampStr(params.referenceCode, 120),
    ...(params.proofImageDataUrl ? { proofImageDataUrl: clampStr(params.proofImageDataUrl, 350000) } : {}),
    ...(params.notes ? { notes: clampStr(params.notes, 500) } : {}),
    status: "Pending",
  };

  try {
    await setDoc(doc(db, "saasPayments", id), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const subRef = doc(db, "saasSubscriptions", cleanGymId);
    const subSnap = await getDoc(subRef);
    if (subSnap.exists()) {
      await updateDoc(subRef, {
        pendingPlanId: params.plan.id,
        pendingBillingCycle: params.billingCycle,
        ...(params.couponCode ? { couponCode: sanitizeCouponCode(params.couponCode) } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(subRef, {
        gymId: cleanGymId,
        gymName: clampStr(params.gymName, 120),
        ownerUid: cleanOwnerUid,
        ...(params.ownerName ? { ownerName: clampStr(params.ownerName, 120) } : {}),
        ...(params.ownerEmail ? { ownerEmail: clampStr(params.ownerEmail, 200) } : {}),
        planId: params.plan.id,
        planName: params.plan.name,
        tierKey: params.plan.tierKey,
        billingCycle: params.billingCycle,
        status: "pending_verification" as SaasSubscriptionState,
        pendingPlanId: params.plan.id,
        pendingBillingCycle: params.billingCycle,
        priceAmount: finalAmount,
        currency: params.plan.currency || "INR",
        maxMembers: params.plan.maxMembers,
        maxBranches: params.plan.maxBranches,
        aiMonthlyLimit: params.plan.aiMonthlyLimit,
        autoRenew: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await writePlatformAuditLog({
      action: "saas_payment_submitted",
      actorUid: cleanOwnerUid,
      actorEmail: params.ownerEmail || "",
      actorName: params.ownerName || "Gym Owner",
      targetType: "payment",
      targetId: id,
      summary: `Gym "${params.gymName}" submitted SaaS payment proof (${params.plan.name}, ${params.billingCycle}) ref ${params.referenceCode || "N/A"}.`,
    });

    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saasPayments/${id}`);
  }
}

export async function fetchOwnerSaasPayments(ownerUid: string): Promise<SaasPaymentRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, "saasPayments"), where("ownerUid", "==", sanitizeId(ownerUid)), limit(50))
    );
    return snap.docs.map((d) => d.data() as SaasPaymentRecord);
  } catch {
    return [];
  }
}

export async function fetchAllSaasPaymentsForSuperAdmin(): Promise<SaasPaymentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, "saasPayments"), limit(200)));
    return snap.docs.map((d) => d.data() as SaasPaymentRecord);
  } catch {
    return [];
  }
}

export async function verifyAndApproveSaasPayment(
  payment: SaasPaymentRecord,
  plan: SaasPlan | undefined,
  verifierUid: string,
  verifierName: string
): Promise<void> {
  const payId = sanitizeId(payment.id);
  const gymId = sanitizeId(payment.gymId);
  const nowIso = new Date().toISOString();
  const durationDays = payment.billingCycle === "annual" ? 365 : 30;
  const periodStart = formatDateISO(new Date());
  const periodEnd = addDaysFromDateISO(periodStart, durationDays);

  try {
    await updateDoc(doc(db, "saasPayments", payId), {
      status: "Approved",
      verifiedByUid: sanitizeId(verifierUid),
      verifiedByName: clampStr(verifierName, 120),
      verifiedAt: nowIso,
      updatedAt: serverTimestamp(),
    });

    const resolvedPlan =
      plan ||
      DEFAULT_SAAS_PLANS.find((p) => p.id === payment.planId) ||
      DEFAULT_SAAS_PLANS[0];

    await updateSaasSubscriptionBySuperAdmin(gymId, {
      gymName: payment.gymName,
      ownerUid: payment.ownerUid,
      ownerName: payment.ownerName,
      ownerEmail: payment.ownerEmail,
      planId: resolvedPlan.id,
      planName: resolvedPlan.name,
      tierKey: resolvedPlan.tierKey,
      billingCycle: payment.billingCycle,
      status: "active",
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      priceAmount: payment.finalAmount,
      maxMembers: resolvedPlan.maxMembers,
      maxBranches: resolvedPlan.maxBranches,
      aiMonthlyLimit: resolvedPlan.aiMonthlyLimit,
      pendingPlanId: "",
    });

    if (payment.couponCode) {
      const couponRef = doc(db, "saasCoupons", sanitizeCouponCode(payment.couponCode));
      await updateDoc(couponRef, {
        usedCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    await writePlatformAuditLog({
      action: "saas_payment_approved",
      actorUid: verifierUid,
      actorName: verifierName,
      targetType: "payment",
      targetId: payId,
      summary: `Verified SaaS payment ₹${payment.finalAmount} for "${payment.gymName}" (${resolvedPlan.name}, active until ${periodEnd}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saasPayments/${payId}`);
  }
}

export async function rejectSaasPayment(
  paymentId: string,
  reason: string,
  verifierUid: string,
  verifierName: string
): Promise<void> {
  const id = sanitizeId(paymentId);
  try {
    await updateDoc(doc(db, "saasPayments", id), {
      status: "Rejected",
      rejectionReason: clampStr(reason || "Payment reference could not be verified", 300),
      verifiedByUid: sanitizeId(verifierUid),
      verifiedByName: clampStr(verifierName, 120),
      verifiedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    await writePlatformAuditLog({
      action: "saas_payment_rejected",
      actorUid: verifierUid,
      actorName: verifierName,
      targetType: "payment",
      targetId: id,
      summary: `Rejected SaaS payment ${id}: ${reason}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saasPayments/${id}`);
  }
}

export async function fetchAllPlatformExpenses(): Promise<PlatformExpense[]> {
  try {
    const snap = await getDocs(query(collection(db, "platformExpenses"), limit(200)));
    return snap.docs.map((d) => d.data() as PlatformExpense);
  } catch {
    return [];
  }
}

export async function savePlatformExpense(expense: PlatformExpense): Promise<void> {
  const id = sanitizeId(expense.id || `pexp-${Date.now()}`);
  try {
    const snap = await getDoc(doc(db, "platformExpenses", id));
    const payload = {
      id,
      title: clampStr(expense.title, 140),
      category: clampStr(expense.category || "Infrastructure", 80),
      amount: clampNum(expense.amount, 0, 100000000, 0),
      currency: clampStr(expense.currency || "INR", 10),
      expenseDate: clampStr(expense.expenseDate || formatDateISO(new Date()), 40),
      vendor: clampStr(expense.vendor || "", 120),
      status: expense.status === "Pending" ? "Pending" : "Paid",
      notes: clampStr(expense.notes || "", 500),
      createdByUid: sanitizeId(expense.createdByUid),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(doc(db, "platformExpenses", id), payload);
    } else {
      await setDoc(doc(db, "platformExpenses", id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `platformExpenses/${id}`);
  }
}

export async function deletePlatformExpense(expenseId: string): Promise<void> {
  const id = sanitizeId(expenseId);
  try {
    await deleteDoc(doc(db, "platformExpenses", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `platformExpenses/${id}`);
  }
}

export async function submitPlatformSupportTicket(params: {
  source: "landing_contact" | "gym_owner";
  submitterUid?: string;
  submitterName: string;
  submitterEmail: string;
  submitterPhone?: string;
  gymId?: string;
  gymName?: string;
  subject: string;
  message: string;
  priority?: "Normal" | "High";
}): Promise<string> {
  const id = sanitizeId(`tkt-${Date.now()}-${generateShortCode("TKT", 4)}`);
  try {
    await setDoc(doc(db, "platformSupportTickets", id), {
      id,
      source: params.source,
      ...(params.submitterUid ? { submitterUid: sanitizeId(params.submitterUid) } : {}),
      submitterName: clampStr(params.submitterName, 120),
      submitterEmail: clampStr(params.submitterEmail, 200),
      ...(params.submitterPhone ? { submitterPhone: clampStr(params.submitterPhone, 40) } : {}),
      ...(params.gymId ? { gymId: sanitizeId(params.gymId) } : {}),
      ...(params.gymName ? { gymName: clampStr(params.gymName, 120) } : {}),
      subject: clampStr(params.subject, 160),
      message: clampStr(params.message, 2000),
      priority: params.priority === "High" ? "High" : "Normal",
      status: "New",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `platformSupportTickets/${id}`);
  }
}

export async function fetchMySupportTickets(uid: string): Promise<PlatformSupportTicket[]> {
  try {
    const snap = await getDocs(
      query(collection(db, "platformSupportTickets"), where("submitterUid", "==", sanitizeId(uid)), limit(50))
    );
    return snap.docs.map((d) => d.data() as PlatformSupportTicket);
  } catch {
    return [];
  }
}

export async function fetchAllSupportTickets(): Promise<PlatformSupportTicket[]> {
  try {
    const snap = await getDocs(query(collection(db, "platformSupportTickets"), limit(200)));
    return snap.docs.map((d) => d.data() as PlatformSupportTicket);
  } catch {
    return [];
  }
}

export async function updateSupportTicket(
  ticketId: string,
  updates: { status?: PlatformSupportTicket["status"]; adminNotes?: string; priority?: "Normal" | "High" }
): Promise<void> {
  const id = sanitizeId(ticketId);
  try {
    await updateDoc(doc(db, "platformSupportTickets", id), {
      ...(updates.status ? { status: updates.status } : {}),
      ...(updates.priority ? { priority: updates.priority } : {}),
      ...(updates.adminNotes !== undefined ? { adminNotes: clampStr(updates.adminNotes, 1000) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `platformSupportTickets/${id}`);
  }
}

export async function fetchAllGymOwnersForSuperAdmin(): Promise<UserAccount[]> {
  try {
    const snap = await getDocs(query(collection(db, "users"), limit(300)));
    return snap.docs.map((d) => d.data() as UserAccount);
  } catch {
    return [];
  }
}

export async function resolvePostLoginRoute(
  uid: string,
  email: string,
  emailVerified: boolean
): Promise<{ path: string; role: "super_admin" | "gym_owner" | "staff" | "trainer" | "member"; gymId?: string }> {
  const cleanUid = sanitizeId(uid);
  // 1. Check Super Admin strictly
  let superCheck = Boolean(emailVerified) && email.toLowerCase() === "pathanadil2004@gmail.com";
  if (!superCheck) {
    try {
      const adm = await getDoc(doc(db, "platformAdmins", cleanUid));
      superCheck = adm.exists();
    } catch {
      superCheck = false;
    }
  }
  if (superCheck) {
    return { path: "/super-admin", role: "super_admin" };
  }

  // 2. Check UserAccount & Owned Gyms
  const [userAccount, ownedSnap] = await Promise.all([
    fetchUserAccount(cleanUid),
    getDocs(query(collection(db, "gyms"), where("ownerUid", "==", cleanUid), limit(10))).catch(() => null),
  ]);

  const ownedGyms = ownedSnap ? ownedSnap.docs.map((d) => d.data() as Gym) : [];
  if (ownedGyms.length > 0) {
    const primary = ownedGyms.find((g) => g.id === userAccount?.primaryGymId) || ownedGyms[0];
    return { path: "/admin", role: "gym_owner", gymId: primary.id };
  }

  if (userAccount?.role === "gym_owner") {
    return { path: "/onboarding", role: "gym_owner" };
  }

  // 3. Check Staff / Trainer assignment on primary or joined gyms
  const candidateGymIds = Array.from(
    new Set(
      [userAccount?.primaryGymId, ...(userAccount?.joinedGymIds || [])].filter(
        (x): x is string => Boolean(x)
      )
    )
  );
  for (const gid of candidateGymIds) {
    const staff = await fetchStaffRecord(gid, cleanUid).catch(() => null);
    if (staff && staff.active) {
      if (staff.role === "trainer") {
        return { path: "/trainer", role: "trainer", gymId: gid };
      }
      return { path: "/admin", role: "staff", gymId: gid };
    }
  }

  return { path: "/member", role: "member", gymId: userAccount?.primaryGymId };
}

export async function fetchPlatformAdmins(): Promise<PlatformAdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, "platformAdmins"), limit(100)));
    return snap.docs.map((d) => ({
      ...(d.data() as Partial<PlatformAdminRecord>),
      uid: d.id,
      email: (d.data()?.email as string) || "",
      displayName: (d.data()?.displayName as string) || "Platform Admin",
    }));
  } catch {
    return [];
  }
}

export async function addPlatformAdmin(params: {
  uid: string;
  email: string;
  displayName: string;
  roleLabel?: string;
  addedByUid: string;
}): Promise<void> {
  const cleanUid = sanitizeId(params.uid);
  if (!cleanUid) throw new Error("Valid Firebase User UID is required.");
  try {
    await setDoc(doc(db, "platformAdmins", cleanUid), {
      uid: cleanUid,
      email: clampStr(params.email, 200),
      displayName: clampStr(params.displayName || "Platform Admin", 120),
      roleLabel: clampStr(params.roleLabel || "Platform Operator", 80),
      addedByUid: sanitizeId(params.addedByUid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `platformAdmins/${cleanUid}`);
  }
}

export async function removePlatformAdmin(uid: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  if (!cleanUid) throw new Error("Invalid admin UID.");
  try {
    await deleteDoc(doc(db, "platformAdmins", cleanUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `platformAdmins/${cleanUid}`);
  }
}


