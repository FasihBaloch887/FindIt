# FindIt Viva Guide

## 1. One-minute project explanation

FindIt is a university lost-and-found web application. Students register with an authorized university email and unique student ID. They can report lost or found items, browse approved reports, submit ownership claims, and follow notifications. An administrator reviews students, reports, and claims. After approval, the owner and finder complete a direct handover with mutual consent, or an authorized campus office can use the optional collection-code workflow.

## 2. Technology stack

- HTML: the page entry point in `frontend/index.html`.
- CSS: layout, colors, responsiveness, and component styling in `frontend/src/styles.css`.
- JavaScript: application behavior and validation.
- React: reusable components and page screens in `frontend/src/`.
- Node.js: backend runtime.
- Express: HTTP API in `backend/app.js`.
- MongoDB: cloud persistence through `backend/store.js` and MongoDB Atlas.
- Vercel: hosts the React build and serverless API.

## 3. How a registration request works

1. The student fills in the registration form in `frontend/src/pages/Account.jsx`.
2. The form calls `api('auth/register', 'POST', data)`.
3. `frontend/src/api.js` sends the JSON request to `/api/auth/register`.
4. Vercel receives the request through `api/[...route].js`.
5. `backend/app.js` initializes the database and passes the request to `backend/core.js`.
6. `backend/core.js` checks the UOL email domain, password, phone number, and duplicate email/student ID.
7. `backend/store.js` saves the new student record in MongoDB Atlas.
8. The new student account starts as unverified and waits for administrator review.

## 4. How to find features quickly in a viva

| If the teacher asks about… | Open this file |
|---|---|
| Main screen and navigation | `frontend/src/App.jsx` |
| Registration or login UI | `frontend/src/pages/Account.jsx` |
| API request from React | `frontend/src/api.js` |
| Lost/found report UI | `frontend/src/pages/Reports.jsx` |
| Claims and handover UI | `frontend/src/pages/Claims.jsx` |
| Admin panel UI | `frontend/src/pages/Admin.jsx` |
| Reusable buttons/cards/fields | `frontend/src/components/UI.jsx` |
| Backend API and security checks | `backend/core.js` |
| Express request handling | `backend/app.js` |
| MongoDB connection and storage | `backend/store.js` |
| Vercel backend entry | `api/[...route].js` |
| Automated workflow tests | `tests/workflow.test.js` |

## 5. Important viva points

- Frontend and backend are separate folders. React does not connect directly to MongoDB; it calls the Express API.
- Passwords are stored as salted hashes, not plain text.
- Students cannot access admin endpoints. The backend checks the role on every admin action.
- Email and student ID duplicates are rejected.
- Draft reports are private to their owner.
- A possible match is a suggestion, not proof of ownership. The claimant must submit private identifying details.
- A handover is not completed until the required confirmation steps are recorded.
- Admin changes include a reason and are recorded in the audit history.
- `.env` contains secrets and must never be committed to GitHub.

## 6. Testing

Run `npm.cmd test` on Windows to execute the backend workflow tests. Run `npm.cmd run dev` to start the local frontend and backend. For the cloud version, use the Vercel URL and check `/api/health`.


## 7. Deployment note after the folder rename

The project now uses `frontend/` and `backend/` instead of `client/` and `server/`. In Vercel, keep the project Root Directory at `./`, Build Command at `npm run build`, and Output Directory at `frontend/dist`. Existing environment variables remain in the Vercel project. Push the updated source to GitHub to trigger a new deployment.
