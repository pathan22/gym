import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  PlatformSettings,
  Gym,
  GymCmsConfig,
  GymPaymentSettings,
  GymStaff,
  GymMember,
  MembershipPlan,
  GymTrainer,
  GymOffer,
  GymTestimonial,
  GymFaq,
  GymGalleryItem,
  LoyaltyConfig,
  AttendanceSettings,
  FitnessUpgradeTier,
  GymAiSettings,
} from "../types/saas";
import {
  FLAGSHIP_GYM_ID,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_LOYALTY_CONFIG,
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_FIT_UPGRADE_TIERS,
  DEFAULT_AI_SETTINGS,
  buildDefaultGym,
  buildDefaultCms,
  DEFAULT_PLANS,
  DEFAULT_TRAINERS,
  DEFAULT_OFFERS,
  DEFAULT_TESTIMONIALS,
  DEFAULT_FAQS,
  DEFAULT_GALLERY,
} from "../lib/defaultGymData";
import {
  fetchPlatformSettings,
  fetchPublicGyms,
  fetchManagedGyms,
  fetchCmsDoc,
  fetchPaymentSettings,
  fetchGymPlans,
  fetchGymTrainers,
  fetchGymOffers,
  fetchGymTestimonials,
  fetchGymFaqs,
  fetchGymGallery,
  fetchLoyaltyConfig,
  fetchAttendanceSettings,
  fetchFitnessUpgradeTiers,
  fetchGymAiSettings,
  fetchStaffRecord,
  fetchMemberRecord,
} from "../services/gymService";
import { useAuth } from "./AuthContext";

interface GymContextValue {
  platformSettings: PlatformSettings;
  gyms: Gym[];
  managedGyms: Gym[];
  activeGymId: string;
  activeGym: Gym;
  isProvisionedInFirestore: boolean;
  publishedCms: GymCmsConfig;
  draftCms: GymCmsConfig | null;
  paymentSettings: GymPaymentSettings;
  plans: MembershipPlan[];
  trainers: GymTrainer[];
  offers: GymOffer[];
  testimonials: GymTestimonial[];
  faqs: GymFaq[];
  gallery: GymGalleryItem[];
  loyaltyConfig: LoyaltyConfig;
  attendanceSettings: AttendanceSettings;
  upgradeTiers: FitnessUpgradeTier[];
  aiSettings: GymAiSettings;
  staffRecord: GymStaff | null;
  memberRecord: GymMember | null;
  loadingGym: boolean;
  selectGym: (gymIdOrSlug: string) => void;
  reloadGymData: () => Promise<void>;
}

const GymContext = createContext<GymContextValue | undefined>(undefined);

const LAST_GYM_STORAGE_KEY = "titan_active_gym_id";

