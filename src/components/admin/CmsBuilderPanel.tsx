import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  Palette,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useGym } from "../../contexts/GymContext";
import {
  GymCmsConfig,
  GymFaq,
  GymGalleryItem,
  GymOffer,
  GymTestimonial,
  GymTrainer,
  MembershipPlan,
} from "../../types/saas";
import {
  deleteGymFaq,
  deleteGymGalleryItem,
  deleteGymOffer,
  deleteGymPlan,
  deleteGymTestimonial,
  deleteGymTrainer,
  publishCmsConfig,
  saveCmsDraft,
  saveGymFaq,
  saveGymGalleryItem,
  saveGymOffer,
  saveGymPlan,
  saveGymTestimonial,
  saveGymTrainer,
} from "../../services/gymService";
import { GYM_ASSETS } from "../../lib/assets";
import { FONT_PAIRINGS, GYM_THEME_PRESETS } from "../../lib/themes";
import { processImageUpload } from "../../lib/imageUpload";
import { SafeImage } from "../SafeImage";
import { formatCurrency } from "../../lib/validation";

interface CmsBuilderPanelProps {
  onOpenPreview: (draft: GymCmsConfig) => void;
}

type CmsTab =
  | "brand"
  | "hero"
  | "sections"
  | "plans"
  | "trainers"
  | "offers"
  | "testimonials"
  | "faqs"
  | "gallery"
  | "contact";

