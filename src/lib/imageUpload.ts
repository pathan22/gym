export type ImageUploadPreset = "favicon" | "logo" | "qr" | "banner" | "gallery" | "avatar" | "proof";

interface PresetRule {
  maxDimension: number;
  maxBytes: number;
  preferPng?: boolean;
  label: string;
}

const PRESET_RULES: Record<ImageUploadPreset, PresetRule> = {
  favicon: { maxDimension: 96, maxBytes: 40_000, preferPng: true, label: "Favicon" },
  logo: { maxDimension: 480, maxBytes: 120_000, preferPng: true, label: "Gym Logo" },
  qr: { maxDimension: 640, maxBytes: 140_000, preferPng: false, label: "UPI QR Code" },
  banner: { maxDimension: 1400, maxBytes: 220_000, preferPng: false, label: "Hero Banner" },
  gallery: { maxDimension: 1200, maxBytes: 210_000, preferPng: false, label: "Gallery Photo" },
  avatar: { maxDimension: 720, maxBytes: 160_000, preferPng: false, label: "Profile Photo" },
  proof: { maxDimension: 1280, maxBytes: 300_000, preferPng: false, label: "Payment Screenshot" },
};

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/svg+xml",
]);

const MAX_RAW_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ProcessedImageResult {
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

function readFileAsDataUrl(file: File, onProgress?: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(45, Math.max(10, Math.round((evt.loaded / evt.total) * 45)));
        onProgress(pct);
      }
    };
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Invalid file data."));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image could not be decoded. Please try PNG, JPG, or WebP."));
    img.src = src;
  });
}

export async function processImageUpload(
  file: File,
  preset: ImageUploadPreset,
  onProgress?: (pct: number) => void
): Promise<ProcessedImageResult> {
  const rule = PRESET_RULES[preset];
  const fileType = (file.type || "").toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(fileType) && !/\.(png|jpe?g|webp|ico|svg)$/i.test(file.name)) {
    throw new Error(`${rule.label} must be a PNG, JPG, WebP, SVG, or ICO image.`);
  }
  if (file.size > MAX_RAW_INPUT_BYTES) {
    throw new Error(`Image file is too large (max 10 MB). Please choose a smaller file.`);
  }

  onProgress?.(10);
  const rawDataUrl = await readFileAsDataUrl(file, onProgress);
  onProgress?.(55);

  // Small SVG or ICO favicons/logos can pass directly if already within limit
  if (
    (fileType === "image/svg+xml" || fileType.includes("icon")) &&
    rawDataUrl.length <= rule.maxBytes
  ) {
    onProgress?.(100);
    return {
      dataUrl: rawDataUrl,
      mimeType: fileType || "image/png",
      sizeBytes: rawDataUrl.length,
      width: rule.maxDimension,
      height: rule.maxDimension,
    };
  }

  const img = await loadImageElement(rawDataUrl);
  onProgress?.(70);

  let targetW = img.naturalWidth || rule.maxDimension;
  let targetH = img.naturalHeight || rule.maxDimension;
  if (targetW > rule.maxDimension || targetH > rule.maxDimension) {
    const ratio = Math.min(rule.maxDimension / targetW, rule.maxDimension / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser image canvas is unavailable.");
  }

  if (!rule.preferPng) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  onProgress?.(85);

  // Try WebP/PNG or JPEG progressive compression until within rule.maxBytes
  const tryFormats = rule.preferPng
    ? ["image/png", "image/webp", "image/jpeg"]
    : ["image/webp", "image/jpeg"];

  let bestUrl = "";
  let bestMime = "image/jpeg";

  for (const mime of tryFormats) {
    if (mime === "image/png") {
      const candidate = canvas.toDataURL("image/png");
      if (candidate.length <= rule.maxBytes) {
        bestUrl = candidate;
        bestMime = "image/png";
        break;
      }
      continue;
    }
    for (const quality of [0.86, 0.74, 0.62, 0.5, 0.38]) {
      const candidate = canvas.toDataURL(mime, quality);
      if (!bestUrl || candidate.length < bestUrl.length) {
        bestUrl = candidate;
        bestMime = mime;
      }
      if (candidate.length <= rule.maxBytes) {
        bestUrl = candidate;
        bestMime = mime;
        break;
      }
    }
    if (bestUrl && bestUrl.length <= rule.maxBytes) break;
  }

  // If still slightly above budget, downscale 65% once
  if (bestUrl.length > rule.maxBytes) {
    const smallW = Math.max(48, Math.round(targetW * 0.65));
    const smallH = Math.max(48, Math.round(targetH * 0.65));
    canvas.width = smallW;
    canvas.height = smallH;
    const ctx2 = canvas.getContext("2d");
    if (ctx2) {
      if (!rule.preferPng) {
        ctx2.fillStyle = "#ffffff";
        ctx2.fillRect(0, 0, smallW, smallH);
      }
      ctx2.drawImage(img, 0, 0, smallW, smallH);
      bestUrl = canvas.toDataURL("image/jpeg", 0.68);
      bestMime = "image/jpeg";
      targetW = smallW;
      targetH = smallH;
    }
  }

  if (!bestUrl || bestUrl.length > rule.maxBytes + 40_000) {
    throw new Error(`${rule.label} could not be compressed small enough. Please choose a smaller image.`);
  }

  onProgress?.(100);
  return {
    dataUrl: bestUrl,
    mimeType: bestMime,
    sizeBytes: bestUrl.length,
    width: targetW,
    height: targetH,
  };
}
