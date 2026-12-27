// Accounts: registration, login, password reset, profile, email code, and notifications.
import { randomBytes, randomInt } from 'node:crypto';
import { publicUser, note, findStudent, uid } from '../helpers/records.js';
import { hashToken, passwordHash, verify, makeSession } from '../helpers/security.js';
import { fail, clean, required, emailValid, passValid, phone, studentID } from '../helpers/validation.js';

// Register, login, reset password, logout. These work without being signed in.
export function account({ id, body, email, token }, d) {
    if (id === 'login') {
        const u = d.users.find(findStudent(email));
        if (!u || u.suspended || !verify(body.password, u.password))
            fail(401, 'Incorrect email or password, or account unavailable.', true);
        return makeSession(d, u, body.remember);
    }
    if (id === 'register') {
        if (!emailValid(email))
            fail(400, 'Use an authorized UOL university email address.');
        if (!passValid(body.password))
            fail(400, 'Password must contain 8–128 characters including a letter and number.');
        if (body.password !== body.confirmPassword)
            fail(400, 'Passwords do not match.');
        const sid = studentID(body.studentId);
        // One person = one account: a second registration with the same email or ID is refused.
        if (d.users.some(findStudent(email)))
            fail(409, 'This email is already registered. Please sign in instead.');
        if (d.users.some(x => x.studentId === sid && !x.deletedAt))
            fail(409, 'This student ID is already registered.');
        const recoveryCode = randomBytes(16).toString('hex');
        const u = {
            id: uid(), name: required(clean(body.name, 100), 'Enter your name.'), email, studentId: sid, contact: phone(body.contact), role: 'student', verified: false, emailVerified: false, password: passwordHash(body.password), recovery: passwordHash(recoveryCode)
        };
        d.users.push(u);
        note(d, u.id, 'Welcome to FindIt. Your account is awaiting university identity verification.');
        return {
            ...makeSession(d, u, body.remember), recoveryCode
        };
    }
    if (id === 'reset') {
        const u = d.users.find(findStudent(email));
        if (!u || u.suspended || !verify(body.recoveryCode, u.recovery))
            fail(400, 'Invalid email or recovery code.', true);
        if (!passValid(body.password) || body.password !== body.confirmPassword)
            fail(400, 'Use matching passwords with at least 8 characters, a letter and number.');
        const recoveryCode = randomBytes(16).toString('hex');
        u.password = passwordHash(body.password);
        u.recovery = passwordHash(recoveryCode);
        d.sessions = d.sessions.filter(s => s.userId !== u.id);
        return {
            ok: true, recoveryCode
        };
    }
    if (id === 'logout') {
        d.sessions = d.sessions.filter(s => s.hash !== hashToken(token));
        return {
            ok: true
        };
    }
}
// Optional email code. Returning sendEmail asks core.js to send the message.
export function emailCode({ id, body, method }, d, u) {
    if (method !== 'POST')
        return;
    if (id === 'request') {
        if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
            fail(503, 'Email service is not configured. Ask the administrator for manual verification.');
        if (u.emailVerified)
            return {
                ok: true
            };
        if (Date.now() - (u.emailCode?.sentAt || 0) < 60000)
            fail(429, 'Wait one minute before requesting a new code.');
        const code = String(randomInt(100000, 1000000));
        u.emailCode = {
            hash: hashToken(code), sentAt: Date.now(), expires: Date.now() + 600000, attempts: 0
        };
        return {
            sendEmail: {
                email: u.email, code
            }
        };
    }
    if (id === 'verify') {
        const c = u.emailCode;
        if (!c || c.expires < Date.now() || c.attempts >= 5)
            fail(409, 'Request a new email code.');
        if (hashToken(body.code) !== c.hash) {
            c.attempts++;
            return {
                error: 'Incorrect email code.', status: 400
            };
        }
        u.emailVerified = true;
        delete u.emailCode;
        note(d, u.id, 'University email verified. Administrator identity review may still be required.');
        return {
            user: publicUser(u)
        };
    }
}
// Change the password; every other device is signed out.
export function password({ body, method, token }, d, u) {
    if (method !== 'POST')
        return;
    if (!verify(body.currentPassword, u.password))
        fail(400, 'Your current password is incorrect.');
    if (!passValid(body.password) || body.password !== body.confirmPassword)
        fail(400, 'Use matching passwords with at least 8 characters, a letter and number.');
    u.password = passwordHash(body.password);
    d.sessions = d.sessions.filter(s => s.userId !== u.id || s.hash === hashToken(token));
    return {
        ok: true
    };
}
// Update the contact number. The email cannot be changed here.
export function profile({ body, method, email }, d, u) {
    if (method !== 'PATCH')
        return;
    if (email !== u.email)
        fail(400, 'University email changes require administrator assistance.');
    u.contact = phone(body.contact);
    return {
        user: publicUser(u)
    };
}
// Mark one notification or all notifications as read.
export function notifications({ id, method }, d, u) {
    if (method !== 'PATCH')
        return;
    d.notifications.filter(x => x.userId === u.id && (id === 'all' || x.id === id)).forEach(x => x.read = true);
    return {
        ok: true
    };
}
