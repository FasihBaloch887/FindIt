// Local development server. Vercel uses api/[...route].js instead.
import express from 'express';
import app, { getStore } from './app.js';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
const port = Number(process.env.PORT || 5000);
await getStore();
const dist = fileURLToPath(new URL('../frontend/dist', import.meta.url));
if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (req, res) => res.sendFile(dist + '/index.html'));
}
else
    app.get('/', (req, res) => res.send('FindIt API running. Start Vite with npm run dev.'));
app.listen(port, '127.0.0.1', () => console.log(`FindIt API: http://localhost:${port} (${process.env.DATA_MODE === 'file' ? 'file demo' : 'MongoDB'})`));
