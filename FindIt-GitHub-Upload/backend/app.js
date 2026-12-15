// Express API application used locally and by the Vercel serverless entry point.
import express from 'express';
import { FileStore, MongoStore } from './store.js';
import { createApi, seed, bootstrapAdmin } from './core.js';
import { fileURLToPath } from 'node:url';
let ready;
export function getStore() {
    if (!ready) {
        ready = (async () => {
            if (process.env.VERCEL === '1' && (process.env.DATA_MODE === 'file' || process.env.SEED_DEMO === 'true'))
                throw new Error('Use MongoDB Atlas and disable demo seed in production.');
            if (process.env.VERCEL === '1' && !process.env.MONGO_URI)
                throw new Error('Set MONGO_URI in Vercel.');
            const store = process.env.DATA_MODE === 'file' ? await FileStore.open(fileURLToPath(new URL('./data/workspace.json', import.meta.url))) : await MongoStore.open(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017', process.env.MONGO_DB || 'findit');
            if (process.env.SEED_DEMO === 'true')
                await seed(store);
            await bootstrapAdmin(store);
            return store;
        })().catch(e => {
            ready = null;
            throw e;
        });
    }
    return ready;
}
const app = express();
app.disable('x-powered-by');
app.use(express.json({
    limit: '1mb'
}));
const buckets = new Map();
app.use('/api', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    try {
        if (req.method === 'POST' && /^\/api\/(auth\/(login|register|reset)|email\/request)/.test(req.originalUrl)) {
            const key = req.ip + ':' + req.path;
            const t = Date.now();
            if (buckets.size > 2000)
                for (const [k, b] of buckets)
                    if (b.until < t)
                        buckets.delete(k);
            const b = buckets.get(key);
            if (b && b.until > t) {
                if (++b.count > 15)
                    return res.status(429).json({
                        error: 'Too many attempts. Please try again in 10 minutes.'
                    });
            }
            else
                buckets.set(key, {
                    until: t + 600000, count: 1
                });
        }
        const store = await getStore();
        const result = await createApi(store)(req.method, req.originalUrl, req.body || {}, (req.get('authorization') || '').replace(/^Bearer /i, ''));
        res.json(result);
    }
    catch (e) {
        if (!e.status)
            console.error(e.message);
        res.status(e.status || 500).json({
            error: e.status ? e.message : 'Server unavailable. Check database configuration.'
        });
    }
});
app.use((err, req, res, next) => res.status(err.status || 500).json({
    error: err.status === 413 ? 'Request too large.' : 'Invalid request.'
}));
export default app;
