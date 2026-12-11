import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck,
  CheckCircle2,
  Circle,
  Dumbbell,
  ExternalLink,
  MessageSquare,
  Plus,
  QrCode,
  Users,
  Utensils,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useGym } from "../contexts/GymContext";
import {
  AttendanceRecord,
  DietPlan,
  GymMember,
  MemberProgressTask,
  WorkoutPlan,
} from "../types/saas";
import {
  createGymAnnouncement,
  fetchGymAttendance,
  fetchGymDiets,
  fetchGymMembers,
  fetchGymWorkouts,
  fetchMemberProgressTasks,
  recordVerifiedScannerAttendance,
  saveDietPlan,
  saveProgressTask,
  saveWorkoutPlan,
  toggleProgressTaskDone,
} from "../services/gymService";
import { AuthModal } from "../components/AuthModal";
import { QrCameraScanner, QrVerificationDisplay } from "../components/QrCameraScanner";
import { formatDateISO } from "../lib/validation";

export const TrainerPortal: React.FC = () => {
  const { user, isSuperAdmin, signOut } = useAuth();
  const {
    activeGym,
    activeGymId,
    isProvisionedInFirestore,
    staffRecord,
    attendanceSettings,
    loyaltyConfig,
  } = useGym();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"athletes" | "scanner">("athletes");

  const [allGymMembers, setAllGymMembers] = useState<GymMember[]>([]);
  const [members, setMembers] = useState<GymMember[]>([]);
  const [selectedMember, setSelectedMember] = useState<GymMember | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [diets, setDiets] = useState<DietPlan[]>([]);
  const [tasks, setTasks] = useState<MemberProgressTask[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [qrVerification, setQrVerification] = useState<QrVerificationDisplay>({
    status: "idle",
    message: "Search a member or paste their pass token to verify check-in.",
  });

  const [wTitle, setWTitle] = useState("");
  const [wExercises, setWExercises] = useState("Barbell Squat | 4 | 8 | 90s\nRomanian Deadlift | 3 | 10 | 90s");
  const [dTitle, setDTitle] = useState("");
  const [dCals, setDCals] = useState("2200");
  const [dProtein, setDProtein] = useState("155");
  const [dMeals, setDMeals] = useState("Meal 1 | Eggs & Oats | 520 kcal\nMeal 2 | Grilled Chicken & Rice | 720 kcal");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskWeight, setTaskWeight] = useState("");
  const [taskNotes, setTaskNotes] = useState("");
  const [updateTitle, setUpdateTitle] = useState("");
  const [updateBody, setUpdateBody] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const hasTrainerAccess =
    Boolean(user) &&
    (isSuperAdmin ||
      (staffRecord && staffRecord.active && ["trainer", "gym_admin", "manager"].includes(staffRecord.role)));

  const loadTrainerData = useCallback(async () => {
    if (!user || !isProvisionedInFirestore || !hasTrainerAccess) return;
    try {
      const canSeeAll = isSuperAdmin || staffRecord?.role === "gym_admin" || staffRecord?.role === "manager";
      const [gymMemList, wk, dt, tk, att] = await Promise.all([
        fetchGymMembers(activeGymId),
        fetchGymWorkouts(activeGymId),
        fetchGymDiets(activeGymId),
        fetchMemberProgressTasks(activeGymId),
        fetchGymAttendance(activeGymId),
      ]);
      setAllGymMembers(gymMemList);
      const memList = canSeeAll
        ? gymMemList
        : gymMemList.filter((m) => m.assignedTrainerUid === user.uid);
      setMembers(memList);
      setWorkouts(wk);
      setDiets(dt);
      setTasks(tk);
      setAttendance(
        [...att].sort((a, b) =>
          (b.timestampISO || b.dateKey).localeCompare(a.timestampISO || a.dateKey)
        )
      );
      setSelectedMember((prev) => {
        if (prev && memList.some((m) => m.id === prev.id)) {
          return memList.find((m) => m.id === prev.id) || memList[0] || null;
        }
        return memList[0] || null;
      });
    } catch (err) {
      console.error("Trainer load error:", err);
    }
  }, [user, isProvisionedInFirestore, hasTrainerAccess, isSuperAdmin, staffRecord, activeGymId]);

  useEffect(() => {
    loadTrainerData();
  }, [loadTrainerData]);

  const attendanceByMember = useMemo(() => {
    const map = new Map<string, { count: number; lastDate: string }>();
    for (const a of attendance) {
      const prev = map.get(a.memberUid);
      if (!prev) {
        map.set(a.memberUid, { count: 1, lastDate: a.dateKey });
      } else {
        map.set(a.memberUid, {
          count: prev.count + 1,
          lastDate: a.dateKey > prev.lastDate ? a.dateKey : prev.lastDate,
        });
      }
    }
    return map;
  }, [attendance]);

  const handleTrainerQrScan = async (rawToken: string) => {
    if (!user) return;
    setQrVerification({ status: "verifying", message: "Validating rotating QR pass..." });
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/qr/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ gymId: activeGymId, token: rawToken }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setQrVerification({
          status: "rejected",
          message: data.error || "Invalid or expired member QR pass.",
        });
        return;
      }

      const matched =
        data.mode === "rotating_signed"
          ? allGymMembers.find((m) => m.uid === data.memberUid || m.id === data.memberUid)
          : allGymMembers.find((m) => m.qrToken === data.staticQrToken);

      if (!matched) {
        setQrVerification({
          status: "rejected",
          message: "Member record not found at this gym branch.",
        });
        return;
      }

      try {
        const rec = await recordVerifiedScannerAttendance({
          gymId: activeGymId,
          member: matched,
          scannerUid: user.uid,
          scannerName: user.displayName || "Trainer",
          branchName: attendanceSettings.branchName || activeGym.name,
          method: "qr",
          qrNonce: data.nonce,
          requireActiveMembership: attendanceSettings.requireActiveMembership,
          awardPointsIfEnabled: loyaltyConfig,
        });
        setQrVerification({
          status: "success",
          memberName: matched.name,
          memberPhotoUrl: matched.photoUrl,
          planName: matched.planName,
          membershipStatus: matched.status,
          branchName: rec.branchName,
          timestampISO: rec.timestampISO,
          message: `Verified QR check-in logged at ${rec.branchName}.`,
        });
        await loadTrainerData();
      } catch (attErr) {
        setQrVerification({
          status: "rejected",
          memberName: matched.name,
          memberPhotoUrl: matched.photoUrl,
          planName: matched.planName,
          membershipStatus: matched.status,
          branchName: attendanceSettings.branchName || activeGym.name,
          message: attErr instanceof Error ? attErr.message : "Could not record check-in.",
        });
      }
    } catch {
      setQrVerification({
        status: "rejected",
        message: "Network error verifying QR code with attendance server.",
      });
    }
  };

  const handleDirectMemberCheckIn = async (matched: GymMember) => {
    if (!user) return;
    setQrVerification({
      status: "verifying",
      memberName: matched.name,
      memberPhotoUrl: matched.photoUrl,
      message: `Verifying membership & branch access for ${matched.name}...`,
    });
    try {
      const rec = await recordVerifiedScannerAttendance({
        gymId: activeGymId,
        member: matched,
        scannerUid: user.uid,
        scannerName: user.displayName || "Trainer",
        branchName: attendanceSettings.branchName || activeGym.name,
        method: "qr",
        requireActiveMembership: attendanceSettings.requireActiveMembership,
        awardPointsIfEnabled: loyaltyConfig,
      });
      setQrVerification({
        status: "success",
        memberName: matched.name,
        memberPhotoUrl: matched.photoUrl,
        planName: matched.planName,
        membershipStatus: matched.status,
        branchName: rec.branchName,
        timestampISO: rec.timestampISO,
        message: `Verified check-in logged at ${rec.branchName}.`,
      });
      await loadTrainerData();
    } catch (attErr) {
      setQrVerification({
        status: "rejected",
        memberName: matched.name,
        memberPhotoUrl: matched.photoUrl,
        planName: matched.planName,
        membershipStatus: matched.status,
        branchName: attendanceSettings.branchName || activeGym.name,
        message: attErr instanceof Error ? attErr.message : "Could not record check-in.",
      });
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <Dumbbell className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold">Trainer Workspace</h1>
            <p className="text-sm text-zinc-400 mt-1.5">
              Sign in with Google or your staff email to manage assigned athletes, programming, nutrition, and reception QR check-ins.
            </p>
          </div>
          <button
            onClick={() => setAuthModalOpen(true)}
            className="min-h-[46px] w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold hover:bg-emerald-400 cursor-pointer"
          >
            Sign In to Trainer Portal
          </button>
          <Link to="/" className="block text-xs text-zinc-400 hover:underline">
            Back to {activeGym.name}
          </Link>
        </div>
        <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      </div>
    );
  }

  if (!hasTrainerAccess) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold">Trainer Role Required</h1>
          <p className="text-sm text-zinc-400">
            Your account ({user.email}) is not registered as a Trainer or Staff member for {activeGym.name}. Ask your Gym Admin to assign your UID (<span className="font-mono text-zinc-200">{user.uid}</span>) in Staff &amp; Roles.
          </p>
          <div className="flex justify-center gap-3 pt-1">
            <Link to="/member" className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold">
              Open Member Portal
            </Link>
            <button onClick={signOut} className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-700 text-xs cursor-pointer">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const memberTasks = selectedMember ? tasks.filter((t) => t.memberUid === selectedMember.uid) : [];
  const memberWorkouts = selectedMember ? workouts.filter((w) => w.memberUid === selectedMember.uid) : [];
  const memberDiets = selectedMember ? diets.filter((d) => d.memberUid === selectedMember.uid) : [];
  const selectedAtt = selectedMember ? attendanceByMember.get(selectedMember.uid) : undefined;
  const todayKey = formatDateISO(new Date());
  const todayAttendance = attendance.filter((a) => a.dateKey === todayKey);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Dumbbell className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold truncate leading-tight">{activeGym.name}</div>
            <div className="text-[11px] text-zinc-400">Trainer Portal</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("athletes")}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                activeTab === "athletes" ? "bg-emerald-500 text-zinc-950 font-semibold" : "text-zinc-300"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Athletes &amp; Programming</span>
              <span className="sm:hidden">Athletes</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("scanner")}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                activeTab === "scanner" ? "bg-emerald-500 text-zinc-950 font-semibold" : "text-zinc-300"
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Check-In Desk</span>
              <span className="sm:hidden">Check-In</span>
            </button>
          </div>

          <Link
            to="/"
            className="hidden sm:inline-flex min-h-[40px] items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-900"
          >
            Website <ExternalLink className="w-3 h-3" />
          </Link>
          <button
            onClick={signOut}
            className="min-h-[40px] px-2.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {statusMsg && (
          <div className="rounded-xl px-4 py-3 bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {statusMsg}
          </div>
        )}

        {activeTab === "scanner" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <QrCameraScanner
                onScanToken={handleTrainerQrScan}
                onCheckInMember={handleDirectMemberCheckIn}
                members={allGymMembers}
                verification={qrVerification}
                settings={attendanceSettings}
              />
            </div>

            <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Today&apos;s Verified Check-Ins</h2>
                  <p className="text-xs text-zinc-400">
                    {attendanceSettings.branchName || activeGym.name} · {todayKey}
                  </p>
                </div>
                <span className="text-xs font-mono text-emerald-400 tabular-nums">
                  {todayAttendance.length} checked in
                </span>
              </div>

              {todayAttendance.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  No verified check-ins logged yet today.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1 text-xs">
                  {todayAttendance.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-white">{a.memberName}</div>
                        <div className="text-zinc-400">
                          {a.branchName || "Main Branch"} · By {a.scannerName || "Staff"}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-emerald-400 uppercase">{a.method}</div>
                        <div className="text-zinc-500">
                          {a.timestampISO
                            ? new Date(a.timestampISO).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : a.dateKey}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Assigned Members */}
            <div className="lg:col-span-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold">Assigned Athletes ({members.length})</h2>
                </div>
              </div>
              {members.length === 0 ? (
                <p className="text-xs text-zinc-500">No members assigned to you yet.</p>
              ) : (
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {members.map((m) => {
                    const attStats = attendanceByMember.get(m.uid);
                    return (
                      <button
                        key={m.id}
                        onClick={() => setSelectedMember(m)}
                        className={`w-full min-h-[56px] text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          selectedMember?.id === m.id
                            ? "border-emerald-500 bg-emerald-500/10"
                            : "border-zinc-800 bg-zinc-950 hover:border-zinc-700"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white">{m.name}</span>
                          <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                            {attStats?.count || 0} visits
                          </span>
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          {m.goal || "Fitness"} · {m.weightKg ?? "—"} kg ·{" "}
                          {attStats?.lastDate ? `Last: ${attStats.lastDate}` : "No check-ins"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await createGymAnnouncement(activeGymId, {
                    title: updateTitle.trim(),
                    body: updateBody.trim(),
                    audience: "members",
                    authorUid: user.uid,
                    authorName: user.displayName || "Coach",
                  });
                  setUpdateTitle("");
                  setUpdateBody("");
                  setStatusMsg("Update sent to gym members.");
                }}
                className="pt-4 border-t border-zinc-800 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  Broadcast Member Coaching Update
                </div>
                <input
                  type="text"
                  required
                  value={updateTitle}
                  onChange={(e) => setUpdateTitle(e.target.value)}
                  placeholder="Update subject"
                  className="w-full min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
                />
                <textarea
                  rows={2}
                  required
                  value={updateBody}
                  onChange={(e) => setUpdateBody(e.target.value)}
                  placeholder="Coaching update or class schedule notice..."
                  className="w-full rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
                />
                <button
                  type="submit"
                  className="w-full min-h-[42px] py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
                >
                  Post Update
                </button>
              </form>
            </div>

            {/* Athlete Workspace */}
            <div className="lg:col-span-8 space-y-5">
              {selectedMember ? (
                <>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-white">
                          {selectedMember.name} — Progress &amp; Tasks
                        </h2>
                        <p className="text-xs text-zinc-400">
                          Goal: {selectedMember.goal || "General"} · Plan: {selectedMember.planName || "Pending"}
                          {selectedMember.experienceLevel ? ` · Level: ${selectedMember.experienceLevel}` : ""}
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs">
                        <CalendarCheck className="w-4 h-4 text-emerald-400" />
                        <span className="tabular-nums">
                          {selectedAtt?.count || 0} check-ins
                          {selectedAtt?.lastDate ? ` · Last ${selectedAtt.lastDate}` : ""}
                        </span>
                      </div>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await saveProgressTask(
                          activeGymId,
                          {
                            id: `task-${Date.now()}`,
                            memberUid: selectedMember.uid,
                            trainerUid: user.uid,
                            taskTitle: taskTitle.trim(),
                            taskDone: false,
                            weightKg: Number(taskWeight) || selectedMember.weightKg || 0,
                            notes: taskNotes.trim(),
                          },
                          true
                        );
                        setTaskTitle("");
                        setTaskNotes("");
                        setStatusMsg("Task and progress check-in saved.");
                        await loadTrainerData();
                      }}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
                    >
                      <input
                        type="text"
                        required
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder="Assign task (e.g. Hit 10k steps)"
                        className="sm:col-span-2 min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
                      />
                      <input
                        type="number"
                        value={taskWeight}
                        onChange={(e) => setTaskWeight(e.target.value)}
                        placeholder="Log weight (kg)"
                        className="min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
                      />
                      <button
                        type="submit"
                        className="min-h-[42px] inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Task
                      </button>
                      <input
                        type="text"
                        value={taskNotes}
                        onChange={(e) => setTaskNotes(e.target.value)}
                        placeholder="Progress coaching note (optional)"
                        className="sm:col-span-4 min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
                      />
                    </form>

                    <div className="space-y-2">
                      {memberTasks.map((t) => (
                        <button
                          key={t.id}
                          onClick={async () => {
                            await toggleProgressTaskDone(activeGymId, t.id, !t.taskDone);
                            await loadTrainerData();
                          }}
                          className="w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-2 text-left">
                            {t.taskDone ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <Circle className="w-4 h-4 text-zinc-500 shrink-0" />
                            )}
                            <span className={t.taskDone ? "line-through text-zinc-500" : "text-zinc-200"}>
                              {t.taskTitle}
                            </span>
                          </div>
                          <span className="text-zinc-400 font-mono tabular-nums shrink-0">
                            {t.weightKg ? `${t.weightKg} kg` : ""}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const exercises = wExercises
                          .split("\n")
                          .map((l) => {
                            const [name, sets = "3", reps = "10", rest = "60s"] = l.split("|").map((s) => s.trim());
                            return { name, sets, reps, rest };
                          })
                          .filter((ex) => ex.name);
                        await saveWorkoutPlan(
                          activeGymId,
                          {
                            id: `wk-${Date.now()}`,
                            title: wTitle.trim(),
                            memberUid: selectedMember.uid,
                            trainerUid: user.uid,
                            exercises,
                          },
                          true
                        );
                        setWTitle("");
                        setStatusMsg(`Workout assigned to ${selectedMember.name}.`);
                        await loadTrainerData();
                      }}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Dumbbell className="w-4 h-4 text-emerald-400" />
                        Workout Plans ({memberWorkouts.length})
                      </div>
                      <input
                        type="text"
                        required
                        value={wTitle}
                        onChange={(e) => setWTitle(e.target.value)}
                        placeholder="Program Name"
                        className="w-full min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
                      />
                      <textarea
                        rows={3}
                        value={wExercises}
                        onChange={(e) => setWExercises(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800"
                      />
                      <button
                        type="submit"
                        className="w-full min-h-[42px] py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
                      >
                        Assign Workout
                      </button>
                    </form>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const meals = dMeals
                          .split("\n")
                          .map((l) => {
                            const [mealTime, items = "", macros = ""] = l.split("|").map((s) => s.trim());
                            return { mealTime, items, macros };
                          })
                          .filter((m) => m.mealTime);
                        await saveDietPlan(
                          activeGymId,
                          {
                            id: `diet-${Date.now()}`,
                            title: dTitle.trim(),
                            caloriesTarget: Number(dCals) || 2200,
                            proteinGrams: Number(dProtein) || 150,
                            memberUid: selectedMember.uid,
                            trainerUid: user.uid,
                            meals,
                          },
                          true
                        );
                        setDTitle("");
                        setStatusMsg(`Diet plan assigned to ${selectedMember.name}.`);
                        await loadTrainerData();
                      }}
                      className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Utensils className="w-4 h-4 text-emerald-400" />
                        Diet Plans ({memberDiets.length})
                      </div>
                      <input
                        type="text"
                        required
                        value={dTitle}
                        onChange={(e) => setDTitle(e.target.value)}
                        placeholder="Diet Plan Name"
                        className="w-full min-h-[42px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={dCals}
                          onChange={(e) => setDCals(e.target.value)}
                          placeholder="Calories"
                          className="min-h-[40px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
                        />
                        <input
                          type="number"
                          value={dProtein}
                          onChange={(e) => setDProtein(e.target.value)}
                          placeholder="Protein (g)"
                          className="min-h-[40px] rounded-xl px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 tabular-nums"
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={dMeals}
                        onChange={(e) => setDMeals(e.target.value)}
                        className="w-full rounded-xl px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800"
                      />
                      <button
                        type="submit"
                        className="w-full min-h-[42px] py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold cursor-pointer"
                      >
                        Assign Diet Plan
                      </button>
                    </form>
                  </div>
                </>
              ) : (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-400">
                  Select an athlete to manage workouts, diet plans, attendance summary, and coaching tasks.
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
