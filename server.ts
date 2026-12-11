import express, { Request, Response } from "express";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { GYM_THEME_PRESETS } from "./src/lib/themes";
import { DEFAULT_SAAS_PLANS } from "./src/lib/saasDefaults";
import { clampNum, clampStr, isValidEmail, sanitizeId, sanitizeSlug } from "./src/lib/validation";

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "2mb" }));

// Ephemeral per-process fallback if QR_SIGNING_SECRET is not set in environment
const QR_SIGNING_SECRET =
  (process.env.QR_SIGNING_SECRET && process.env.QR_SIGNING_SECRET.trim()) ||
  crypto.randomBytes(32).toString("hex");

// Serve gym media assets (gym.mp4, qr.png) cleanly
app.use("/static", express.static(path.join(process.cwd(), "static")));

interface FirebaseRuntimeConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function getFirebaseRuntimeConfig(): FirebaseRuntimeConfig {
  try {
    const cfgPath = path.join(process.cwd(), "firebase-applet-config.json");
    const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as Partial<FirebaseRuntimeConfig>;
    return {
      projectId: parsed.projectId || "",
      apiKey: parsed.apiKey || "",
      firestoreDatabaseId: parsed.firestoreDatabaseId || "(default)",
    };
  } catch {
    return { projectId: "", apiKey: "", firestoreDatabaseId: "(default)" };
  }
}

type FirestoreValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

function encodeFirestoreValue(val: unknown): FirestoreValue {
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (val && typeof val === "object") {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: "" };
}

function encodeFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

interface CommitWriteInput {
  docPath: string;
  fields: Record<string, FirestoreValue>;
  serverTimeFields?: string[];
  existsPrecondition?: boolean;
}

async function commitFirestoreWrites(
  fbCfg: FirebaseRuntimeConfig,
  idToken: string,
  writes: CommitWriteInput[],
  deletePaths: string[] = []
): Promise<{ ok: boolean; status: number; errorText: string }> {
  const docNamePrefix = `projects/${fbCfg.projectId}/databases/${fbCfg.firestoreDatabaseId}/documents`;
  const commitUrl = `https://firestore.googleapis.com/v1/${docNamePrefix}:commit`;
  const formattedWrites = [
    ...writes.map((w) => ({
      update: {
        name: `${docNamePrefix}/${w.docPath}`,
        fields: w.fields,
      },
      ...(w.serverTimeFields && w.serverTimeFields.length > 0
        ? {
            updateTransforms: w.serverTimeFields.map((fieldPath) => ({
              fieldPath,
              setToServerValue: "REQUEST_TIME",
            })),
          }
        : {}),
      ...(w.existsPrecondition !== undefined
        ? { currentDocument: { exists: w.existsPrecondition } }
        : {}),
    })),
    ...deletePaths.map((dp) => ({
      delete: `${docNamePrefix}/${dp}`,
    })),
  ];

  const res = await fetch(commitUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes: formattedWrites }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    return { ok: false, status: res.status, errorText };
  }
  return { ok: true, status: res.status, errorText: "" };
}

function decodeFirestoreField(val?: FirestoreValue): unknown {
  if (!val) return undefined;
  if (typeof val.stringValue === "string") return val.stringValue;
  if (typeof val.booleanValue === "boolean") return val.booleanValue;
  if (typeof val.doubleValue === "number") return val.doubleValue;
  if (typeof val.integerValue === "string") return Number(val.integerValue);
  if (val.arrayValue) {
    return (val.arrayValue.values || []).map((v) => decodeFirestoreField(v));
  }
  if (val.mapValue?.fields) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields)) {
      obj[k] = decodeFirestoreField(v);
    }
    return obj;
  }
  return undefined;
}

function decodeFirestoreDoc(doc: { fields?: Record<string, FirestoreValue> }): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    result[k] = decodeFirestoreField(v);
  }
  return result;
}

interface VerifiedFirebaseCaller {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(
  idToken: string,
  apiKey: string
): Promise<VerifiedFirebaseCaller | null> {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const payload = (await res.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = payload.users?.[0];
  if (!user?.localId) return null;
  return {
    uid: user.localId,
    email: user.email,
    emailVerified: user.emailVerified === true,
  };
}

async function isVerifiedSuperAdmin(
  baseDocUrl: string,
  caller: VerifiedFirebaseCaller,
  idToken: string
): Promise<boolean> {
  if (caller.emailVerified && caller.email === "pathanadil2004@gmail.com") {
    return true;
  }
  const superProbe = await fetch(
    `${baseDocUrl}/platformAdmins/${encodeURIComponent(caller.uid)}`,
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  return superProbe.ok;
}

async function verifyGymAdminAccess(
  baseDocUrl: string,
  gymId: string,
  caller: VerifiedFirebaseCaller,
  idToken: string
): Promise<{
  authorized: boolean;
  role: "super_admin" | "gym_admin" | "manager" | "owner" | "none";
  gymDoc: Record<string, unknown> | null;
}> {
  const [superAdmin, gymRes, staffRes] = await Promise.all([
    isVerifiedSuperAdmin(baseDocUrl, caller, idToken),
    fetch(`${baseDocUrl}/gyms/${encodeURIComponent(gymId)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
    fetch(`${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/staff/${encodeURIComponent(caller.uid)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    }),
  ]);

  let gymDoc: Record<string, unknown> | null = null;
  if (gymRes.ok) {
    const raw = (await gymRes.json()) as { fields?: Record<string, FirestoreValue> };
    gymDoc = decodeFirestoreDoc(raw);
  }

  if (superAdmin) {
    return { authorized: true, role: "super_admin", gymDoc };
  }

  if (staffRes.ok) {
    const raw = (await staffRes.json()) as { fields?: Record<string, FirestoreValue> };
    const staffDoc = decodeFirestoreDoc(raw);
    const role = String(staffDoc.role || "");
    if (staffDoc.active === true && (role === "gym_admin" || role === "manager")) {
      return { authorized: true, role: role as "gym_admin" | "manager", gymDoc };
    }
  }

  if (gymDoc && gymDoc.ownerUid === caller.uid) {
    return { authorized: true, role: "owner", gymDoc };
  }

  return { authorized: false, role: "none", gymDoc };
}

// Per-IP sliding-window rate limiter & usage guard for AI endpoints
const aiRateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_MINUTE = 18;

function checkAiRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = (aiRateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= MAX_REQUESTS_PER_MINUTE) {
    const oldest = prev[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    aiRateBuckets.set(ip, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  aiRateBuckets.set(ip, prev);
  if (aiRateBuckets.size > 2000) {
    for (const [k, timestamps] of aiRateBuckets.entries()) {
      if (timestamps.every((t) => now - t >= RATE_WINDOW_MS)) {
        aiRateBuckets.delete(k);
      }
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function handleGeminiError(res: Response, err: unknown) {
  const raw = err instanceof Error ? err.message : String(err);
  console.error("Gemini API error:", raw);
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return res.status(403).json({
      error: "Gemini API key permission denied or invalid. Please check your key in Settings > Secrets.",
    });
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return res.status(429).json({
      error: "Gemini rate limit reached. Please wait a moment and try again.",
    });
  }
  return res.status(502).json({
    error: "Unable to reach Google Gemini right now. Please try again shortly.",
  });
}

// Health check endpoint for platform diagnostics
app.get("/api/health", (_req: Request, res: Response) => {
  const fbCfg = getFirebaseRuntimeConfig();
  const qrAssetPresent = fs.existsSync(path.join(process.cwd(), "static", "qr.png"));
  res.json({
    status: "ok",
    aiProvider: "google-gemini",
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    firebaseProjectId: fbCfg.projectId,
    firestoreDatabaseId: fbCfg.firestoreDatabaseId,
    qrAssetPresent,
    timestamp: new Date().toISOString(),
  });
});

function getFirestoreBaseUrl(fbCfg: FirebaseRuntimeConfig): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbCfg.projectId
  )}/databases/${encodeURIComponent(fbCfg.firestoreDatabaseId)}/documents`;
}

async function listFirestoreCollection(
  baseDocUrl: string,
  collectionPath: string,
  idToken: string,
  pageSize = 300
): Promise<{ status: number; docs: Array<Record<string, unknown>> }> {
  const res = await fetch(`${baseDocUrl}/${collectionPath}?pageSize=${pageSize}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    return { status: res.status, docs: [] };
  }
  const json = (await res.json()) as {
    documents?: Array<{ name?: string; fields?: Record<string, FirestoreValue> }>;
  };
  const docs = (json.documents || []).map((doc) => {
    const decoded = decodeFirestoreDoc(doc);
    if (!decoded.id && doc.name) {
      const parts = doc.name.split("/");
      decoded.id = parts[parts.length - 1];
    }
    return decoded;
  });
  return { status: 200, docs };
}

function signQrPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", QR_SIGNING_SECRET)
    .update(payloadB64)
    .digest("hex")
    .slice(0, 24);
}

// Issue rotating zero-PII signed QR token for an authenticated gym member
app.post("/api/qr/token", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ error: "Sign in required to generate QR pass." });
  }

