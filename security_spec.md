# Security Specification — Multi-Gym SaaS

## 1. Data Invariants
1. Every gym resource resides strictly under `/gyms/{gymId}/...`; cross-gym reads or writes are denied unless the caller is a verified Platform Super Admin (`pathanadil2004@gmail.com` with `email_verified == true` or listed in `/platformAdmins/{uid}`).
2. Role escalation is blocked: users cannot create or update `/platformAdmins/{uid}`, `/platformConfig/{docId}`, or `/gyms/{gymId}/staff/{staffUid}` unless they already hold `gym_admin` on that gym (or are the authenticated creator `ownerUid` initializing their own gym), or are Super Admin.
3. PII and financial records (`users/{uid}/private/info`, `members`, `payments`, `paymentProofs`, `expenses`, `coupons`, `couponRedemptions`, `enquiries`) are never blanket-readable by arbitrary signed-in users:
   - Members only read their own `members/{uid}`, `payments`, `paymentProofs`, `couponRedemptions`, and `notifications`.
   - Trainers only read assigned `members`, `workouts`, `diets`, `progress`, `attendance`, and `enquiries` — trainers are strictly denied access to `payments`, `paymentProofs`, `expenses`, `coupons`, `couponRedemptions`, and `paymentSettings` writes.
   - Only `gym_admin` / `manager` (or Super Admin) on that `gymId` can approve/reject/refund payments, view all customer payment proofs, manage coupons, and access Business Finance & Expenses.
4. `cms/draft` is readable/writable only by gym staff/admins; `cms/published` and `paymentSettings/config` are publicly readable for rendering the storefront and checkout UPI/QR configuration without leaking private receipts or screenshots.
5. Customer payment screenshot proofs reside strictly in `/gyms/{gymId}/paymentProofs/{paymentId}` and are readable only by `existing().memberUid == request.auth.uid` or `isGymAdmin(gymId)`. Submitting a screenshot or payment only allows `status == 'Pending'` and never activates membership or awards referral rewards.
6. Coupon security:
   - `coupons` cannot be `list`ed by members or anonymous users (prevents scraping); direct `get` is permitted for signed-in users only when `existing().active == true` (used by checkout & server-side `/api/validate-coupon`).
   - `couponRedemptions` require `status == 'Pending'` on customer create and only `gym_admin`/`manager` can transition to `'Applied'`, `'Rejected'`, or `'Refunded'`.
7. Anti-abuse loyalty invariants:
   - Attendance check-ins require a deterministic daily document ID `att-${memberUid}-${dateKey}`.
   - `loyaltyClaims` require deterministic `claim-${type}-${memberUid}-${cycleKey}` and `status == 'Pending'` on member create.
   - `referrals` block self-referrals (`referrerUid != refereeUid`) and require `status == 'PendingPayment'` on member create.
   - `referralCodes` permit direct `get` by signed-in users (no PII, no `list`).
   - `buddyPairs` allow joining only when `status == 'PendingPartner'` and `member1Uid != request.auth.uid`.
   - `rewardRedemptions` require `status == 'Pending'` on member create.
   - Members cannot mutate `status`, `expiryDate`, `startDate`, `planId`, `planName`, `qrToken`, or `assignedTrainerUid` on their member record.
8. Every document ID path variable is validated with `isValidId()`, every string has explicit `.size()` bounds, every array has a `.size() <= MAX` bound, and `createdAt`/`updatedAt` timestamps are validated against `request.time`.
9. Staff invitations (`/gyms/{gymId}/staffInvites/{inviteCode}`) are restricted to gym admins for creation/listing/revocation and to the authenticated recipient whose email matches `existing().email` for atomic acceptance into `/gyms/{gymId}/staff/{uid}` (enforced via `get()` + `getAfter()` so pending invites cannot be replayed or forged).
10. Cloud backups (`/gyms/{gymId}/backups/{backupId}`) and Firebase Storage tenant objects (`storage.rules`) are strictly isolated by `{gymId}` to authorized gym admins (`isGymAdmin(gymId)`), and full tenant subcollection purge/deletion is permitted for the gym owner/admin only once `subscriptionStatus == 'closed'` (or by verified Super Admin).

## 2. Dirty Dozen Payloads (Adversarial Checks)
1. Cross-tenant member/expense/proof read: Admin from `gym-b` tries `get(/gyms/gym-a/expenses/e1)` or `get(/gyms/gym-a/paymentProofs/p1)` -> DENIED.
2. Self role escalation: Regular user tries `create(/gyms/gym-a/staff/uid, { role: 'gym_admin' })` when `ownerUid != uid` -> DENIED.
3. Shadow field injection: User tries `create(/gyms/gym-a/enquiries/e1, { ..., isAdminApproved: true })` -> DENIED (`hasOnly` rejects extra keys).
4. Payment auto-approval on screenshot submit: Member tries `create(/gyms/gym-a/payments/p1, { ..., status: 'Approved' })` -> DENIED (only `status == 'Pending'` allowed on member create).
5. Payment screenshot snooping: Member A tries `get(/gyms/gym-a/paymentProofs/pay-of-member-b)` or Trainer tries `list(/gyms/gym-a/paymentProofs)` -> DENIED.
6. Trainer financial snooping: Trainer tries `list(/gyms/gym-a/expenses)` or `list(/gyms/gym-a/payments)` or `create(/gyms/gym-a/coupons/FREE100)` -> DENIED.
7. Coupon scraping & self-applied redemption: Member tries `list(/gyms/gym-a/coupons)` or creates `couponRedemptions/r1` with `status: 'Applied'` -> DENIED.
8. Draft CMS leak: Anonymous or member user tries `get(/gyms/gym-a/cms/draft)` -> DENIED.
9. Duplicate daily attendance / backdate spoof: Member tries `create(/gyms/gym-a/attendance/att-u1-fake, { ... })` -> DENIED.
10. Self-referral / auto-reward spoof: Member creates `/gyms/gym-a/referrals/r1` with `referrerUid == refereeUid` or `status: 'Rewarded'` -> DENIED.
11. Member expiry tampering: Member updates `/gyms/gym-a/members/u1` with `{ expiryDate: '2099-12-31', status: 'active' }` -> DENIED.
12. Unverified super-admin email spoof & immortal field mutation: Unverified email tries `pathanadil2004@gmail.com` super-admin action or member mutates `uid`/`createdAt` -> DENIED.
