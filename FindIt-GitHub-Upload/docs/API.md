# API endpoints

All addresses start with `/api`. Except where marked public, a request needs the header `Authorization: Bearer <token>`. Errors are returned as `{ "error": "message" }`.

| Method | Address | Who | Purpose |
|---|---|---|---|
| GET | `/health`, `/time` | Public | Server check, current Pakistan time |
| GET | `/support` | Public | Support WhatsApp number and email |
| POST | `/auth/register` | Public | Create an account |
| POST | `/auth/login` | Public | Sign in and receive a token |
| POST | `/auth/reset` | Public | New password with a recovery code |
| POST | `/auth/logout` | Public | End the session of the token that is sent |
| GET | `/me`, `/config` | Signed in | Own account, enabled services |
| PATCH | `/profile` | Signed in | Change own WhatsApp number |
| POST | `/password` | Signed in | Change password |
| POST | `/email/request`, `/email/verify` | Signed in | Optional email code |
| GET | `/notifications` | Signed in | Own notifications |
| PATCH | `/notifications/:id`, `/notifications/all` | Signed in | Mark as read |
| GET | `/items` | Verified | Published items |
| GET | `/items/:id`, `/photos/:id` | Verified or owner | One item, one photo |
| GET | `/reports` | Signed in | Own reports |
| POST, PATCH | `/reports`, `/reports/:id` | Signed in (drafts), verified (submit) | Create or edit a report |
| DELETE | `/reports/:id` | Owner | Delete a draft |
| GET | `/claims` | Signed in | Own claims |
| POST | `/claims` | Verified | Start a claim |
| PATCH, DELETE | `/claims/:id` | Claimant | Send proof, cancel |
| GET | `/handovers` | Signed in | Collections for items the user found |
| PATCH | `/handovers/:id` | Owner or finder | `Choose`, `Consent`, `Confirm`, `Undo`, `Regenerate` |
| GET | `/admin/stats`, `/admin/reports`, `/admin/claims`, `/admin/students`, `/admin/audit` | Admin | Admin lists |
| POST, PATCH, DELETE | `/admin/reports`, `/admin/reports/:id` | Admin | Create, review, edit or delete a report |
| PATCH | `/admin/claims/:id` | Admin | Decide a claim, manage a collection |
| PATCH | `/admin/students/:id` | Admin | Verify, edit, suspend or archive a student |
| PATCH | `/admin/settings` | Admin | Support contact |

## Status codes

| Code | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Not signed in, or wrong email or password |
| 403 | Not allowed |
| 404 | Not found |
| 409 | Conflict, such as an email that is already registered |
| 429 | Too many attempts |
| 507 | Storage limit reached |
