import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Lock, Mail, Building2 } from "lucide-react";
import { useAuth, formatFirebaseAuthError } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import { resolvePostLoginRoute } from "../services/gymService";

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const explicitNext = searchParams.get("next");
  const roleHint = searchParams.get("role");
  const { signInWithEmail, signInWithGoogle } = useAuth();
  const { platformSettings, selectGym } = useGym();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = `Login — ${platformSettings.platformName || "AK Lifting Club"}`;
  }, [platformSettings.platformName]);

  const routeSignedInUser = async (uid: string, userEmail: string, emailVerified: boolean) => {
    const resolved = await resolvePostLoginRoute(uid, userEmail, emailVerified);
    if (resolved.gymId) {
      selectGym(resolved.gymId);
    }
    if (explicitNext) {
      if (explicitNext.startsWith("/super-admin") && resolved.role !== "super_admin") {
        navigate(resolved.path, { replace: true });
        return;
      }
      navigate(explicitNext, { replace: true });
      return;
    }
    navigate(resolved.path, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const signed = await signInWithEmail(email, password);
      if (signed) {
        await routeSignedInUser(signed.uid, signed.email || email, signed.emailVerified);
      }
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
      const signed = await signInWithGoogle();
      if (signed) {
        await routeSignedInUser(signed.uid, signed.email || "", signed.emailVerified);
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const brandName = platformSettings.platformName || "AK Lifting Club";

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {brandName}
        </Link>

        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8 space-y-6 shadow-2xl">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-emerald-500 flex items-center justify-center text-zinc-950">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  {brandName}
                </p>
                <h1 className="font-display text-2xl font-bold text-white">
                  {roleHint === "owner" ? "Gym Owner & Staff Login" : "Unified Account Sign In"}
                </h1>
              </div>
            </div>
            <p className="text-xs text-zinc-400">
              Sign in once to route directly to your Gym Owner Workspace, Trainer Portal, Member Pass, or Platform Console.
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="min-h-[46px] w-full flex items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 transition-colors disabled:opacity-50 cursor-pointer"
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
            Continue with Google
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-zinc-800" />
            <span className="mx-3 text-[11px] uppercase tracking-wider text-zinc-500">or email &amp; password</span>
            <div className="flex-grow border-t border-zinc-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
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
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">Password</span>
                <Link to="/forgot-password" className="text-xs text-emerald-400 hover:underline">
                  Forgot Password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" />
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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
              className="min-h-[46px] w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {busy ? "Signing in..." : "Sign In & Open Workspace"}
            </button>
          </form>

          <p className="text-center text-xs text-zinc-400">
            Joining a gym as a member?{" "}
            <Link
              to={explicitNext ? `/register?next=${encodeURIComponent(explicitNext)}` : "/register"}
              className="font-semibold text-emerald-400 hover:underline"
            >
              Create member account
            </Link>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 border-t border-zinc-800/80 pt-3 text-xs text-zinc-400">
            <Link to="/onboarding" className="font-medium text-emerald-400 hover:underline">
              Start Free Gym Trial
            </Link>
            <span className="text-zinc-700">·</span>
            <Link to="/pricing" className="font-medium text-zinc-200 hover:text-emerald-400">
              SaaS Pricing
            </Link>
            <span className="text-zinc-700">·</span>
            <Link to="/accept-invite" className="font-medium text-zinc-200 hover:text-emerald-400">
              Staff Invite
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
