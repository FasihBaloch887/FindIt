# FindIt – Campus Lost & Found System

## Quick project map (for viva)

This project is divided into two clear application folders:

- `frontend/` – React user interface, pages, reusable components, API client, and CSS.
- `backend/` – Node.js + Express API, authentication, validation, report/claim/admin logic, and database storage.
- `api/` – the small Vercel serverless entry point that forwards online API requests to the Express app.
- `tests/` – automated backend workflow tests.
- `design-reference/` – original design screenshots.

### Where to find each feature

| Feature | File | What it does |
|---|---|---|
| Main navigation and page switching | `frontend/src/App.jsx` | Controls the active page, login state, and data loading. |
| Login, registration, profile | `frontend/src/pages/Account.jsx` | Student/admin account screens and profile actions. |
| Lost/found reports | `frontend/src/pages/Reports.jsx` | Report forms, browsing, report details, and drafts. |
| Claims and collections | `frontend/src/pages/Claims.jsx` | Claim verification and item handover screens. |
| Admin panel | `frontend/src/pages/Admin.jsx` | Admin dashboard and management actions. |
| Reusable UI | `frontend/src/components/` | Buttons, cards, fields, layout, and navigation. |
| Frontend API connection | `frontend/src/api.js` | Sends requests to `/api/...` and stores the login token. |
| Express app and API middleware | `backend/app.js` | Receives API requests and returns JSON responses. |
| Business rules and API actions | `backend/core.js` | Authentication, reports, matching, claims, handover, and admin rules. |
| Database storage | `backend/store.js` | Local demo/file storage and MongoDB Atlas storage. |
| Local backend start | `backend/index.js` | Starts Express during local development. |
| Vercel API entry | `api/[...route].js` | Connects Vercel requests to `backend/app.js`. |

**Note about line counts:** the main feature files are formatted so code is readable and searchable. Small files such as reusable UI components or the Vercel entry point are intentionally short; adding empty lines just to reach 200 lines would make the project less professional.

---

# FindIt 2.0 — Campus Lost & Found Management System

A semester-scale MERN application revised from the original FindIt screenshot-based design. The original purple/light theme and React component structure are retained, with new management and collection controls. Design screenshots are in `design-reference/`.

## Quick start on Windows (local demonstration, no MongoDB installation)

Use Node.js 22 LTS or another compatible Node 22+ release. Extract this ZIP to a NEW folder. Open the `FindIt` directory (the one containing package.json) in VS Code. Open a PowerShell terminal and run:

```powershell
npm.cmd install
Copy-Item .env.example .env
$env:DATA_MODE = 'file'; $env:SEED_DEMO = 'true'; npm.cmd run dev
```

Open http://localhost:5173. Keep the terminal open. If port 5173 or 5000 is busy, stop the previous FindIt server first. If your npm version blocks esbuild installation scripts, inspect the warning and approve the known esbuild dependency according to that npm version. Run `npm.cmd install` again if required.

Local demonstration accounts (NOT production):

| Role | Email | Password |
|---|---|---|
| Owner student | student@uol.edu.pk | Student123! |
| Finder student | finder@uol.edu.pk | Finder123! |
| Administrator | admin@uol.edu.pk | Admin123! |

Use separate browser profiles or normal/incognito/another browser to sign into all three simultaneously. Local demo seeds only a new empty workspace. Existing local data in the old project is not copied automatically; this ZIP contains source code, not your previous private records. Keep the old folder as a backup. Data is persisted at `backend/data/workspace.json` and is ignored by Git.

## Demonstration workflow

