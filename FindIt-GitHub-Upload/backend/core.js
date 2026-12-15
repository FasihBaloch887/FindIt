import { randomUUID, randomBytes, randomInt, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

// Shared constants, security helpers, and validation rules.
export const categories = [
    'Electronics', 'Bags', 'Books', 'Stationery', 'Clothing', 'ID cards', 'Keys', 'Other'
];
const now = () => new Date().toISOString(), uid = () => randomUUID();
const hashToken = s => createHash('sha256').update(String(s)).digest('hex');
const passwordHash = (p, s = randomBytes(16).toString('hex')) => s + ':' + scryptSync(p, s, 64).toString('hex');
const verify = (p, h) => {
    if (!h || typeof p !== 'string' || p.length > 256)
        return false;
    const [s, expected] = h.split(':');
    const a = Buffer.from(expected || '', 'hex'), b = Buffer.from(passwordHash(p, s).split(':')[1], 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
};
const fail = (status, message) => {
    throw Object.assign(new Error(message), {
        status
    });
};
const clean = (v, max = 500) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const required = (v, msg) => {
    if (!v)
        fail(400, msg);
    return v;
};
const emailValid = e => {
    const domain = e.split('@')[1];
    return /^[^\s@]+@[^\s@]+$/.test(e) && (process.env.UOL_EMAIL_DOMAINS || 'uol.edu.pk,student.uol.edu.pk').split(',').map(x => x.trim().toLowerCase()).includes(domain);
};
const passValid = p => typeof p === 'string' && p.length >= 8 && p.length <= 128 && /[a-z]/i.test(p) && /\d/.test(p);
const phone = v => {
    let s = clean(v, 30).replace(/[\s()-]/g, '');
    if (/^03\d{9}$/.test(s))
        s = '+92' + s.slice(1);
    if (!/^\+[1-9]\d{7,14}$/.test(s))
        fail(400, 'Enter a valid phone number (03XXXXXXXXX or international +92 format).');
    return s;
};
const studentID = v => required(clean(v, 40).toUpperCase().replace(/\s/g, ''), 'Enter your student ID.');
const publicUser = ({ id, name, email, contact, studentId, role, verified, emailVerified, suspended, deletedAt }) => ({
    id, name, email, contact, studentId, role, verified, emailVerified: !!emailVerified, suspended: !!suspended, archived: !!deletedAt
});
const publicItem = ({ owner, privateDetail, deletedAt, ...item }) => item;
const note = (d, userId, text) => d.notifications.unshift({
    id: uid(), userId, text, read: false, createdAt: now()
});
const audit = (d, u, id, decision, reason = '') => d.audit.unshift({
    id: uid(), adminId: u.id, recordId: id, decision, reason, createdAt: now()
});
const makeSession = (d, user, remember) => {
    const token = randomBytes(32).toString('hex');
    d.sessions = d.sessions.filter(x => x.expires > Date.now());
    d.sessions.push({
        hash: hashToken(token), userId: user.id, expires: Date.now() + (remember ? 30 : 1) * 86400000
    });
    return {
        user: publicUser(user), token
    };
};
// Pakistan-time date handling and report-matching helpers.
export const campusTime = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16);
export function incidentDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
        fail(400, 'Enter a valid date and time (Pakistan time).');
    const t = Date.parse(value + ':00+05:00');
    if (!Number.isFinite(t) || new Date(t + 5 * 3600000).toISOString().slice(0, 16) !== value)
        fail(400, 'Enter a real calendar date.');
    if (t > Date.now())
        fail(400, 'Lost/found date and time cannot be in the future.');
    return t;
}
const normalize = s => clean(s, 2000).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const similarity = (a, b) => {
    const x = new Set(normalize(a).split(' ').filter(Boolean)), y = new Set(normalize(b).split(' ').filter(Boolean));
    if (!x.size || !y.size)
        return 0;
    return [
        ...x
    ].filter(v => y.has(v)).length / new Set([
        ...x, ...y
    ]).size;
};
export function matchScore(a, b) {
    if (a.category !== b.category || a.type === b.type)
        return 0;
    const days = Math.abs(Date.parse(a.date + ':00+05:00') - Date.parse(b.date + ':00+05:00')) / 86400000;
    return Math.round(25 + 30 * similarity(a.name, b.name) + 20 * similarity(a.location, b.location) + 15 * similarity(a.description, b.description) + (days <= 1 ? 10 : days <= 7 ? 5 : 0));
}
function publishMatches(d, x) {
    if (x.status !== 'Published')
        return;
    for (const other of d.items.filter(i => i.id !== x.id && i.owner !== x.owner && i.status === 'Published')) {
        const score = matchScore(x, other);
        if (score < 70)
            continue;
        const key = [
            x.id, other.id
        ].sort().join(':');
        d.matches ??= [];
        if (d.matches.includes(key))
            continue;
        d.matches.push(key);
        note(d, x.owner, `Possible match (${score}%): ${other.name} · ${other.id}`);
        note(d, other.owner, `Possible match (${score}%): ${x.name} · ${x.id}`);
    }
}
function fields(body, draft = false) {
    const type = body.type;
    if (![
        'lost', 'found'
    ].includes(type))
        fail(400, 'Invalid report type.');
    const x = {
        type, name: clean(body.name, 120), category: clean(body.category, 40), location: clean(body.location, 150), date: clean(body.date, 50), description: clean(body.description, 2000), privateDetail: clean(body.privateDetail, 1000), photo: typeof body.photo === 'string' ? body.photo : ''
    };
    if (!draft) {
        required(x.name, 'Enter item name.');
        if (!categories.includes(x.category))
            fail(400, 'Select a category.');
        required(x.location, 'Enter location.');
        incidentDate(x.date);
        required(x.description, 'Enter a description.');
    }
    if (x.photo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(x.photo) || x.photo.length > 160000))
        fail(400, 'Use a compressed PNG, JPG or WebP image under 120 KB.');
    return x;
}
// Claim and handover helpers shared by student and admin actions.
const officeEnabled = () => process.env.CAMPUS_OFFICE_ENABLED === 'true' || (process.env.SEED_DEMO === 'true' && process.env.VERCEL !== '1');
const active = c => [
    'Pending verification', 'Awaiting review', 'Approved'
].includes(c.status);
function release(d, c) {
    const x = d.items.find(i => i.id === c.itemId), lost = d.items.find(i => i.id === c.lostId);
    for (const i of [
        x, lost
    ])
        if (i?.status === 'Awaiting Collection')
            i.status = 'Published';
    c.otp = null;
    c.confirmations = {};
    c.consents = {};
    c.deposited = false;
    c.method = '';
    c.methodVotes = {};
}
function closeClaims(d, x, reason) {
    for (const c of d.claims.filter(c => (c.itemId === x.id || c.lostId === x.id) && active(c))) {
        if (c.status === 'Approved' && (c.deposited || Object.values(c.confirmations || {}).some(Boolean)))
            fail(409, 'Physical custody or handover already recorded. Resolve the collection before changing the report.');
        release(d, c);
        c.status = 'Rejected';
        c.reason = reason;
        note(d, c.userId, `Claim ${c.id} closed: ${reason}`);
    }
}
function finish(d, c, actor) {
    const x = d.items.find(i => i.id === c.itemId);
    if (c.status !== 'Approved' || x?.status !== 'Awaiting Collection')
        fail(409, 'No active collection.');
    c.status = 'Handover completed';
    c.otp = null;
    c.completedAt = now();
    x.status = 'Resolved';
    const lost = d.items.find(i => i.id === c.lostId && i.owner === c.userId && i.type === 'lost');
    if (lost)
        lost.status = 'Resolved';
    note(d, c.userId, `${x.name}: item received and claim completed.`);
    note(d, x.owner, `${x.name}: handover completed.`);
    audit(d, actor, c.id, 'Handover completed');
}
function claimView(d, c, u) {
    const item = d.items.find(x => x.id === c.itemId), finder = d.users.find(x => x.id === item?.owner), owner = d.users.find(x => x.id === c.userId), isOwner = u.id === c.userId, isAdmin = u.role === 'admin';
    const { otp, detail, ...rest } = c;
    const both = c.consents?.owner && c.consents?.finder;
    const partner = isOwner ? finder : owner;
    return {
        ...rest, ...(isOwner || isAdmin ? {
            detail
        } : {}), item: item ? {
            ...publicItem(item), photo: ''
        } : {
            id: c.itemId, name: 'Deleted report', status: 'Deleted'
        }, student: owner?.name, finder: finder?.name, side: isOwner ? 'owner' : 'finder', officeEnabled: officeEnabled(), ...(isAdmin ? {
            privateDetail: item?.privateDetail || ''
        } : {}), ...(c.status === 'Approved' && c.method === 'direct' && both && (isOwner || item?.owner === u.id) && partner?.contact && !partner.suspended && partner.verified ? {
            partnerContact: partner.contact
        } : {}), ...(isOwner && c.status === 'Approved' && c.method === 'office' && c.deposited && otp && otp.expires > Date.now() ? {
            collectionCode: otp.code, codeExpires: otp.expires
        } : {}), ...(otp ? {
            codeExpires: otp.expires
        } : {}),
    };
}
function generateCode(c) {
    c.otp = {
        code: String(randomInt(100000, 1000000)), expires: Date.now() + 86400000, attempts: 0
    };
    c.lastCodeAt = Date.now();
}
// Create the first admin from private environment variables; never overwrite an existing account.
export async function bootstrapAdmin(store) {
    const email = clean(process.env.ADMIN_EMAIL, 150).toLowerCase(), password = process.env.ADMIN_PASSWORD;
    if (!email || !password)
        return;
    if (!emailValid(email) || !passValid(password) || password.length < 12)
        throw new Error('Set an authorized ADMIN_EMAIL and a unique ADMIN_PASSWORD (at least 12 characters).');
    await store.transact(d => {
        const existing = d.users.find(x => x.email === email);
        if (existing) {
            if (existing.role !== 'admin')
                throw new Error('ADMIN_EMAIL is already registered as a student.');
            return;
        }
        d.users.push({
            id: uid(), name: 'Campus Admin', email, contact: '', role: 'admin', verified: true, emailVerified: true, password: passwordHash(password), ...(process.env.ADMIN_RECOVERY_CODE && process.env.ADMIN_RECOVERY_CODE.length >= 24 ? {
                recovery: passwordHash(process.env.ADMIN_RECOVERY_CODE)
            } : {})
        });
    });
}
// Local-only demo data. Production deployment blocks demo seeding.
export async function seed(store) {
    if (process.env.VERCEL === '1')
        throw new Error('Demo accounts are disabled on Vercel.');
    await store.transact(d => {
        if (d.users.length)
            return;
        const users = [
            [
                'student-demo', 'Demo Student', 'student@uol.edu.pk', 'Student123!', 'DEMO-001'
            ], [
                'finder-demo', 'Demo Finder', 'finder@uol.edu.pk', 'Finder123!', 'DEMO-002'
            ], [
                'admin-demo', 'Campus Admin', 'admin@uol.edu.pk', 'Admin123!', ''
            ]
        ];
        for (const [id, name, email, p, studentId] of users)
            d.users.push({
                id, name, email, studentId, contact: '', role: id === 'admin-demo' ? 'admin' : 'student', verified: true, emailVerified: true, password: passwordHash(p)
            });
        const date = campusTime();
        for (const [id, name, category, location, status] of [
            [
                'FI-032', 'Wireless headphones', 'Electronics', 'Main Library', 'Pending'
            ], [
                'FI-033', 'Blue backpack', 'Bags', 'Cafeteria', 'Published'
            ], [
                'FI-034', 'Student ID card', 'ID cards', 'Science Block', 'Published'
            ]
        ])
            d.items.push({
                id, name, category, location, status, date, type: 'found', owner: 'finder-demo', description: `${name} found at ${location}.`, photo: '', privateDetail: 'Demo identifying detail', createdAt: now()
            });
    });
}
// Main API controller: maps each HTTP request to the relevant feature.
export function createApi(store) {
    return async function dispatch(method, url, body = {}, token = '') {
        const path = new URL(url, 'http://localhost').pathname.replace(/\/$/, '');
        const parts = path.split('/').filter(Boolean);
        if (parts.shift() !== 'api')
            fail(404, 'Not found');
        const [resource, id, action] = parts;
        const userOf = d => {
            const session = token && d.sessions.find(s => s.hash === hashToken(token) && s.expires > Date.now());
            return session ? d.users.find(u => u.id === session.userId && !u.suspended) : null;
        };
        const auth = d => userOf(d) || fail(401, 'Please sign in first.');
        const admin = d => {
            const u = auth(d);
            if (u.role !== 'admin')
                fail(403, 'Administrator access required.');
            return u;
        };
        const verified = u => {
            if (u.role !== 'admin' && !u.verified)
                fail(403, 'Your university account is awaiting administrator verification.');
        };
        const findItem = (d, i) => d.items.find(x => x.id === i && x.status !== 'Deleted') || fail(404, 'Item not found.');
        const visible = (x, u, d) => x.status === 'Draft' ? x.owner === u.id : (x.status === 'Published' || u.role === 'admin' || x.owner === u.id || d.claims.some(c => c.itemId === x.id && c.userId === u.id));
        // READ requests: health, profile, reports, claims, notifications, and admin views.
        if (method === 'GET') {
            if (resource === 'health')
                return {
                    ok: true
                };
            if (resource === 'time')
                return {
                    now: now(), campusTime: campusTime()
                };
            const d = await store.read();
            const u = auth(d);
            if (resource === 'me')
                return {
                    user: publicUser(u)
                };
            if (resource === 'config')
                return {
                    officeEnabled: officeEnabled(), emailVerification: !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM
                };
            if (resource === 'items' && id) {
                const x = findItem(d, id);
                if (!visible(x, u, d))
                    fail(404, 'Item not found.');
                return {
                    ...publicItem(x), ...(x.owner === u.id || u.role === 'admin' ? {
                        privateDetail: x.privateDetail
                    } : {}), mine: x.owner === u.id
                };
            }
            if (resource === 'items')
                return d.items.filter(x => x.status === 'Published').map(x => ({
                    ...publicItem(x), photo: '', mine: x.owner === u.id
                }));
            if (resource === 'reports')
                return d.items.filter(x => x.owner === u.id && x.status !== 'Deleted').map(x => ({
                    ...publicItem(x), photo: '', privateDetail: x.privateDetail, mine: true
                }));
            if (resource === 'claims')
                return d.claims.filter(c => c.userId === u.id).map(c => claimView(d, c, u));
            if (resource === 'handovers')
                return d.claims.filter(c => d.items.find(x => x.id === c.itemId)?.owner === u.id && [
                    'Approved', 'Handover completed'
                ].includes(c.status)).map(c => claimView(d, c, u));
            if (resource === 'notifications')
                return d.notifications.filter(x => x.userId === u.id).slice(0, 150);
            if (resource === 'admin') {
                admin(d);
                if (id === 'students')
                    return d.users.filter(x => x.role === 'student').map(publicUser);
                if (id === 'claims')
                    return d.claims.map(c => claimView(d, c, u));
                if (id === 'reports')
                    return d.items.filter(x => ![
                        'Draft', 'Deleted'
                    ].includes(x.status)).map(x => ({
                        ...x, photo: ''
                    }));
                if (id === 'audit')
                    return d.audit.slice(0, 200);
                if (id === 'stats')
                    return {
                        total: d.items.filter(x => ![
                            'Draft', 'Deleted'
                        ].includes(x.status)).length, pending: d.items.filter(x => x.status === 'Pending').length, open: d.claims.filter(active).length, returned: d.items.filter(x => x.status === 'Resolved').length
                    };
            }
            fail(404, 'Endpoint not found.');
        }
        const result = await store.transact(d => {
            // AUTHENTICATION: student registration, login, password reset, and logout.
            if (method === 'POST' && resource === 'auth') {
                const email = clean(body.email, 150).toLowerCase();
                if (id === 'login') {
                    const u = d.users.find(x => x.email === email);
                    if (!u || u.suspended || !verify(body.password, u.password))
                        fail(401, 'Incorrect email or password, or account unavailable.');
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
                    if (d.users.some(x => x.email === email))
                        fail(409, 'This email is already registered.');
                    if (d.users.some(x => x.studentId === sid))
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
                    const u = d.users.find(x => x.email === email);
                    if (!u || u.suspended || !verify(body.recoveryCode, u.recovery))
                        fail(400, 'Invalid email or recovery code.');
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
            const u = auth(d);
            // EMAIL VERIFICATION: optional email code request and verification.
            if (resource === 'email' && method === 'POST') {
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
            // PROFILE: update contact details without allowing email changes.
            if (resource === 'profile' && method === 'PATCH') {
                const email = clean(body.email, 150).toLowerCase();
                if (email !== u.email)
                    fail(400, 'University email changes require administrator assistance.');
                u.contact = phone(body.contact);
                return {
                    user: publicUser(u)
                };
            }
            // NOTIFICATIONS: mark one notification or all notifications as read.
            if (resource === 'notifications' && method === 'PATCH') {
                d.notifications.filter(x => x.userId === u.id && (id === 'all' || x.id === id)).forEach(x => x.read = true);
                return {
                    ok: true
                };
            }
            // REPORTS: create, save drafts, edit, submit, and delete student reports.
            if (resource === 'reports') {
                if (method === 'DELETE') {
                    const x = findItem(d, id);
                    if (x.owner !== u.id || x.status !== 'Draft')
                        fail(403, 'Only your drafts can be deleted.');
                    d.items = d.items.filter(i => i.id !== id);
                    return {
                        ok: true
                    };
                }
                if ([
                    'POST', 'PATCH'
                ].includes(method)) {
                    const old = id ? findItem(d, id) : null;
                    if (old && (old.owner !== u.id || ![
                        'Draft', 'Pending', 'Rejected', 'Published'
                    ].includes(old.status)))
                        fail(403, 'This report cannot be edited.');
                    const draft = body.draft === true;
                    if (!draft)
                        verified(u);
                    if (old && draft && old.status !== 'Draft')
                        fail(409, 'Only drafts can be saved as drafts.');
                    const f = fields(body, draft);
                    if (!draft && !body.allowDuplicate && d.items.some(i => i.id !== id && i.owner === u.id && i.type === f.type && normalize(i.name) === normalize(f.name) && normalize(i.location) === normalize(f.location) && i.date?.slice(0, 10) === f.date.slice(0, 10) && ![
                        'Draft', 'Deleted', 'Resolved', 'Rejected'
                    ].includes(i.status)))
                        fail(409, 'Possible duplicate report. Review your existing reports or confirm that this is a different item.');
                    if (old && old.status === 'Published')
                        closeClaims(d, old, 'Report edited; pending re-review');
                    const x = {
                        ...f, id: old?.id || 'FI-' + uid().slice(0, 8).toUpperCase(), owner: u.id, status: draft ? 'Draft' : 'Pending', createdAt: old?.createdAt || now(), updatedAt: now()
                    };
                    if (old)
                        Object.assign(old, x);
                    else
                        d.items.unshift(x);
                    if (!draft)
                        note(d, u.id, `${x.name}: report submitted for review`);
                    return {
                        ...publicItem(x), mine: true
                    };
                }
            }
            // CLAIMS: submit ownership evidence and manage a student's own claim.
            if (resource === 'claims') {
                verified(u);
                if (method === 'POST') {
                    const x = findItem(d, body.itemId);
                    if (x.type !== 'found' || x.status !== 'Published' || x.owner === u.id)
                        fail(400, 'This item cannot be claimed.');
                    const existing = d.claims.find(c => c.userId === u.id && c.itemId === x.id && active(c));
                    if (existing)
                        return claimView(d, existing, u);
                    const c = {
                        id: 'CL-' + uid().slice(0, 8).toUpperCase(), itemId: x.id, userId: u.id, status: 'Pending verification', detail: '', pickup: '', createdAt: now()
                    };
                    d.claims.unshift(c);
                    note(d, u.id, 'Claim awaiting verification');
                    return claimView(d, c, u);
                }
                const c = d.claims.find(c => c.id === id && c.userId === u.id) || fail(404, 'Claim not found.');
                if (![
                    'Pending verification', 'Awaiting review'
                ].includes(c.status))
                    fail(409, 'This claim is closed.');
                if (method === 'DELETE') {
                    c.status = 'Cancelled';
                    note(d, u.id, 'Claim cancelled');
                    return claimView(d, c, u);
                }
                if (method === 'PATCH') {
                    c.detail = required(clean(body.detail, 1000), 'Enter a private identifying detail.');
                    c.pickup = required(clean(body.pickup, 100), 'Select pickup preference.');
                    const lostId = clean(body.lostId, 100);
                    if (lostId) {
                        const lost = findItem(d, lostId);
                        if (lost.type !== 'lost' || lost.owner !== u.id || lost.status !== 'Published')
                            fail(400, 'Select your own published lost report.');
                        c.lostId = lost.id;
                    }
                    else
                        c.lostId = '';
                    c.status = 'Awaiting review';
                    note(d, u.id, 'Verification submitted for review');
                    return claimView(d, c, u);
                }
            }
            // HANDOVERS: direct collection consent or campus-office OTP confirmation.
            if (resource === 'handovers' && method === 'PATCH') {
                verified(u);
                const c = d.claims.find(c => c.id === id) || fail(404, 'Claim not found.');
                const x = findItem(d, c.itemId);
                const side = c.userId === u.id ? 'owner' : x.owner === u.id ? 'finder' : null;
                if (!side)
                    fail(403, 'Not your collection.');
                if (c.status !== 'Approved')
                    fail(409, 'Collection is not active.');
                const partner = d.users.find(v => v.id === (side === 'owner' ? x.owner : c.userId));
                if (!partner || partner.suspended || !partner.verified)
                    fail(409, 'The other account requires administrator assistance.');
                const op = body.decision;
                c.consents ??= {};
                c.confirmations ??= {};
                c.methodVotes ??= {};
                if (op === 'Choose') {
                    if (c.deposited || c.confirmations.owner || c.confirmations.finder)
                        fail(409, 'Collection has already started.');
                    if (![
                        'direct', 'office'
                    ].includes(body.method) || (body.method === 'office' && !officeEnabled()))
                        fail(400, 'Collection method unavailable.');
                    c.methodVotes[side] = body.method;
                    const agreed = c.methodVotes.owner === c.methodVotes.finder ? body.method : '';
                    if (c.method !== agreed) {
                        c.consents = {};
                        c.otp = null;
                    }
                    c.method = agreed;
                    note(d, side === 'owner' ? x.owner : c.userId, 'Collection preference updated. Please choose your method.');
                }
                else if (op === 'Consent') {
                    if (c.method !== 'direct')
                        fail(409, 'Agree to direct collection first.');
                    if (body.consent === true && !u.contact)
                        fail(400, 'Add your contact number to your profile first.');
                    c.consents[side] = body.consent === true;
                }
                else if (op === 'Confirm') {
                    if (c.method !== 'direct' || !c.consents.owner || !c.consents.finder)
                        fail(409, 'Both students must agree to direct collection and contact sharing.');
                    c.confirmations[side] = true;
                    if (c.confirmations.owner && c.confirmations.finder)
                        finish(d, c, u);
                }
                else if (op === 'Regenerate') {
                    if (side !== 'owner' || c.method !== 'office' || !c.deposited)
                        fail(403, 'Collection code is not available.');
                    if (Date.now() - (c.lastCodeAt || 0) < 30000)
                        fail(429, 'Wait 30 seconds before generating another code.');
                    generateCode(c);
                }
                else
                    fail(400, 'Unknown collection action.');
                return claimView(d, c, u);
            }
            // ADMIN: report moderation, claim decisions, student management, and audit.
            if (resource === 'admin' && [
                'POST', 'PATCH', 'DELETE'
            ].includes(method)) {
                admin(d);
                const target = action, decision = body.decision;
                const reason = clean(body.reason, 500);
                if (id === 'reports') {
                    if (method === 'POST') {
                        const f = fields(body);
                        const owner = body.ownerId ? (d.users.find(s => s.id === body.ownerId && !s.suspended) || fail(400, 'Select an active report owner.')) : u;
                        const x = {
                            ...f, id: 'FI-' + uid().slice(0, 8).toUpperCase(), owner: owner.id, status: 'Pending', createdAt: now()
                        };
                        d.items.unshift(x);
                        audit(d, u, x.id, 'Create', reason);
                        return {
                            ok: true, id: x.id
                        };
                    }
                    const x = findItem(d, target);
                    if (x.status === 'Draft')
                        fail(403, 'Student drafts are private.');
                    if (method === 'DELETE') {
                        required(reason, 'Enter a deletion reason.');
                        if (x.status === 'Resolved')
                            fail(409, 'Keep completed handover records.');
                        closeClaims(d, x, 'Report deleted');
                        x.status = 'Deleted';
                        x.deletedAt = now();
                        x.photo = '';
                        x.privateDetail = '';
                        note(d, x.owner, `${x.name}: report removed. ${reason}`);
                        audit(d, u, x.id, 'Delete', reason);
                        return {
                            ok: true
                        };
                    }
                    if (decision === 'Edit') {
                        if (x.status === 'Resolved')
                            fail(409, 'Completed records cannot be edited.');
                        required(reason, 'Enter an edit reason.');
                        if (x.status === 'Awaiting Collection')
                            fail(409, 'Reverse the active claim before editing.');
                        if (x.status === 'Published' && d.claims.some(c => (c.itemId === x.id || c.lostId === x.id) && active(c)))
                            closeClaims(d, x, 'Report edited by administrator; submit a fresh claim');
                        Object.assign(x, fields({
                            ...x, ...body, type: body.type || x.type
                        }), {
                            detailName: undefined, detailLocation: undefined, displayTime: undefined, updatedAt: now()
                        });
                        if (x.status === 'Published')
                            publishMatches(d, x);
                    }
                    else {
                        required(reason, 'Enter a status change reason.');
                        const status = {
                            Approve: 'Published', Reject: 'Rejected', Pending: 'Pending', Reopen: 'Published'
                        }[decision];
                        if (!status)
                            fail(400, 'Unknown status decision.');
                        if (x.status === 'Draft')
                            fail(409, 'Drafts must be submitted first.');
                        if (x.status === 'Resolved' && decision !== 'Reopen')
                            fail(409, 'Reopen completed reports first.');
                        if (decision === 'Reopen' && x.status === 'Resolved') {
                            for (const c of d.claims.filter(c => c.status === 'Handover completed' && (c.itemId === x.id || c.lostId === x.id))) {
                                c.status = 'Archived';
                                for (const i of d.items.filter(i => i.id === c.itemId || i.id === c.lostId))
                                    if (i.status === 'Resolved')
                                        i.status = 'Published';
                            }
                        }
                        if (x.status === 'Awaiting Collection')
                            closeClaims(d, x, 'Report status changed by admin');
                        if (status !== 'Published')
                            closeClaims(d, x, 'Report no longer published');
                        x.status = status;
                        if (status === 'Published')
                            publishMatches(d, x);
                    }
                    note(d, x.owner, `${x.name}: ${decision}. ${reason}`);
                }
                else if (id === 'claims') {
                    const c = d.claims.find(c => c.id === target) || fail(404, 'Claim not found.');
                    const x = findItem(d, c.itemId);
                    required(reason, 'Enter an action reason.');
                    if (decision === 'Approve') {
                        if (![
                            'Awaiting review', 'Rejected'
                        ].includes(c.status) || !c.detail)
                            fail(409, 'Claim requires submitted verification.');
                        if (x.status !== 'Published' || d.claims.some(y => y.id !== c.id && y.itemId === x.id && y.status === 'Approved'))
                            fail(409, 'Publish the report and close competing approved claims first.');
                        const lost = c.lostId ? findItem(d, c.lostId) : null;
                        if (lost && (lost.owner !== c.userId || lost.status !== 'Published'))
                            fail(409, 'Linked lost report must be published.');
                        c.status = 'Approved';
                        x.status = 'Awaiting Collection';
                        if (lost)
                            lost.status = 'Awaiting Collection';
                        c.reason = reason;
                        note(d, x.owner, `${x.name}: claim approved. Open Collections.`);
                        for (const other of d.claims.filter(y => y.itemId === x.id && y.id !== c.id && active(y))) {
                            other.status = 'Rejected';
                            other.reason = 'Another claim was approved';
                            note(d, other.userId, 'Another claim was approved for this item');
                        }
                    }
                    else if ([
                        'Reject', 'Reconsider'
                    ].includes(decision)) {
                        if (c.status === 'Handover completed' || c.status === 'Cancelled')
                            fail(409, 'Completed or cancelled claims cannot be reversed.');
                        if (c.status === 'Approved' && c.deposited)
                            fail(409, 'Item is in office custody; complete or document a physical return before reversal.');
                        if (c.status === 'Approved' && Object.values(c.confirmations || {}).some(Boolean))
                            fail(409, 'A handover confirmation exists; resolve the dispute before reversal.');
                        release(d, c);
                        c.status = decision === 'Reject' ? 'Rejected' : 'Awaiting review';
                        c.reason = reason;
                    }
                    else if (decision === 'Deposit') {
                        if (c.status !== 'Approved' || c.method !== 'office' || !officeEnabled())
                            fail(409, 'Agree to office collection first.');
                        if (c.deposited)
                            fail(409, 'Deposit already recorded.');
                        c.deposited = true;
                        generateCode(c);
                    }
                    else if (decision === 'VerifyCode') {
                        if (c.status !== 'Approved' || c.method !== 'office' || !c.deposited || !c.otp || c.otp.expires <= Date.now() || c.otp.attempts >= 5)
                            fail(409, 'Code unavailable or expired. Ask owner to regenerate.');
                        if (String(body.code) !== c.otp.code) {
                            c.otp.attempts++;
                            return {
                                error: 'Incorrect collection code.', status: 400
                            };
                        }
                        finish(d, c, u);
                    }
                    else if (decision === 'ManualHandover') {
                        if (c.status !== 'Approved' || c.method !== 'office' || !c.deposited)
                            fail(409, 'Confirm office deposit first.');
                        finish(d, c, u);
                    }
                    else
                        fail(400, 'Unknown claim decision.');
                    note(d, c.userId, `${x.name}: ${decision}. ${reason}`);
                }
                else if (id === 'students') {
                    const s = d.users.find(x => x.id === target && x.role === 'student') || fail(404, 'Student not found.');
                    required(reason, 'Enter an action reason.');
                    if (decision === 'Verify' || decision === 'Unverify')
                        s.verified = decision === 'Verify';
                    else if (decision === 'Suspend' || decision === 'Restore' || decision === 'Delete') {
                        if (s.deletedAt && decision === 'Restore')
                            fail(409, 'Archived accounts cannot be restored through the standard suspension control.');
                        if (decision === 'Delete') {
                            if (d.claims.some(c => c.status === 'Approved' && (c.userId === s.id || d.items.some(i => i.id === c.itemId && i.owner === s.id))))
                                fail(409, 'Finish or resolve active collections before archiving an account.');
                            s.deletedAt = now();
                            s.contact = '';
                            s.verified = false;
                            s.emailVerified = false;
                            delete s.emailCode;
                            for (const i of d.items.filter(i => i.owner === s.id && [
                                'Pending', 'Published', 'Draft'
                            ].includes(i.status))) {
                                closeClaims(d, i, 'Account archived');
                                i.status = 'Rejected';
                            }
                        }
                        s.suspended = decision !== 'Restore';
                        if (s.suspended)
                            d.sessions = d.sessions.filter(t => t.userId !== s.id);
                    }
                    else if (decision === 'Edit') {
                        const email = clean(body.email, 150).toLowerCase(), sid = studentID(body.studentId);
                        if (!emailValid(email))
                            fail(400, 'Use an authorized university email.');
                        if (d.users.some(x => x.id !== s.id && (x.email === email || x.studentId === sid)))
                            fail(409, 'Email or student ID already used.');
                        if (s.email !== email || s.studentId !== sid) {
                            s.verified = false;
                            s.emailVerified = false;
                            d.sessions = d.sessions.filter(t => t.userId !== s.id);
                        }
                        Object.assign(s, {
                            email, studentId: sid, name: required(clean(body.name, 100), 'Enter name.'), contact: phone(body.contact)
                        });
                    }
                    else
                        fail(400, 'Unknown student action.');
                    note(d, s.id, `Account updated: ${decision}. ${reason}`);
                }
                else
                    fail(404, 'Unknown record type.');
                audit(d, u, target, decision, reason);
                return {
                    ok: true
                };
            }
            fail(404, 'Endpoint not found.');
        });
        if (result?.error && result?.status)
            fail(result.status, result.error);
        if (result?.sendEmail) {
            const { email, code } = result.sendEmail;
            let response;
            try {
                response = await fetch('https://api.resend.com/emails', {
                    method: 'POST', headers: {
                        Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json'
                    }, body: JSON.stringify({
                        from: process.env.EMAIL_FROM, to: [
                            email
                        ], subject: 'FindIt email verification', text: 'Your FindIt verification code is ' + code + '. It expires in 10 minutes. If you did not request it, ignore this message.'
                    })
                });
            }
            catch {
            }
            if (!response?.ok)
                fail(502, 'Email could not be sent. Try again after one minute or contact the administrator.');
            return {
                ok: true
            };
        }
        return result;
    };
}
