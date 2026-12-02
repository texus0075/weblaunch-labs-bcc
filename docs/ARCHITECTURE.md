# WebLaunch Labs – Business Control Center: Architecture

## 1. Purpose & Scope
Internal business operations platform for **WebLaunch Labs** (`https://weblaunchlabs.com/`), owned by **Mayank Sen**.
- Manages Excel lead imports with Indian phone normalization and duplicate prevention.
- Supports mobile-first calling workflows (`tel:` handoff + structured call logging, follow-ups, optional audio attachment playback).
- Tracks leads from initial contact through Pending, Deal, Client Website Projects, Customizable Delivery Checklists, Domain Expiry Reminders, Unified Calendar, Employee Management, Employee Incentives, and Immutable Audit Logs.
- **Strict Financial Exclusion:** Company revenue, profit, company expenses, domain purchase costs, and hosting costs are **never** stored, calculated, or displayed anywhere in the application. Employee incentives are the sole compensation record tracked.

## 2. Firebase Stack (Free Spark Plan Compatible)
- **Project:** `concise-rhino-bdrm3`
- **Firebase Authentication:** Google Sign-In (`GoogleAuthProvider`), restricted by an Owner-managed staff allowlist (`wll_invites`).
- **Cloud Firestore (`ai-studio-merahisabdailyle-a687e0af-ba96-4d2d-afc8-aca4e3db5266`, Enterprise Native Mode, `asia-southeast1`):**
  - All WebLaunch Labs collections use the `wll_` prefix so existing collections in the database remain untouched.
  - Real-time collaborative snapshots (`onSnapshot`) + multi-tab offline cache (`persistentLocalCache`).
  - Atomic `writeBatch` / `runTransaction` commits for Excel imports, phone deduplication, deals, and incentives.
  - Database-level RBAC and schema validation enforced in `firestore.rules` (not merely UI hiding).
- **Firebase Hosting:** Single-page React application served via `dist/` with no-cache HTML headers and SPA rewrites.
- **Firebase Remote Config:** Workspace configuration flags and non-sensitive operational defaults with safe in-app fallbacks.
- **Firebase Cloud Storage (Adapter Ready):** `storage.rules` and upload adapter included for Blaze-enabled projects; on Spark without an active Storage bucket, call voice memos (< 650 KB) persist cleanly in isolated `wll_call_recordings` Firestore documents or via external cloud audio links (e.g. Google Drive), with honest UI guidance.

## 3. Security & Role Model
- **Owner (first Google sign-in claim + `role: 'owner'`):** Full access to all leads, imports, employees, packages, incentive approvals/payments, domain management, settings, and full audit log.
- **Employees (`role: 'employee'`, `status: 'active'`):**
  - Sign in with Google only if pre-authorized in `wll_invites/{email}` by the Owner.
  - Read/update only leads assigned to them (or all leads only if Owner enables permission).
  - Record call logs, notes, follow-ups, Not Interested reasons, Deals, and permitted project updates.
  - Read **only** their own incentives (`employeeEmail == auth.email`), incentive payments, and own activity history.
  - Blocked at the Firestore rules level from reading other employees' incentives, owner incentive rules, settings mutations, or modifying/deleting audit logs.
- **Deactivated Employees (`status: 'inactive'`):** Immediately blocked by `firestore.rules` on all reads and writes.

## 4. Technical Limitations Handled Honestly
1. **Browser Calling & Recording:** Web apps cannot silently record ordinary Android/iOS cellular calls. Clicking **Call** opens the native phone dialer (`tel:`), followed by an instant Call Log sheet (duration, outcome, notes, follow-up date, optional audio recording upload/link with explicit disclosure consent).
2. **Spark Plan Quotas:** No Cloud Functions (which require Blaze). All Excel parsing, phone normalization, duplicate preview, atomic batched writes, and `.xlsx`/`.csv` report downloads run cleanly in the browser with Firestore transactions/batches and strict security rules.
