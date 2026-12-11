import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, ShieldAlert, ShieldCheck, UserCheck } from "lucide-react";
import { useAuth, formatFirebaseAuthError } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  acceptStaffInviteAtomic,
  fetchStaffInviteForAcceptance,
} from "../services/gymService";
import { StaffInvite } from "../types/saas";

export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, signInWithGoogle, signInWithEmail, signOut } = useAuth();
  const { platformSettings, selectGym, reloadGymData } = useGym();

  const [gymIdInput, setGymIdInput] = useState(
    searchParams.get("gymId") || searchParams.get("gym") || ""
  );
  const [codeInput, setCodeInput] = useState(searchParams.get("code") || "");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");

  const [invite, setInvite] = useState<StaffInvite | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  const loadInvite = async (gid: string, code: string) => {
    if (!user || !gid.trim() || !code.trim()) return;
    setLoadingInvite(true);
    setError(null);
    try {
      const found = await fetchStaffInviteForAcceptance(gid.trim(), code.trim());
      if (!found) {
        setError("Invite not found, revoked, or issued to a different email address.");
        setInvite(null);
      } else {
        setInvite(found);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Access denied. Ensure you are signed in with the exact invited email address."
      );
      setInvite(null);
    } finally {
      setLoadingInvite(false);
    }
  };

  useEffect(() => {
    if (user && gymIdInput && codeInput) {
      loadInvite(gymIdInput, codeInput);
    }
  }, [user?.uid, gymIdInput, codeInput]);

  const handleAccept = async () => {
    if (!user || !invite) return;
    setBusy(true);
    setError(null);
    try {
      const acceptedInvite = await acceptStaffInviteAtomic({
        gymId: invite.gymId,
        inviteCode: invite.code,
        uid: user.uid,
        displayName: user.displayName || user.email?.split("@")[0] || "Team Member",
        email: user.email || "",
      });
      setAccepted(true);
      selectGym(acceptedInvite.gymId);
      await reloadGymData();
      setTimeout(() => {
        navigate(acceptedInvite.role === "trainer" ? "/trainer" : "/admin");
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept staff invitation.");
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInWithEmail(emailInput, passwordInput);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-12 text-zinc-100">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-zinc-950">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              {platformSettings.platformName || "AK Lifting Club"}
            </p>
            <h1 className="text-xl font-black text-white">Accept Staff &amp; Admin Invitation</h1>
            <p className="text-xs text-zinc-400">Role-scoped onboarding verified by email &amp; tenant ID</p>
          </div>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-400">Gym Branch ID</label>
            <input
              type="text"
              value={gymIdInput}
              onChange={(e) => setGymIdInput(e.target.value)}
              placeholder="gym-id"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-400">Invite Code</label>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="INV-XXXXXX"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!user ? (
          <div className="space-y-4">
            <p className="text-xs text-zinc-300">
              Sign in with the exact invited email address to inspect and accept your staff role.
            </p>
            <button
              type="button"
              onClick={() => signInWithGoogle().catch((e) => setError(formatFirebaseAuthError(e)))}
              className="w-full rounded-xl bg-white py-2.5 text-sm font-bold text-zinc-950 hover:bg-zinc-200"
            >
              Sign In with Google
            </button>
            <form onSubmit={handleEmailSignIn} className="space-y-3 border-t border-zinc-800 pt-4">
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Invited email address"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
              >
                Sign In with Email
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs">
              <span className="text-zinc-300">
                Signed in as <strong className="text-white">{user.email}</strong>
              </span>
              <button type="button" onClick={() => signOut()} className="text-zinc-400 hover:text-white">
                Switch Account
              </button>
            </div>

            {loadingInvite && <p className="text-xs text-zinc-400">Verifying invitation...</p>}

            {invite && (
              <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-zinc-950 p-4 text-xs">
                <div className="flex items-center gap-2 text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span className="font-bold">Invitation Verified</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-zinc-300">
                  <div>
                    <span className="text-zinc-500">Gym</span>
                    <p className="font-semibold text-white">{invite.gymName}</p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Role</span>
                    <p className="font-semibold uppercase text-emerald-300">{invite.role.replace("_", " ")}</p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Invited By</span>
                    <p className="font-semibold text-white">{invite.invitedByName}</p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Status</span>
                    <p className="font-semibold text-white">{invite.status}</p>
                  </div>
                </div>

                {accepted ? (
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-500/20 px-3 py-2 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" /> Role activated. Redirecting to your portal...
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy || invite.status !== "Pending"}
                    onClick={handleAccept}
                    className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {busy ? "Activating Role..." : "Accept & Join Staff Team"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-6 text-center">
          <Link to="/" className="text-xs text-zinc-500 hover:text-zinc-300">
            Back to Storefront
          </Link>
        </div>
      </div>
    </div>
  );
};
