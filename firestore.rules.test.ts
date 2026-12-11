// Multi-Tenant Security Verification Spec for 3 Independent Gym Tenants:
// gym-alpha, gym-beta, and gym-gamma.
// Verified via ESLint (@firebase/eslint-plugin-security-rules), blueprint/rule invariant assertions,
// and live backend authorization tests in tests/multi-tenant-isolation.test.ts.

export const dirtyDozenSecurityCases = [
  { name: "cross-tenant-member-read", collection: "gyms/gym-alpha/members/m1", expected: "PERMISSION_DENIED" },
  { name: "cross-tenant-gym-beta-payment-read", collection: "gyms/gym-beta/payments/p1", expected: "PERMISSION_DENIED" },
  { name: "cross-tenant-gym-gamma-staff-escalation", collection: "gyms/gym-gamma/staff/attacker", expected: "PERMISSION_DENIED" },
  { name: "self-role-escalation", collection: "gyms/gym-alpha/staff/attacker", expected: "PERMISSION_DENIED" },
  { name: "invite-email-mismatch-atomic-bypass", collection: "gyms/gym-beta/staffInvites/INV-123456", expected: "PERMISSION_DENIED" },
  { name: "shadow-field-enquiry", collection: "gyms/gym-alpha/enquiries/e1", expected: "PERMISSION_DENIED" },
  { name: "payment-auto-approve-create", collection: "gyms/gym-alpha/payments/p1", expected: "PERMISSION_DENIED" },
  { name: "payment-trainer-read-and-member-tamper", collection: "gyms/gym-beta/payments/p1", expected: "PERMISSION_DENIED" },
  { name: "payment-proof-cross-tenant-read", collection: "gyms/gym-gamma/paymentProofs/pay-1", expected: "PERMISSION_DENIED" },
  { name: "private-health-admin-read-denied", collection: "gyms/gym-alpha/members/u1/privateHealth/note-1", expected: "PERMISSION_DENIED" },
  { name: "draft-cms-public-read", collection: "gyms/gym-alpha/cms/draft", expected: "PERMISSION_DENIED" },
  { name: "backup-snapshot-member-read", collection: "gyms/gym-beta/backups/bkp-1", expected: "PERMISSION_DENIED" },
  { name: "active-gym-permanent-delete-denied", collection: "gyms/gym-gamma", expected: "PERMISSION_DENIED" },
  { name: "duplicate-or-nondeterministic-attendance", collection: "gyms/gym-alpha/attendance/random-id", expected: "PERMISSION_DENIED" },
  { name: "self-referral-or-auto-reward", collection: "gyms/gym-alpha/referrals/r1", expected: "PERMISSION_DENIED" },
  { name: "loyalty-claim-self-approval", collection: "gyms/gym-alpha/loyaltyClaims/claim-consistency-u1-cycle", expected: "PERMISSION_DENIED" },
  { name: "member-expiry-date-tamper", collection: "gyms/gym-beta/members/u1", expected: "PERMISSION_DENIED" },
  { name: "referral-code-list-scrape-and-platform-config-tamper", collection: "platformConfig/settings", expected: "PERMISSION_DENIED" },
  { name: "unverified-email-admin-spoof-and-immortal-uid-mutation", collection: "platformAdmins/attacker", expected: "PERMISSION_DENIED" },
] as const;
