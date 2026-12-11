import React, { useEffect, useState } from "react";
import {
  X,
  Send,
  Sparkles,
  AlertCircle,
  ShieldAlert,
  Camera,
  Trash2,
  ChevronDown,
  ChevronUp,
  Lock,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import { DietPlan, MemberPrivateHealthNote, WorkoutPlan } from "../types/saas";
import {
  deletePrivateHealthNote,
  fetchPrivateHealthNotes,
  savePrivateHealthNote,
} from "../services/gymService";
import { processImageUpload } from "../lib/imageUpload";
import { formatCurrency } from "../lib/validation";

interface AiCoachModalProps {
  open: boolean;
  onClose: () => void;
  memberWorkouts?: WorkoutPlan[];
  memberDiets?: DietPlan[];
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
}

export const AiCoachModal: React.FC<AiCoachModalProps> = ({
  open,
  onClose,
  memberWorkouts = [],
  memberDiets = [],
}) => {
  const { user } = useAuth();
  const { activeGym, activeGymId, aiSettings, memberRecord, plans, faqs } = useGym();

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: `Hello${memberRecord?.name ? ` ${memberRecord.name}` : ""}. I am ${activeGym.name}'s AI Fitness Assistant. Ask about your workout split, nutrition targets, recovery, or membership plans.`,
    },
  ]);

  // Private consented injury / health check panel
  const [injuryPanelOpen, setInjuryPanelOpen] = useState(false);
  const [injuryNote, setInjuryNote] = useState("");
  const [injuryImageUrl, setInjuryImageUrl] = useState("");
  const [injuryConsent, setInjuryConsent] = useState(false);
  const [injuryBusy, setInjuryBusy] = useState(false);
  const [injuryErr, setInjuryErr] = useState("");
  const [privateNotes, setPrivateNotes] = useState<MemberPrivateHealthNote[]>([]);

  useEffect(() => {
    if (open && user && activeGymId) {
      fetchPrivateHealthNotes(activeGymId, user.uid)
        .then(setPrivateNotes)
        .catch(() => setPrivateNotes([]));
    }
  }, [open, user, activeGymId]);

  if (!open) return null;

  const buildContextPayload = () => {
    const plansSummary = plans
      .map((p) => `${p.name}: ${formatCurrency(p.price, p.currency)} for ${p.durationDays}d`)
      .join("; ");
    const faqsSummary = faqs
      .slice(0, 5)
      .map((f) => `Q: ${f.question} A: ${f.answer}`)
      .join(" | ");
    const workoutSummary = memberWorkouts
      .slice(0, 3)
      .map(
        (w) =>
          `${w.title}: ${w.exercises
            .slice(0, 6)
            .map((ex) => `${ex.name} ${ex.sets}x${ex.reps}`)
            .join(", ")}`
      )
      .join(" | ");
    const dietSummary = memberDiets
      .slice(0, 2)
      .map(
        (d) =>
          `${d.title} (${d.caloriesTarget} kcal, ${d.proteinGrams}g P): ${d.meals
            .slice(0, 4)
            .map((m) => `${m.mealTime}: ${m.items}`)
            .join(", ")}`
      )
      .join(" | ");

    return {
      gymId: activeGymId,
      name: memberRecord?.name || user?.displayName || "Visitor",
      gymName: activeGym.name,
      plan: memberRecord?.planName || "Exploring Plans",
      upgradeTier: memberRecord?.activeUpgradeTierName || "",
      membershipStatus: memberRecord?.status || "",
      goal: memberRecord?.goal || "Strength & Conditioning",
      experienceLevel: memberRecord?.experienceLevel || "Intermediate",
      weightKg: memberRecord?.weightKg,
      heightCm: memberRecord?.heightCm,
      trainerNotes: memberRecord?.trainerNotes || "",
      workoutSummary,
      dietSummary,
      plansSummary,
      faqsSummary,
    };
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    if (aiSettings.memberAiEnabled === false) {
      setMessages((prev) => [
        ...prev,
        { role: "user", content: trimmed },
        {
          role: "assistant",
          content: "The AI Fitness Assistant is currently disabled by your gym administrator.",
          isError: true,
        },
      ]);
      setInput("");
      return;
    }

    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInput("");
    setSending(true);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (user) {
        headers.Authorization = `Bearer ${await user.getIdToken()}`;
      }
      const res = await fetch("/api/fitness-chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: trimmed,
          context: buildContextPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.error || `Request failed (${res.status}).`,
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.reply || "No response generated." },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Unable to connect to the fitness coaching service. Please try again shortly.",
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleInjuryPhotoSelect = async (file?: File) => {
    if (!file) return;
    setInjuryErr("");
    try {
      const processed = await processImageUpload(file, "proof");
      setInjuryImageUrl(processed.dataUrl);
    } catch (err) {
      setInjuryErr(err instanceof Error ? err.message : "Could not process image.");
    }
  };

  const handleAnalyzeInjury = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setInjuryErr("");
    if (!injuryConsent) {
      setInjuryErr("You must accept the privacy and non-medical disclaimer before submitting.");
      return;
    }
    if (!injuryNote.trim()) {
      setInjuryErr("Please describe the discomfort or movement limitation briefly.");
      return;
    }

    setInjuryBusy(true);
    const promptMsg = `Educational workout modification request (NOT medical diagnosis): ${injuryNote.trim()}`;
    setMessages((prev) => [...prev, { role: "user", content: promptMsg }]);

    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/fitness-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: promptMsg,
          context: buildContextPayload(),
          ...(injuryImageUrl ? { imageDataUrl: injuryImageUrl } : {}),
          consentAccepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInjuryErr(data.error || "Unable to analyze request.");
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.error || "Analysis failed.", isError: true },
        ]);
      } else {
        const replyText = String(data.reply || "");
        setMessages((prev) => [...prev, { role: "assistant", content: replyText }]);
        const saved = await savePrivateHealthNote(activeGymId, user.uid, {
          memberUid: user.uid,
          injuryDescription: injuryNote.trim(),
          ...(injuryImageUrl ? { photoDataUrl: injuryImageUrl } : {}),
          consentAccepted: true,
          consentAt: new Date().toISOString(),
          aiGuidanceSummary: replyText,
        });
        setPrivateNotes((prev) => [saved, ...prev]);
        setInjuryNote("");
        setInjuryImageUrl("");
        setInjuryPanelOpen(false);
      }
    } catch (err) {
      setInjuryErr(err instanceof Error ? err.message : "Failed submitting private check.");
    } finally {
      setInjuryBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-2xl h-[88vh] bg-zinc-900 border border-zinc-800 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-semibold text-zinc-100">AI Fitness &amp; Nutrition Assistant</h3>
              <p className="text-xs text-zinc-400">
                {activeGym.name} · {memberRecord?.goal || "Workouts, Nutrition & Plans"}
                {memberRecord?.activeUpgradeTierName ? ` · ${memberRecord.activeUpgradeTierName}` : ""}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close AI Coach"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick prompts + Private Injury Toggle */}
        <div className="px-4 py-2.5 border-b border-zinc-800/80 bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              "Adjust my workout for recovery",
              "High-protein vegetarian meal ideas",
              "Explain my active plan benefits",
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setInput(q)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-700 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {user && aiSettings.allowInjuryImageUploads && aiSettings.memberAiEnabled !== false && (
            <button
              type="button"
              onClick={() => setInjuryPanelOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/15 cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              Private Discomfort / Photo Guidance
              {injuryPanelOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>

        {/* Private Consented Injury Guidance Drawer */}
        {injuryPanelOpen && user && (
          <div className="border-b border-zinc-800 bg-zinc-950 p-4 space-y-3 overflow-y-auto max-h-72">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5 text-[11px] text-amber-100">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong>Not Medical Advice:</strong> Educational exercise modification guidance only. Never ignore sharp pain, swelling, locking, numbness/tingling, or severe symptoms — consult a physician or physiotherapist immediately. Stored privately under your account only.
              </div>
            </div>

            <form onSubmit={handleAnalyzeInjury} className="space-y-2.5">
              <textarea
                rows={2}
                value={injuryNote}
                onChange={(e) => setInjuryNote(e.target.value)}
                placeholder="Describe discomfort (e.g., mild knee soreness during squats, looking for low-impact swaps)..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-emerald-400" />
                  {injuryImageUrl ? "Photo Attached (Replace)" : "Attach Private Photo (Optional)"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleInjuryPhotoSelect(e.target.files?.[0])}
                  />
                </label>
                {injuryImageUrl && (
                  <button
                    type="button"
                    onClick={() => setInjuryImageUrl("")}
                    className="text-xs text-rose-400 hover:underline cursor-pointer"
                  >
                    Remove Photo
                  </button>
                )}
              </div>

              <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={injuryConsent}
                  onChange={(e) => setInjuryConsent(e.target.checked)}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  I consent to private educational fitness modification analysis. I understand AI does not diagnose injuries or prescribe medical treatment, and this note/photo is accessible only to my account.
                </span>
              </label>

              {injuryErr && <p className="text-xs text-rose-400">{injuryErr}</p>}

              <button
                type="submit"
                disabled={injuryBusy}
                className="min-h-[38px] w-full rounded-xl bg-amber-400 text-zinc-950 text-xs font-semibold hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
              >
                {injuryBusy ? "Analyzing Safely..." : "Get Safe Exercise Guidance & Save Privately"}
              </button>
            </form>

            {privateNotes.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-zinc-800">
                <p className="text-[11px] font-semibold text-zinc-400">
                  Your Private Health Notes ({privateNotes.length} · Owner-Only)
                </p>
                {privateNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 flex items-start justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="text-zinc-200 font-medium truncate">{n.injuryDescription}</p>
                      <p className="text-zinc-500">Consented {n.consentAt.slice(0, 10)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deletePrivateHealthNote(activeGymId, user.uid, n.id);
                        setPrivateNotes((prev) => prev.filter((item) => item.id !== n.id));
                      }}
                      className="p-1 text-rose-400 hover:bg-zinc-800 rounded cursor-pointer shrink-0"
                      aria-label="Delete private health note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "ml-auto bg-emerald-500 text-zinc-950 font-medium"
                  : m.isError
                  ? "bg-rose-500/10 border border-rose-500/30 text-rose-200 flex items-start gap-2"
                  : "bg-zinc-950 border border-zinc-800 text-zinc-200"
              }`}
            >
              {m.isError && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />}
              <span>{m.content}</span>
            </div>
          ))}
          {sending && (
            <div className="max-w-[65%] rounded-xl px-4 py-3 text-sm bg-zinc-950 border border-zinc-800 text-zinc-400">
              Generating personalized fitness guidance...
            </div>
          )}
        </div>

        <form onSubmit={sendMessage} className="p-3 sm:p-4 border-t border-zinc-800 flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about workouts, nutrition, recovery, or membership plans..."
            className="flex-1 min-h-[44px] bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