export const CmsBuilderPanel: React.FC<CmsBuilderPanelProps> = ({ onOpenPreview }) => {
  const {
    activeGymId,
    publishedCms,
    draftCms,
    plans,
    trainers,
    offers,
    testimonials,
    faqs,
    gallery,
    reloadGymData,
  } = useGym();

  const [tab, setTab] = useState<CmsTab>("brand");
  const [cms, setCms] = useState<GymCmsConfig>(draftCms || publishedCms);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Plan Form (Create / Edit)
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState("");
  const [planPrice, setPlanPrice] = useState("1999");
  const [planDays, setPlanDays] = useState("30");
  const [planBillingLabel, setPlanBillingLabel] = useState("1 Month");
  const [planAudience, setPlanAudience] = useState("Member plan");
  const [planDiscount, setPlanDiscount] = useState("");
  const [planIsTrial, setPlanIsTrial] = useState(false);
  const [planFeatures, setPlanFeatures] = useState("Full floor access, Locker access");

  // Trainer Form (Create / Edit)
  const [editingTrainerId, setEditingTrainerId] = useState<string | null>(null);
  const [trainerName, setTrainerName] = useState("");
  const [trainerDesignation, setTrainerDesignation] = useState("Head Strength Coach");
  const [trainerSpec, setTrainerSpec] = useState("Strength & Conditioning");
  const [trainerExp, setTrainerExp] = useState("5");
  const [trainerBio, setTrainerBio] = useState("");
  const [trainerPhoto, setTrainerPhoto] = useState<string>(GYM_ASSETS.trainerMale);

  // Offer Form (Create / Edit)
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [offerTitle, setOfferTitle] = useState("");
  const [offerDiscount, setOfferDiscount] = useState("20% Off");
  const [offerCode, setOfferCode] = useState("");
  const [offerDesc, setOfferDesc] = useState("Limited-time membership promotion.");

  // Testimonial Form (Create / Edit)
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [testAuthor, setTestAuthor] = useState("");
  const [testRole, setTestRole] = useState("");
  const [testOutcome, setTestOutcome] = useState("");
  const [testQuote, setTestQuote] = useState("");

  // FAQ Form (Create / Edit)
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [faqQ, setFaqQ] = useState("");
  const [faqA, setFaqA] = useState("");

  // Gallery Form (Create / Edit)
  const [editingGalId, setEditingGalId] = useState<string | null>(null);
  const [galTitle, setGalTitle] = useState("");
  const [galCat, setGalCat] = useState("Strength");
  const [galUrl, setGalUrl] = useState<string>(GYM_ASSETS.galleryFloor);

  useEffect(() => {
    setCms(draftCms || publishedCms);
  }, [draftCms, publishedCms]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3500);
  };

  const handleImageSelect = async (
    file: File | undefined,
    preset: "logo" | "favicon" | "banner" | "avatar" | "gallery",
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    setUploadError(null);
    try {
      const result = await processImageUpload(file, preset, setUploadProgress);
      onDone(result.dataUrl);
      setTimeout(() => setUploadProgress(0), 600);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Image upload failed.");
      setUploadProgress(0);
    }
  };

  const applyThemePreset = (presetId: string) => {
    const preset = GYM_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCms((prev) => ({
      ...prev,
      themePreset: preset.id,
      surfaceMode: preset.surfaceMode,
      primaryColor: preset.primaryColor,
      secondaryColor: preset.secondaryColor,
      backgroundColor: preset.backgroundColor,
      buttonColor: preset.buttonColor,
      buttonTextColor: preset.buttonTextColor,
      headingFont: preset.headingFont,
      bodyFont: preset.bodyFont,
    }));
    notify(`Applied "${preset.name}" theme preset. Save or Publish when ready.`);
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      await saveCmsDraft(activeGymId, cms);
      await reloadGymData();
      notify("Draft saved. Click Preview or Publish to update the live website.");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await publishCmsConfig(activeGymId, cms);
      await reloadGymData();
      notify("Published! All branding, theme, and content changes are now live.");
    } finally {
      setPublishing(false);
    }
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= cms.sections.length) return;
    const copy = [...cms.sections];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    setCms({ ...cms, sections: copy });
  };

  const toggleSectionVisible = (index: number) => {
    const copy = [...cms.sections];
    copy[index] = { ...copy[index], visible: !copy[index].visible };
    setCms({ ...cms, sections: copy });
  };

  const updateSectionHeading = (index: number, heading: string) => {
    const copy = [...cms.sections];
    copy[index] = { ...copy[index], heading };
    setCms({ ...cms, sections: copy });
  };

  const resetPlanForm = () => {
    setEditingPlanId(null);
    setPlanName("");
    setPlanPrice("1999");
    setPlanDays("30");
    setPlanBillingLabel("1 Month");
    setPlanAudience("Member plan");
    setPlanDiscount("");
    setPlanIsTrial(false);
    setPlanFeatures("Full floor access, Locker access");
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
    const daysNum = Number(planDays) || 30;
    const existing = plans.find((p) => p.id === editingPlanId);
    const plan: MembershipPlan = {
      id: editingPlanId || `plan-${Date.now()}`,
      name: planName.trim(),
      audience: planAudience.trim() || (planIsTrial ? "Starter Trial" : "Member plan"),
      price: Number(planPrice) || 0,
      currency: existing?.currency || "INR",
      durationDays: daysNum,
      billingLabel: planBillingLabel.trim() || `${daysNum} Days`,
      discountLabel: planDiscount.trim(),
      isTrial: planIsTrial,
      features: planFeatures.split(",").map((s) => s.trim()).filter(Boolean),
      featured: existing?.featured ?? false,
      active: existing?.active ?? true,
    };
    await saveGymPlan(activeGymId, plan);
    resetPlanForm();
    await reloadGymData();
    notify("Membership plan saved.");
  };

  const resetTrainerForm = () => {
    setEditingTrainerId(null);
    setTrainerName("");
    setTrainerDesignation("Head Strength Coach");
    setTrainerSpec("Strength & Conditioning");
    setTrainerExp("5");
    setTrainerBio("");
    setTrainerPhoto(GYM_ASSETS.trainerMale);
  };

  const handleSaveTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trainerName.trim()) return;
    const existing = trainers.find((t) => t.id === editingTrainerId);
    const trainer: GymTrainer = {
      id: editingTrainerId || `trainer-${Date.now()}`,
      uid: existing?.uid,
      name: trainerName.trim(),
      designation: trainerDesignation.trim() || trainerSpec.trim() || "Coach",
      specialty: trainerSpec.trim(),
      experienceYears: Number(trainerExp) || 3,
      bio: trainerBio.trim() || "Certified performance coach.",
      photoUrl: trainerPhoto.trim() || GYM_ASSETS.trainerMale,
      active: existing?.active ?? true,
    };
    await saveGymTrainer(activeGymId, trainer);
    resetTrainerForm();
    await reloadGymData();
    notify("Trainer profile saved.");
  };

  const resetOfferForm = () => {
    setEditingOfferId(null);
    setOfferTitle("");
    setOfferDiscount("20% Off");
    setOfferCode("");
    setOfferDesc("Limited-time membership promotion.");
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim()) return;
    const existing = offers.find((o) => o.id === editingOfferId);
    const offer: GymOffer = {
      id: editingOfferId || `offer-${Date.now()}`,
      title: offerTitle.trim(),
      discountText: offerDiscount.trim(),
      code: offerCode.trim().toUpperCase(),
      description: offerDesc.trim() || "Limited-time membership promotion.",
      active: existing?.active ?? true,
    };
    await saveGymOffer(activeGymId, offer);
    resetOfferForm();
    await reloadGymData();
    notify("Offer saved.");
  };

  const resetTestForm = () => {
    setEditingTestId(null);
    setTestAuthor("");
    setTestRole("");
    setTestOutcome("");
    setTestQuote("");
  };

  const handleSaveTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testAuthor.trim() || !testQuote.trim()) return;
    const existing = testimonials.find((t) => t.id === editingTestId);
    const t: GymTestimonial = {
      id: editingTestId || `test-${Date.now()}`,
      authorName: testAuthor.trim(),
      role: testRole.trim() || "Club Member",
      outcome: testOutcome.trim(),
      quote: testQuote.trim(),
      published: existing?.published ?? true,
    };
    await saveGymTestimonial(activeGymId, t);
    resetTestForm();
    await reloadGymData();
    notify("Testimonial saved.");
  };

  const resetFaqForm = () => {
    setEditingFaqId(null);
    setFaqQ("");
    setFaqA("");
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqQ.trim() || !faqA.trim()) return;
    const existing = faqs.find((f) => f.id === editingFaqId);
    const f: GymFaq = {
      id: editingFaqId || `faq-${Date.now()}`,
      question: faqQ.trim(),
      answer: faqA.trim(),
      order: existing?.order ?? faqs.length + 1,
    };
    await saveGymFaq(activeGymId, f);
    resetFaqForm();
    await reloadGymData();
    notify("FAQ saved.");
  };

  const resetGalForm = () => {
    setEditingGalId(null);
    setGalTitle("");
    setGalCat("Strength");
    setGalUrl(GYM_ASSETS.galleryFloor);
  };

  const handleSaveGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galTitle.trim() || !galUrl.trim()) return;
    const existing = gallery.find((g) => g.id === editingGalId);
    const g: GymGalleryItem = {
      id: editingGalId || `gal-${Date.now()}`,
      title: galTitle.trim(),
      category: galCat.trim() || "Facility",
      imageUrl: galUrl.trim(),
      order: existing?.order ?? gallery.length + 1,
    };
    await saveGymGalleryItem(activeGymId, g);
    resetGalForm();
    await reloadGymData();
    notify("Gallery item saved.");
  };

  const currentPairingId =
    FONT_PAIRINGS.find(
      (f) => f.headingFont === cms.headingFont && f.bodyFont === cms.bodyFont
    )?.id || FONT_PAIRINGS[0].id;

  const tabs: { id: CmsTab; label: string }[] = [
    { id: "brand", label: "Brand, Theme & Fonts" },
    { id: "hero", label: "Hero, Banner & Facilities" },
    { id: "sections", label: "Sections & Order" },
    { id: "plans", label: "Plans & Pricing" },
    { id: "trainers", label: "Trainers" },
    { id: "offers", label: "Offers" },
    { id: "testimonials", label: "Testimonials" },
    { id: "faqs", label: "FAQs" },
    { id: "gallery", label: "Gallery & Media" },
    { id: "contact", label: "Contact & Socials" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-100">Website Customization</h2>
          <p className="text-xs text-zinc-400">
            Customize your gym&apos;s logo, favicon, theme colors, typography, trainers, plans, gallery, and layout, preview changes, and publish live.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={saving}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save Draft"}
          </button>
          <button
            type="button"
            onClick={() => onOpenPreview(cms)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview Site
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
          >
            <Globe className="w-3.5 h-3.5" />
            {publishing ? "Publishing..." : "Publish Live"}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-medium">
          {statusMsg}
        </div>
      )}
      {uploadError && (
        <div className="rounded-lg px-4 py-2.5 bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {uploadError}
        </div>
      )}
      {uploadProgress > 0 && uploadProgress < 100 && (
        <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${uploadProgress}%` }} />
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-900 border border-zinc-800 rounded-lg">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.id ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "brand" && (
        <div className="space-y-6">
          {/* Theme Presets */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Professional Website Theme Presets</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {GYM_THEME_PRESETS.map((preset) => {
                const isSelected = cms.themePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyThemePreset(preset.id)}
                    className={`text-left rounded-xl border p-3.5 space-y-2 transition-all cursor-pointer ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/10"
                        : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full border border-zinc-700" style={{ backgroundColor: preset.backgroundColor }} />
                      <span className="w-4 h-4 rounded-full" style={{ backgroundColor: preset.primaryColor }} />
                      <span className="w-4 h-4 rounded-full" style={{ backgroundColor: preset.secondaryColor }} />
                    </div>
                    <div className="text-xs font-semibold text-white">{preset.name}</div>
                    <p className="text-[11px] text-zinc-400 line-clamp-2">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Identity, Logo, Favicon, Typography & Colors */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Website Title / Brand Name</label>
                <input
                  type="text"
                  value={cms.brandName}
                  onChange={(e) => setCms({ ...cms, brandName: e.target.value, logoText: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg px-3.5 text-sm bg-zinc-950 border border-zinc-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Typography Pairing</label>
                <select
                  value={currentPairingId}
                  onChange={(e) => {
                    const pair = FONT_PAIRINGS.find((p) => p.id === e.target.value);
                    if (pair) {
                      setCms({ ...cms, headingFont: pair.headingFont, bodyFont: pair.bodyFont });
                    }
                  }}
                  className="w-full min-h-[42px] rounded-lg px-3.5 text-sm bg-zinc-950 border border-zinc-800"
                >
                  {FONT_PAIRINGS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Logo + Favicon Uploads */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-zinc-800">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">Gym Logo</label>
                  {cms.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setCms({ ...cms, logoUrl: "" })}
                      className="text-xs text-rose-400 hover:underline cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center justify-center shrink-0">
                    {cms.logoUrl ? (
                      <img src={cms.logoUrl} alt="Gym logo" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[11px] text-zinc-500">None</span>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs font-medium text-emerald-400 hover:bg-zinc-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleImageSelect(e.target.files?.[0], "logo", (url) =>
                            setCms((prev) => ({ ...prev, logoUrl: url }))
                          )
                        }
                      />
                    </label>
                    <input
                      type="text"
                      value={cms.logoUrl || ""}
                      onChange={(e) => setCms({ ...cms, logoUrl: e.target.value })}
                      placeholder="Or paste Logo URL..."
                      className="w-full rounded-lg px-3 py-1.5 text-xs bg-zinc-950 border border-zinc-800"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">Browser Favicon</label>
                  {cms.faviconUrl && (
                    <button
                      type="button"
                      onClick={() => setCms({ ...cms, faviconUrl: "" })}
                      className="text-xs text-rose-400 hover:underline cursor-pointer"
                    >
                      Remove Favicon
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex items-center justify-center shrink-0">
                    {cms.faviconUrl ? (
                      <img src={cms.faviconUrl} alt="Favicon" className="w-8 h-8 object-contain" />
                    ) : (
                      <span className="text-[11px] text-zinc-500">Default</span>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs font-medium text-emerald-400 hover:bg-zinc-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Favicon (PNG/ICO/WebP)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/x-icon"
                        className="hidden"
                        onChange={(e) =>
                          handleImageSelect(e.target.files?.[0], "favicon", (url) =>
                            setCms((prev) => ({ ...prev, faviconUrl: url }))
                          )
                        }
                      />
                    </label>
                    <input
                      type="text"
                      value={cms.faviconUrl || ""}
                      onChange={(e) => setCms({ ...cms, faviconUrl: e.target.value })}
                      placeholder="Or paste Favicon URL..."
                      className="w-full rounded-lg px-3 py-1.5 text-xs bg-zinc-950 border border-zinc-800"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Surface & Custom Palette Pickers */}
            <div className="pt-4 border-t border-zinc-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-300">Surface &amp; Custom Colors</span>
                <div className="flex items-center gap-2">
                  {(["dark", "light"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        setCms({
                          ...cms,
                          surfaceMode: mode,
                          backgroundColor: mode === "light" ? "#fafaf9" : "#09090b",
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer capitalize ${
                        cms.surfaceMode === mode
                          ? "border-emerald-500 bg-emerald-500/10 text-emerald-400"
                          : "border-zinc-800 bg-zinc-950 text-zinc-400"
                      }`}
                    >
                      {mode} Mode
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {(
                  [
                    { key: "primaryColor", label: "Primary Color", fallback: "#10b981" },
                    { key: "secondaryColor", label: "Secondary Color", fallback: "#14b8a6" },
                    { key: "backgroundColor", label: "Background", fallback: "#09090b" },
                    { key: "buttonColor", label: "Button Color", fallback: "#10b981" },
                    { key: "buttonTextColor", label: "Button Text", fallback: "#09090b" },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-1.5">
                    <span className="block text-[11px] text-zinc-400">{item.label}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={(cms[item.key] as string) || item.fallback}
                        onChange={(e) => setCms({ ...cms, [item.key]: e.target.value })}
                        className="h-8 w-10 rounded bg-transparent border border-zinc-700 cursor-pointer"
                      />
                      <span className="text-xs font-mono text-zinc-300">
                        {(cms[item.key] as string) || item.fallback}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "hero" && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Hero Headline</label>
            <input
              type="text"
              value={cms.heroHeadline}
              onChange={(e) => setCms({ ...cms, heroHeadline: e.target.value })}
              className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Website Description / Hero Subheadline</label>
            <textarea
              rows={2}
              value={cms.heroSubheadline || ""}
              onChange={(e) => setCms({ ...cms, heroSubheadline: e.target.value })}
              className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Primary CTA Button Label</label>
              <input
                type="text"
                value={cms.heroCtaText || ""}
                onChange={(e) => setCms({ ...cms, heroCtaText: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-300">Homepage Hero Banner</label>
                <label className="text-xs text-emerald-400 hover:underline cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Banner
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      handleImageSelect(e.target.files?.[0], "banner", (url) =>
                        setCms((prev) => ({ ...prev, heroImageUrl: url }))
                      )
                    }
                  />
                </label>
              </div>
              <input
                type="text"
                value={cms.heroImageUrl || ""}
                onChange={(e) => setCms({ ...cms, heroImageUrl: e.target.value })}
                placeholder="Upload above or paste banner URL..."
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setCms({ ...cms, heroImageUrl: GYM_ASSETS.heroFacility })} className="text-xs text-emerald-400 hover:underline cursor-pointer">
                  Strength Bay
                </button>
                <button type="button" onClick={() => setCms({ ...cms, heroImageUrl: GYM_ASSETS.cardioRecovery })} className="text-xs text-emerald-400 hover:underline cursor-pointer">
                  Conditioning Studio
                </button>
                <button type="button" onClick={() => setCms({ ...cms, heroImageUrl: GYM_ASSETS.galleryFloor })} className="text-xs text-emerald-400 hover:underline cursor-pointer">
                  Turf Floor
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-800 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">About / Introduction Title</label>
              <input
                type="text"
                value={cms.aboutTitle || ""}
                onChange={(e) => setCms({ ...cms, aboutTitle: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">About Description</label>
              <textarea
                rows={3}
                value={cms.aboutBody || ""}
                onChange={(e) => setCms({ ...cms, aboutBody: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-zinc-300">Facility &amp; Equipment Highlights</label>
              <button
                type="button"
                onClick={() =>
                  setCms({
                    ...cms,
                    facilities: [
                      ...(cms.facilities || []),
                      { title: "New Training Zone", metric: "24/7 Access", description: "Custom equipment & coaching area." },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Facility Card
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(cms.facilities || []).map((fac, idx) => (
                <div key={idx} className="p-3.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={fac.title}
                      onChange={(e) => {
                        const next = [...(cms.facilities || [])];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setCms({ ...cms, facilities: next });
                      }}
                      placeholder="Facility Title"
                      className="flex-1 rounded px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-800"
                    />
                    <input
                      type="text"
                      value={fac.metric}
                      onChange={(e) => {
                        const next = [...(cms.facilities || [])];
                        next[idx] = { ...next[idx], metric: e.target.value };
                        setCms({ ...cms, facilities: next });
                      }}
                      placeholder="Metric"
                      className="w-28 rounded px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-800 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = (cms.facilities || []).filter((_, i) => i !== idx);
                        setCms({ ...cms, facilities: next });
                      }}
                      className="p-1.5 text-red-400 hover:bg-zinc-900 rounded cursor-pointer"
                      aria-label="Remove facility"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={fac.description}
                    onChange={(e) => {
                      const next = [...(cms.facilities || [])];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setCms({ ...cms, facilities: next });
                    }}
                    placeholder="Short description"
                    className="w-full rounded px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-800"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "sections" && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-3">
          <p className="text-xs text-zinc-400 mb-3">
            Reorder homepage sections, rename headings, or hide sections from your live storefront.
          </p>
          {cms.sections.map((sec, idx) => (
            <div
              key={sec.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-zinc-950 border border-zinc-800"
            >
              <div className="flex-1 flex items-center gap-3">
                <span className="text-xs font-mono text-zinc-500 w-6 tabular-nums">0{idx + 1}</span>
                <div className="flex-1">
                  <div className="text-xs text-zinc-400">{sec.label}</div>
                  <input
                    type="text"
                    value={sec.heading}
                    onChange={(e) => updateSectionHeading(idx, e.target.value)}
                    className="mt-1 w-full rounded px-2.5 py-1 text-sm bg-zinc-900 border border-zinc-800"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => moveSection(idx, -1)}
                  disabled={idx === 0}
                  className="p-2 rounded border border-zinc-800 text-zinc-300 disabled:opacity-30 cursor-pointer"
                  aria-label="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSection(idx, 1)}
                  disabled={idx === cms.sections.length - 1}
                  className="p-2 rounded border border-zinc-800 text-zinc-300 disabled:opacity-30 cursor-pointer"
                  aria-label="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleSectionVisible(idx)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                    sec.visible
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      : "bg-zinc-900 text-zinc-500 border border-zinc-800"
                  }`}
                >
                  {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {sec.visible ? "Visible" : "Hidden"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "plans" && (
        <div className="space-y-5">
          <form onSubmit={handleSavePlan} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                {editingPlanId ? "Edit Membership Plan" : "Add Membership Plan"}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: "7d Trial", days: "7", bill: "7 Days", trial: true },
                  { label: "1 Month", days: "30", bill: "1 Month", trial: false },
                  { label: "3 Months", days: "90", bill: "3 Months", trial: false },
                  { label: "6 Months", days: "180", bill: "6 Months", trial: false },
                  { label: "12 Months", days: "365", bill: "12 Months", trial: false },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPlanDays(preset.days);
                      setPlanBillingLabel(preset.bill);
                      setPlanIsTrial(preset.trial);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                      planDays === preset.days
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-700 bg-zinc-950 text-zinc-400"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                {editingPlanId && (
                  <button type="button" onClick={resetPlanForm} className="text-xs text-zinc-400 hover:text-white px-2">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Plan Name (e.g. Quarterly Pro)"
                className="min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="number"
                required
                value={planPrice}
                onChange={(e) => setPlanPrice(e.target.value)}
                placeholder="Price (INR)"
                className="min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
              />
              <input
                type="number"
                required
                min={1}
                max={3650}
                value={planDays}
                onChange={(e) => setPlanDays(e.target.value)}
                placeholder="Duration (Days)"
                className="min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
              />
              <input
                type="text"
                value={planDiscount}
                onChange={(e) => setPlanDiscount(e.target.value)}
                placeholder="Badge (e.g. Save 20%)"
                className="min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingPlanId ? "Update Plan" : "Add Plan"}
              </button>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="text"
                value={planFeatures}
                onChange={(e) => setPlanFeatures(e.target.value)}
                placeholder="Comma-separated features"
                className="flex-1 min-h-[44px] rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={planIsTrial}
                  onChange={(e) => setPlanIsTrial(e.target.checked)}
                  className="rounded border-zinc-700"
                />
                Mark as Trial Pass
              </label>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((p) => (
              <div key={p.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold">{p.name}</h4>
                    <span className="font-mono text-sm text-emerald-400 tabular-nums">
                      {formatCurrency(p.price, p.currency)}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">
                    {p.durationDays} days ({p.billingLabel || `${p.durationDays}d`}) · {p.features.length} features
                    {p.isTrial ? " · Trial" : ""}
                    {p.discountLabel ? ` · ${p.discountLabel}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPlanId(p.id);
                      setPlanName(p.name);
                      setPlanPrice(String(p.price));
                      setPlanDays(String(p.durationDays));
                      setPlanBillingLabel(p.billingLabel || `${p.durationDays} Days`);
                      setPlanAudience(p.audience || "Member plan");
                      setPlanDiscount(p.discountLabel || "");
                      setPlanIsTrial(Boolean(p.isTrial));
                      setPlanFeatures(p.features.join(", "));
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await saveGymPlan(activeGymId, { ...p, featured: !p.featured });
                      await reloadGymData();
                    }}
                    className={`min-h-[36px] text-xs font-medium cursor-pointer ${
                      p.featured ? "text-emerald-400" : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {p.featured ? "Featured" : "Feature"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await saveGymPlan(activeGymId, { ...p, active: !p.active });
                      await reloadGymData();
                    }}
                    className={`min-h-[36px] text-xs font-medium cursor-pointer ${
                      p.active ? "text-zinc-300" : "text-amber-400"
                    }`}
                  >
                    {p.active ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteGymPlan(activeGymId, p.id);
                      await reloadGymData();
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 text-xs text-red-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "trainers" && (
        <div className="space-y-5">
          <form onSubmit={handleSaveTrainer} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {editingTrainerId ? "Edit Trainer Profile" : "Add Coach to Website Showcase"}
              </h3>
              {editingTrainerId && (
                <button type="button" onClick={resetTrainerForm} className="text-xs text-zinc-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={trainerName}
                onChange={(e) => setTrainerName(e.target.value)}
                placeholder="Coach Name"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="text"
                value={trainerDesignation}
                onChange={(e) => setTrainerDesignation(e.target.value)}
                placeholder="Designation (e.g. Head Strength Coach)"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="text"
                required
                value={trainerSpec}
                onChange={(e) => setTrainerSpec(e.target.value)}
                placeholder="Specialty"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="number"
                value={trainerExp}
                onChange={(e) => setTrainerExp(e.target.value)}
                placeholder="Years Exp"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 tabular-nums"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="flex items-center gap-2">
                <label className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-emerald-400 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Photo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      handleImageSelect(e.target.files?.[0], "avatar", (url) => setTrainerPhoto(url))
                    }
                  />
                </label>
                <input
                  type="text"
                  value={trainerPhoto}
                  onChange={(e) => setTrainerPhoto(e.target.value)}
                  placeholder="Or paste photo URL"
                  className="flex-1 rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
                />
              </div>
              <input
                type="text"
                value={trainerBio}
                onChange={(e) => setTrainerBio(e.target.value)}
                placeholder="Short bio & certifications"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {editingTrainerId ? "Update Coach" : "Add Coach"}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {trainers.map((t) => (
              <div key={t.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex items-center gap-4">
                <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0">
                  <SafeImage src={t.photoUrl} alt={t.name} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-semibold text-emerald-400 truncate">
                    {t.designation || t.specialty}
                  </div>
                  <h4 className="text-sm font-semibold truncate">{t.name}</h4>
                  <p className="text-xs text-zinc-400 truncate">{t.specialty}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTrainerId(t.id);
                      setTrainerName(t.name);
                      setTrainerDesignation(t.designation || t.specialty);
                      setTrainerSpec(t.specialty);
                      setTrainerExp(String(t.experienceYears ?? 5));
                      setTrainerBio(t.bio || "");
                      setTrainerPhoto(t.photoUrl || GYM_ASSETS.trainerMale);
                    }}
                    className="p-2 text-zinc-300 hover:bg-zinc-800 rounded cursor-pointer"
                    aria-label="Edit trainer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteGymTrainer(activeGymId, t.id);
                      await reloadGymData();
                    }}
                    className="p-2 text-red-400 hover:bg-zinc-800 rounded cursor-pointer"
                    aria-label="Remove trainer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "offers" && (
        <div className="space-y-5">
          <form onSubmit={handleSaveOffer} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={offerTitle}
              onChange={(e) => setOfferTitle(e.target.value)}
              placeholder="Offer Title"
              className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
            />
            <input
              type="text"
              required
              value={offerDiscount}
              onChange={(e) => setOfferDiscount(e.target.value)}
              placeholder="Discount (e.g. 20% Off)"
              className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
            />
            <input
              type="text"
              value={offerCode}
              onChange={(e) => setOfferCode(e.target.value)}
              placeholder="Promo Code"
              className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
            />
            <input
              type="text"
              value={offerDesc}
              onChange={(e) => setOfferDesc(e.target.value)}
              placeholder="Short description"
              className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
            />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                {editingOfferId ? "Update" : "Add Offer"}
              </button>
              {editingOfferId && (
                <button type="button" onClick={resetOfferForm} className="px-2 rounded-lg border border-zinc-700 text-zinc-400">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2">
            {offers.map((o) => (
              <div key={o.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-mono text-emerald-400">{o.discountText}</span>
                  <h4 className="text-sm font-semibold">{o.title} {o.code ? `(${o.code})` : ""}</h4>
                  <p className="text-xs text-zinc-400">{o.description}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOfferId(o.id);
                      setOfferTitle(o.title);
                      setOfferDiscount(o.discountText);
                      setOfferCode(o.code || "");
                      setOfferDesc(o.description || "");
                    }}
                    className="p-2 text-zinc-300 cursor-pointer"
                    aria-label="Edit offer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteGymOffer(activeGymId, o.id);
                      await reloadGymData();
                    }}
                    className="p-2 text-red-400 cursor-pointer"
                    aria-label="Delete offer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "testimonials" && (
        <div className="space-y-5">
          <form onSubmit={handleSaveTestimonial} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={testAuthor}
                onChange={(e) => setTestAuthor(e.target.value)}
                placeholder="Member Name"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="text"
                value={testRole}
                onChange={(e) => setTestRole(e.target.value)}
                placeholder="Role / Membership"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="text"
                value={testOutcome}
                onChange={(e) => setTestOutcome(e.target.value)}
                placeholder="Measurable Outcome"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
            <textarea
              rows={2}
              required
              value={testQuote}
              onChange={(e) => setTestQuote(e.target.value)}
              placeholder="Testimonial quote"
              className="w-full rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
            />
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                {editingTestId ? "Update Testimonial" : "Add Testimonial"}
              </button>
              {editingTestId && (
                <button type="button" onClick={resetTestForm} className="px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-300">
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2">
            {testimonials.map((t) => (
              <div key={t.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold">{t.authorName}</h4>
                  <p className="text-xs text-zinc-400">{t.quote}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTestId(t.id);
                      setTestAuthor(t.authorName);
                      setTestRole(t.role || "");
                      setTestOutcome(t.outcome || "");
                      setTestQuote(t.quote);
                    }}
                    className="p-2 text-zinc-300 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteGymTestimonial(activeGymId, t.id);
                      await reloadGymData();
                    }}
                    className="p-2 text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "faqs" && (
        <div className="space-y-5">
          <form onSubmit={handleSaveFaq} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
            <input
              type="text"
              required
              value={faqQ}
              onChange={(e) => setFaqQ(e.target.value)}
              placeholder="FAQ Question"
              className="w-full rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
            />
            <textarea
              rows={2}
              required
              value={faqA}
              onChange={(e) => setFaqA(e.target.value)}
              placeholder="FAQ Answer"
              className="w-full rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
            />
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                {editingFaqId ? "Update FAQ" : "Add FAQ"}
              </button>
              {editingFaqId && (
                <button type="button" onClick={resetFaqForm} className="px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-300">
                  Cancel
                </button>
              )}
            </div>
          </form>
          <div className="space-y-2">
            {faqs.map((f) => (
              <div key={f.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold">{f.question}</h4>
                  <p className="text-xs text-zinc-400">{f.answer}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFaqId(f.id);
                      setFaqQ(f.question);
                      setFaqA(f.answer);
                    }}
                    className="p-2 text-zinc-300 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteGymFaq(activeGymId, f.id);
                      await reloadGymData();
                    }}
                    className="p-2 text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "gallery" && (
        <div className="space-y-5">
          <form onSubmit={handleSaveGallery} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={galTitle}
                onChange={(e) => setGalTitle(e.target.value)}
                placeholder="Photo Title"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <input
                type="text"
                value={galCat}
                onChange={(e) => setGalCat(e.target.value)}
                placeholder="Category (Strength, Cardio, Recovery)"
                className="rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
              />
              <div className="flex items-center gap-2">
                <label className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-emerald-400 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      handleImageSelect(e.target.files?.[0], "gallery", (url) => setGalUrl(url))
                    }
                  />
                </label>
                <input
                  type="text"
                  required
                  value={galUrl}
                  onChange={(e) => setGalUrl(e.target.value)}
                  placeholder="Or paste Image URL"
                  className="flex-1 rounded-lg px-3 py-2 text-sm bg-zinc-950 border border-zinc-800"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer">
                {editingGalId ? "Update Photo" : "Add Photo to Gallery"}
              </button>
              {editingGalId && (
                <button type="button" onClick={resetGalForm} className="px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-300">
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {gallery.map((g) => (
              <div key={g.id} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
                <div className="aspect-[4/3]">
                  <SafeImage src={g.imageUrl} alt={g.title} />
                </div>
                <div className="p-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-zinc-400">{g.category}</p>
                    <h4 className="text-sm font-semibold">{g.title}</h4>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGalId(g.id);
                        setGalTitle(g.title);
                        setGalCat(g.category || "Facility");
                        setGalUrl(g.imageUrl);
                      }}
                      className="p-2 text-zinc-300 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteGymGalleryItem(activeGymId, g.id);
                        await reloadGymData();
                      }}
                      className="p-2 text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "contact" && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Contact Phone</label>
              <input
                type="text"
                value={cms.contactPhone || ""}
                onChange={(e) => setCms({ ...cms, contactPhone: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Contact Email</label>
              <input
                type="email"
                value={cms.contactEmail || ""}
                onChange={(e) => setCms({ ...cms, contactEmail: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Street Address</label>
              <input
                type="text"
                value={cms.address || ""}
                onChange={(e) => setCms({ ...cms, address: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">WhatsApp Number</label>
              <input
                type="text"
                value={cms.whatsappNumber || ""}
                onChange={(e) => setCms({ ...cms, whatsappNumber: e.target.value })}
                placeholder="918639943613"
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Instagram URL</label>
              <input
                type="text"
                value={cms.instagramUrl || ""}
                onChange={(e) => setCms({ ...cms, instagramUrl: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">YouTube URL</label>
              <input
                type="text"
                value={cms.youtubeUrl || ""}
                onChange={(e) => setCms({ ...cms, youtubeUrl: e.target.value })}
                className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
