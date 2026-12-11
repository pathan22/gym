import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Lock, Mail, Phone, User as UserIcon, Dumbbell } from "lucide-react";
import { useAuth, formatFirebaseAuthError } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import { updateUserProfileSummary } from "../services/gymService";

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get("next") || "/checkout";
  const { registerWithEmail, signInWithGoogle } = useAuth();
  const { activeGym, activeGymId, publishedCms } = useGym();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const accent = publishedCms.primaryColor || "#10b981";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const createdUser = await registerWithEmail(name, email, password);
      await updateUserProfileSummary(createdUser.uid, {
        displayName: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        primaryGymId: activeGymId,
        joinedGymId: activeGymId,
      });
      navigate(nextPath);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError("");
    setBusy(true);
    try {
      const u = await signInWithGoogle();
      if (u) {
        await updateUserProfileSummary(u.uid, {
          primaryGymId: activeGymId,
          joinedGymId: activeGymId,
        }).catch(() => {});
      }
      navigate(nextPath);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-center px-4 py-10 overflow-x-hidden">
      <div className="mx-auto w-full max-w-md space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {publishedCms.brandName || activeGym.name}
        </Link>

        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8 space-y-6 shadow-2xl">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              {publishedCms.logoUrl ? (
                <img
                  src={publishedCms.logoUrl}
                  alt={publishedCms.brandName || activeGym.name}
                  className="h-10 w-10 rounded-xl object-cover border border-zinc-800"
                />
              ) : (
                <div
                  className="h-10 w-10 rounded-xl flex items-center justify-center text-zinc-950"
                  style={{ backgroundColor: accent }}
                >
                  <Dumbbell className="h-5 w-5" />
                </div>
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  {publishedCms.brandName || activeGym.name}
                </p>
                <h1 className="font-display text-2xl font-bold text-white">Create Customer Account</h1>
              </div>
            </div>
            <p className="text-xs text-zinc-400">
              Your profile stays saved across logins and devices so you can manage memberships, coupons, and check-ins.
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="min-h-[46px] w-full flex items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 transition-colors disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Sign up with Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-zinc-800" />
            <span className="mx-3 text-[11px] uppercase tracking-wider text-zinc-500">or register with email</span>
            <div className="flex-grow border-t border-zinc-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Full Name</span>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Sharma"
                  className="w-full min-h-[46px] rounded-xl border border-zinc-800 bg-zinc-950 pl-10 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Email Address</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[46px] rounded-xl border border-zinc-800 bg-zinc-950 pl-10 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Phone Number</span>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[46px] rounded-xl border border-zinc-800 bg-zinc-950 pl-10 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Password</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full min-h-[46px] rounded-xl border border-zinc-800 bg-zinc-950 pl-10 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </label>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="min-h-[46px] w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: accent }}
            >
              {busy ? "Creating Account..." : "Create Account & Continue"}
            </button>
          </form>

          <p className="text-center text-xs text-zinc-400">
            Already registered?{" "}
            <Link
              to={`/login?next=${encodeURIComponent(nextPath)}`}
              className="font-semibold text-emerald-400 hover:underline"
            >
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
