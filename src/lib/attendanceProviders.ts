import { AttendanceSettings } from "../types/saas";

export type AttendanceProviderId = "qr_camera_scanner" | "fingerprint_biometric_future" | "admin_manual_correction";

export interface AttendanceProviderDescriptor {
  id: AttendanceProviderId;
  label: string;
  method: "qr" | "biometric_future" | "manual_correction";
  enabled: boolean;
  hardwareRequired: boolean;
  requiresConsent: boolean;
  privacyNote: string;
  statusLabel: string;
}

export interface BiometricDevicePayload {
  providerName: string;
  deviceId: string;
  matchedMemberRef: string;
  branchName: string;
  verifiedAtISO: string;
}

export function getAttendanceProviders(settings?: AttendanceSettings): AttendanceProviderDescriptor[] {
  const fingerprintEnabled =
    Boolean(settings?.fingerprintSupportEnabled) &&
    settings?.deviceAdapterType === "qr_and_biometric";

  return [
    {
      id: "qr_camera_scanner",
      label: "Authorized Member Check-In Desk (Active)",
      method: "qr",
      enabled: true,
      hardwareRequired: false,
      requiresConsent: false,
      privacyNote: "Staff-verified member search & rotating pass validation with duplicate same-day check-in protection.",
      statusLabel: "Active",
    },
    {
      id: "fingerprint_biometric_future",
      label: "Fingerprint / External Biometric Terminal",
      method: "biometric_future",
      enabled: fingerprintEnabled,
      hardwareRequired: true,
      requiresConsent: settings?.biometricConsentRequired !== false,
      privacyNote:
        "Hardware-optional future adapter. Raw fingerprint images or biometric templates are never stored in the database; only anonymized terminal reference IDs with explicit member consent are permitted.",
      statusLabel: fingerprintEnabled
        ? `Ready (${settings?.biometricProviderName || "External Terminal"})`
        : "Disabled (QR Only)",
    },
    {
      id: "admin_manual_correction",
      label: "Admin Manual Correction",
      method: "manual_correction",
      enabled: settings?.allowManualAdminOverride !== false,
      hardwareRequired: false,
      requiresConsent: false,
      privacyNote: "Requires admin RBAC and writes an immutable entry in attendanceAuditLogs.",
      statusLabel: settings?.allowManualAdminOverride !== false ? "Admin Only" : "Locked",
    },
  ];
}
