import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { resolveTenantDeployment } from "../src/lib/tenantAdapter";
import { dirtyDozenSecurityCases } from "../firestore.rules.test";

const ROOT = process.cwd();
const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

async function runStructuralAndIsolationChecks() {
  console.log("1) Checking multi-tenant Firestore, Storage & Blueprint isolation invariants...");

  const firestoreRules = readText("firestore.rules");
  const draftRules = readText("DRAFT_firestore.rules");
  const storageRules = readText("storage.rules");
  const blueprint = JSON.parse(readText("firebase-blueprint.json")) as {
    entities?: Record<string, unknown>;
    firestore?: Array<{ path: string; entity: string }>;
  };

  assert.equal(firestoreRules, draftRules, "firestore.rules and DRAFT_firestore.rules must stay identical.");
  assert.ok(dirtyDozenSecurityCases.length >= 18, "Multi-tenant security matrix should cover 3-tenant vectors.");

  // Firestore default-deny & strict tenant helper checks
  assert.match(firestoreRules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(firestoreRules, /function isGymAdmin\(gymId\)/);
  assert.match(firestoreRules, /function isClosedGymAdmin\(gymId\)/);
  assert.match(firestoreRules, /function isValidStaffInvite\(d\)/);
  assert.match(firestoreRules, /function isValidBackupRecord\(d\)/);
  assert.match(
    firestoreRules,
    /getAfter\(\/databases\/\$\(database\)\/documents\/gyms\/\$\(gymId\)\/staffInvites\/\$\(incoming\(\)\.inviteCode\)\)/
  );
  assert.match(firestoreRules, /existing\(\)\.email == request\.auth\.token\.email\.lower\(\)/);

  // Active gym delete prevented; closed gym deletion strictly gated
  assert.match(
    firestoreRules,
    /existing\(\)\.ownerUid == request\.auth\.uid && existing\(\)\.subscriptionStatus == 'closed'/
  );

  // Member privateHealth strictly isolated to memberUid (even gym admins cannot read private health notes)
  assert.match(
    firestoreRules,
    /match \/privateHealth\/\{noteId\}[\s\S]*?allow get, list: if isValidId\(gymId\) && isValidId\(memberId\) && isOwner\(memberId\);/
  );

  // Payment proofs & backups isolated to gymId
  assert.match(firestoreRules, /match \/paymentProofs\/\{paymentId\}/);
  assert.match(firestoreRules, /match \/backups\/\{backupId\}/);

  // Storage isolation checks
  assert.match(storageRules, /match \/\{allPaths=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(storageRules, /match \/gyms\/\{gymId\}\/public\/\{fileName\}/);
  assert.match(storageRules, /match \/gyms\/\{gymId\}\/paymentProofs\/\{memberUid\}\/\{fileName\}/);
  assert.match(storageRules, /match \/gyms\/\{gymId\}\/privateHealth\/\{memberUid\}\/\{fileName\}/);
  assert.match(storageRules, /match \/gyms\/\{gymId\}\/backups\/\{fileName\}/);

  // Blueprint multi-tenant & commercial SaaS entity coverage
  assert.ok(blueprint.entities?.StaffInvite, "firebase-blueprint.json must include StaffInvite.");
  assert.ok(blueprint.entities?.GymBackupRecord, "firebase-blueprint.json must include GymBackupRecord.");
  assert.ok(blueprint.entities?.OnboardingWizardDraft, "firebase-blueprint.json must include OnboardingWizardDraft.");
  assert.ok(blueprint.entities?.SaasPlan, "firebase-blueprint.json must include SaasPlan.");
  assert.ok(blueprint.entities?.SaasSubscription, "firebase-blueprint.json must include SaasSubscription.");
  assert.ok(blueprint.entities?.SaasCoupon, "firebase-blueprint.json must include SaasCoupon.");
  assert.ok(blueprint.entities?.SaasPaymentRecord, "firebase-blueprint.json must include SaasPaymentRecord.");
  assert.ok(blueprint.entities?.PlatformExpense, "firebase-blueprint.json must include PlatformExpense.");
  assert.ok(blueprint.entities?.PlatformSupportTicket, "firebase-blueprint.json must include PlatformSupportTicket.");
  assert.ok(blueprint.entities?.PlatformAuditLog, "firebase-blueprint.json must include PlatformAuditLog.");

  assert.match(firestoreRules, /match \/saasPlans\/\{planId\}/);
  assert.match(firestoreRules, /match \/saasSubscriptions\/\{gymId\}/);
  assert.match(firestoreRules, /match \/saasCoupons\/\{couponId\}/);
  assert.match(firestoreRules, /match \/saasPayments\/\{paymentId\}/);
  assert.match(firestoreRules, /match \/platformExpenses\/\{expenseId\}/);
  assert.match(firestoreRules, /match \/platformSupportTickets\/\{ticketId\}/);
  assert.match(firestoreRules, /match \/platformAuditLogs\/\{logId\}/);
  assert.match(firestoreRules, /incoming\(\)\.status == 'Pending'/);

  assert.match(firestoreRules, /function isValidOnboardingDraft\(d\)/);
  assert.match(firestoreRules, /match \/onboarding\/\{docId\}/);
  assert.match(firestoreRules, /\(!\('approvalStatus' in incoming\(\)\) \|\| incoming\(\)\.approvalStatus == 'pending_review' \|\| isSuperAdmin\(\)\)/);
  const gymUpdateAllowListMatch = firestoreRules.match(/incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\[([\s\S]*?)\]\)/);
  assert.ok(gymUpdateAllowListMatch, "firestore.rules must restrict non-super-admin gym updates via affectedKeys().hasOnly(...)");
  assert.ok(!gymUpdateAllowListMatch[1].includes("approvalStatus"), "Non-super-admin gym updates must not allow modifying approvalStatus.");
  assert.ok(!gymUpdateAllowListMatch[1].includes("subscriptionTier"), "Non-super-admin gym updates must not allow modifying subscriptionTier.");
  assert.ok(!gymUpdateAllowListMatch[1].includes("idempotencyKey"), "Non-super-admin gym updates must not allow modifying idempotencyKey.");

  // Verify 3-tenant deployment adapter routing (shared SaaS vs extensible enterprise)
  const alpha = resolveTenantDeployment({
    id: "gym-alpha",
    slug: "alpha-iron",
    name: "Alpha Iron",
    enterpriseConfig: { mode: "shared_saas" },
  });
  const beta = resolveTenantDeployment({
    id: "gym-beta",
    slug: "beta-athletics",
    name: "Beta Athletics",
    enterpriseConfig: { mode: "shared_saas" },
  });
  const gamma = resolveTenantDeployment({
    id: "gym-gamma",
    slug: "gamma-elite",
    name: "Gamma Elite",
    enterpriseConfig: {
      mode: "dedicated_enterprise",
      dedicatedProjectId: "ent-gamma-proj",
      dedicatedDatabaseId: "gamma-db",
      customDomain: "portal.gammaelite.example",
    },
  });

  assert.equal(alpha.usesDedicatedProject, false);
  assert.equal(beta.usesDedicatedProject, false);
  assert.equal(alpha.projectId, beta.projectId, "Standard SaaS tenants share one platform Firebase project.");
  assert.equal(alpha.databaseId, beta.databaseId, "Standard SaaS tenants share one platform Firestore DB.");
  assert.notEqual(alpha.isolationNamespace, beta.isolationNamespace, "Tenants must have unique namespaces.");
  assert.equal(gamma.usesDedicatedProject, true);
  assert.equal(gamma.projectId, "ent-gamma-proj");
  assert.equal(gamma.databaseId, "gamma-db");
  assert.equal(gamma.customDomain, "portal.gammaelite.example");

  // Camera permission removal & AK Lifting Club branding invariants
  const metadataJson = JSON.parse(readText("metadata.json")) as {
    requestFramePermissions?: string[];
  };
  assert.ok(
    Array.isArray(metadataJson.requestFramePermissions) &&
      !metadataJson.requestFramePermissions.includes("camera"),
    "metadata.json must not request camera permissions."
  );

  const defaultGymDataSrc = readText("src/lib/defaultGymData.ts");
  assert.match(defaultGymDataSrc, /platformName:\s*"AK Lifting Club"/);
  assert.match(defaultGymDataSrc, /saasPaymentQrUrl:\s*"\/static\/qr\.png"/);
  assert.match(defaultGymDataSrc, /qrImageUrl:\s*""/);

  const serverSrc = readText("server.ts");
  assert.ok(
    !serverSrc.includes('paymentQrUrl: "/static/qr.png"') &&
      !serverSrc.includes('qrImageUrl: "/static/qr.png"'),
    "server.ts must never seed platform SaaS QR into customer gyms."
  );

  assert.ok(fs.existsSync(path.join(ROOT, "static/qr.png")), "static/qr.png must exist on disk.");

  // Scan src/ for forbidden camera APIs
  const collectTsFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectTsFiles(full));
      else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) out.push(full);
    }
    return out;
  };
  for (const file of collectTsFiles(path.join(ROOT, "src"))) {
    const content = fs.readFileSync(file, "utf8");
    assert.ok(!content.includes("getUserMedia"), `${file} must not call getUserMedia.`);
    assert.ok(!content.includes("jsQR"), `${file} must not use jsQR camera decoding.`);
  }

  console.log("   PASS: Firestore/Storage rules, blueprint, branding, QR isolation, and 3-tenant adapter verified.");
}

