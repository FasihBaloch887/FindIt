// Main API controller. The rules themselves are in features/ and helpers/.
import { account, emailCode, password, profile, notifications } from './features/accounts.js';
import { admin } from './features/admin.js';
import { claims } from './features/claims.js';
import { handovers } from './features/collections.js';
import { read } from './features/read.js';
import { reports } from './features/reports.js';
import { sendCode } from './helpers/email.js';
import { photoField, usedPhotos } from './helpers/photos.js';
import { currentUser } from './helpers/security.js';
import { fail, clean } from './helpers/validation.js';

// One handler for each address after /api/.
const handlers = {
    email: emailCode, password, profile, notifications, reports, claims, handovers, admin
};
// Receives every request, finds the user, and calls the feature that is responsible for it.
export function createApi(store) {
    return async function dispatch(method, url, body = {}, token = '', ip = 'local') {
        const path = new URL(url, 'http://localhost').pathname.replace(/\/$/, '');
        const parts = path.split('/').filter(Boolean);
        if (parts.shift() !== 'api')
            fail(404, 'Not found');
        const [resource, id, action] = parts;
        if (method === 'GET')
            return read({
                resource, id, token
            }, store);
        // Limits are counted per account + network address in the shared database, so one
        // person's wrong passwords never block another student. See backend/app.js for the address.
        const email = clean(body.email, 150).toLowerCase();
        // The second counter covers an attacker who keeps changing the network address.
        const attemptKey = `${id}:${email}:${ip}`, accountKey = `${id}:${email}`;
        if (method === 'POST' && resource === 'auth') {
            if (['login', 'reset'].includes(id) && (await store.attempts(attemptKey) >= 8 || await store.attempts(accountKey) >= 40))
                fail(429, 'Too many wrong attempts for this account. Please try again in 10 minutes.');
            // High limit: a whole campus can share one Wi-Fi address.
            if (['login', 'reset', 'register'].includes(id) && await store.hit(`all:${id}:${ip}`) > 200)
                fail(429, 'Too many requests from this network. Please try again in 10 minutes.');
        }
        // Save a new photo first; it is removed again below if the report is not saved.
        let newPhoto = '';
        if (body.photo && ['POST', 'PATCH'].includes(method) && ['reports', 'admin'].includes(resource)) {
            const u = currentUser(await store.read(), token);
            newPhoto = photoField(body, u.id);
            await store.putPhoto(newPhoto, body.photo);
        }
        const before = new Set();
        let after = null;
        const essential = resource !== 'reports' && id !== 'register';
        const work = d => {
            before.clear();
            usedPhotos(d).forEach(x => before.add(x));
            const value = handle(d);
            after = new Set(usedPhotos(d));
            return value;
        };
        const handle = d => {
            const request = {
                method, resource, id, action, body, token, email
            };
            const publicAnswer = resource === 'auth' && method === 'POST' && account(request, d);
            if (publicAnswer)
                return publicAnswer;
            const user = currentUser(d, token);
            const handler = Object.hasOwn(handlers, resource) ? handlers[resource] : null;
            return handler?.(request, d, user) || fail(404, 'Endpoint not found.');
        };
        let result;
        try {
            result = await store.transact(work, essential);
        }
        catch (e) {
            // Count only failed passwords / recovery codes, never successful sign-ins.
            if (e.wrongSecret) {
                await store.hit(attemptKey);
                await store.hit(accountKey);
            }
            if (newPhoto && !usedPhotos(await store.read()).includes(newPhoto))
                await store.deletePhotos([newPhoto]);
            throw e;
        }
        if (method === 'POST' && resource === 'auth' && ['login', 'reset'].includes(id))
            await store.clearAttempts(attemptKey);
        // Remove photos that no report uses any more.
        const unused = [...before, newPhoto].filter(x => x && !after.has(x));
        if (unused.length)
            await store.deletePhotos(unused);
        if (result?.error && result?.status)
            fail(result.status, result.error);
        if (result?.sendEmail) {
            await sendCode(result.sendEmail);
            return {
                ok: true
            };
        }
        return result;
    };
}
export { seed, bootstrapAdmin } from './setup.js';
export { matchScore } from './helpers/matching.js';
export { campusTime, incidentDate } from './helpers/validation.js';
