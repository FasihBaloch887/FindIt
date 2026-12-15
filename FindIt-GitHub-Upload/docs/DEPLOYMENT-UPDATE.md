# Vercel update after reorganizing the folders

The React folder has been renamed from `client/` to `frontend/`, and the Express folder from `server/` to `backend/`. The Vercel adapter remains in the root `api/` folder.

After pushing this source to the connected GitHub repository, check Vercel → Project → Settings → Build & Development Settings:

- Root Directory: `./`
- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `frontend/dist`
- Install Command: default / automatic

If Output Directory is overridden in the dashboard, change it from `client/dist` to `frontend/dist`. Keep the existing MongoDB and admin environment variables; do not paste secrets into GitHub.

Then open Deployments and confirm the newest deployment succeeds. Test `/api/health`, student registration, student login, admin login, report submission, and admin approval. The earlier reported registration API 404 must be retested; the folder refactor alone does not prove that issue is fixed.
