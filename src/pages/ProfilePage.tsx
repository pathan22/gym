import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  CreditCard,
  Dumbbell,
  KeyRound,
  LogOut,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { db } from "../firebase";
import { useAuth, formatFirebaseAuthError } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  updateSelfMemberProfile,
  updateUserProfileSummary,
} from "../services/gymService";
import { processImageUpload } from "../lib/imageUpload";
import { SafeImage } from "../components/SafeImage";
import { AuthModal } from "../components/AuthModal";

export const ProfilePage: React.FC = () => {
  const { user, userAccount, resetPassword, refreshUserAccount, signOut } = useAuth();
  const { gyms, activeGym, activeGymId, memberRecord, selectGym, reloadGymData } = useGym();

  const [authOpen, setAuthOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [goal, setGoal] = useState("Strength & Conditioning");
  const [weightKg, setWeightKg] = useState<number>(70);
  const [heightCm, setHeightCm] = useState<number>(172);
  const [age, setAge] = useState<number>(26);
  const [uploadPct, setUploadPct] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!user) return;
    setDisplayName(memberRecord?.name || userAccount?.displayName || user.displayName || "");
    setPhotoUrl(memberRecord?.photoUrl || userAccount?.photoUrl || user.photoURL || "");
    setGoal(memberRecord?.goal || "Strength & Conditioning");
    setWeightKg(memberRecord?.weightKg ?? 70);
    setHeightCm(memberRecord?.heightCm ?? 172);
    setAge(memberRecord?.age ?? 26);

    if (memberRecord?.phone) {
      setPhone(memberRecord.phone);
    } else {
      getDoc(doc(db, "users", user.uid, "private", "info"))
        .then((snap) => {
          if (snap.exists()) {
            const data = snap.data() as { phone?: string };
            if (data.phone) setPhone(data.phone);
          }
        })
        .catch(() => {});
    }
  }, [user, userAccount, memberRecord]);

  const handlePhotoUpload = async (file?: File) => {
    if (!file) return;
    setErr("");
    setMsg("");
    try {
      const processed = await processImageUpload(file, "avatar", setUploadPct);
      setPhotoUrl(processed.dataUrl);
      setMsg("Profile photo compressed and ready. Click Save Profile to store.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not process photo.");
    } finally {
      setTimeout(() => setUploadPct(0), 600);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      await updateUserProfileSummary(user.uid, {
        displayName: displayName.trim() || "Member",
        photoUrl,
        phone: phone.trim(),
        email: user.email || "",
        primaryGymId: activeGymId,
      });

      if (memberRecord) {
        await updateSelfMemberProfile(activeGymId, memberRecord.id, {
          name: displayName.trim() || memberRecord.name,
          phone: phone.trim(),
          photoUrl,
          goal: goal.trim() || "Fitness",
          weightKg,
          heightCm,
          age,
        });
      }

      await Promise.all([refreshUserAccount(), reloadGymData()]);
      setMsg("Profile saved and synced across sessions.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed saving profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchPrimaryGym = async (nextGymId: string) => {
    selectGym(nextGymId);
    if (user) {
      await updateUserProfileSummary(user.uid, { primaryGymId: nextGymId }).catch(() => {});
      await refreshUserAccount().catch(() => {});
    }
  };

  const handleSendPasswordReset = async () => {
    if (!user?.email) return;
    setErr("");
    setMsg("");
    try {
      await resetPassword(user.email);
      setMsg(`Password reset link sent to ${user.email}.`);
    } catch (e) {
      setErr(formatFirebaseAuthError(e));
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center space-y-5">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <UserIcon className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Sign in to view your profile</h1>
          <p className="text-xs text-zinc-400">
            Access your saved gym profile, body metrics, joined clubs, and account settings.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Link
              to="/login?next=/profile"
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="min-h-[44px] rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Quick Modal
            </button>
          </div>
        </div>
        <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-16 overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex flex-wrap max-w-4xl items-center justify-between gap-2 px-3 sm:px-4 py-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              to="/member"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 px-2.5 sm:px-3 text-xs font-medium text-zinc-300 hover:bg-zinc-900 shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Portal
            </Link>
            <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">My Customer Profile</h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/checkout"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Checkout</span>
            </Link>
            <button
              type="button"
              onClick={() => signOut()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 px-2.5 sm:px-3 text-xs text-zinc-300 hover:bg-zinc-900 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-6 space-y-6">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative h-16 w-16 shrink-0">
              {photoUrl ? (
                <SafeImage
                  src={photoUrl}
                  alt={displayName || "Profile"}
                  className="h-16 w-16 rounded-2xl object-cover border border-zinc-700"
                  fallbackLabel={displayName || "Member"}
                />
              ) : (
                <div className="h-16 w-16 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400">
                  <UserIcon className="h-7 w-7" />
                </div>
              )}
              <label
                className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-lg bg-emerald-500 text-zinc-950 flex items-center justify-center cursor-pointer shadow-lg hover:bg-emerald-400"
                title="Upload profile photo"
              >
                <Camera className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                />
              </label>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">{displayName || "Gym Member"}</h2>
              <p className="text-xs text-zinc-400">{user.email}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Synced Account ({user.uid.slice(0, 8)}…)
                </span>
                {memberRecord && (
                  <span>
                    · {activeGym.name} ({memberRecord.status.toUpperCase()})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="w-full sm:w-56">
            <label className="block space-y-1">
              <span className="text-[11px] uppercase tracking-wider text-zinc-400">Active Gym Context</span>
              <select
                value={activeGymId}
                onChange={(e) => handleSwitchPrimaryGym(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs text-white focus:border-emerald-500 focus:outline-none"
              >
                {gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.city || "Studio"})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {uploadPct > 0 && uploadPct < 100 && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 space-y-1.5">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Optimizing profile photo…</span>
              <span className="tabular-nums">{uploadPct}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
          </div>
        )}

        <form onSubmit={handleSave} className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Dumbbell className="h-4 w-4 text-emerald-400" />
              Personal &amp; Training Details
            </h3>
            {user.email && (
              <button
                type="button"
                onClick={handleSendPasswordReset}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 px-3 text-xs text-zinc-300 hover:bg-zinc-900"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Reset Password
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs text-zinc-400">Full Name</span>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-zinc-400">Phone Number</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-zinc-400">Primary Fitness Goal</span>
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Strength, Fat Loss, Endurance"
                className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-zinc-400">Age</span>
              <input
                type="number"
                min={10}
                max={100}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm tabular-nums text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-zinc-400">Weight (kg)</span>
              <input
                type="number"
                min={20}
                max={400}
                step="0.5"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm tabular-nums text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-zinc-400">Height (cm)</span>
              <input
                type="number"
                min={80}
                max={260}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 text-sm tabular-nums text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
          </div>

          {err && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
              {err}
            </div>
          )}
          {msg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{msg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Link to="/" className="text-xs text-zinc-400 hover:text-white">
              Visit Gym Storefront →
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
