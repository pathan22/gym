import { GymCmsConfig } from "../types/saas";

export interface GymThemePreset {
  id: string;
  name: string;
  description: string;
  surfaceMode: "dark" | "light";
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  buttonColor: string;
  buttonTextColor: string;
  headingFont: string;
  bodyFont: string;
}

export interface FontPairingOption {
  id: string;
  label: string;
  headingFont: string;
  bodyFont: string;
}

export const FONT_PAIRINGS: FontPairingOption[] = [
  {
    id: "athletic",
    label: "Barlow Condensed + Plus Jakarta Sans (Athletic)",
    headingFont: "Barlow Condensed",
    bodyFont: "Plus Jakarta Sans",
  },
  {
    id: "kinetic",
    label: "Oswald + Urbanist (Strength Club)",
    headingFont: "Oswald",
    bodyFont: "Urbanist",
  },
  {
    id: "precision",
    label: "Antonio + Manrope (High Contrast)",
    headingFont: "Antonio",
    bodyFont: "Manrope",
  },
  {
    id: "editorial",
    label: "Cormorant Garamond + DM Sans (Luxury Studio)",
    headingFont: "Cormorant Garamond",
    bodyFont: "DM Sans",
  },
  {
    id: "boutique",
    label: "Playfair Display + Public Sans (Wellness Club)",
    headingFont: "Playfair Display",
    bodyFont: "Public Sans",
  },
];

export const GYM_THEME_PRESETS: GymThemePreset[] = [
  {
    id: "obsidian-volt",
    name: "Obsidian Athletic",
    description: "Deep charcoal surfaces with crisp emerald performance accents.",
    surfaceMode: "dark",
    primaryColor: "#10b981",
    secondaryColor: "#14b8a6",
    backgroundColor: "#09090b",
    buttonColor: "#10b981",
    buttonTextColor: "#09090b",
    headingFont: "Barlow Condensed",
    bodyFont: "Plus Jakarta Sans",
  },
  {
    id: "crimson-iron",
    name: "Iron Forge",
    description: "Heavy strength gym aesthetic with warm crimson & amber steel tones.",
    surfaceMode: "dark",
    primaryColor: "#ef4444",
    secondaryColor: "#f59e0b",
    backgroundColor: "#0c0a09",
    buttonColor: "#ef4444",
    buttonTextColor: "#ffffff",
    headingFont: "Oswald",
    bodyFont: "Urbanist",
  },
  {
    id: "cobalt-velocity",
    name: "Cobalt Velocity",
    description: "Conditioning and turf club palette with electric blue contrast.",
    surfaceMode: "dark",
    primaryColor: "#3b82f6",
    secondaryColor: "#06b6d4",
    backgroundColor: "#090d16",
    buttonColor: "#3b82f6",
    buttonTextColor: "#ffffff",
    headingFont: "Antonio",
    bodyFont: "Manrope",
  },
  {
    id: "alabaster-studio",
    name: "Alabaster Studio",
    description: "Bright daytime pilates, strength, and longevity club aesthetic.",
    surfaceMode: "light",
    primaryColor: "#059669",
    secondaryColor: "#0f766e",
    backgroundColor: "#fafaf9",
    buttonColor: "#059669",
    buttonTextColor: "#ffffff",
    headingFont: "Cormorant Garamond",
    bodyFont: "DM Sans",
  },
  {
    id: "sandstone-club",
    name: "Sandstone Wellness",
    description: "Warm editorial light palette crafted for boutique coaching studios.",
    surfaceMode: "light",
    primaryColor: "#b45309",
    secondaryColor: "#78350f",
    backgroundColor: "#f5f5f4",
    buttonColor: "#1c1917",
    buttonTextColor: "#fafaf9",
    headingFont: "Playfair Display",
    bodyFont: "Public Sans",
  },
];

export function applyGymDocumentMeta(cms: GymCmsConfig, gymName: string) {
  if (typeof document === "undefined") return;

  const titleBrand = cms.brandName?.trim() || gymName || "Titan Fitness";
  document.title = `${titleBrand} — Membership & Coaching Portal`;

  const descMeta = document.querySelector('meta[name="description"]');
  if (descMeta && cms.heroSubheadline) {
    descMeta.setAttribute("content", cms.heroSubheadline.slice(0, 220));
  }

  let iconLink = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (cms.faviconUrl && cms.faviconUrl.trim()) {
    if (!iconLink) {
      iconLink = document.createElement("link");
      iconLink.rel = "icon";
      document.head.appendChild(iconLink);
    }
    iconLink.href = cms.faviconUrl.trim();
  } else if (iconLink) {
    iconLink.remove();
  }

  const root = document.documentElement;
  if (cms.headingFont) {
    root.style.setProperty("--font-display", `'${cms.headingFont}', sans-serif`);
  }
  if (cms.bodyFont) {
    root.style.setProperty("--font-sans", `'${cms.bodyFont}', system-ui, -apple-system, sans-serif`);
  }
  if (cms.primaryColor) {
    root.style.setProperty("--gym-accent", cms.primaryColor);
  }
  if (cms.secondaryColor) {
    root.style.setProperty("--gym-secondary", cms.secondaryColor);
  }
}
