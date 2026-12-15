// Vercel Node Function for one-segment API paths, e.g. /api/health and /api/time.
// Keep this as a single dynamic segment: non-Next.js Vercel Functions do not
// use Next.js-style [...catch-all] routing for arbitrary nested paths.
export { default } from '../backend/app.js';