1. Register with an allowed university domain, unique student ID, phone number, matching password; admin verifies identity under Manage students. Email proof is optional until a provider is configured. Domain validation is not proof of university enrollment; admin must verify the actual person.
2. Owner reports a lost item; finder reports a corresponding found item. Date/time is Pakistan time and cannot be in the future. Drafts auto-save after a brief pause in typing or with Save draft. Wait for the saved message before closing a form.
3. Administrator opens Manage reports. Select an item and enter a reason; approve, reject, edit, delete (soft removal), return to pending or reopen a completed case with audit history. Physical custody/partial handover is protected against unsafe reversals. Students see published items only.
4. When two published reports match at least 70%, both accounts receive a possible-match notification. Criteria: category 25%, name 30%, location 20%, description 15%, incident date 10%. A matching score is not proof of ownership.
5. Owner opens the published found report, submits a claim with private identifying details, selects their existing published lost report if applicable, and chooses pickup preference. Admin compares the claimant's evidence with the finder's private details and approves or rejects.
6. After approval, owner opens My Claims and finder opens Collections. For direct collection both choose Direct and explicitly consent to sharing contact numbers. Add numbers in Profile first (use your own authorized test contacts; don't call unknown numbers). Phone/WhatsApp links become available privately. Meet in a safe campus location. Each participant confirms the actual exchange. Only after both confirm are the found report and explicitly linked lost report resolved.
7. Alternatively both choose Campus office (local demo enabled, online disabled unless explicitly authorized). Admin confirms deposit; owner receives a six-digit code in the dashboard, valid for 24 hours. Admin can verify it or use university ID and record a manual handover. Owner can regenerate after 30 seconds; old code invalidated; five incorrect attempts require regeneration. A collection OTP is never required for direct collection. The actual office must agree to operate this service.
8. Logout and log in from another browser; saved data and updated status remain. Logged-in pages refresh roughly every 10 seconds while visible; no private data polling after logout. Local file mode shares records across browsers using the same running server. For different devices on the internet, deploy with Atlas below.

## GitHub and Vercel + Atlas deployment (setup still required)

Do not publish the `.env` file, `node_modules`, local workspace JSON, or live personal data. `.gitignore` already excludes them. The committed `.env.example` contains no real secrets. If your teacher only needs the code, a private GitHub repository with teacher access is preferable. Review the design screenshots before uploading to ensure they do not contain private information.

### 1. MongoDB Atlas

Create a project and cluster at https://www.mongodb.com/atlas. Create a dedicated database user with read/write access only to the FindIt database. Configure permitted network access for your Vercel deployment (for a temporary classroom demo, Atlas may require broader IP allowlisting for dynamic egress; use strong credentials, restricted DB privileges, TLS, and review the network exposure). Copy the application connection string. URL-encode special characters in the password. Do not send or commit the real connection string.

### 2. GitHub

Create a repository named `findit-campus` on https://github.com. Open the extracted `FindIt` folder. With Git installed, initialize and commit:

```powershell
git init
git add .
git status
git commit -m "FindIt 2.0 campus lost and found"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/findit-campus.git
git push -u origin main
```

Replace YOUR-USERNAME with your real GitHub username. If you already initialized a repository, inspect `git remote -v` instead of adding origin twice. Ensure `.env` and `backend/data/` are not staged. If Git requests authentication use the supported GitHub sign-in flow.

### 3. Vercel

Sign in at https://vercel.com and import the GitHub repository. Choose project root containing package.json, framework Vite, build command `npm run build`, output `frontend/dist`. If Vercel dashboard has an Output Directory override, change it from `client/dist` to `frontend/dist`. `vercel.json` includes these settings; `api/[...route].js` exports the Express application as a function. React uses relative `/api/...` requests, so frontend and API remain same-origin. The local `backend/index.js` starts a normal Express listener only for local development.

In Vercel Settings > Environment Variables configure:

| Name | Value |
|---|---|
| DATA_MODE | mongo |
| SEED_DEMO | false |
| MONGO_URI | actual Atlas connection string (secret) |
| MONGO_DB | findit |
| UOL_EMAIL_DOMAINS | exact official student email domain(s), comma separated |
| ADMIN_EMAIL | real authorized university admin email |
| ADMIN_PASSWORD | a new unique strong password, 12+ characters and letters/numbers |
| ADMIN_RECOVERY_CODE | optional, private random recovery value of 24+ characters |
| CAMPUS_OFFICE_ENABLED | false until university authorizes this service |
| RESEND_API_KEY | optional email provider key (secret) |
| EMAIL_FROM | optional verified sender address in your Resend account |

Example allowed domain defaults are `uol.edu.pk,student.uol.edu.pk`; verify actual UOL student address format with the university before going live. Admin bootstrap creates the admin once in the database; changing its password environment variable does not overwrite existing passwords. Configure the optional recovery value before the initial admin creation. Local demo seed is explicitly blocked on Vercel. Never publish admin credentials in GitHub, a README, public login page, or public issue.

Deploy. Open the generated HTTPS URL and check `/api/health`. Login using the private admin credentials. Register two authorized test students, verify them in the admin panel, and complete the demonstration workflow. Redeploy after environment changes. GitHub pushes can trigger redeployment.

### 4. Optional real email verification

The Profile page can request a six-digit email verification code through Resend when a verified sending domain/address and `RESEND_API_KEY` are configured. Code expires after 10 minutes; five failed attempts require a new one. This confirms access to the inbox; admin separately confirms university identity. If no provider is configured, manual admin verification remains available. Password recovery uses a private one-time recovery code shown during registration (save it securely); reset rotates it and invalidates all sessions. Email delivery is not required for collection OTP: those codes are shown only to the claimant in the dashboard.

## Technology and important source files

- React reusable components: `frontend/src/components/` (Layout, Card, Button, Field, ItemList).
- React pages: `frontend/src/pages/` (Account, Reports, Claims, Admin).
- Client navigation and polling: `frontend/src/App.jsx`; API calls and bearer sessions: `frontend/src/api.js`.
- `backend/core.js`: authentication, validation, access control, CRUD, matching, collection state, audit logs.
- `backend/store.js`: memory/file test and local demo; MongoDB optimistic revision transaction for classroom-sized workspace.
- `backend/app.js`: Express API, JSON validation, no-cache responses, best-effort local-instance request throttling.
- `api/[...route].js`: Vercel serverless adapter.
- `tests/workflow.test.js`: automated backend logic tests.

## Test results and limitations

Run `npm.cmd test`. Nine test cases passed in Node 22 after the folder and readability refactor, exercising authentication, duplicate IDs and email, verification, server date validation, draft persistence, report CRUD and reversals, matching notifications, consent, both confirmation paths, OTP expiry/regeneration and manual handover, recovery, and admin bootstrap. All eight JSX source files parsed successfully after formatting. The npm registry was inaccessible in the authoring environment (DNS EAI_AGAIN); therefore dependency install, Vite production build, real browser interaction/responsive rendering, Express HTTP integration, Atlas connection, Vercel routing, and real email delivery were NOT verified. This refactored ZIP is a new source copy and is not automatically pushed to your GitHub repository. After copying it into your project and pushing the changes, Vercel will redeploy. The previous live health-check was successful, but the registration API 404 reported during testing still needs a fresh browser/API smoke test after this update. Complete browser and cloud smoke tests before submitting.

This is a classroom-scale implementation, not an institution-wide audited production service. The original MongoDB aggregate storage model uses a 12 MB workspace safety limit and compressed inline images (120 KB each); for a real university-wide rollout, migrate to separate indexed collections and object storage, distributed rate limiting, secure cookie sessions, monitored email delivery and formal privacy/retention controls. Admin report deletion is logical removal for auditing; completed handover records are protected. Account archive disables login and retains identity/audit records for accountability. Optional office service and email provider require real authorization/configuration. Current local file mode does not migrate to the cloud automatically; use a fresh Atlas database for the demonstration and do not upload private local records to GitHub.