  const gymId = typeof req.body?.gymId === "string" ? req.body.gymId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(gymId)) {
    return res.status(400).json({ error: "Invalid gym context." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    const memberRes = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/members/${encodeURIComponent(caller.uid)}`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (!memberRes.ok) {
      return res.status(404).json({ error: "Member profile not found for this gym branch." });
    }

    let ttlSeconds = 90;
    let branchName = "Main Branch";
    const settingsRes = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/attendanceSettings/config`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (settingsRes.ok) {
      const settingsRaw = (await settingsRes.json()) as { fields?: Record<string, FirestoreValue> };
      const settings = decodeFirestoreDoc(settingsRaw);
      const configuredTtl = Number(settings.qrRotationSeconds || 90);
      if (Number.isFinite(configuredTtl)) {
        ttlSeconds = Math.min(600, Math.max(30, Math.round(configuredTtl)));
      }
      if (typeof settings.branchName === "string" && settings.branchName.trim()) {
        branchName = settings.branchName.trim();
      }
    }

    const nowSec = Math.floor(Date.now() / 1000);
    // Zero PII inside QR payload: only version, gymId, memberUid, random nonce, issuedAt, expiry
    const payloadObj = {
      v: 2,
      gid: gymId,
      mid: caller.uid,
      n: crypto.randomBytes(6).toString("hex"),
      iat: nowSec,
      exp: nowSec + ttlSeconds,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
    const sig = signQrPayload(payloadB64);
    const token = `TQR2.${payloadB64}.${sig}`;

    return res.json({
      token,
      ttlSeconds,
      expiresAt: (nowSec + ttlSeconds) * 1000,
      branchName,
    });
  } catch (err) {
    console.error("QR token issue error:", err);
    return res.status(500).json({ error: "Unable to issue QR token." });
  }
});

// Verify scanned rotating QR token (Staff/Admin only)
app.post("/api/qr/verify", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ valid: false, error: "Staff authentication required." });
  }

  const gymId = typeof req.body?.gymId === "string" ? req.body.gymId.trim() : "";
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(gymId)) {
    return res.status(400).json({ valid: false, error: "Invalid gym branch context." });
  }
  if (!token || token.length > 512) {
    return res.status(400).json({ valid: false, error: "Empty or malformed QR code." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ valid: false, error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ valid: false, error: "Staff session expired." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    // Verify caller is authorized staff or super admin for this gym via Firestore rules
    const attListProbe = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/staff/${encodeURIComponent(caller.uid)}`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    let isAuthorizedStaff = false;
    if (attListProbe.ok) {
      const staffRaw = (await attListProbe.json()) as { fields?: Record<string, FirestoreValue> };
      const staffDoc = decodeFirestoreDoc(staffRaw);
      isAuthorizedStaff =
        staffDoc.active === true &&
        ["gym_admin", "manager", "trainer"].includes(String(staffDoc.role || ""));
    }
    if (!isAuthorizedStaff) {
      if (await isVerifiedSuperAdmin(baseDocUrl, caller, idToken)) {
        isAuthorizedStaff = true;
      }
    }
    if (!isAuthorizedStaff) {
      return res.status(403).json({
        valid: false,
        code: "unauthorized_scanner",
        error: "Only active gym staff or admins can verify member attendance.",
      });
    }

    let allowStaticFallback = false;
    const settingsRes = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/attendanceSettings/config`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (settingsRes.ok) {
      const settingsRaw = (await settingsRes.json()) as { fields?: Record<string, FirestoreValue> };
      const settings = decodeFirestoreDoc(settingsRaw);
      allowStaticFallback = settings.allowStaticTokenFallback === true;
    }

    if (token.startsWith("TQR2.")) {
      const parts = token.split(".");
      if (parts.length !== 3) {
        return res.status(400).json({ valid: false, code: "invalid_qr", error: "Malformed QR token structure." });
      }
      const [, payloadB64, sig] = parts;
      const expectedSig = signQrPayload(payloadB64);
      const sigBuf = Buffer.from(sig, "utf8");
      const expectedBuf = Buffer.from(expectedSig, "utf8");
      if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return res.status(400).json({
          valid: false,
          code: "invalid_signature",
          error: "QR signature verification failed. Pass may be tampered or from another session.",
        });
      }

      const decoded = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
        v?: number;
        gid?: string;
        mid?: string;
        n?: string;
        iat?: number;
        exp?: number;
      };
      if (decoded.gid !== gymId) {
        return res.status(400).json({
          valid: false,
          code: "branch_mismatch",
          error: "QR pass belongs to a different gym branch.",
        });
      }
      const nowSec = Math.floor(Date.now() / 1000);
      if (!decoded.exp || nowSec > decoded.exp) {
        return res.status(400).json({
          valid: false,
          code: "expired_qr",
          error: "QR code expired (screenshot protection). Ask the member to show their live Member Pass.",
        });
      }
      return res.json({
        valid: true,
        mode: "rotating_signed",
        memberUid: decoded.mid,
        gymId: decoded.gid,
        nonce: decoded.n || "",
      });
    }

    if (!allowStaticFallback) {
      return res.status(400).json({
        valid: false,
        code: "static_disabled",
        error: "Static QR tokens are disabled by gym policy. Scan the member's live rotating QR pass.",
      });
    }

    return res.json({
      valid: true,
      mode: "static_fallback",
      staticQrToken: token,
    });
  } catch (err) {
    console.error("QR verify error:", err);
    return res.status(500).json({ valid: false, error: "Unable to verify QR code right now." });
  }
});

