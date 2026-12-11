import React, { useEffect, useState } from "react";
import { Check, CreditCard, QrCode, Save, Trash2, Upload } from "lucide-react";
import { useGym } from "../../contexts/GymContext";
import { GymPaymentSettings } from "../../types/saas";
import { savePaymentSettings } from "../../services/gymService";
import { processImageUpload } from "../../lib/imageUpload";
import { SafeImage } from "../SafeImage";

const METHOD_OPTIONS = ["UPI / QR", "Cash", "Card", "Bank Transfer", "NetBanking"];

export const PaymentSettingsPanel: React.FC = () => {
  const { activeGym, activeGymId, paymentSettings, reloadGymData } = useGym();
  const [form, setForm] = useState<GymPaymentSettings>(paymentSettings);
  const [qrPct, setQrPct] = useState(0);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(paymentSettings);
  }, [paymentSettings]);

  const handleQrUpload = async (file?: File) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const processed = await processImageUpload(file, "qr", setQrPct);
      setForm((prev) => ({ ...prev, qrImageUrl: processed.dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not process QR image.");
      setQrPct(0);
    }
  };

  const toggleMethod = (method: string) => {
    setForm((prev) => {
      const exists = prev.acceptedMethods.includes(method);
      const next = exists
        ? prev.acceptedMethods.filter((m) => m !== method)
        : [...prev.acceptedMethods, method];
      return {
        ...prev,
        acceptedMethods: next.length > 0 ? next : ["UPI / QR"],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await savePaymentSettings(activeGymId, form);
      await reloadGymData();
      setStatusMsg("Payment & UPI settings saved for this gym.");
      setTimeout(() => setStatusMsg(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save payment settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-100">
            UPI &amp; Checkout Payment Settings
          </h2>
          <p className="text-xs text-zinc-400">
            Configure {activeGym.name}&apos;s independent UPI ID, payment QR code, accepted payment methods, and verification instructions.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Payment Settings"}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-4">
            <div className="flex items-center gap-2.5">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              <div>
                <div className="text-xs font-semibold text-white">Enable UPI / QR Checkout</div>
                <div className="text-[11px] text-zinc-400">
                  Show UPI ID and QR scan box on your public checkout page
                </div>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.upiEnabled}
                onChange={(e) => setForm({ ...form, upiEnabled: e.target.checked })}
                className="rounded border-zinc-700"
              />
              {form.upiEnabled ? "Enabled" : "Disabled"}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Gym UPI ID
              </label>
              <input
                type="text"
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                placeholder="e.g. yourgym@okicici"
                className="w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono bg-zinc-950 border border-zinc-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Account Holder / Business Name
              </label>
              <input
                type="text"
                value={form.accountHolderName || ""}
                onChange={(e) => setForm({ ...form, accountHolderName: e.target.value })}
                placeholder="e.g. Your Gym Name Pvt Ltd"
                className="w-full min-h-[44px] rounded-xl px-3.5 text-sm bg-zinc-950 border border-zinc-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Customer Payment Instructions
            </label>
            <textarea
              rows={3}
              value={form.instructions || ""}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder="Scan the QR code or pay via UPI, then upload a clear screenshot for admin approval."
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-zinc-950 border border-zinc-800"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-300">
              Accepted Payment Methods at Checkout
            </label>
            <div className="flex flex-wrap gap-2">
              {METHOD_OPTIONS.map((m) => {
                const selected = form.acceptedMethods.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMethod(m)}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium cursor-pointer ${
                      selected
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400"
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* QR Uploader & Live Preview */}
        <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">UPI QR Code Image</h3>
            </div>
            {form.qrImageUrl && (
              <button
                type="button"
                onClick={() => setForm({ ...form, qrImageUrl: "" })}
                className="inline-flex items-center gap-1 text-xs text-rose-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          <div className="mx-auto w-48 h-48 rounded-2xl bg-white p-2.5 flex items-center justify-center overflow-hidden border border-zinc-800">
            {form.qrImageUrl ? (
              <SafeImage
                src={form.qrImageUrl}
                alt="UPI QR Preview"
                className="w-full h-full object-contain"
                fallbackLabel="QR Preview"
              />
            ) : (
              <div className="text-center text-zinc-500 px-3 space-y-1.5">
                <QrCode className="w-8 h-8 mx-auto opacity-45" />
                <p className="text-[11px] leading-snug">
                  No gym QR uploaded yet. Upload your own UPI QR below.
                </p>
              </div>
            )}
          </div>

          <label className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-emerald-400 hover:border-emerald-500/60 cursor-pointer">
            <Upload className="w-4 h-4" />
            Upload Custom QR Image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleQrUpload(e.target.files?.[0])}
            />
          </label>

          {qrPct > 0 && qrPct < 100 && (
            <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${qrPct}%` }} />
            </div>
          )}

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              Or paste hosted QR image URL
            </label>
            <input
              type="text"
              value={form.qrImageUrl || ""}
              onChange={(e) => setForm({ ...form, qrImageUrl: e.target.value })}
              placeholder="https://..."
              className="w-full min-h-[40px] rounded-xl px-3 text-xs bg-zinc-950 border border-zinc-800"
            />
          </div>
        </div>
      </div>
    </form>
  );
};
