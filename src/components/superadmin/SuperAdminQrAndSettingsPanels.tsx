import React, { useState } from "react";
import {
  CheckCircle2,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { PlatformSettings } from "../../types/saas";
import { DEFAULT_PLATFORM_SETTINGS } from "../../lib/defaultGymData";
import { processImageUpload } from "../../lib/imageUpload";

interface QrSettingsPanelProps {
  settings: PlatformSettings;
  setSettings: React.Dispatch<React.SetStateAction<PlatformSettings>>;
  onSave: (next: PlatformSettings) => Promise<void>;
  saved: boolean;
}

export const SuperAdminQrSettingsPanel: React.FC<QrSettingsPanelProps> = ({
  settings,
  setSettings,
  onSave,
  saved,
}) => {
  const [qrUploading, setQrUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [saving, setSaving] = useState(false);

  const manualEnabled = settings.manualUpiEnabled !== false;
  const displayQr = (settings.saasPaymentQrUrl || "").trim();
  const displayName = (settings.saasPaymentAccountName || "AK Lifting Club").trim();
  const displayUpi = (settings.saasPaymentUpiId || "").trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(settings);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 sm:p-5">
        <h2 className="text-base sm:text-lg font-semibold text-white">
          Platform Payment Settings &amp; My QR
        </h2>
        <p className="text-xs sm:text-sm text-zinc-300 mt-1">
          Configure the UPI QR code and instructions that gym owners see when paying for their{" "}
          <span className="font-semibold text-emerald-300">AK Lifting Club</span> software subscription.
          Individual gyms keep their own member-fee QRs completely separate.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl border border-zinc-800 bg-zinc-950">
            <div className="w-36 h-36 rounded-2xl border border-zinc-700 bg-white p-2 flex items-center justify-center shrink-0 mx-auto sm:mx-0">
              {displayQr ? (
                <img
                  src={displayQr}
                  alt="AK Lifting Club SaaS Payment QR"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center text-zinc-500 space-y-1 px-2">
                  <QrCode className="w-8 h-8 mx-auto opacity-50" />
                  <p className="text-[11px]">No QR configured</p>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-3">
              <div>
                <p className="text-sm font-semibold text-white">Active Platform Collection QR</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Source:{" "}
                  <span className="font-mono text-zinc-300">
                    {displayQr === "/static/qr.png"
                      ? "/static/qr.png (Built-in Jupiter UPI Card)"
                      : displayQr
                        ? "Custom Uploaded QR Image"
                        : "Cleared / Disabled"}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 text-zinc-950 font-semibold px-4 cursor-pointer hover:bg-emerald-400">
                  <Upload className="w-4 h-4" />
                  <span>{qrUploading ? "Uploading..." : "Upload Custom QR"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadError("");
                      setQrUploading(true);
                      try {
                        const out = await processImageUpload(file, "qr");
                        setSettings((prev) => ({ ...prev, saasPaymentQrUrl: out.dataUrl }));
                      } catch (err) {
                        setUploadError(err instanceof Error ? err.message : "Failed to process QR image.");
                      } finally {
                        setQrUploading(false);
                      }
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      saasPaymentQrUrl: DEFAULT_PLATFORM_SETTINGS.saasPaymentQrUrl || "/static/qr.png",
                    }))
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                  Use /static/qr.png
                </button>

                {displayQr && (
                  <button
                    type="button"
                    onClick={() => setSettings((prev) => ({ ...prev, saasPaymentQrUrl: "" }))}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3.5 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear QR
                  </button>
                )}
              </div>
              {uploadError && <p className="text-rose-400">{uploadError}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-zinc-300 font-medium">Account / Payee Display Name</span>
              <input
                value={settings.saasPaymentAccountName || ""}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, saasPaymentAccountName: e.target.value }))
                }
                placeholder="AK Lifting Club"
                className="w-full min-h-[44px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 text-white"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-zinc-300 font-medium">Platform UPI ID (Optional)</span>
              <input
                value={settings.saasPaymentUpiId || ""}
                onChange={(e) => setSettings((prev) => ({ ...prev, saasPaymentUpiId: e.target.value }))}
                placeholder="Enter your UPI ID (leave blank if using QR only)"
                className="w-full min-h-[44px] rounded-xl px-3 bg-zinc-950 border border-zinc-800 font-mono text-white"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-zinc-300 font-medium">Billing Instructions for Gym Owners</span>
            <textarea
              rows={3}
              value={settings.saasBillingInstructions || ""}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, saasBillingInstructions: e.target.value }))
              }
              placeholder="Scan the AK Lifting Club UPI QR code, pay your plan amount, and upload your screenshot & UTR."
              className="w-full rounded-xl p-3 bg-zinc-950 border border-zinc-800 text-white"
            />
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-zinc-800 bg-zinc-950 cursor-pointer">
            <input
              type="checkbox"
              checked={manualEnabled}
              onChange={(e) => setSettings((prev) => ({ ...prev, manualUpiEnabled: e.target.checked }))}
              className="mt-1 h-4 w-4 accent-emerald-500"
            />
            <div>
              <p className="font-semibold text-white">
                Allow Gym Owners to Submit Manual UPI / Proof Payments
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                When enabled, gym owners can scan your QR code and submit UTR + payment screenshots inside
                SaaS Plan &amp; Billing for your manual approval.
              </p>
            </div>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {saved ? (
              <span className="text-emerald-400 inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4" /> Platform QR &amp; billing settings saved live
              </span>
            ) : (
              <span className="text-zinc-500">Changes update the owner billing screen immediately.</span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Payment QR Settings"}
            </button>
          </div>
        </form>

        {/* Live Owner Checkout Preview */}
        <div className="xl:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                Live Owner Preview
              </p>
              <h3 className="text-sm font-semibold text-white mt-0.5">
                How Gym Owners See SaaS Checkout
              </h3>
            </div>
            <Sparkles className="w-4 h-4 text-emerald-400" />
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <p className="font-semibold text-white">{settings.platformName || "AK Lifting Club"}</p>
                <p className="text-[11px] text-zinc-400">Software Plan Upgrade · Manual UPI Review</p>
              </div>
              <span className="px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 font-semibold">
                {manualEnabled ? "Active" : "Paused"}
              </span>
            </div>

            {manualEnabled ? (
              <>
                {displayQr ? (
                  <div className="flex flex-col items-center text-center gap-2 py-2">
                    <img
                      src={displayQr}
                      alt="Owner Checkout QR Preview"
                      className="w-44 h-44 rounded-2xl border border-zinc-700 bg-white p-2 object-contain"
                    />
                    <p className="font-semibold text-white">{displayName}</p>
                    {displayUpi && (
                      <p className="font-mono text-[11px] text-emerald-400 break-all">{displayUpi}</p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200">
                    No QR image set — gym owners will only see your billing instructions{displayUpi ? ` and UPI ID (${displayUpi})` : ""}.
                  </div>
                )}

                <p className="text-[11px] text-zinc-300 leading-relaxed bg-zinc-900/90 border border-zinc-800 rounded-xl p-3">
                  {settings.saasBillingInstructions ||
                    "Scan the QR code and upload your payment screenshot & UTR number below."}
                </p>
              </>
            ) : (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-center text-zinc-400">
                Manual UPI proof submissions are currently turned off. Owners will see a notice to contact{" "}
                <span className="text-zinc-200">{settings.supportEmail}</span>.
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] text-zinc-500 pt-1 border-t border-zinc-800">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Strictly isolated from member-fee QRs inside customer gyms.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