// Authoritative Server-Side Coupon Validation (Scoped Per Gym + User Token Verified)
app.post("/api/validate-coupon", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ valid: false, error: "Please sign in to apply a coupon." });
  }

  const gymId = typeof req.body?.gymId === "string" ? req.body.gymId.trim() : "";
  const rawCode = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
  const planId = typeof req.body?.planId === "string" ? req.body.planId.trim() : "";
  const requestedAmount = Number(req.body?.amount ?? 0);

  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(gymId)) {
    return res.status(400).json({ valid: false, error: "Invalid gym context." });
  }
  if (!/^[A-Z0-9_-]{2,40}$/.test(rawCode)) {
    return res.status(400).json({ valid: false, error: "Enter a valid coupon code (letters/numbers)." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ valid: false, error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ valid: false, error: "Session expired. Please sign in again." });
    }

    const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbCfg.projectId
    )}/databases/${encodeURIComponent(fbCfg.firestoreDatabaseId)}/documents`;

    const couponRes = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/coupons/${encodeURIComponent(rawCode)}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
      }
    );

    if (!couponRes.ok) {
      return res.status(404).json({
        valid: false,
        error: "Coupon code is invalid, inactive, or does not belong to this gym.",
      });
    }

    const couponRaw = (await couponRes.json()) as { fields?: Record<string, FirestoreValue> };
    const coupon = decodeFirestoreDoc(couponRaw);

    if (coupon.active !== true) {
      return res.status(400).json({ valid: false, error: "This coupon is currently disabled." });
    }

    // Expiry check
    if (typeof coupon.expiryDate === "string" && coupon.expiryDate.trim()) {
      const expStr = coupon.expiryDate.trim();
      const expTime = expStr.includes("T") ? new Date(expStr).getTime() : new Date(`${expStr}T23:59:59Z`).getTime();
      if (!Number.isNaN(expTime) && expTime < Date.now()) {
        return res.status(400).json({ valid: false, error: `Coupon ${rawCode} expired on ${expStr}.` });
      }
    }

    // Authoritative plan or fitness upgrade tier lookup if planId is passed
    let originalAmount = Number.isFinite(requestedAmount) && requestedAmount >= 0 ? requestedAmount : 0;
    let currency = "INR";
    if (planId && /^[a-zA-Z0-9_-]{1,128}$/.test(planId)) {
      const normalizedTierId = planId.startsWith("upgrade-") ? planId.slice(8) : planId;
      const planRes = await fetch(
        `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/plans/${encodeURIComponent(planId)}`,
        {
          headers: { Authorization: `Bearer ${idToken}` },
        }
      );
      if (planRes.ok) {
        const planRaw = (await planRes.json()) as { fields?: Record<string, FirestoreValue> };
        const plan = decodeFirestoreDoc(planRaw);
        if (typeof plan.price === "number" && plan.price >= 0) {
          originalAmount = plan.price;
        }
        if (typeof plan.currency === "string") {
          currency = plan.currency;
        }
      } else {
        const tierRes = await fetch(
          `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/fitnessUpgradeTiers/${encodeURIComponent(normalizedTierId)}`,
          {
            headers: { Authorization: `Bearer ${idToken}` },
          }
        );
        if (tierRes.ok) {
          const tierRaw = (await tierRes.json()) as { fields?: Record<string, FirestoreValue> };
          const tier = decodeFirestoreDoc(tierRaw);
          if (typeof tier.price === "number" && tier.price >= 0) {
            originalAmount = tier.price;
          }
          if (typeof tier.currency === "string") {
            currency = tier.currency;
          }
        }
      }
    }

    // Plan restriction check
    const planIds = Array.isArray(coupon.planIds) ? (coupon.planIds as string[]) : [];
    if (planIds.length > 0 && planId && !planIds.includes(planId)) {
      return res.status(400).json({
        valid: false,
        error: `Coupon ${rawCode} is only valid on selected membership plans.`,
      });
    }

    // Minimum purchase check
    const minPurchaseAmount = Number(coupon.minPurchaseAmount || 0);
    if (minPurchaseAmount > 0 && originalAmount < minPurchaseAmount) {
      return res.status(400).json({
        valid: false,
        error: `Minimum purchase of ${currency === "INR" ? "₹" : `${currency} `}${minPurchaseAmount.toLocaleString()} required for ${rawCode}.`,
      });
    }

    // Global max redemptions check
    const maxRedemptions = Number(coupon.maxRedemptions || 0);
    const usedCount = Number(coupon.usedCount || 0);
    if (maxRedemptions > 0 && usedCount >= maxRedemptions) {
      return res.status(400).json({
        valid: false,
        error: `Coupon ${rawCode} has reached its maximum redemption limit.`,
      });
    }

    // Per-customer redemption limit check
    const perCustomerLimit = Number(coupon.perCustomerLimit || 0);
    if (perCustomerLimit > 0) {
      const queryRes = await fetch(
        `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}:runQuery`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: "couponRedemptions" }],
              where: {
                compositeFilter: {
                  op: "AND",
                  filters: [
                    {
                      fieldFilter: {
                        field: { fieldPath: "memberUid" },
                        op: "EQUAL",
                        value: { stringValue: caller.uid },
                      },
                    },
                    {
                      fieldFilter: {
                        field: { fieldPath: "couponCode" },
                        op: "EQUAL",
                        value: { stringValue: rawCode },
                      },
                    },
                  ],
                },
              },
            },
          }),
        }
      );

      if (queryRes.ok) {
        const rows = (await queryRes.json()) as Array<{
          document?: { fields?: Record<string, FirestoreValue> };
        }>;
        const activeRedemptions = rows.filter((r) => {
          if (!r.document) return false;
          const doc = decodeFirestoreDoc(r.document);
          return doc.status === "Applied" || doc.status === "Pending";
        });
        if (activeRedemptions.length >= perCustomerLimit) {
          return res.status(400).json({
            valid: false,
            error: `You have already reached the per-customer limit (${perCustomerLimit}) for ${rawCode}.`,
          });
        }
      }
    }

    const discountType = coupon.discountType === "fixed" ? "fixed" : "percent";
    const discountValue = Number(coupon.discountValue || 0);
    const rawDiscount =
      discountType === "percent"
        ? Math.round((originalAmount * Math.min(100, Math.max(0, discountValue))) / 100)
        : Math.round(Math.max(0, discountValue));
    const discountAmount = Math.min(originalAmount, rawDiscount);
    const finalAmount = Math.max(0, originalAmount - discountAmount);

    return res.json({
      valid: true,
      coupon: {
        id: String(coupon.id || rawCode),
        code: String(coupon.code || rawCode),
        name: String(coupon.name || rawCode),
        discountType,
        discountValue,
      },
      originalAmount,
      discountAmount,
      finalAmount,
      currency,
    });
  } catch (err) {
    console.error("Coupon validation error:", err);
    return res.status(500).json({ valid: false, error: "Could not validate coupon right now." });
  }
});

// Server-side Gemini Gym Assistant & Fitness Coach (with optional consented injury photo guidance)
app.post("/api/fitness-chat", async (req: Request, res: Response) => {
  const ip = req.ip || "unknown";
  const rate = checkAiRateLimit(ip);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Too many requests. Please wait ${rate.retryAfterSec} seconds before asking again.`,
    });
  }

  const message =
    typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 1500) : "";
  const ctx =
    typeof req.body?.context === "object" && req.body?.context !== null ? req.body.context : {};
  const imageDataUrl =
    typeof req.body?.imageDataUrl === "string" ? req.body.imageDataUrl.trim() : "";
  const consentAccepted = req.body?.consentAccepted === true;

  if (!message) {
    return res.status(400).json({ error: "Message is required." });
  }

  if (imageDataUrl && !consentAccepted) {
    return res.status(400).json({
      error: "Explicit privacy consent is required before analyzing an injury or health photo.",
    });
  }

  let parsedImage: { mimeType: string; data: string } | null = null;
  if (imageDataUrl) {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(imageDataUrl);
    if (!match || match[2].length > 750_000) {
      return res.status(400).json({
        error: "Invalid or oversized image. Please upload a compressed JPG, PNG, or WebP photo.",
      });
    }
    parsedImage = {
      mimeType: match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase(),
      data: match[2],
    };
  }

  // Enforce tenant membership & gym AI policy when token and gymId are supplied
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const gymId = typeof ctx.gymId === "string" ? ctx.gymId.trim() : "";
  const fbCfg = getFirebaseRuntimeConfig();
  if (idToken && /^[a-zA-Z0-9_-]{2,128}$/.test(gymId) && fbCfg.projectId && fbCfg.apiKey) {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }
    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    const [memberRes, staffRes, superAdmin] = await Promise.all([
      fetch(`${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/members/${encodeURIComponent(caller.uid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      fetch(`${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/staff/${encodeURIComponent(caller.uid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      isVerifiedSuperAdmin(baseDocUrl, caller, idToken),
    ]);
    if (!memberRes.ok && !staffRes.ok && !superAdmin) {
      return res.status(403).json({ error: "Tenant access denied: your account is not registered at this gym branch." });
    }
    try {
      const settingsRes = await fetch(
        `${baseDocUrl}/gyms/${encodeURIComponent(gymId)}/aiSettings/config`,
        { headers: { Authorization: `Bearer ${idToken}` } }
      );
      if (settingsRes.ok) {
        const raw = (await settingsRes.json()) as { fields?: Record<string, FirestoreValue> };
        const aiCfg = decodeFirestoreDoc(raw);
        if (aiCfg.memberAiEnabled === false) {
          return res.status(403).json({ error: "AI Fitness Assistant is currently disabled by your gym admin." });
        }
        if (parsedImage && aiCfg.allowInjuryImageUploads === false) {
          return res.status(403).json({ error: "Injury/health photo uploads are disabled by gym policy." });
        }
      }
    } catch {
      // Non-fatal settings probe
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
    });
  }

  const safeName = typeof ctx.name === "string" ? ctx.name.slice(0, 80) : "Member";
  const safeGym = typeof ctx.gymName === "string" ? ctx.gymName.slice(0, 80) : "Gym Club";
  const safePlan = typeof ctx.plan === "string" ? ctx.plan.slice(0, 80) : "Guest";
  const safeUpgrade = typeof ctx.upgradeTier === "string" ? ctx.upgradeTier.slice(0, 80) : "";
  const safeStatus = typeof ctx.membershipStatus === "string" ? ctx.membershipStatus.slice(0, 40) : "";
  const safeGoal = typeof ctx.goal === "string" ? ctx.goal.slice(0, 80) : "General Fitness";
  const safeExp = typeof ctx.experienceLevel === "string" ? ctx.experienceLevel.slice(0, 60) : "Not specified";
  const safeWeight = ctx.weightKg ? `${Number(ctx.weightKg)} kg` : "Not provided";
  const safeHeight = ctx.heightCm ? `${Number(ctx.heightCm)} cm` : "Not provided";
  const safeWorkoutSummary = typeof ctx.workoutSummary === "string" ? ctx.workoutSummary.slice(0, 700) : "";
  const safeDietSummary = typeof ctx.dietSummary === "string" ? ctx.dietSummary.slice(0, 700) : "";
  const safeTrainerNotes = typeof ctx.trainerNotes === "string" ? ctx.trainerNotes.slice(0, 500) : "";
  const safePlansSummary = typeof ctx.plansSummary === "string" ? ctx.plansSummary.slice(0, 600) : "";
  const safeFaqsSummary = typeof ctx.faqsSummary === "string" ? ctx.faqsSummary.slice(0, 600) : "";

  const systemInstruction = [
    `You are ${safeGym}'s official AI Fitness & Nutrition Assistant.`,
    `You help members with:`,
    `1) Personalized workout tweaks, exercise swaps, warm-ups, mobility, and recovery based on their current plan.`,
    `2) Balanced nutrition guidance, protein/calorie framing, and practical meal adjustments.`,
    `3) Gym membership plans, offers, and FAQs.`,
    ``,
    `CRITICAL MEDICAL & SAFETY GUARDRAILS (NEVER VIOLATE):`,
    `- You are NOT a doctor, orthopedic specialist, or physical therapist. NEVER diagnose injuries, tears, fractures, skin conditions, or illnesses from text or photos.`,
    `- NEVER prescribe or recommend specific dosages of medications or painkillers.`,
    `- NEVER advise training through sharp pain, joint instability, locking, swelling, bruising, numbness/tingling, or chest discomfort.`,
    `- If the user uploads an injury/swelling photo or describes pain/injury, ALWAYS recommend: (1) pausing loading on the painful area immediately, (2) optional low-risk non-painful upper/lower alternatives only if completely pain-free, and (3) consulting a qualified physician or physiotherapist — explicitly listing red-flag signs (severe pain, rapid swelling, inability to bear weight, tingling/numbness, deformity).`,
    ``,
    `Member Context:`,
    `- Name: ${safeName}`,
    `- Membership Plan: ${safePlan}${safeStatus ? ` (${safeStatus})` : ""}`,
    safeUpgrade ? `- Coaching/AI Upgrade Tier: ${safeUpgrade}` : "",
    `- Primary Goal: ${safeGoal} | Experience: ${safeExp}`,
    `- Weight: ${safeWeight} | Height: ${safeHeight}`,
    safeWorkoutSummary ? `\nCurrent Workout Plan:\n${safeWorkoutSummary}` : "",
    safeDietSummary ? `\nCurrent Diet Plan:\n${safeDietSummary}` : "",
    safeTrainerNotes ? `\nTrainer Notes:\n${safeTrainerNotes}` : "",
    safePlansSummary ? `\nAvailable Gym Plans:\n${safePlansSummary}` : "",
    safeFaqsSummary ? `\nGym FAQs:\n${safeFaqsSummary}` : "",
    ``,
    `Keep answers structured, supportive, concise (under 260 words unless a full split is requested), and grounded in the member's context.`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const contents = parsedImage
      ? [
          { inlineData: { mimeType: parsedImage.mimeType, data: parsedImage.data } },
          { text: message },
        ]
      : message;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const reply = (response.text ?? "").trim() || "No response generated. Please rephrase your question.";
    return res.json({ reply });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

async function buildBranchAnalyticsSnapshot(
  baseDocUrl: string,
  gymId: string,
  idToken: string,
  prefetchedGymDoc: Record<string, unknown> | null
) {
  const [
    membersRes,
    paymentsRes,
    expensesRes,
    attendanceRes,
    couponsRes,
    redemptionsRes,
    enquiriesRes,
    plansRes,
    trainersRes,
  ] = await Promise.all([
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/members`, idToken, 400),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/payments`, idToken, 400),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/expenses`, idToken, 400),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/attendance`, idToken, 600),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/coupons`, idToken, 100),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/couponRedemptions`, idToken, 300),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/enquiries`, idToken, 150),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/plans`, idToken, 60),
    listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/trainers`, idToken, 60),
  ]);

  if (paymentsRes.status === 403 || expensesRes.status === 403 || membersRes.status === 403) {
    return { forbidden: true as const };
  }

  const gymName = typeof prefetchedGymDoc?.name === "string" && prefetchedGymDoc.name ? prefetchedGymDoc.name : gymId;
  const branchName =
    typeof prefetchedGymDoc?.branchName === "string" && prefetchedGymDoc.branchName
      ? prefetchedGymDoc.branchName
      : "Main Branch";
  const city = typeof prefetchedGymDoc?.city === "string" ? prefetchedGymDoc.city : "";
  const subscriptionStatus =
    typeof prefetchedGymDoc?.subscriptionStatus === "string" ? prefetchedGymDoc.subscriptionStatus : "active";

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const currentMonthKey = todayKey.slice(0, 7);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, "0")}`;
  const dayMs = 86_400_000;
  const nowMidnight = new Date(`${todayKey}T00:00:00Z`).getTime();

  const members = membersRes.docs;
  const payments = paymentsRes.docs;
  const expenses = expensesRes.docs;
  const attendance = attendanceRes.docs;
  const coupons = couponsRes.docs;
  const redemptions = redemptionsRes.docs;
  const enquiries = enquiriesRes.docs;
  const plans = plansRes.docs;
  const trainers = trainersRes.docs;

  const expiringIn7Days: Array<{ name: string; expiryDate: string; planName: string }> = [];
  const expiringIn30Days: Array<{ name: string; expiryDate: string; planName: string }> = [];
  const recentlyExpired: Array<{ name: string; expiryDate: string }> = [];

  for (const m of members) {
    const exp = typeof m.expiryDate === "string" ? m.expiryDate.slice(0, 10) : "";
    if (!exp) continue;
    const diffDays = Math.ceil((new Date(`${exp}T00:00:00Z`).getTime() - nowMidnight) / dayMs);
    if (m.status === "active" && diffDays >= 0 && diffDays <= 7) {
      expiringIn7Days.push({
        name: String(m.name || "Member"),
        expiryDate: exp,
        planName: String(m.planName || "Plan"),
      });
    }
    if (m.status === "active" && diffDays >= 0 && diffDays <= 30) {
      expiringIn30Days.push({
        name: String(m.name || "Member"),
        expiryDate: exp,
        planName: String(m.planName || "Plan"),
      });
    }
    if ((m.status === "expired" || (m.status === "active" && diffDays < 0)) && diffDays >= -14) {
      recentlyExpired.push({
        name: String(m.name || "Member"),
        expiryDate: exp,
      });
    }
  }

  const lastVisitByUid = new Map<string, string>();
  let todayCheckIns = 0;
  let currentMonthCheckIns = 0;
  let prevMonthCheckIns = 0;
  for (const a of attendance) {
    const dk = typeof a.dateKey === "string" ? a.dateKey : "";
    const uid = typeof a.memberUid === "string" ? a.memberUid : "";
    if (dk === todayKey) todayCheckIns += 1;
    if (dk.startsWith(currentMonthKey)) currentMonthCheckIns += 1;
    if (dk.startsWith(prevMonthKey)) prevMonthCheckIns += 1;
    if (uid && dk) {
      const prev = lastVisitByUid.get(uid) || "";
      if (dk > prev) lastVisitByUid.set(uid, dk);
    }
  }

  const inactiveActiveMembers: Array<{ name: string; lastVisit: string }> = [];
  for (const m of members) {
    if (m.status !== "active") continue;
    const uid = String(m.uid || m.id || "");
    const last = lastVisitByUid.get(uid) || "";
    if (!last) {
      inactiveActiveMembers.push({ name: String(m.name || "Member"), lastVisit: "Never" });
    } else {
      const daysSince = Math.floor((nowMidnight - new Date(`${last}T00:00:00Z`).getTime()) / dayMs);
      if (daysSince >= 14) {
        inactiveActiveMembers.push({ name: String(m.name || "Member"), lastVisit: last });
      }
    }
  }

  let totalApprovedRevenue = 0;
  let currentMonthRevenue = 0;
  let prevMonthRevenue = 0;
  let pendingPaymentsCount = 0;
  let pendingPaymentsAmount = 0;
  const pendingPaymentMembers: Array<{ memberName: string; amount: number; planName: string; status: string }> = [];

  for (const p of payments) {
    const amt = Number(p.amount || 0);
    const st = String(p.status || "");
    const dateStr = typeof p.reviewedAt === "string" && p.reviewedAt ? p.reviewedAt.slice(0, 7) : "";
    if (st === "Approved") {
      totalApprovedRevenue += amt;
      if (dateStr === currentMonthKey) currentMonthRevenue += amt;
      else if (dateStr === prevMonthKey) prevMonthRevenue += amt;
    } else if (st === "Pending" || st === "Outstanding") {
      pendingPaymentsCount += 1;
      pendingPaymentsAmount += amt;
      pendingPaymentMembers.push({
        memberName: String(p.memberName || "Member"),
        amount: amt,
        planName: String(p.planName || ""),
        status: st,
      });
    }
  }

  let totalPaidExpenses = 0;
  let currentMonthExpenses = 0;
  let prevMonthExpenses = 0;
  for (const e of expenses) {
    if (e.status !== "Paid") continue;
    const amt = Number(e.amount || 0);
    totalPaidExpenses += amt;
    const dStr = typeof e.expenseDate === "string" ? e.expenseDate.slice(0, 7) : "";
    if (dStr === currentMonthKey) currentMonthExpenses += amt;
    else if (dStr === prevMonthKey) prevMonthExpenses += amt;
  }

  const planStats = plans.map((pl) => {
    const pid = String(pl.id || "");
    const pname = String(pl.name || "");
    const count = members.filter((m) => m.planId === pid || m.planName === pname).length;
    return { name: pname, price: Number(pl.price || 0), memberCount: count };
  });

  const trainerLoads = trainers.map((tr) => {
    const tUid = String(tr.uid || tr.id || "");
    const count = members.filter((m) => m.assignedTrainerUid === tUid).length;
    return { name: String(tr.name || "Trainer"), assignedMembers: count };
  });

  return {
    forbidden: false as const,
    snapshot: {
      gymId,
      gymName,
      branchName,
      city,
      subscriptionStatus,
      asOfDate: todayKey,
      currentMonth: currentMonthKey,
      previousMonth: prevMonthKey,
      members: {
        total: members.length,
        active: members.filter((m) => m.status === "active").length,
        pending: members.filter((m) => m.status === "pending").length,
        expired: members.filter((m) => m.status === "expired").length,
        paused: members.filter((m) => m.status === "paused").length,
        expiringIn7DaysCount: expiringIn7Days.length,
        expiringIn7Days: expiringIn7Days.slice(0, 25),
        expiringIn30DaysCount: expiringIn30Days.length,
        expiringIn30Days: expiringIn30Days.slice(0, 25),
        recentlyExpiredCount: recentlyExpired.length,
        recentlyExpired: recentlyExpired.slice(0, 20),
        inactive14DaysPlusCount: inactiveActiveMembers.length,
        inactive14DaysPlus: inactiveActiveMembers.slice(0, 25),
      },
      finance: {
        totalApprovedRevenue,
        totalPaidExpenses,
        netProfitOverall: totalApprovedRevenue - totalPaidExpenses,
        currentMonthRevenue,
        currentMonthExpenses,
        currentMonthNetProfit: currentMonthRevenue - currentMonthExpenses,
        prevMonthRevenue,
        prevMonthExpenses,
        prevMonthNetProfit: prevMonthRevenue - prevMonthExpenses,
        pendingOrOutstandingCount: pendingPaymentsCount,
        pendingOrOutstandingAmount: pendingPaymentsAmount,
        pendingPaymentsSample: pendingPaymentMembers.slice(0, 20),
      },
      attendance: {
        todayCheckIns,
        currentMonthCheckIns,
        prevMonthCheckIns,
        totalRecordedCheckIns: attendance.length,
      },
      couponsAndOffers: {
        activeCouponsCount: coupons.filter((c) => c.active === true).length,
        totalCouponRedemptions: redemptions.filter((r) => r.status === "Applied").length,
        totalDiscountGiven: redemptions
          .filter((r) => r.status === "Applied")
          .reduce((sum, r) => sum + Number(r.discountAmount || 0), 0),
      },
      plans: planStats,
      trainers: trainerLoads,
      openEnquiriesCount: enquiries.filter((e) => e.status === "New" || e.status === "Contacted").length,
    },
  };
}

// Server-side RBAC-Enforced Gym Business Assistant (Single or Authorized Multi-Branch)
app.post("/api/admin-assistant", async (req: Request, res: Response) => {
  const ip = req.ip || "unknown";
  const rate = checkAiRateLimit(ip);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `Rate limit reached. Try again in ${rate.retryAfterSec} seconds.`,
    });
  }

  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ error: "Admin authentication token required." });
  }

  const singleGymId = typeof req.body?.gymId === "string" ? req.body.gymId.trim() : "";
  const rawGymIds: string[] = Array.isArray(req.body?.gymIds)
    ? (req.body.gymIds as unknown[])
        .filter((id): id is string => typeof id === "string")
        .map((s) => s.trim())
    : [];
  const requestedGymIds = Array.from(
    new Set<string>(rawGymIds.length > 0 ? rawGymIds : singleGymId ? [singleGymId] : [])
  ).slice(0, 15);
  const prompt =
    typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 1200) : "";

  if (requestedGymIds.length === 0 || requestedGymIds.some((gid) => !/^[a-zA-Z0-9_-]{2,128}$/.test(gid))) {
    return res.status(400).json({ error: "One or more valid gymId identifiers are required." });
  }
  if (!prompt) {
    return res.status(400).json({ error: "Question or report instruction is required." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ error: "Server Firebase configuration missing." });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
    });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);

    // Explicitly authorize EVERY requested gym branch BEFORE reading analytics
    const authResults = await Promise.all(
      requestedGymIds.map(async (gid) => ({
        gid,
        access: await verifyGymAdminAccess(baseDocUrl, gid, caller, idToken),
      }))
    );

    const unauthorized = authResults.find((item) => !item.access.authorized);
    if (unauthorized) {
      return res.status(403).json({
        error: `Access denied for gym branch "${unauthorized.gid}". Only active Gym Admins or Managers for authorized branches can query business analytics.`,
      });
    }

    // Check Gym AI toggle on primary branch
    const primaryGymId = requestedGymIds[0];
    const aiCfgRes = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(primaryGymId)}/aiSettings/config`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (aiCfgRes.ok) {
      const raw = (await aiCfgRes.json()) as { fields?: Record<string, FirestoreValue> };
      const aiCfg = decodeFirestoreDoc(raw);
      if (aiCfg.adminAiEnabled === false) {
        return res.status(403).json({ error: "Gym Business Assistant is currently disabled in AI Settings." });
      }
    }

    const branchResults = await Promise.all(
      authResults.map((item) =>
        buildBranchAnalyticsSnapshot(baseDocUrl, item.gid, idToken, item.access.gymDoc)
      )
    );
    if (branchResults.some((r) => r.forbidden)) {
      return res.status(403).json({
        error: "Access denied. Only active Gym Admins or Managers for these branches can query business analytics.",
      });
    }

    const snapshots = branchResults
      .map((r) => (!r.forbidden ? r.snapshot : null))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    const todayKey = snapshots[0]?.asOfDate || new Date().toISOString().slice(0, 10);
    const isMultiBranch = snapshots.length > 1;
    const scopeLabel = isMultiBranch
      ? `${snapshots.length} Authorized Branches (${snapshots.map((s) => s.gymName).join(", ")})`
      : snapshots[0].gymName;

    const aggregateSummary = {
      activeMembers: snapshots.reduce((s, b) => s + b.members.active, 0),
      expiring30d: snapshots.reduce((s, b) => s + b.members.expiringIn30DaysCount, 0),
      pendingPayments: snapshots.reduce((s, b) => s + b.finance.pendingOrOutstandingCount, 0),
      currentMonthRevenue: snapshots.reduce((s, b) => s + b.finance.currentMonthRevenue, 0),
      currentMonthNetProfit: snapshots.reduce((s, b) => s + b.finance.currentMonthNetProfit, 0),
    };

    const payloadContext = isMultiBranch
      ? {
          mode: "authorized_multi_branch_aggregate",
          branchCount: snapshots.length,
          asOfDate: todayKey,
          combinedTotals: {
            ...aggregateSummary,
            totalMembers: snapshots.reduce((s, b) => s + b.members.total, 0),
            totalApprovedRevenue: snapshots.reduce((s, b) => s + b.finance.totalApprovedRevenue, 0),
            totalPaidExpenses: snapshots.reduce((s, b) => s + b.finance.totalPaidExpenses, 0),
            todayCheckIns: snapshots.reduce((s, b) => s + b.attendance.todayCheckIns, 0),
            currentMonthCheckIns: snapshots.reduce((s, b) => s + b.attendance.currentMonthCheckIns, 0),
          },
          branches: snapshots,
        }
      : snapshots[0];

    const systemInstruction = [
      `You are the read-only Gym Business Assistant for ${scopeLabel}.`,
      `Answer the gym admin's operational, retention, revenue, and attendance questions using EXCLUSIVELY the live Firestore database snapshot below.`,
      `RULES:`,
      `- NEVER fabricate, estimate, or guess numbers, member names, or totals not present in the snapshot.`,
      `- If a count is 0 or a list is empty, state clearly that there are 0 matching records.`,
      `- You are strictly read-only: NEVER claim you modified records, sent messages, or updated payments.`,
      `- Currency is INR (₹) unless specified otherwise. Present clear bullets with actionable recommendations.`,
      ``,
      `LIVE DATABASE SNAPSHOT (${todayKey}):`,
      JSON.stringify(payloadContext),
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      },
    });
    const reply = (response.text ?? "").trim() || "No report generated.";
    return res.json({
      reply,
      asOfDate: todayKey,
      branchCount: snapshots.length,
      metricsSummary: aggregateSummary,
    });
  } catch (err) {
    return handleGeminiError(res, err);
  }
});

