// Security: password hashing, tokens, and sessions.
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { publicUser } from './records.js';
import { fail } from './validation.js';

export const hashToken = s => createHash('sha256').update(String(s)).digest('hex');
export const passwordHash = (p, s = randomBytes(16).toString('hex')) => s + ':' + scryptSync(p, s, 64).toString('hex');
export const verify = (p, h) => {
    if (!h || typeof p !== 'string' || p.length > 256)
        return false;
    const [s, expected] = h.split(':');
    const a = Buffer.from(expected || '', 'hex'), b = Buffer.from(passwordHash(p, s).split(':')[1], 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
};
export const makeSession = (d, user, remember) => {
    const token = randomBytes(32).toString('hex');
    d.sessions = d.sessions.filter(x => x.expires > Date.now());
    d.sessions.push({
        hash: hashToken(token), userId: user.id, expires: Date.now() + (remember ? 30 : 1) * 86400000
    });
    return {
        user: publicUser(user), token
    };
};
// The signed-in user of this request, or an error if the token is missing or expired.
export const currentUser = (d, token) => {
    const session = token && d.sessions.find(s => s.hash === hashToken(token) && s.expires > Date.now());
    return (session && d.users.find(u => u.id === session.userId && !u.suspended)) || fail(401, 'Please sign in first.');
};
