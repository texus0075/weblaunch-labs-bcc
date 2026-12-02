# WebLaunch Labs – Business Control Center

Central internal operations system for **WebLaunch Labs** (`https://weblaunchlabs.com/`), built for owner **Mayank Sen** and the sales & outreach team.

## What Is Included
- **Google Sign-In Authentication & Team Access Control:** First verified Google sign-in claims Owner access, and the Owner can add, edit, promote, or deactivate any Owner or Employee Gmail inside **Employees**. Unrecognized Google accounts and deactivated employees are blocked at the database level.
- **Lead Management & Excel Import:** Upload `.xlsx`, `.xls`, or `.csv` files with flexible column mapping, Indian mobile number normalization (`+91`, `91`, `0`, spaces, hyphens), duplicate preview across both the uploaded sheet and the live database, conflict resolution, and downloadable import reports.
- **Calling Workflow:** One-tap mobile `tel:` dialing, call duration timer, structured call outcomes, follow-up scheduling, and optional audio recording attachment/link playback with consent confirmation.
- **Pending & Not Interested Tracking:** Dedicated queues for Today's, Overdue, and Upcoming follow-ups, plus preserved audit history for Not Interested leads.
- **Deals, Packages & Client Projects:** Four editable website packages (₹3,000, ₹5,000, ₹8,000, ₹12,000), negotiated pricing support, 8-stage project pipeline, and a customizable 15-step Website Delivery Checklist.
- **Domain Management & Reminders:** Tracks domain names, registrars, registration/expiry dates, and configurable alerts (90, 60, 30, 15, 7, 0 days) with zero domain cost exposure.
- **Calendar & Timeline:** Monthly, Weekly, Daily, and Upcoming views linking follow-ups, deals, deliveries, domain expirations, incentive pay dates, and custom events.
- **Employees, Incentives & Immutable Audit Log:** Owner manages staff permissions, approvals, and incentive payouts; employees view only their own leads, activity, and incentives. Company revenue, expenses, and domain costs are strictly excluded.

## Development & Deployment Commands
```powershell
npm install
npm run dev       # Start local app server
npm run test      # Run automated test suite
npm run build     # Type-check and create production build in dist/
```

See [docs/OWNER_GUIDE.md](docs/OWNER_GUIDE.md) for non-technical step-by-step setup, adding employees, daily usage, deployment, and backups.