// Server-Verified Multi-Branch Combined Reporting (Authorized Branches Only)
app.post("/api/tenants/combined-report", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ error: "Authentication required for multi-branch reporting." });
  }

  const rawGymIds: string[] = Array.isArray(req.body?.gymIds)
    ? (req.body.gymIds as unknown[])
        .filter((id): id is string => typeof id === "string")
        .map((s) => s.trim())
    : [];
  const gymIds = Array.from(new Set<string>(rawGymIds)).slice(0, 20);
  if (gymIds.length === 0 || gymIds.some((gid) => !/^[a-zA-Z0-9_-]{2,128}$/.test(gid))) {
    return res.status(400).json({ error: "Provide 1 to 20 valid branch gymIds." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    const authChecks = await Promise.all(
      gymIds.map(async (gid) => ({
        gid,
        access: await verifyGymAdminAccess(baseDocUrl, gid, caller, idToken),
      }))
    );

    const denied = authChecks.find((c) => !c.access.authorized);
    if (denied) {
      return res.status(403).json({
        error: `Unauthorized branch "${denied.gid}". Combined reporting can only aggregate branches where you are owner or active gym admin.`,
      });
    }

    const snapshotsRaw = await Promise.all(
      authChecks.map((c) =>
        buildBranchAnalyticsSnapshot(baseDocUrl, c.gid, idToken, c.access.gymDoc)
      )
    );
    if (snapshotsRaw.some((s) => s.forbidden)) {
      return res.status(403).json({ error: "Branch authorization check failed during query execution." });
    }

    const snapshots = snapshotsRaw
      .map((r) => (!r.forbidden ? r.snapshot : null))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    const totals = {
      totalMembers: snapshots.reduce((sum, s) => sum + s.members.total, 0),
      activeMembers: snapshots.reduce((sum, s) => sum + s.members.active, 0),
      pendingMembers: snapshots.reduce((sum, s) => sum + s.members.pending, 0),
      expiringIn30Days: snapshots.reduce((sum, s) => sum + s.members.expiringIn30DaysCount, 0),
      approvedRevenue: snapshots.reduce((sum, s) => sum + s.finance.totalApprovedRevenue, 0),
      currentMonthRevenue: snapshots.reduce((sum, s) => sum + s.finance.currentMonthRevenue, 0),
      paidExpenses: snapshots.reduce((sum, s) => sum + s.finance.totalPaidExpenses, 0),
      currentMonthExpenses: snapshots.reduce((sum, s) => sum + s.finance.currentMonthExpenses, 0),
      netProfit: snapshots.reduce((sum, s) => sum + s.finance.netProfitOverall, 0),
      pendingPaymentsCount: snapshots.reduce((sum, s) => sum + s.finance.pendingOrOutstandingCount, 0),
      pendingPaymentsAmount: snapshots.reduce((sum, s) => sum + s.finance.pendingOrOutstandingAmount, 0),
      todayCheckIns: snapshots.reduce((sum, s) => sum + s.attendance.todayCheckIns, 0),
      currentMonthCheckIns: snapshots.reduce((sum, s) => sum + s.attendance.currentMonthCheckIns, 0),
    };

    const branches = snapshots.map((s) => ({
      gymId: s.gymId,
      gymName: s.gymName,
      branchName: s.branchName,
      city: s.city,
      subscriptionStatus: s.subscriptionStatus,
      totalMembers: s.members.total,
      activeMembers: s.members.active,
      approvedRevenue: s.finance.totalApprovedRevenue,
      currentMonthRevenue: s.finance.currentMonthRevenue,
      paidExpenses: s.finance.totalPaidExpenses,
      netProfit: s.finance.netProfitOverall,
      pendingPaymentsCount: s.finance.pendingOrOutstandingCount,
      todayCheckIns: s.attendance.todayCheckIns,
      currentMonthCheckIns: s.attendance.currentMonthCheckIns,
    }));

    return res.json({
      asOfDate: snapshots[0]?.asOfDate || new Date().toISOString().slice(0, 10),
      branchCount: branches.length,
      totals,
      branches,
    });
  } catch (err) {
    console.error("Combined branch report error:", err);
    return res.status(500).json({ error: "Unable to generate combined branch report." });
  }
});