export const GymProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, userAccount, authReady, isSuperAdmin } = useAuth();
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [managedGyms, setManagedGyms] = useState<Gym[]>([]);
  const [activeGymId, setActiveGymId] = useState<string>(() => {
    try {
      return localStorage.getItem(LAST_GYM_STORAGE_KEY) || FLAGSHIP_GYM_ID;
    } catch {
      return FLAGSHIP_GYM_ID;
    }
  });
  const [isProvisionedInFirestore, setIsProvisionedInFirestore] = useState(false);

  const [publishedCms, setPublishedCms] = useState<GymCmsConfig>(() => buildDefaultCms("Titan Fitness"));
  const [draftCms, setDraftCms] = useState<GymCmsConfig | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<GymPaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [plans, setPlans] = useState<MembershipPlan[]>(DEFAULT_PLANS);
  const [trainers, setTrainers] = useState<GymTrainer[]>(DEFAULT_TRAINERS);
  const [offers, setOffers] = useState<GymOffer[]>(DEFAULT_OFFERS);
  const [testimonials, setTestimonials] = useState<GymTestimonial[]>(DEFAULT_TESTIMONIALS);
  const [faqs, setFaqs] = useState<GymFaq[]>(DEFAULT_FAQS);
  const [gallery, setGallery] = useState<GymGalleryItem[]>(DEFAULT_GALLERY);
  const [loyaltyConfig, setLoyaltyConfig] = useState<LoyaltyConfig>(DEFAULT_LOYALTY_CONFIG);
  const [attendanceSettings, setAttendanceSettings] = useState<AttendanceSettings>(DEFAULT_ATTENDANCE_SETTINGS);
  const [upgradeTiers, setUpgradeTiers] = useState<FitnessUpgradeTier[]>(DEFAULT_FIT_UPGRADE_TIERS);
  const [aiSettings, setAiSettings] = useState<GymAiSettings>(DEFAULT_AI_SETTINGS);
  const [staffRecord, setStaffRecord] = useState<GymStaff | null>(null);
  const [memberRecord, setMemberRecord] = useState<GymMember | null>(null);
  const [loadingGym, setLoadingGym] = useState(true);
  const manualSwitchRef = useRef(false);

  // Restore user's primaryGymId once when logging in unless URL explicitly specifies /gym/:slug or /g/:slug
  useEffect(() => {
    if (!userAccount?.primaryGymId || manualSwitchRef.current) return;
    const path = typeof window !== "undefined" ? window.location.pathname : "";
    const isGymSlugRoute = path.startsWith("/gym/") || path.startsWith("/g/");
    if (!isGymSlugRoute && userAccount.primaryGymId !== activeGymId) {
      setActiveGymId(userAccount.primaryGymId);
    }
  }, [userAccount?.primaryGymId]);

  const loadGymData = useCallback(async () => {
    setLoadingGym(true);
    try {
      const [platSettings, publicGyms] = await Promise.all([
        fetchPlatformSettings(),
        fetchPublicGyms(),
      ]);
      setPlatformSettings(platSettings);
      setGyms(publicGyms);

      // Strictly scope managedGyms to gyms actually owned or staffed by this user
      // (Super Admin manages platform gyms exclusively inside /super-admin)
      const userManagedGyms = user
        ? await fetchManagedGyms(user.uid, false, publicGyms, userAccount?.joinedGymIds || []).catch(() => [])
        : [];
      setManagedGyms(userManagedGyms);

      const combinedMap = new Map<string, Gym>();
      userManagedGyms.forEach((g) => combinedMap.set(g.id, g));
      publicGyms.forEach((g) => {
        if (!combinedMap.has(g.id)) combinedMap.set(g.id, g);
      });
      const combinedGyms = Array.from(combinedMap.values());

      const matched = combinedGyms.find((g) => g.id === activeGymId || g.slug === activeGymId);
      const targetGym = matched || userManagedGyms[0] || publicGyms[0];

      if (!targetGym) {
        const fallbackCms = buildDefaultCms("Titan Fitness");
        setIsProvisionedInFirestore(false);
        setPublishedCms(fallbackCms);
        setDraftCms(null);
        setPaymentSettings(DEFAULT_PAYMENT_SETTINGS);
        setPlans(DEFAULT_PLANS);
        setTrainers(DEFAULT_TRAINERS);
        setOffers(DEFAULT_OFFERS);
        setTestimonials(DEFAULT_TESTIMONIALS);
        setFaqs(DEFAULT_FAQS);
        setGallery(DEFAULT_GALLERY);
        setLoyaltyConfig(DEFAULT_LOYALTY_CONFIG);
        setAttendanceSettings(DEFAULT_ATTENDANCE_SETTINGS);
        setUpgradeTiers(DEFAULT_FIT_UPGRADE_TIERS);
        setAiSettings(DEFAULT_AI_SETTINGS);
        setStaffRecord(null);
        setMemberRecord(null);
        setLoadingGym(false);
        return;
      }

      if (targetGym.id !== activeGymId) {
        setActiveGymId(targetGym.id);
      }
      try {
        localStorage.setItem(LAST_GYM_STORAGE_KEY, targetGym.id);
      } catch {
        // Ignore storage restrictions
      }
      setIsProvisionedInFirestore(true);

      // Clear per-user branch role/member/draft records before loading the new branch
      setStaffRecord(null);
      setMemberRecord(null);
      setDraftCms(null);

      const fallbackCmsForTarget = buildDefaultCms(targetGym.name);
      const [
        pubCms,
        payCfg,
        gymPlans,
        gymTrainers,
        gymOffers,
        gymTest,
        gymFaqs,
        gymGal,
        gymLoyalty,
        gymAttCfg,
        gymUpgradeTiers,
        gymAiCfg,
      ] = await Promise.all([
        fetchCmsDoc(targetGym.id, "published").catch(() => null),
        fetchPaymentSettings(targetGym.id).catch(() => DEFAULT_PAYMENT_SETTINGS),
        fetchGymPlans(targetGym.id, false).catch(() => DEFAULT_PLANS),
        fetchGymTrainers(targetGym.id, false).catch(() => DEFAULT_TRAINERS),
        fetchGymOffers(targetGym.id, false).catch(() => DEFAULT_OFFERS),
        fetchGymTestimonials(targetGym.id, false).catch(() => DEFAULT_TESTIMONIALS),
        fetchGymFaqs(targetGym.id).catch(() => DEFAULT_FAQS),
        fetchGymGallery(targetGym.id).catch(() => DEFAULT_GALLERY),
        fetchLoyaltyConfig(targetGym.id).catch(() => DEFAULT_LOYALTY_CONFIG),
        fetchAttendanceSettings(targetGym.id).catch(() => DEFAULT_ATTENDANCE_SETTINGS),
        fetchFitnessUpgradeTiers(targetGym.id, false).catch(() => DEFAULT_FIT_UPGRADE_TIERS),
        fetchGymAiSettings(targetGym.id).catch(() => DEFAULT_AI_SETTINGS),
      ]);

      const resolvedCms = pubCms || fallbackCmsForTarget;
      setPublishedCms(resolvedCms);
      setPaymentSettings(payCfg);
      setPlans(gymPlans);
      setTrainers(gymTrainers);
      setOffers(gymOffers);
      setTestimonials(gymTest);
      setFaqs(gymFaqs);
      setGallery(gymGal);
      setLoyaltyConfig(gymLoyalty);
      setAttendanceSettings(gymAttCfg);
      setUpgradeTiers(gymUpgradeTiers);
      setAiSettings(gymAiCfg);

      if (user) {
        const [staff, member] = await Promise.all([
          fetchStaffRecord(targetGym.id, user.uid).catch(() => null),
          fetchMemberRecord(targetGym.id, user.uid).catch(() => null),
        ]);
        setStaffRecord(staff);
        setMemberRecord(member);

        const isOwner = targetGym.ownerUid === user.uid;
        if (isOwner || (staff && staff.active)) {
          const draft = await fetchCmsDoc(targetGym.id, "draft").catch(() => null);
          setDraftCms(draft || resolvedCms);
        } else {
          setDraftCms(null);
        }
      }
    } catch (err) {
      console.error("Failed loading gym context:", err);
    } finally {
      setLoadingGym(false);
    }
  }, [activeGymId, user, userAccount?.joinedGymIds]);

  useEffect(() => {
    if (authReady) {
      loadGymData();
    }
  }, [authReady, loadGymData]);

  const selectGym = useCallback(
    (gymIdOrSlug: string) => {
      manualSwitchRef.current = true;
      const all = [...managedGyms, ...gyms];
      const found = all.find((g) => g.id === gymIdOrSlug || g.slug === gymIdOrSlug);
      const nextId = found ? found.id : gymIdOrSlug;
      setActiveGymId(nextId);
      try {
        localStorage.setItem(LAST_GYM_STORAGE_KEY, nextId);
      } catch {
        // Ignore storage restrictions
      }
    },
    [gyms, managedGyms]
  );

  const activeGym =
    managedGyms.find((g) => g.id === activeGymId) ||
    gyms.find((g) => g.id === activeGymId) ||
    buildDefaultGym(user?.uid || "public", activeGymId);

  return (
    <GymContext.Provider
      value={{
        platformSettings,
        gyms,
        managedGyms,
        activeGymId: activeGym.id,
        activeGym,
        isProvisionedInFirestore,
        publishedCms,
        draftCms,
        paymentSettings,
        plans,
        trainers,
        offers,
        testimonials,
        faqs,
        gallery,
        loyaltyConfig,
        attendanceSettings,
        upgradeTiers,
        aiSettings,
        staffRecord,
        memberRecord,
        loadingGym,
        selectGym,
        reloadGymData: loadGymData,
      }}
    >
      {children}
    </GymContext.Provider>
  );
};

export function useGym(): GymContextValue {
  const ctx = useContext(GymContext);
  if (!ctx) throw new Error("useGym must be used inside GymProvider");
  return ctx;
}
