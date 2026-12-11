import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Megaphone,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  Gym,
  PlatformAdminRecord,
  PlatformSettings,
  SaasSubscription,
  UserAccount,
} from "../../types/saas";
import { SuperAdminRuntimeHealth } from "./superAdminTypes";

interface MultiGymAccountsPanelProps {
  allGyms: Gym[];
  owners: UserAccount[];
  subscriptions: SaasSubscription[];
  onInspectGym: (gym: Gym) => void;
}

export const MultiGymAccountsPanel: React.FC<MultiGymAccountsPanelProps> = ({
  allGyms,
  owners,
  subscriptions,
  onInspectGym,
}) => {
  const ownerMap = useMemo(() => new Map(owners.map((o) => [o.uid, o])), [owners]);
  const subMap = useMemo(() => new Map(subscriptions.map((s) => [s.gymId, s])), [subscriptions]);

  const accounts = useMemo(() => {
    const groups = new Map<
      string,
      { ownerUid: string; ownerName: string; ownerEmail: string; gyms: Gym[] }
    >();
    for (const g of allGyms) {
      const uid = g.ownerUid || "unassigned";
      const existing = groups.get(uid) || {
        ownerUid: uid,
        ownerName: g.ownerName || ownerMap.get(uid)?.displayName || "Gym Owner",
        ownerEmail: g.ownerEmail || "",
        gyms: [],
      };
      existing.gyms.push(g);
      groups.set(uid, existing);
    }
    return Array.from(groups.values()).sort((a, b) => b.gyms.length - a.gyms.length);
  }, [allGyms, ownerMap]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">Multi-Gym Owner Accounts</h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
          Inspect how many branches each gym owner operates under their organization against their SaaS plan&apos;s branch allowance.
        </p>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
          No gym owner accounts found yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {accounts.map((acc) => {
            const activeBranches = acc.gyms.filter((g) => g.subscriptionStatus !== "closed");
            const primarySub = acc.gyms.map((g) => subMap.get(g.id)).find(Boolean);
            const maxBranches = primarySub?.maxBranches || (acc.gyms[0]?.subscriptionTier === "enterprise" ? 25 : acc.gyms[0]?.subscriptionTier === "growth" ? 3 : 1);
            return (
              <div
                key={acc.ownerUid}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{acc.ownerName}</p>
                    <p className="text-zinc-400 truncate">{acc.ownerEmail || acc.ownerUid}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 font-semibold tabular-nums">
                      <Building2 className="w-3.5 h-3.5" />
                      {activeBranches.length} / {maxBranches} Branches
                    </span>
                    <p className="text-[11px] text-zinc-500 mt-1 capitalize">
                      Plan: {primarySub?.planName || acc.gyms[0]?.subscriptionTier || "starter"}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {acc.gyms.map((g) => (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {g.name}
                          {g.branchName ? ` — ${g.branchName}` : ""}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-400 truncate">
                          /gym/{g.slug} · {g.subscriptionStatus}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onInspectGym(g)}
                          className="min-h-[36px] px-3 rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                        >
                          Inspect
                        </button>
                        <Link
                          to={`/gym/${g.slug}`}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 rounded-lg border border-zinc-700 text-emerald-300 hover:bg-zinc-800"
                        >
                          Site <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface StaffPermissionsPanelProps {
  currentUserUid: string;
  platformAdmins: PlatformAdminRecord[];
  onAddAdmin: (params: { uid: string; email: string; displayName: string; roleLabel: string }) => Promise<void>;
  onRemoveAdmin: (uid: string) => Promise<void>;
}

export const StaffPermissionsPanel: React.FC<StaffPermissionsPanelProps> = ({
  currentUserUid,
  platformAdmins,
  onAddAdmin,
  onRemoveAdmin,
}) => {
  const [uid, setUid] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [roleLabel, setRoleLabel] = useState("Platform Operator");
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">Platform Staff &amp; Super Admin Permissions</h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
          Manage delegated platform operators stored in <span className="font-mono text-zinc-200">platformAdmins</span>.
          Individual gym staff and trainers belong inside each gym&apos;s workspace and are never exposed here.
        </p>
      </div>

      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <p className="font-semibold text-white">Primary Root Super Admin</p>
            <p className="text-emerald-200 font-mono">pathanadil2004@gmail.com</p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">
          Protected by Firestore Rules
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!uid.trim() || !email.trim()) return;
            setBusy(true);
            try {
              await onAddAdmin({
                uid: uid.trim(),
                email: email.trim(),
                displayName: displayName.trim() || email.trim().split("@")[0],
                roleLabel: roleLabel.trim() || "Platform Operator",
              });
              setUid("");
              setEmail("");
              setDisplayName("");
            } finally {
              setBusy(false);
            }
          }}
          className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 text-xs"
        >
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-emerald-400" />
            Grant Platform Admin Access
          </h3>
          <p className="text-[11px] text-zinc-400">
            Enter the Firebase Auth UID of an existing verified user account to grant platform-wide Super Admin permissions.
          </p>
          <input
            required
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            placeholder="Firebase Auth UID"
            className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 font-mono text-white"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Admin Email"
            className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
          />
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Full Name"
            className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
          />
          <input
            value={roleLabel}
            onChange={(e) => setRoleLabel(e.target.value)}
            placeholder="Role Label (e.g. Billing Reviewer)"
            className="w-full min-h-[44px] rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {busy ? "Granting..." : "Add Platform Admin"}
          </button>
        </form>

        <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Delegated Platform Admins ({platformAdmins.length})</h3>
          {platformAdmins.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">
              Only the primary Super Admin account (pathanadil2004@gmail.com) is currently active.
            </p>
          ) : (
            <div className="space-y-2.5">
              {platformAdmins.map((adm) => (
                <div
                  key={adm.uid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{adm.displayName}</p>
                    <p className="text-zinc-400 truncate">{adm.email}</p>
                    <p className="font-mono text-[11px] text-zinc-500 truncate">
                      UID: {adm.uid} · {adm.roleLabel || "Platform Operator"}
                    </p>
                  </div>
                  {adm.uid !== currentUserUid && adm.email.toLowerCase() !== "pathanadil2004@gmail.com" && (
                    <button
                      type="button"
                      onClick={() => onRemoveAdmin(adm.uid)}
                      className="min-h-[40px] inline-flex items-center gap-1 px-3 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface BroadcastsPanelProps {
  settings: PlatformSettings;
  setSettings: React.Dispatch<React.SetStateAction<PlatformSettings>>;
  onSave: (next: PlatformSettings) => Promise<void>;
  saved: boolean;
}

export const BroadcastsPanel: React.FC<BroadcastsPanelProps> = ({
  settings,
  setSettings,
  onSave,
  saved,
}) => {
  const [saving, setSaving] = useState(false);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">Platform Notices &amp; Broadcasts</h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
          Control global maintenance notices and onboarding/billing announcements shown to gym owners across{" "}
          <span className="font-semibold text-white">{settings.platformName || "AK Lifting Club"}</span>.
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await onSave(settings);
          } finally {
            setSaving(false);
          }
        }}
        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 text-xs"
      >
        <label className="flex items-start gap-3 p-4 rounded-xl border border-zinc-800 bg-zinc-950 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.maintenanceMode}
            onChange={(e) => setSettings((prev) => ({ ...prev, maintenanceMode: e.target.checked }))}
            className="mt-1 h-4 w-4 accent-emerald-500"
          />
          <div>
            <p className="font-semibold text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-300" />
              Enable Platform Maintenance Notice Banner
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Signals scheduled maintenance across platform dashboards without locking out existing gym portals.
            </p>
          </div>
        </label>

        <label className="block space-y-1.5">
          <span className="text-zinc-300 font-medium">Global Billing &amp; Owner Notice</span>
          <textarea
            rows={3}
            value={settings.saasBillingInstructions || ""}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, saasBillingInstructions: e.target.value }))
            }
            placeholder="Instructions or broadcast update shown inside every gym owner's SaaS Plan & Billing panel..."
            className="w-full rounded-xl p-3 bg-zinc-950 border border-zinc-800 text-white"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {saved ? (
            <span className="text-emerald-400 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Broadcast settings published
            </span>
          ) : (
            <span className="text-zinc-500">Saved directly to Firestore platformConfig/settings</span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold cursor-pointer"
          >
            {saving ? "Publishing..." : "Publish Notice Settings"}
          </button>
        </div>
      </form>
    </div>
  );
};

interface SecurityAndSetupPanelProps {
  mode: "security" | "setup";
  health: SuperAdminRuntimeHealth | null;
  checkingHealth: boolean;
  onRefreshHealth: () => void;
  settings: PlatformSettings;
}

export const SecurityAndSetupPanel: React.FC<SecurityAndSetupPanelProps> = ({
  mode,
  health,
  checkingHealth,
  onRefreshHealth,
  settings,
}) => {
  const details = health?.details;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-white">
            {mode === "security" ? "Security & System Health" : "Setup & Deployment Guide"}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
            {mode === "security"
              ? "Live backend health, Firestore connectivity, and multi-tenant isolation boundaries."
              : "Honest runtime environment status and production checklist for AK Lifting Club."}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={checkingHealth}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${checkingHealth ? "animate-spin" : ""}`} />
          Re-check Runtime
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1.5">
          <p className="text-zinc-400">Express API Server</p>
          <p className={`text-sm font-semibold ${health?.apiOk ? "text-emerald-400" : "text-rose-400"}`}>
            {health?.apiOk ? "Operational (/api/health)" : "Unreachable"}
          </p>
          <p className="text-[11px] text-zinc-500">Checked: {health?.checkedAt || "—"}</p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1.5">
          <p className="text-zinc-400">Cloud Firestore</p>
          <p className={`text-sm font-semibold ${health?.firestoreOk ? "text-emerald-400" : "text-rose-400"}`}>
            {health?.firestoreOk ? "Connected" : "Check Rules / Network"}
          </p>
          <p className="font-mono text-[11px] text-zinc-500 truncate">
            {details?.firebaseProjectId || "gen-lang-client-0034299870"}
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1.5">
          <p className="text-zinc-400">Gemini AI Backend</p>
          <p className={`text-sm font-semibold ${health?.aiConfigured ? "text-emerald-400" : "text-amber-300"}`}>
            {health?.aiConfigured ? "Configured (GEMINI_API_KEY)" : "Missing GEMINI_API_KEY"}
          </p>
          <p className="text-[11px] text-zinc-500">Provider: {details?.aiProvider || "google-gemini"}</p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1.5">
          <p className="text-zinc-400">Platform Payment QR Asset</p>
          <p
            className={`text-sm font-semibold ${
              details?.qrAssetPresent ? "text-emerald-400" : "text-amber-300"
            }`}
          >
            {details?.qrAssetPresent ? "/static/qr.png Verified" : "Not Found on Disk"}
          </p>
          <p className="text-[11px] text-zinc-500 truncate">
            Configured URL: {settings.saasPaymentQrUrl || "Unset"}
          </p>
        </div>
      </div>

      {mode === "security" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              Tenant Isolation Guarantees
            </h3>
            <ul className="space-y-2 text-zinc-300 leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                Every gym record, member, payment proof, and attendance log is scoped under{" "}
                <span className="font-mono text-zinc-100">/gyms/{`{gymId}`}</span> and enforced by Firestore security rules.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                Browser camera permission requests are completely disabled across the entire app (<span className="font-mono text-zinc-100">requestFramePermissions: []</span>).
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                Platform SaaS payments (<span className="font-mono text-zinc-100">/saasPayments</span>) are isolated from member gym fees (<span className="font-mono text-zinc-100">/gyms/{`{gymId}`}/payments</span>).
              </li>
            </ul>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-400" />
              Server &amp; Database Coordinates
            </h3>
            <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-[11px]">
              <p className="text-zinc-300">Project ID: {details?.firebaseProjectId || "gen-lang-client-0034299870"}</p>
              <p className="text-zinc-300 break-all">
                Firestore DB: {details?.firestoreDatabaseId || "ai-studio-gym-e3689f7b-4237-47e9-bf93-2cb8969e9b8f"}
              </p>
              <p className="text-zinc-300">Primary Super Admin: pathanadil2004@gmail.com</p>
              <p className="text-zinc-300">Self-Registration: {settings.allowSelfGymRegistration ? "Enabled" : "Paused"}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4 text-xs">
          <h3 className="text-sm font-semibold text-white">Operator Setup &amp; Deployment Checklist</h3>
          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
              <p className="font-semibold text-white">1. Platform UPI / QR Billing</p>
              <p className="text-zinc-400">
                Current QR: <span className="font-mono text-emerald-400">{settings.saasPaymentQrUrl || "Not set"}</span>.
                Optional UPI ID: <span className="font-mono text-zinc-200">{settings.saasPaymentUpiId || "Not set (QR-only)"}</span>.
                Update anytime under <span className="text-white">Payments &amp; Finance &gt; Payment Settings &amp; My QR</span>.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
              <p className="font-semibold text-white">2. Gemini AI Environment Key</p>
              {health?.aiConfigured ? (
                <p className="text-emerald-300">
                  GEMINI_API_KEY is active on the Express backend — Member AI Coach &amp; Admin AI Insights are ready.
                </p>
              ) : (
                <p className="text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  GEMINI_API_KEY is not detected in server environment variables; AI endpoints will return a friendly configuration prompt.
                </p>
              )}
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
              <p className="font-semibold text-white">3. Custom Domain &amp; Firebase Authorized Domains</p>
              <p className="text-zinc-400">
                When publishing to a custom domain (e.g. app.akliftingclub.com), add the hostname to Firebase
                Authentication &gt; Settings &gt; Authorized domains so Google Sign-In works smoothly.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
