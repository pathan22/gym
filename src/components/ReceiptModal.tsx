import React from "react";
import { Printer, X, CheckCircle2, AlertCircle, RotateCcw } from "lucide-react";
import { GymPayment } from "../types/saas";
import { formatCurrency } from "../lib/validation";

interface ReceiptModalProps {
  payment: GymPayment | null;
  gymName: string;
  gymAddress?: string;
  gymPhone?: string;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  payment,
  gymName,
  gymAddress,
  gymPhone,
  onClose,
}) => {
  if (!payment) return null;

  const receiptNo = payment.receiptNumber || `RCP-${payment.id.slice(-6).toUpperCase()}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4 print:hidden">
          <h3 className="text-sm font-semibold text-white">Payment Receipt</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-900 hover:text-white"
              aria-label="Close receipt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 bg-white text-zinc-900">
          <div className="flex items-start justify-between border-b border-zinc-200 pb-4">
            <div>
              <h4 className="font-display text-lg font-bold text-zinc-950">{gymName}</h4>
              {gymAddress && <p className="text-xs text-zinc-500 max-w-[230px]">{gymAddress}</p>}
              {gymPhone && <p className="text-xs text-zinc-500 mt-0.5">{gymPhone}</p>}
            </div>
            <div className="text-right">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">Receipt No</div>
              <div className="font-mono text-xs font-bold text-zinc-900">{receiptNo}</div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-zinc-100 px-4 py-3">
            <div>
              <p className="text-xs text-zinc-500">Final Payable Amount</p>
              <p className="font-display text-2xl font-bold tabular-nums text-zinc-950">
                {formatCurrency(payment.amount, payment.currency || "INR")}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                payment.status === "Approved"
                  ? "bg-emerald-100 text-emerald-800"
                  : payment.status === "Pending"
                  ? "bg-amber-100 text-amber-800"
                  : payment.status === "Refunded"
                  ? "bg-sky-100 text-sky-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {payment.status === "Refunded" ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : payment.status === "Rejected" ? (
                <AlertCircle className="h-3.5 w-3.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {payment.status}
            </span>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Member Name</dt>
              <dd className="font-medium text-zinc-900 text-right">{payment.memberName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Membership Plan</dt>
              <dd className="font-medium text-zinc-900 text-right">{payment.planName}</dd>
            </div>
            {payment.originalAmount !== undefined && payment.originalAmount > payment.amount && (
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Original Price</dt>
                <dd className="font-medium tabular-nums text-zinc-700 text-right">
                  {formatCurrency(payment.originalAmount, payment.currency || "INR")}
                </dd>
              </div>
            )}
            {payment.couponCode && (
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Coupon ({payment.couponCode})</dt>
                <dd className="font-medium tabular-nums text-emerald-700 text-right">
                  -{formatCurrency(payment.couponDiscountAmount || 0, payment.currency || "INR")}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Payment Method</dt>
              <dd className="font-medium text-zinc-900 text-right">{payment.method || "UPI / QR"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Transaction Ref</dt>
              <dd className="font-mono text-zinc-900 text-right">{payment.referenceCode || "—"}</dd>
            </div>
            {payment.discountApplied && (
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Offer / Discount</dt>
                <dd className="font-medium text-emerald-700 text-right">{payment.discountApplied}</dd>
              </div>
            )}
            {payment.reviewedByName && (
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Verified By</dt>
                <dd className="text-zinc-700 text-right">{payment.reviewedByName}</dd>
              </div>
            )}
            {payment.rejectionReason && (
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Rejection Reason</dt>
                <dd className="text-rose-700 text-right max-w-[200px]">{payment.rejectionReason}</dd>
              </div>
            )}
            {payment.refundAmount !== undefined && payment.refundAmount > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Refunded Amount</dt>
                <dd className="font-medium tabular-nums text-sky-700 text-right">
                  {formatCurrency(payment.refundAmount, payment.currency || "INR")}
                </dd>
              </div>
            )}
            {payment.notes && (
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Notes</dt>
                <dd className="text-zinc-700 text-right max-w-[200px]">{payment.notes}</dd>
              </div>
            )}
          </dl>

          <p className="border-t border-zinc-200 pt-3 text-center text-[11px] text-zinc-500">
            Digital receipt generated by {gymName}. Thank you for training with us.
          </p>
        </div>
      </div>
    </div>
  );
};