// Server-Verified Tenant Portability JSON Export (Strict Tenant Isolation)
app.post("/api/tenants/export", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ error: "Authentication required to export tenant data." });
  }

  const gymId = typeof req.body?.gymId === "string" ? req.body.gymId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(gymId)) {
    return res.status(400).json({ error: "Valid gymId is required for export." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    const access = await verifyGymAdminAccess(baseDocUrl, gymId, caller, idToken);
    if (!access.authorized) {
      return res.status(403).json({
        error: `Access denied. Only active Gym Admins or the Owner of "${gymId}" can export tenant records.`,
      });
    }

    const collectionNames = [
      "cms",
      "paymentSettings",
      "plans",
      "trainers",
      "offers",
      "testimonials",
      "faqs",
      "gallery",
      "loyalty",
      "attendanceSettings",
      "aiSettings",
      "notificationConfig",
      "fitnessUpgradeTiers",
      "staff",
      "staffInvites",
      "members",
      "payments",
      "coupons",
      "couponRedemptions",
      "expenses",
      "attendance",
      "attendanceAuditLogs",
      "enquiries",
      "announcements",
      "loyaltyClaims",
      "referrals",
      "rewardRedemptions",
    ] as const;

    const results = await Promise.all(
      collectionNames.map(async (col) => ({
        col,
        res: await listFirestoreCollection(baseDocUrl, `gyms/${encodeURIComponent(gymId)}/${col}`, idToken, 500),
      }))
    );

    const data: Record<string, Array<Record<string, unknown>>> = {};
    const counts: Record<string, number> = {};
    for (const item of results) {
      data[item.col] = item.res.docs;
      counts[item.col] = item.res.docs.length;
    }

    return res.json({
      exportVersion: 2,
      exportedAt: new Date().toISOString(),
      exportedByUid: caller.uid,
      gymId,
      gym: access.gymDoc,
      counts,
      data,
    });
  } catch (err) {
    console.error("Tenant export error:", err);
    return res.status(500).json({ error: "Failed to export tenant data." });
  }
});

// ==================== GYM OWNER SELF-REGISTRATION & IDEMPOTENT TENANT PROVISIONING ====================

