# WebLaunch Labs – Owner & Team Guide

This guide explains how to launch, use, manage accounts, deploy updates, and protect backups for **WebLaunch Labs – Business Control Center** in plain everyday terms.

---

## 1. How Owner & Employee Accounts Work (Google Sign-In)
1. **Owner Sign-In (First Time):**
   - Open the app and click **Continue with Google** using whichever Google/Gmail account you want as the Owner.
   - If this workspace does not have an Owner yet, click **Claim Owner Access** once. The system automatically sets that Gmail as the Owner and creates the four starter website packages (₹3,000, ₹5,000, ₹8,000, and ₹12,000), the 6 lead statuses, and the 15-step delivery checklist.
2. **Adding Employee 1, Employee 2, or Future Staff:**
   - Open **Employees** in the left sidebar and click **Add Employee**.
   - Enter the employee's exact **Gmail address** (the Google account they will sign in with), full name, phone number, and joining date.
   - Choose which extra permissions (if any) they should have (by default, employees only see leads assigned to them, cannot import Excel sheets, cannot delete leads, and only see their own incentives).
   - Once saved, tell the employee to open the app URL and click **Continue with Google** with that Gmail address.
3. **Deactivating an Employee:**
   - Open **Employees**, find the person, and click **Deactivate**.
   - They are locked out immediately by Firebase database security rules.

> **Important Firebase Console Check:** Make sure **Google** is enabled under **Authentication → Sign-in method** in your `concise-rhino-bdrm3` Firebase Console, and verify that `localhost` and `concise-rhino-bdrm3.web.app` appear under **Authentication → Settings → Authorized domains**.

---

## 2. Importing Excel Lead Sheets Without Duplicates
1. Go to **Leads** and click **Import Excel**.
2. Select your `.xlsx`, `.xls`, or `.csv` file.
3. Match your spreadsheet columns to WebLaunch Labs fields (for example: `Shop Name → Business Name`, `Phone → Mobile Number`).
4. Click **Check Duplicates & Preview**:
   - The app automatically cleans spaces, dashes, brackets, `0`, `91`, and `+91`.
   - You will see counts for **Total Rows**, **New Leads**, **Duplicates**, **Name Conflicts**, and **Invalid Rows**.
   - Existing leads, call notes, statuses, and employee assignments are **never overwritten** automatically.
   - If a mobile number already exists under a different business name, you can keep **Skip** or choose **Fill Missing Contact Info**.
5. Click **Confirm Import**. Every upload is saved under **Import History** where you can preview errors and download an Excel/CSV report.

---

## 3. Calling Leads & Recording Outcomes
- **On a Mobile Phone:** Tap the phone number or **Call Phone** to open your phone's built-in dialer directly.
- **After the Call:** Tap **Record Call** (or **Log Call**) to save duration, outcome (`No Answer`, `Busy`, `Call Back Later`, `Not Interested`, `Interested`, or `Deal Closed`), notes, and next follow-up date.
- **Call Recordings (Honest Limitation):** Standard web browsers cannot secretly or automatically record normal SIM calls on Android or iPhone. If you lawfully record a call with your phone or a compatible tool and disclose it, you can attach an audio file (up to 650 KB on the free Spark plan) or paste a Google Drive link and play it back inside the lead's Call History.

---

## 4. Deals, Client Websites, Checklists & Domains
- **Closing a Deal:** Click **Convert to Deal** on a lead (or **Record Deal** inside Deals). Pick one of the four packages (or enter a negotiated agreed price), payment status, delivery dates, and domain details.
- **Client Projects:** Every deal creates a connected project in **Client Projects** with an 8-stage board and a 15-item **Website Delivery Checklist**. As the owner, you can add, edit, or remove checklist items per project or change the default template in **Settings**.
- **Domain Management:** Add client domain expiry dates in **Domain Management** (no domain purchase costs are ever stored or displayed). Alerts automatically trigger at **90, 60, 30, 15, 7, and 0 days** before expiry on both the Dashboard and Calendar.

---

## 5. Deploying Updates to Firebase Hosting
When you are ready to publish changes from your laptop:
```powershell
npm run build
npx -y firebase-tools@latest deploy --only firestore,hosting --project concise-rhino-bdrm3
```
Your live site will be available at:
`https://concise-rhino-bdrm3.web.app`

*(Optional)* If you later upgrade the Firebase project to the **Blaze** plan and turn on Cloud Storage for larger call recording files:
```powershell
npx -y firebase-tools@latest deploy --only storage --project concise-rhino-bdrm3
```

---

## 6. Backup & Recovery
- **Built-in Instant Backup:** Go to **Settings** and click **Download Full Backup (JSON)** at any time to save a copy of all leads, call logs, deals, projects, domains, staff, and incentives onto your laptop.
- **Safe Deletions:** Leads and domains use soft-archiving (`isDeleted: true`) so accidental clicks do not destroy historical audit records.
- **Immutable Audit Log:** Nobody (including employees) can delete or alter entries in **Activity Log**.