async function expectJsonStatus(
  endpoint: string,
  options: RequestInit,
  expectedStatuses: number[],
  label: string
) {
  const res = await fetch(`${BASE_URL}${endpoint}`, options);
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-json response
  }
  assert.ok(
    expectedStatuses.includes(res.status),
    `${label}: expected status in [${expectedStatuses.join(", ")}], got ${res.status} (${text.slice(0, 200)})`
  );
  return { status: res.status, body: parsed };
}

async function runLiveServerIsolationChecks() {
  console.log(`2) Running live Express tenant authorization tests against ${BASE_URL}...`);

  // Health probe
  const health = await expectJsonStatus("/api/health", { method: "GET" }, [200], "GET /api/health");
  assert.equal(health.body.status, "ok");
  assert.equal(health.body.aiProvider, "google-gemini");
  assert.equal(health.body.qrAssetPresent, true);

  // Static payment QR asset served cleanly
  const qrRes = await fetch(`${BASE_URL}/static/qr.png`);
  assert.equal(qrRes.status, 200, "GET /static/qr.png should respond HTTP 200.");

  // Unauthenticated access must fail with 401 across every tenant-protected API
  const protectedPosts: Array<{ path: string; body: Record<string, unknown>; label: string }> = [
    { path: "/api/qr/token", body: { gymId: "gym-alpha" }, label: "QR token unauth" },
    { path: "/api/qr/verify", body: { gymId: "gym-alpha", token: "TQR2.fake.sig" }, label: "QR verify unauth" },
    { path: "/api/validate-coupon", body: { gymId: "gym-beta", code: "SAVE20" }, label: "Coupon validate unauth" },
    { path: "/api/admin-assistant", body: { gymId: "gym-alpha", prompt: "Revenue?" }, label: "Admin AI single unauth" },
    {
      path: "/api/admin-assistant",
      body: { gymIds: ["gym-alpha", "gym-beta", "gym-gamma"], prompt: "Compare branches" },
      label: "Admin AI multi-branch unauth",
    },
    {
      path: "/api/tenants/combined-report",
      body: { gymIds: ["gym-alpha", "gym-beta", "gym-gamma"] },
      label: "Combined branch report unauth",
    },
    { path: "/api/tenants/export", body: { gymId: "gym-gamma" }, label: "Tenant export unauth" },
    { path: "/api/owners/register", body: { name: "Owner A", email: "owner@example.com" }, label: "Owner register unauth" },
    { path: "/api/tenants/create", body: { gymName: "Alpha Gym" }, label: "Tenant create unauth" },
    { path: "/api/saas/validate-coupon", body: { code: "LAUNCH25", planId: "starter", amount: 499 }, label: "SaaS coupon validate unauth" },
  ];

  for (const item of protectedPosts) {
    await expectJsonStatus(
      item.path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.body),
      },
      [401],
      item.label
    );
  }

  // Forged / untrusted Bearer token must fail with 401 before any Firestore tenant read executes
  const forgedHeaders = {
    "Content-Type": "application/json",
    Authorization: "Bearer forged.jwt.token.value",
  };

  for (const item of protectedPosts) {
    await expectJsonStatus(
      item.path,
      {
        method: "POST",
        headers: forgedHeaders,
        body: JSON.stringify(item.body),
      },
      [401],
      `${item.label} (forged token)`
    );
  }

  // Member AI assistant must reject forged token when gymId context is provided
  await expectJsonStatus(
    "/api/fitness-chat",
    {
      method: "POST",
      headers: forgedHeaders,
      body: JSON.stringify({
        message: "Suggest a leg workout",
        context: { gymId: "gym-alpha" },
      }),
    },
    [401],
    "Fitness chat forged token with gymId"
  );

  // Malformed gymId / traversal prevention checks (400 even with Bearer header)
  await expectJsonStatus(
    "/api/tenants/export",
    {
      method: "POST",
      headers: forgedHeaders,
      body: JSON.stringify({ gymId: "../gym-beta" }),
    },
    [400],
    "Tenant export rejects path traversal gymId"
  );
  await expectJsonStatus(
    "/api/tenants/combined-report",
    {
      method: "POST",
      headers: forgedHeaders,
      body: JSON.stringify({ gymIds: ["gym-alpha", "invalid/gym"] }),
    },
    [400],
    "Combined report rejects malformed branch ID"
  );

  // Role self-assignment & escalation must be blocked with 403 before proceeding
  await expectJsonStatus(
    "/api/owners/register",
    {
      method: "POST",
      headers: forgedHeaders,
      body: JSON.stringify({ name: "Attacker", email: "attacker@example.com", role: "super_admin" }),
    },
    [403],
    "Owner register rejects super_admin role escalation"
  );
  await expectJsonStatus(
    "/api/tenants/create",
    {
      method: "POST",
      headers: forgedHeaders,
      body: JSON.stringify({ gymName: "Evil Gym", role: "super_admin" }),
    },
    [403],
    "Tenant create rejects super_admin role escalation"
  );

  // SPA routes check
  for (const route of [
    "/",
    "/pricing",
    "/onboarding",
    "/accept-invite",
    "/login",
    "/register",
    "/admin",
    "/super-admin",
    "/gym/titan-fitness",
    "/g/titan-fitness",
  ]) {
    const res = await fetch(`${BASE_URL}${route}`);
    assert.equal(res.status, 200, `SPA route ${route} should respond HTTP 200.`);
  }

  console.log("   PASS: Live Express tenant auth, traversal rejection, and SPA routes verified.");
}

async function main() {
  await runStructuralAndIsolationChecks();
  await runLiveServerIsolationChecks();
  console.log("ALL MULTI-TENANT ISOLATION TESTS PASSED.");
}

main().catch((err) => {
  console.error("Multi-tenant test failure:", err);
  process.exit(1);
});