// Assigns role 'gym_owner' securely on the backend and blocks privileged role self-assignment
app.post("/api/owners/register", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ error: "Authentication required to register as a gym owner." });
  }

  const requestedRole = typeof req.body?.role === "string" ? req.body.role.trim().toLowerCase() : "";
  if (requestedRole && requestedRole !== "gym_owner") {
    return res.status(403).json({
      error: "Privileged role assignment is forbidden. Self-registration strictly creates gym_owner accounts.",
    });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Invalid or expired authentication token." });
    }

    const cleanUid = sanitizeId(caller.uid);
    const rawName = typeof req.body?.name === "string" ? req.body.name : "";
    const rawPhone = typeof req.body?.phone === "string" ? req.body.phone : "";
    const rawEmail = typeof req.body?.email === "string" ? req.body.email : "";
    const email = clampStr(caller.email || rawEmail, 200);
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: "A valid owner email address is required." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    const [userRes, privRes] = await Promise.all([
      fetch(`${baseDocUrl}/users/${encodeURIComponent(cleanUid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      fetch(`${baseDocUrl}/users/${encodeURIComponent(cleanUid)}/private/info`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
    ]);

    let existingUserRaw: { fields?: Record<string, FirestoreValue> } | null = null;
    let existingUser: Record<string, unknown> = {};
    if (userRes.ok) {
      existingUserRaw = (await userRes.json()) as { fields?: Record<string, FirestoreValue> };
      existingUser = decodeFirestoreDoc(existingUserRaw);
    }

    let existingPriv: Record<string, unknown> = {};
    if (privRes.ok) {
      existingPriv = decodeFirestoreDoc(
        (await privRes.json()) as { fields?: Record<string, FirestoreValue> }
      );
    }

    const displayName =
      clampStr(rawName, 120) ||
      clampStr(existingUser.displayName, 120) ||
      email.split("@")[0] ||
      "Gym Owner";
    const phone = clampStr(rawPhone, 40) || clampStr(existingPriv.phone, 40);
    const joinedGymIds = Array.isArray(existingUser.joinedGymIds)
      ? (existingUser.joinedGymIds as unknown[])
          .filter((x): x is string => typeof x === "string" && x.length > 0)
          .slice(0, 50)
      : [];

    const userFields = encodeFirestoreFields({
      uid: cleanUid,
      displayName,
      role: "gym_owner",
      photoUrl: clampStr(existingUser.photoUrl, 350000),
      primaryGymId: clampStr(existingUser.primaryGymId, 128),
      joinedGymIds,
      ownerOnboardingCompleted: existingUser.ownerOnboardingCompleted === true,
    });

    const serverTimeFields = ["updatedAt"];
    if (existingUserRaw?.fields?.createdAt?.timestampValue) {
      userFields.createdAt = { timestampValue: existingUserRaw.fields.createdAt.timestampValue };
    } else {
      serverTimeFields.push("createdAt");
    }

    const privFields = encodeFirestoreFields({
      uid: cleanUid,
      email,
      ...(phone ? { phone } : {}),
    });

    const commitRes = await commitFirestoreWrites(fbCfg, idToken, [
      {
        docPath: `users/${cleanUid}`,
        fields: userFields,
        serverTimeFields,
        ...(existingUserRaw ? {} : { existsPrecondition: false }),
      },
      {
        docPath: `users/${cleanUid}/private/info`,
        fields: privFields,
        serverTimeFields: ["updatedAt"],
      },
    ]);

    if (!commitRes.ok) {
      console.error("Owner registration Firestore error:", commitRes.status, commitRes.errorText);
      return res.status(commitRes.status === 403 ? 403 : 500).json({
        error: "Unable to persist gym owner profile in Firestore.",
      });
    }

    return res.json({
      ok: true,
      profile: {
        uid: cleanUid,
        displayName,
        role: "gym_owner",
        email,
        phone,
      },
    });
  } catch (err) {
    console.error("Owner registration error:", err);
    return res.status(500).json({ error: "Unable to complete gym owner registration." });
  }
});

// Idempotent Gym Tenant Provisioning Endpoint (generates unique gymId/slug, seeds defaults, sets pending_review)
app.post("/api/tenants/create", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ error: "Authentication required to create a gym." });
  }

  const forbiddenRole = typeof req.body?.role === "string" ? req.body.role.trim().toLowerCase() : "";
  if (forbiddenRole && forbiddenRole !== "gym_owner") {
    return res.status(403).json({ error: "Forbidden role escalation attempt." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    const superAdmin = await isVerifiedSuperAdmin(baseDocUrl, caller, idToken);

    // Enforce global allowSelfGymRegistration setting
    const platRes = await fetch(`${baseDocUrl}/platformConfig/settings`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (platRes.ok) {
      const platDoc = decodeFirestoreDoc(
        (await platRes.json()) as { fields?: Record<string, FirestoreValue> }
      );
      if (platDoc.allowSelfGymRegistration === false && !superAdmin) {
        return res.status(403).json({
          error: "Self-service gym registration is temporarily paused by platform administrators.",
        });
      }
    }

    const gymName = clampStr(req.body?.gymName, 120);
    if (gymName.length < 2) {
      return res.status(400).json({ error: "Gym name must be at least 2 characters." });
    }

    const branchName = clampStr(req.body?.branchName, 120) || "Main Branch";
    const city = clampStr(req.body?.city, 100) || "India";
    const address = clampStr(req.body?.address, 300);
    const tagline = clampStr(req.body?.tagline, 200) || "Strength, Conditioning & Guided Coaching";
    const contactPhone = clampStr(req.body?.contactPhone, 40);
    const contactEmail = clampStr(req.body?.contactEmail || caller.email || "", 200);
    const requestedPlanId = sanitizeId(String(req.body?.saasPlanId || req.body?.subscriptionTier || "starter")) || "starter";
    const billingCycle = req.body?.billingCycle === "annual" ? "annual" : "monthly";
    const saasCouponCode = clampStr(req.body?.saasCouponCode, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, "");

    // Resolve authoritative SaaS Plan from Firestore or defaults
    let resolvedPlan =
      DEFAULT_SAAS_PLANS.find((p) => p.id === requestedPlanId || p.tierKey === requestedPlanId) ||
      DEFAULT_SAAS_PLANS[0];
    try {
      const planDocRes = await fetch(`${baseDocUrl}/saasPlans/${encodeURIComponent(requestedPlanId)}`);
      if (planDocRes.ok) {
        const planDoc = decodeFirestoreDoc(
          (await planDocRes.json()) as { fields?: Record<string, FirestoreValue> }
        );
        if (planDoc.id && planDoc.tierKey) {
          resolvedPlan = {
            id: String(planDoc.id),
            tierKey: (["starter", "growth", "enterprise"].includes(String(planDoc.tierKey))
              ? String(planDoc.tierKey)
              : "starter") as "starter" | "growth" | "enterprise",
            name: String(planDoc.name || resolvedPlan.name),
            tagline: String(planDoc.tagline || resolvedPlan.tagline),
            monthlyPrice: Number(planDoc.monthlyPrice ?? resolvedPlan.monthlyPrice),
            annualPrice: Number(planDoc.annualPrice ?? resolvedPlan.annualPrice),
            currency: String(planDoc.currency || "INR"),
            trialDays: Number(planDoc.trialDays ?? resolvedPlan.trialDays),
            maxMembers: Number(planDoc.maxMembers ?? resolvedPlan.maxMembers),
            maxBranches: Number(planDoc.maxBranches ?? resolvedPlan.maxBranches),
            aiMonthlyLimit: Number(planDoc.aiMonthlyLimit ?? resolvedPlan.aiMonthlyLimit),
            websiteBuilderEnabled: Boolean(planDoc.websiteBuilderEnabled ?? true),
            multiBranchEnabled: Boolean(planDoc.multiBranchEnabled ?? true),
            financeReportsEnabled: Boolean(planDoc.financeReportsEnabled ?? true),
            aiAssistantEnabled: Boolean(planDoc.aiAssistantEnabled ?? true),
            features: resolvedPlan.features,
            active: planDoc.active !== false,
            sortOrder: Number(planDoc.sortOrder ?? 1),
          };
        }
      }
    } catch {
      // Fall back to DEFAULT_SAAS_PLANS
    }

    const requestedTier = String(req.body?.subscriptionTier || resolvedPlan.tierKey || "starter");
    const subscriptionTier = (["starter", "growth", "enterprise"].includes(requestedTier)
      ? requestedTier
      : resolvedPlan.tierKey) as "starter" | "growth" | "enterprise";
    const parentGymId =
      typeof req.body?.parentGymId === "string" && req.body.parentGymId.trim()
        ? sanitizeId(req.body.parentGymId)
        : "";
    const logoUrlRaw = typeof req.body?.logoUrl === "string" ? req.body.logoUrl.trim() : "";
    const logoUrl =
      logoUrlRaw &&
      (logoUrlRaw.startsWith("data:image/") ||
        logoUrlRaw.startsWith("https://") ||
        logoUrlRaw.startsWith("http://") ||
        logoUrlRaw.startsWith("/"))
        ? clampStr(logoUrlRaw, 350000)
        : "";
    const themePresetId = clampStr(req.body?.themePreset || "obsidian-volt", 60);
    const themePreset =
      GYM_THEME_PRESETS.find((t) => t.id === themePresetId) || GYM_THEME_PRESETS[0];

    const idempotencyKey =
      clampStr(req.body?.idempotencyKey, 128) ||
      `idem-${caller.uid.slice(0, 8)}-${crypto.randomBytes(6).toString("hex")}`;

    const ownerUid = sanitizeId(caller.uid);

    // 1. Idempotency & existing owned gyms inspection
    const existingOwnedGyms: Array<Record<string, unknown>> = [];
    const ownerGymsRes = await fetch(`${baseDocUrl}:runQuery`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "gyms" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "ownerUid" },
              op: "EQUAL",
              value: { stringValue: ownerUid },
            },
          },
          limit: 50,
        },
      }),
    });

    if (ownerGymsRes.ok) {
      const ownerRows = (await ownerGymsRes.json()) as Array<{
        document?: { fields?: Record<string, FirestoreValue> };
      }>;
      for (const row of ownerRows) {
        if (!row.document) continue;
        const g = decodeFirestoreDoc(row.document);
        if (g.idempotencyKey === idempotencyKey) {
          return res.status(200).json({
            ok: true,
            deduplicated: true,
            gym: g,
            publicUrl: `/g/${String(g.slug || g.id)}`,
          });
        }
        if (g.subscriptionStatus !== "closed") {
          existingOwnedGyms.push(g);
        }
      }
    }

    // 2. Generate collision-checked unique slug & gymId
    const baseSlug = sanitizeSlug(clampStr(req.body?.slug, 80) || gymName).slice(0, 64);
    let finalSlug = baseSlug;
    const slugQueryRes = await fetch(`${baseDocUrl}:runQuery`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "gyms" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "slug" },
              op: "EQUAL",
              value: { stringValue: baseSlug },
            },
          },
          limit: 5,
        },
      }),
    });

    let slugTaken = false;
    if (slugQueryRes.ok) {
      const slugRows = (await slugQueryRes.json()) as Array<{ document?: unknown }>;
      slugTaken = slugRows.some((r) => Boolean(r.document));
    }

    if (slugTaken) {
      finalSlug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`.slice(0, 80);
    }

    let gymId = sanitizeId(finalSlug);
    const idCheckRes = await fetch(`${baseDocUrl}/gyms/${encodeURIComponent(gymId)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (idCheckRes.ok) {
      const randSuffix = crypto.randomBytes(3).toString("hex");
      gymId = sanitizeId(`${baseSlug}-${randSuffix}`);
      finalSlug = sanitizeSlug(`${baseSlug}-${randSuffix}`);
    }

    // Read user summary & private PII
    const [userRes, privRes] = await Promise.all([
      fetch(`${baseDocUrl}/users/${encodeURIComponent(ownerUid)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
      fetch(`${baseDocUrl}/users/${encodeURIComponent(ownerUid)}/private/info`, {
        headers: { Authorization: `Bearer ${idToken}` },
      }),
    ]);

    let existingUserRaw: { fields?: Record<string, FirestoreValue> } | null = null;
    let existingUser: Record<string, unknown> = {};
    if (userRes.ok) {
      existingUserRaw = (await userRes.json()) as { fields?: Record<string, FirestoreValue> };
      existingUser = decodeFirestoreDoc(existingUserRaw);
    }
    let existingPriv: Record<string, unknown> = {};
    if (privRes.ok) {
      existingPriv = decodeFirestoreDoc(
        (await privRes.json()) as { fields?: Record<string, FirestoreValue> }
      );
    }

    const ownerName =
      clampStr(req.body?.ownerName, 120) ||
      clampStr(existingUser.displayName, 120) ||
      contactEmail.split("@")[0] ||
      "Gym Owner";
    const ownerEmail = clampStr(caller.email || contactEmail, 200);
    const ownerPhone = contactPhone || clampStr(existingPriv.phone, 40);

    // Organization ID grouping & multi-branch quota enforcement
    let organizationId = `org-${ownerUid}`;
    let inheritedParentSub: Record<string, unknown> | null = null;
    if (parentGymId) {
      const [parentRes, parentSubRes] = await Promise.all([
        fetch(`${baseDocUrl}/gyms/${encodeURIComponent(parentGymId)}`, {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
        fetch(`${baseDocUrl}/saasSubscriptions/${encodeURIComponent(parentGymId)}`, {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      ]);
      if (parentRes.ok) {
        const parentDoc = decodeFirestoreDoc(
          (await parentRes.json()) as { fields?: Record<string, FirestoreValue> }
        );
        if (parentDoc.ownerUid === ownerUid && typeof parentDoc.organizationId === "string") {
          organizationId = parentDoc.organizationId;
        }
      }
      if (parentSubRes.ok) {
        const parentSubDoc = decodeFirestoreDoc(
          (await parentSubRes.json()) as { fields?: Record<string, FirestoreValue> }
        );
        if (parentSubDoc.ownerUid === ownerUid) {
          inheritedParentSub = parentSubDoc;
        }
      }
      const orgBranchesCount = existingOwnedGyms.filter(
        (g) => g.organizationId === organizationId || g.id === parentGymId || g.parentGymId === parentGymId
      ).length;
      const allowedOrgBranches = Number(
        inheritedParentSub?.maxBranches ?? resolvedPlan.maxBranches ?? 1
      );
      if (!superAdmin && orgBranchesCount >= allowedOrgBranches) {
        return res.status(403).json({
          error: `Your current plan allows up to ${allowedOrgBranches} branch(es) under this organization. Upgrade in Admin Dashboard > SaaS Plan & Billing to unlock more branches.`,
        });
      }
    }

    const effectiveTier =
      inheritedParentSub &&
      ["starter", "growth", "enterprise"].includes(String(inheritedParentSub.tierKey))
        ? (String(inheritedParentSub.tierKey) as "starter" | "growth" | "enterprise")
        : subscriptionTier;
    const effectiveRootStatus =
      inheritedParentSub?.status === "active" ? "active" : "trial";

    // Step A Commit: Create root /gyms/{gymId} so isGymOwnerOnDoc(gymId) succeeds for subcollections
    const gymPayloadObj: Record<string, unknown> = {
      id: gymId,
      slug: finalSlug,
      name: gymName,
      tagline,
      city,
      ...(address ? { address } : {}),
      ...(contactPhone ? { contactPhone } : {}),
      ...(contactEmail ? { contactEmail } : {}),
      ownerUid,
      ownerName,
      ownerEmail,
      organizationId,
      branchName,
      ...(parentGymId ? { parentGymId } : {}),
      subscriptionTier: effectiveTier,
      subscriptionStatus: effectiveRootStatus,
      approvalStatus: inheritedParentSub?.status === "active" ? "approved" : "pending_review",
      idempotencyKey,
      dataRetentionDays: 365,
      autoPurgeExpiredLogs: false,
      enterpriseConfig: { mode: "shared_saas" },
    };

    const stepACommit = await commitFirestoreWrites(fbCfg, idToken, [
      {
        docPath: `gyms/${gymId}`,
        fields: encodeFirestoreFields(gymPayloadObj),
        serverTimeFields: ["createdAt", "updatedAt"],
        existsPrecondition: false,
      },
    ]);

    if (!stepACommit.ok) {
      console.error("Tenant root creation failed:", stepACommit.status, stepACommit.errorText);
      return res.status(stepACommit.status === 403 ? 403 : 500).json({
        error: "Unable to create gym tenant root document.",
      });
    }

    // Step B Commit: Initialize staff owner, CMS (draft + published), configs, plans, FAQs, and owner profile
    const cmsPayloadBase: Record<string, unknown> = {
      brandName: gymName,
      logoText: gymName,
      logoUrl,
      faviconUrl: "",
      primaryColor: themePreset.primaryColor,
      secondaryColor: themePreset.secondaryColor,
      backgroundColor: themePreset.backgroundColor,
      buttonColor: themePreset.buttonColor,
      buttonTextColor: themePreset.buttonTextColor,
      surfaceMode: themePreset.surfaceMode,
      themePreset: themePreset.id,
      headingFont: themePreset.headingFont,
      bodyFont: themePreset.bodyFont,
      heroHeadline: `${gymName} — Precision Strength & Coaching`,
      heroSubheadline: tagline,
      heroCtaText: "Start Membership",
      heroImageUrl: "",
      aboutTitle: "Built Around Measurable Strength & Consistency",
      aboutBody:
        "Every zone is engineered for focused training—from calibrated barbell platforms and conditioning turf to guided coaching and QR check-in accountability.",
      facilities: [
        {
          title: "Strength & Power Racks",
          description: "Calibrated Olympic barbells, deadlift platforms, and free weights.",
          metric: "Strength Zone",
        },
        {
          title: "Conditioning & Turf",
          description: "Ergometers, sprint track, and metabolic conditioning bays.",
          metric: "Cardio & Turf",
        },
        {
          title: "Guided Coaching",
          description: "Structured workout splits, nutrition check-ins, and trainer tracking.",
          metric: "1-on-1 Coaching",
        },
        {
          title: "Digital QR Access",
          description: "Rotating QR passes, instant receipts, and consistency milestones.",
          metric: "QR Check-In",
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
      contactPhone: contactPhone || "",
      contactEmail: contactEmail || ownerEmail || "",
      address: address || city,
      instagramUrl: "",
      youtubeUrl: "",
      whatsappNumber: contactPhone ? contactPhone.replace(/[^0-9]/g, "").slice(0, 20) : "",
      paymentQrUrl: "",
    };

    // Custom initial plans (Step 4) or starter defaults
    const rawPlans = Array.isArray(req.body?.plans) ? (req.body.plans as Array<Record<string, unknown>>) : [];
    const parsedCustomPlans = rawPlans
      .slice(0, 10)
      .map((p, idx) => {
        const pname = clampStr(p?.name, 80);
        if (!pname) return null;
        const pid = sanitizeId(typeof p?.id === "string" && p.id ? p.id : `plan-custom-${idx + 1}`);
        const price = clampNum(p?.price, 0, 1000000, 1499);
        const durationDays = clampNum(p?.durationDays, 1, 3650, 30);
        const featuresList = Array.isArray(p?.features)
          ? (p.features as unknown[]).slice(0, 20).map((f) => clampStr(String(f), 160)).filter(Boolean)
          : typeof p?.featuresText === "string"
            ? p.featuresText
                .split(",")
                .map((s) => clampStr(s, 160))
                .filter(Boolean)
                .slice(0, 20)
            : ["Full gym floor & equipment access", "Digital QR pass & attendance streak"];
        return {
          id: pid,
          name: pname,
          audience: clampStr(p?.audience, 100) || `${durationDays}-day membership pass`,
          price,
          currency: clampStr(p?.currency, 10) || "INR",
          durationDays,
          billingLabel: clampStr(p?.billingLabel, 40) || `${durationDays} Days`,
          isTrial: durationDays <= 14 && price <= 500,
          features: featuresList.length > 0 ? featuresList : ["Full gym access"],
          featured: Boolean(p?.featured),
          active: true,
        };
      })
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    const initialPlans =
      parsedCustomPlans.length > 0
        ? parsedCustomPlans
        : [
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
              isTrial: false,
              features: [
                "Full gym floor & free weights access",
                "Digital QR check-in & reward points",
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
              discountLabel: "Popular",
              isTrial: false,
              features: [
                "Everything in Monthly Basic",
                "Assigned trainer workout & diet plan",
                "AI Fitness Coach 24/7 guidance",
              ],
              featured: true,
              active: true,
            },
          ];

    const existingJoined = Array.isArray(existingUser.joinedGymIds)
      ? (existingUser.joinedGymIds as unknown[]).filter((x): x is string => typeof x === "string")
      : [];
    const nextJoined = Array.from(new Set([...existingJoined, gymId])).slice(0, 50);

    const userFields = encodeFirestoreFields({
      uid: ownerUid,
      displayName: ownerName,
      role: "gym_owner",
      photoUrl: clampStr(existingUser.photoUrl, 350000),
      primaryGymId: gymId,
      joinedGymIds: nextJoined,
      ownerOnboardingCompleted: true,
    });
    const userServerTimes = ["updatedAt"];
    if (existingUserRaw?.fields?.createdAt?.timestampValue) {
      userFields.createdAt = { timestampValue: existingUserRaw.fields.createdAt.timestampValue };
    } else {
      userServerTimes.push("createdAt");
    }

    const subWrites: CommitWriteInput[] = [
      {
        docPath: `gyms/${gymId}/staff/${ownerUid}`,
        fields: encodeFirestoreFields({
          uid: ownerUid,
          gymId,
          displayName: ownerName,
          email: ownerEmail.toLowerCase(),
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
        }),
        serverTimeFields: ["createdAt", "updatedAt"],
      },
      {
        docPath: `gyms/${gymId}/cms/published`,
        fields: encodeFirestoreFields(cmsPayloadBase),
        serverTimeFields: ["publishedAt", "updatedAt"],
      },
      {
        docPath: `gyms/${gymId}/cms/draft`,
        fields: encodeFirestoreFields(cmsPayloadBase),
        serverTimeFields: ["updatedAt"],
      },
      {
        docPath: `gyms/${gymId}/paymentSettings/config`,
        fields: encodeFirestoreFields({
          id: "config",
          upiEnabled: true,
          upiId: "",
          accountHolderName: gymName,
          qrImageUrl: "",
          instructions:
            "Scan the gym payment QR code or transfer to the UPI ID shown above, then upload your payment screenshot and UTR reference below.",
          acceptedMethods: ["UPI / QR", "Cash", "Card", "Bank Transfer"],
        }),
        serverTimeFields: ["updatedAt"],
      },
      {
        docPath: `gyms/${gymId}/attendanceSettings/config`,
        fields: encodeFirestoreFields({
          id: "config",
          branchName,
          qrRotationSeconds: 90,
          allowStaticTokenFallback: false,
          requireActiveMembership: true,
          allowManualAdminOverride: true,
          fingerprintSupportEnabled: false,
          biometricProviderName: "",
          biometricConsentRequired: true,
          deviceAdapterType: "qr_only",
        }),
        serverTimeFields: ["updatedAt"],
      },
      {
        docPath: `gyms/${gymId}/aiSettings/config`,
        fields: encodeFirestoreFields({
          id: "config",
          memberAiEnabled: true,
          allowInjuryImageUploads: true,
          memberAiDailyLimit: 25,
          adminAiEnabled: true,
          adminAiAllowedRoles: ["gym_admin", "manager"],
        }),
        serverTimeFields: ["updatedAt"],
      },
      {
        docPath: `gyms/${gymId}/notificationConfig/settings`,
        fields: encodeFirestoreFields({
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
        }),
        serverTimeFields: ["updatedAt"],
      },
      {
        docPath: `gyms/${gymId}/loyalty/config`,
        fields: encodeFirestoreFields({
          consistencyEnabled: false,
          consistencyTargetVisits: 90,
          consistencyWindowDays: 90,
          consistencyRewardDays: 0,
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
          rewardCatalog: [],
        }),
        serverTimeFields: ["updatedAt"],
      },
      ...initialPlans.map((plan) => ({
        docPath: `gyms/${gymId}/plans/${plan.id}`,
        fields: encodeFirestoreFields(plan),
        serverTimeFields: ["updatedAt"],
      })),
      {
        docPath: `gyms/${gymId}/faqs/faq-1`,
        fields: encodeFirestoreFields({
          id: "faq-1",
          question: "How do I activate my membership after paying via QR or UPI?",
          answer:
            "Choose a plan on our storefront, upload your payment reference or screenshot, and our front desk activates your QR pass shortly.",
          order: 1,
        }),
        serverTimeFields: ["updatedAt"],
      },
      {
        docPath: `users/${ownerUid}`,
        fields: userFields,
        serverTimeFields: userServerTimes,
      },
      {
        docPath: `users/${ownerUid}/private/info`,
        fields: encodeFirestoreFields({
          uid: ownerUid,
          email: ownerEmail,
          ...(ownerPhone ? { phone: ownerPhone } : {}),
        }),
        serverTimeFields: ["updatedAt"],
      },
      {
        docPath: `saasSubscriptions/${gymId}`,
        fields: encodeFirestoreFields({
          gymId,
          gymName,
          ownerUid,
          ownerName,
          ownerEmail,
          planId: inheritedParentSub?.planId ? String(inheritedParentSub.planId) : resolvedPlan.id,
          planName: inheritedParentSub?.planName ? String(inheritedParentSub.planName) : resolvedPlan.name,
          tierKey: effectiveTier,
          billingCycle:
            inheritedParentSub?.billingCycle === "annual" ? "annual" : billingCycle,
          status:
            inheritedParentSub?.status === "active"
              ? "active"
              : "trial",
          ...(inheritedParentSub?.currentPeriodStart
            ? { currentPeriodStart: String(inheritedParentSub.currentPeriodStart) }
            : {}),
          ...(inheritedParentSub?.currentPeriodEnd
            ? { currentPeriodEnd: String(inheritedParentSub.currentPeriodEnd) }
            : {}),
          trialEndsAt:
            inheritedParentSub?.trialEndsAt
              ? String(inheritedParentSub.trialEndsAt)
              : new Date(
                  Date.now() + Math.max(1, resolvedPlan.trialDays || 14) * 86400000
                )
                  .toISOString()
                  .slice(0, 10),
          priceAmount:
            inheritedParentSub
              ? 0
              : billingCycle === "annual"
                ? resolvedPlan.annualPrice
                : resolvedPlan.monthlyPrice,
          currency: resolvedPlan.currency || "INR",
          ...(saasCouponCode ? { couponCode: saasCouponCode } : {}),
          aiUsageThisMonth: 0,
          aiUsageMonthKey: new Date().toISOString().slice(0, 7),
          maxMembers: Number(inheritedParentSub?.maxMembers ?? resolvedPlan.maxMembers),
          maxBranches: Number(inheritedParentSub?.maxBranches ?? resolvedPlan.maxBranches),
          aiMonthlyLimit: Number(inheritedParentSub?.aiMonthlyLimit ?? resolvedPlan.aiMonthlyLimit),
          autoRenew: true,
        }),
        serverTimeFields: ["createdAt", "updatedAt"],
      },
      (() => {
        const regAuditId = sanitizeId(`audit-reg-${gymId}-${Date.now().toString(36)}`);
        return {
          docPath: `platformAuditLogs/${regAuditId}`,
          fields: encodeFirestoreFields({
            id: regAuditId,
            action: "gym_registered",
            actorUid: ownerUid,
            actorEmail: ownerEmail,
            actorName: ownerName,
            targetType: "gym",
            targetId: gymId,
            summary: inheritedParentSub
              ? `New branch "${gymName}" (${branchName}) added under parent plan ${String(inheritedParentSub.planName || resolvedPlan.name)}.`
              : `New gym "${gymName}" registered on ${resolvedPlan.name} (${billingCycle}) trial.`,
          }),
          serverTimeFields: ["createdAt"],
        };
      })(),
    ];

    const stepBCommit = await commitFirestoreWrites(
      fbCfg,
      idToken,
      subWrites,
      [`users/${ownerUid}/onboarding/wizard`]
    );

    if (!stepBCommit.ok) {
      console.error("Tenant subcollection initialization failed:", stepBCommit.status, stepBCommit.errorText);
      return res.status(500).json({
        error: "Gym created, but initial configuration failed to finish. Please open Admin Console.",
      });
    }

    return res.status(201).json({
      ok: true,
      deduplicated: false,
      gym: {
        ...gymPayloadObj,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      publicUrl: `/g/${finalSlug}`,
    });
  } catch (err) {
    console.error("Tenant creation error:", err);
    return res.status(500).json({ error: "Unable to create gym tenant right now." });
  }
});

// SaaS Coupon Validation Endpoint (for Gym Owners upgrading/subscribing)
app.post("/api/saas/validate-coupon", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return res.status(401).json({ error: "Sign in to apply a SaaS coupon." });
  }

  const fbCfg = getFirebaseRuntimeConfig();
  if (!fbCfg.projectId || !fbCfg.apiKey) {
    return res.status(500).json({ error: "Server Firebase configuration missing." });
  }

  try {
    const caller = await verifyFirebaseIdToken(idToken, fbCfg.apiKey);
    if (!caller) {
      return res.status(401).json({ error: "Session expired." });
    }

    const code = clampStr(req.body?.code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const planId = clampStr(req.body?.planId, 80);
    const amount = clampNum(req.body?.amount, 0, 10000000, 0);
    if (!code) {
      return res.status(400).json({ error: "Coupon code is required." });
    }

    const baseDocUrl = getFirestoreBaseUrl(fbCfg);
    const couponRes = await fetch(`${baseDocUrl}/saasCoupons/${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!couponRes.ok) {
      return res.status(404).json({ error: "SaaS coupon code not found." });
    }

    const coupon = decodeFirestoreDoc(
      (await couponRes.json()) as { fields?: Record<string, FirestoreValue> }
    );
    if (!coupon.active) {
      return res.status(400).json({ error: "This SaaS coupon is currently inactive." });
    }
    if (typeof coupon.expiryDate === "string" && coupon.expiryDate && coupon.expiryDate < new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ error: "This SaaS coupon has expired." });
    }
    const maxRedemptions = Number(coupon.maxRedemptions || 0);
    const usedCount = Number(coupon.usedCount || 0);
    if (maxRedemptions > 0 && usedCount >= maxRedemptions) {
      return res.status(400).json({ error: "This SaaS coupon has reached its redemption limit." });
    }
    const applicable = Array.isArray(coupon.applicablePlanIds) ? (coupon.applicablePlanIds as string[]) : [];
    if (applicable.length > 0 && planId && !applicable.includes(planId)) {
      return res.status(400).json({ error: "Coupon does not apply to the selected SaaS plan." });
    }

    const val = Number(coupon.discountValue || 0);
    const discountAmount =
      coupon.discountType === "percent"
        ? Math.min(amount, Math.round((amount * Math.min(100, val)) / 100))
        : Math.min(amount, Math.round(val));

    return res.json({
      valid: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        name: coupon.name,
        discountType: coupon.discountType,
        discountValue: val,
      },
      discountAmount,
      finalAmount: Math.max(0, amount - discountAmount),
    });
  } catch {
    return res.status(500).json({ error: "Unable to validate SaaS coupon." });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.join(process.cwd(), "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Gym SaaS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
