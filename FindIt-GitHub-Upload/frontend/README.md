# Frontend: React and Vite

`src/App.jsx` decides which page is open, loads its data through `src/api.js` and shows it inside the layout.

## Where is each page?

| Page | File | Component |
|---|---|---|
| Home page | `src/pages/Account.jsx` | `Home` |
| Sign in, create account, reset password | `src/pages/Account.jsx` | `AuthForm` |
| Student dashboard | `src/pages/Account.jsx` | `Dashboard` |
| Notifications and profile, change password | `src/pages/Account.jsx` | `Profile`, `PasswordForm` |
| Report a lost or found item | `src/pages/Reports.jsx` | `ReportForm` |
| Browse items | `src/pages/Reports.jsx` | `Browse` |
| My reports | `src/pages/Reports.jsx` | `MyReports` |
| Item details | `src/pages/Reports.jsx` | `ItemDetail` |
| My claims | `src/pages/Claims.jsx` | `Claims`, `ClaimForm` |
| Collection and WhatsApp button | `src/pages/Claims.jsx` | `Collection` |
| Admin dashboard | `src/pages/Admin.jsx` | `AdminOverview` |
| Admin management | `src/pages/Admin.jsx` | `Manage` |
| Help | `src/pages/Help.jsx` | `Help` |

## Shared files

| Purpose | File |
|---|---|
| Top bar and side menu | `src/components/Layout.jsx` |
| Buttons, cards, icons, item cards | `src/components/UI.jsx` |
| Requests to the backend, login token | `src/api.js` |
| Makes photos smaller before upload | `src/photo.js` |
| Support WhatsApp contact | `src/support.js` |
| All colours and styles | `src/styles.css` |
