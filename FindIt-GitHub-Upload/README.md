# FindIt: Campus Lost & Found System

FindIt helps university students return lost belongings. Students report lost and found items, the system suggests matches, an administrator checks who the real owner is, and both students confirm the handover.

Live site: https://find-it-ghin.vercel.app

![Browse items](docs/screenshots/browse.png)

More: [all screenshots](docs/screenshots), [problems found and fixed](docs/CHANGES.md), [API endpoints](docs/API.md)

## Technology

| Part | Used for |
|---|---|
| React 18 + Vite | User interface (`frontend/`) |
| Node.js 22 + Express | API and business rules (`backend/`) |
| MongoDB Atlas | Database |
| Vercel | Hosting; `api/` contains its small entry files |

## Main features

- One account per university email and student ID, verified by an administrator
- Lost and found reports with photos, drafts, search and filters
- Automatic match suggestions
- Ownership claims with private proof
- Direct or campus-office collection, with WhatsApp contact after both students agree
- Admin panel for reports, claims, students, support contact and the audit log

## Where is everything?

| Feature | File |
|---|---|
| Page switching, login state, data loading | `frontend/src/App.jsx` |
| Landing page, sign-in, dashboard, profile | `frontend/src/pages/Account.jsx` |
| Report form, browse, item details | `frontend/src/pages/Reports.jsx` |
| Claims and collections | `frontend/src/pages/Claims.jsx` |
| Admin panel | `frontend/src/pages/Admin.jsx` |
| Help page | `frontend/src/pages/Help.jsx` |
| Shared layout and components | `frontend/src/components/` |
| Requests to the API | `frontend/src/api.js` |
| Express app | `backend/app.js` |
| All rules: accounts, reports, matching, claims, admin | `backend/core.js` |
| Database storage | `backend/store.js` |
| Automated tests | `tests/` |
| Documentation | `docs/` |

## Run it on your computer

Install Node.js 22 or newer, open this folder in a terminal and run (Windows PowerShell):

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

Open http://localhost:5173. This demo mode needs no database; it saves data in `backend/data/`.

Demo accounts, which exist only on your computer and never on the live site:

| Role | Email | Password |
|---|---|---|
| Owner | student@uol.edu.pk | Student123! |
| Finder | finder@uol.edu.pk | Finder123! |
| Administrator | admin@uol.edu.pk | Admin123! |

## Demonstration

Use three browser profiles so that all three accounts stay signed in.

1. A new student registers. The administrator verifies them in **Manage students**.
2. The owner reports a lost item and the finder reports the same item as found, with a private detail.
3. The administrator approves both reports. Both students receive a possible-match notification.
4. The owner opens the found item, selects **This is mine** and writes a private detail.
5. The administrator compares both private details and approves the claim.
6. Both students choose **Meet directly** and agree to share their number. The WhatsApp button appears.
7. Both confirm the handover, and both reports become **Resolved**. If one student never confirms, the administrator can complete or cancel the collection.

## Important rules

- **Matching:** category 25%, name 30%, location 20%, description 15%, date 10%. Students are notified from 70%.
- **Accounts:** a second registration with the same email or student ID is refused. The same account can be signed in on several devices.
- **Verification:** unverified accounts can save drafts only.
- **Passwords** are stored as salted scrypt hashes, never as text. Login tokens and recovery codes are hashed too.
- **Wrong passwords:** 8 wrong attempts block that account from that network address for 10 minutes. Other students are not affected.
- **Phone numbers** are visible to the other student only after claim approval and consent from both.
- **Photos** are compressed in the browser and stored in their own collection.

## Database collections

| Collection | Content |
|---|---|
| `workspace` | One document with users, reports, claims, notifications, sessions and the audit log. Every save checks a revision number, so two people saving together never overwrite each other. |
| `photos` | One document per photo |
| `login_attempts` | Wrong-password counters, deleted automatically after 10 minutes |

The `workspace` document accepts student data up to 12 MB (thousands of text records). Sign-in and admin work continue after that. A much larger system would use a separate collection for each type of record.

## Online deployment

Vercel deploys the `main` branch automatically. Set these in Vercel under **Settings > Environment Variables**:

| Name | Value |
|---|---|
| `DATA_MODE` | `mongo` |
| `SEED_DEMO` | `false` |
| `MONGO_URI` | Atlas connection string (secret) |
| `MONGO_DB` | `findit` |
| `UOL_EMAIL_DOMAINS` | allowed student email domains, separated by commas |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | first administrator; the password needs 12 or more characters |
| `ADMIN_RECOVERY_CODE` | optional, 24 or more random characters |
| `CAMPUS_OFFICE_ENABLED` | `true` only when the campus office takes part |
| `RESEND_API_KEY`, `EMAIL_FROM` | optional, for email verification codes |

The administrator sets the public WhatsApp number on the admin dashboard. Never put real passwords or the connection string in GitHub.

## Tests

```powershell
npm.cmd test
```

To run the improvement tests on a real MongoDB as well, set `TEST_MONGO_URI`. They create and delete temporary databases, so never use the live connection string.
