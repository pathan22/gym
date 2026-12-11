import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseConfig {
  const raw = fs.readFileSync(path.join(ROOT, "firebase-applet-config.json"), "utf8");
  return JSON.parse(raw) as FirebaseConfig;
}

interface AuthUser {
  uid: string;
  idToken: string;
  email: string;
  password: string;
}

async function signUpTempOwner(apiKey: string, email: string, password: string): Promise<{
  ok: boolean;
  blockedReason?: string;
  user?: AuthUser;
}> {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = (await res.json()) as {
    idToken?: string;
    localId?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.idToken || !data.localId) {
    return { ok: false, blockedReason: data.error?.message || `HTTP_${res.status}` };
  }
  return {
    ok: true,
    user: { uid: data.localId, idToken: data.idToken, email, password },
  };
}

async function signInTempOwner(apiKey: string, email: string, password: string): Promise<AuthUser> {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = (await res.json()) as { idToken?: string; localId?: string; error?: { message?: string } };
  assert.ok(res.ok && data.idToken && data.localId, `Re-login failed: ${data.error?.message || res.status}`);
  return { uid: data.localId, idToken: data.idToken, email, password };
}

async function deleteTempAuthUser(apiKey: string, idToken: string): Promise<void> {
  await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  ).catch(() => undefined);
}

