# Backend: Node.js and Express

A request goes through these files in order:

`app.js` (Express) → `core.js` (finds the user and the right feature) → `features/` (rules) → `store.js` (database)

## Where is each feature?

| Feature | File | Function |
|---|---|---|
| Register, login, reset password, logout | `features/accounts.js` | `account` |
| Change password, profile, notifications, email code | `features/accounts.js` | `password`, `profile`, `notifications`, `emailCode` |
| Lost and found reports, drafts | `features/reports.js` | `reports` |
| Ownership claims | `features/claims.js` | `claims` |
| Who can see a WhatsApp number | `features/claims.js` | `claimView` |
| Handover between owner and finder | `features/collections.js` | `handovers` |
| Admin: reports, claims, students, support contact | `features/admin.js` | `changeReport`, `changeClaim`, `changeStudent`, `changeSettings` |
| Data shown on every page (GET requests) | `features/read.js` | `read` |

## Helpers

| Purpose | File |
|---|---|
| Password hashing, login tokens | `helpers/security.js` |
| Checks for email, phone, password and dates | `helpers/validation.js` |
| Match score between lost and found reports | `helpers/matching.js` |
| Access rules, notifications, audit log | `helpers/records.js` |
| Photo rules | `helpers/photos.js` |
| Sending the email code | `helpers/email.js` |

## Other files

| Purpose | File |
|---|---|
| Database: MongoDB online, JSON file on a local computer | `store.js` |
| First administrator and demo data | `setup.js` |
| Starts the server on a local computer | `index.js` |

On Vercel, the small files in `../api/` pass each request to `app.js`.