async function main() {
  const cfg = loadFirebaseConfig();
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents`;

  console.log("1) Checking backend unauthenticated, forged-token & role-escalation protections...");
  const escOwner = await fetch(`${BASE_URL}/api/owners/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer fake.token" },
    body: JSON.stringify({ name: "Test", email: "t@example.com", role: "super_admin" }),
  });
  assert.equal(escOwner.status, 403, "Must block super_admin escalation on /api/owners/register");

  const escTenant = await fetch(`${BASE_URL}/api/tenants/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer fake.token" },
    body: JSON.stringify({ gymName: "Fake Gym", role: "platform_admin" }),
  });
  assert.equal(escTenant.status, 403, "Must block role escalation on /api/tenants/create");
  console.log("   PASS: Role escalation & auth guards active on backend APIs.");

  console.log("2) Attempting live two-owner Firebase Auth sign-up & onboarding flow...");
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const ownerAAttempt = await signUpTempOwner(
    cfg.apiKey,
    `owner-a-${nonce}@test-titan-gym.example`,
    "StrongPass#2026"
  );

  if (!ownerAAttempt.ok) {
    console.log(
      `   BLOCKED (Live Email/Password Signup): Firebase returned ${ownerAAttempt.blockedReason}.`
    );
    if (ownerAAttempt.blockedReason === "OPERATION_NOT_ALLOWED") {
      console.log(
        "   ROOT CAUSE: Email/Password provider is disabled in Firebase Console -> Authentication -> Sign-in method."
      );
      process.exitCode = 2;
      return;
    }
    throw new Error(`Unexpected Firebase Auth failure: ${ownerAAttempt.blockedReason}`);
  }

  const ownerA = ownerAAttempt.user!;
  const ownerBAttempt = await signUpTempOwner(
    cfg.apiKey,
    `owner-b-${nonce}@test-titan-gym.example`,
    "StrongPass#2026"
  );
  assert.ok(ownerBAttempt.ok && ownerBAttempt.user, "Owner B signup failed");
  const ownerB = ownerBAttempt.user;

  try {
    // Register Owner A & Owner B securely as gym_owner
    const regA = await fetch(`${BASE_URL}/api/owners/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerA.idToken}` },
      body: JSON.stringify({ name: "Owner Alpha", email: ownerA.email, phone: "+91 9000000001" }),
    });
    const regAData = (await regA.json()) as { ok: boolean; profile?: { role: string } };
    assert.equal(regA.status, 200);
    assert.equal(regAData.profile?.role, "gym_owner");

    const regB = await fetch(`${BASE_URL}/api/owners/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerB.idToken}` },
      body: JSON.stringify({ name: "Owner Beta", email: ownerB.email, phone: "+91 9000000002" }),
    });
    const regBData = (await regB.json()) as { ok: boolean; profile?: { role: string } };
    assert.equal(regB.status, 200);
    assert.equal(regBData.profile?.role, "gym_owner");

    // Save draft for Owner A & verify Owner B cannot read Owner A's draft
    const draftSave = await fetch(
      `${baseDocUrl}/users/${encodeURIComponent(ownerA.uid)}/onboarding/wizard`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerA.idToken}` },
        body: JSON.stringify({
          fields: {
            step: { integerValue: "3" },
            gymName: { stringValue: "Alpha Iron" },
            idempotencyKey: { stringValue: `idem-a-${nonce}` },
          },
        }),
      }
    );
    assert.equal(draftSave.status, 200, "Owner A should save their onboarding draft");

    const crossDraftRead = await fetch(
      `${baseDocUrl}/users/${encodeURIComponent(ownerA.uid)}/onboarding/wizard`,
      { headers: { Authorization: `Bearer ${ownerB.idToken}` } }
    );
    assert.equal(crossDraftRead.status, 403, "Owner B must be denied reading Owner A draft");

    // Create Gym A and test Idempotency Key
    const idemKeyA = `idem-a-${nonce}`;
    const createA1 = await fetch(`${BASE_URL}/api/tenants/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerA.idToken}` },
      body: JSON.stringify({
        gymName: `Alpha Iron ${nonce.slice(-4)}`,
        branchName: "Main Branch",
        city: "Bengaluru",
        address: "100 Indiranagar",
        contactPhone: "+91 9000000001",
        contactEmail: ownerA.email,
        themePreset: "obsidian-volt",
        idempotencyKey: idemKeyA,
      }),
    });
    const gymAData1 = (await createA1.json()) as {
      ok: boolean;
      deduplicated: boolean;
      gym: { id: string; slug: string; approvalStatus: string; ownerUid: string };
      publicUrl: string;
    };
    assert.equal(createA1.status, 201);
    assert.equal(gymAData1.deduplicated, false);
    assert.equal(gymAData1.gym.approvalStatus, "pending_review");

    // Re-submit exact same idempotencyKey -> must deduplicate instead of creating second gym
    const createA2 = await fetch(`${BASE_URL}/api/tenants/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerA.idToken}` },
      body: JSON.stringify({
        gymName: `Alpha Iron ${nonce.slice(-4)}`,
        branchName: "Main Branch",
        city: "Bengaluru",
        idempotencyKey: idemKeyA,
      }),
    });
    const gymAData2 = (await createA2.json()) as { deduplicated: boolean; gym: { id: string } };
    assert.equal(createA2.status, 200);
    assert.equal(gymAData2.deduplicated, true, "Duplicate submission with same idempotencyKey must deduplicate");
    assert.equal(gymAData2.gym.id, gymAData1.gym.id);

    // Create Gym B for Owner B
    const createB = await fetch(`${BASE_URL}/api/tenants/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerB.idToken}` },
      body: JSON.stringify({
        gymName: `Beta Barbell ${nonce.slice(-4)}`,
        branchName: "North Studio",
        city: "Hyderabad",
        address: "22 Jubilee Hills",
        contactPhone: "+91 9000000002",
        contactEmail: ownerB.email,
        themePreset: "steel-slate",
        idempotencyKey: `idem-b-${nonce}`,
      }),
    });
    const gymBData = (await createB.json()) as {
      ok: boolean;
      gym: { id: string; slug: string; approvalStatus: string };
    };
    assert.equal(createB.status, 201);
    assert.notEqual(gymAData1.gym.id, gymBData.gym.id, "Gyms must have distinct gymId");

    // Strict Cross-Tenant Isolation Checks (API + Firestore)
    const crossExport = await fetch(`${BASE_URL}/api/tenants/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerB.idToken}` },
      body: JSON.stringify({ gymId: gymAData1.gym.id }),
    });
    assert.equal(crossExport.status, 403, "Owner B must not export Gym A");

    const crossMembersRead = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymAData1.gym.id)}/members`,
      { headers: { Authorization: `Bearer ${ownerB.idToken}` } }
    );
    assert.equal(crossMembersRead.status, 403, "Owner B must not read Gym A members");

    const crossPaymentsRead = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymBData.gym.id)}/payments`,
      { headers: { Authorization: `Bearer ${ownerA.idToken}` } }
    );
    assert.equal(crossPaymentsRead.status, 403, "Owner A must not read Gym B payments");

    // Owner cannot self-approve their own gym approvalStatus
    const selfApprove = await fetch(
      `${baseDocUrl}/gyms/${encodeURIComponent(gymAData1.gym.id)}?updateMask.fieldPaths=approvalStatus`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerA.idToken}` },
        body: JSON.stringify({ fields: { approvalStatus: { stringValue: "approved" } } }),
      }
    );
    assert.equal(selfApprove.status, 403, "Non-super-admin owner must not self-approve approvalStatus");

    // Session persistence check: re-authenticate Owner A and verify profile & primaryGymId persisted
    const reauthedA = await signInTempOwner(cfg.apiKey, ownerA.email, ownerA.password);
    const userDocRes = await fetch(`${baseDocUrl}/users/${encodeURIComponent(reauthedA.uid)}`, {
      headers: { Authorization: `Bearer ${reauthedA.idToken}` },
    });
    assert.equal(userDocRes.status, 200);
    const userDoc = (await userDocRes.json()) as {
      fields?: {
        role?: { stringValue?: string };
        primaryGymId?: { stringValue?: string };
        ownerOnboardingCompleted?: { booleanValue?: boolean };
      };
    };
    assert.equal(userDoc.fields?.role?.stringValue, "gym_owner");
    assert.equal(userDoc.fields?.primaryGymId?.stringValue, gymAData1.gym.id);
    assert.equal(userDoc.fields?.ownerOnboardingCompleted?.booleanValue, true);

    console.log("   PASS: Full two-owner registration, idempotent creation, cross-tenant isolation, self-approval block, and session persistence passed.");

    // Clean up test gyms cleanly (mark closed then delete test records if needed)
    for (const item of [
      { id: gymAData1.gym.id, tok: ownerA.idToken, uid: ownerA.uid },
      { id: gymBData.gym.id, tok: ownerB.idToken, uid: ownerB.uid },
    ]) {
      await fetch(
        `${baseDocUrl}/gyms/${encodeURIComponent(item.id)}?updateMask.fieldPaths=subscriptionStatus`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${item.tok}` },
          body: JSON.stringify({ fields: { subscriptionStatus: { stringValue: "closed" } } }),
        }
      ).catch(() => undefined);
    }
  } finally {
    await deleteTempAuthUser(cfg.apiKey, ownerA.idToken);
    await deleteTempAuthUser(cfg.apiKey, ownerB.idToken);
  }
}

main().catch((err) => {
  console.error("Two-owner onboarding verification failed:", err);
  process.exit(1);
});
