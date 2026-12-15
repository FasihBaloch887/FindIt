import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore, FileStore } from '../backend/store.js';
import { seed, createApi, campusTime, matchScore, incidentDate, bootstrapAdmin } from '../backend/core.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const sample = (type = 'lost', name = 'Laptop') => ({
    type, name, category: 'Electronics', location: 'Block A', date: campusTime(), description: 'Black laptop with protective cover', photo: ''
});
async function setup(store = new MemoryStore()) {
    await seed(store);
    const api = createApi(store), login = async (email) => (await api('POST', '/api/auth/login', {
        email: email + '@uol.edu.pk', password: {
            student: 'Student123!', finder: 'Finder123!', admin: 'Admin123!'
        }[email]
    })).token;
    const [s, f, a] = await Promise.all([
        'student', 'finder', 'admin'
    ].map(login));
    return {
        store, api, s, f, a, admin: (resource, id, decision, extra = {}) => api('PATCH', `/api/admin/${resource}/${id}`, {
            decision, reason: 'Test review', ...extra
        }, a)
    };
}
const reg = {
    name: 'Test Student', email: 'test@student.uol.edu.pk', studentId: 'UOL-123', contact: '03000000000', password: 'Example123!', confirmPassword: 'Example123!'
};
test('authentication, duplicate registration and verification restrictions', async () => {
    const { api, s, a, admin } = await setup();
    await assert.rejects(api('GET', '/api/items'), {
        status: 401
    });
    await assert.rejects(api('GET', '/api/admin/reports', {}, s), {
        status: 403
    });
    await assert.rejects(api('POST', '/api/auth/register', {
        ...reg, email: 'test@gmail.com'
    }), {
        status: 400
    });
    const r = await api('POST', '/api/auth/register', {
        ...reg, role: 'admin'
    });
    assert.equal(r.user.role, 'student');
    assert.equal(r.user.verified, false);
    await assert.rejects(api('POST', '/api/auth/register', {
        ...reg, email: 'TEST@student.uol.edu.pk', studentId: 'OTHER'
    }), {
        status: 409
    });
    await assert.rejects(api('POST', '/api/auth/register', {
        ...reg, email: 'other@uol.edu.pk', studentId: 'uol-123'
    }), {
        status: 409
    });
    await assert.rejects(api('POST', '/api/reports', sample(), r.token), {
        status: 403
    });
    await assert.rejects(api('POST', '/api/claims', {
        itemId: 'FI-033'
    }, r.token), {
        status: 403
    });
    await admin('students', r.user.id, 'Verify');
    assert.equal((await api('GET', '/api/me', {}, r.token)).user.verified, true);
    await admin('students', r.user.id, 'Suspend');
    await assert.rejects(api('GET', '/api/me', {}, r.token), {
        status: 401
    });
    await admin('students', r.user.id, 'Restore');
    assert.ok((await api('POST', '/api/auth/login', {
        email: reg.email, password: reg.password
    })).token);
});
test('dynamic campus date, future validation and draft save', async () => {
    const { api, s } = await setup();
    assert.ok(incidentDate(campusTime()) <= Date.now());
    assert.throws(() => incidentDate('2026-02-30T12:00'), {
        status: 400
    });
    const future = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 16);
    await assert.rejects(api('POST', '/api/reports', {
        ...sample(), date: future
    }, s), {
        status: 400
    });
    const d = await api('POST', '/api/reports', {
        type: 'lost', draft: true
    }, s);
    assert.equal(d.status, 'Draft');
    await api('PATCH', '/api/reports/' + d.id, sample(), s);
    assert.equal((await api('GET', '/api/items', {}, s)).some(x => x.id === d.id), false);
    await assert.rejects(api('POST', '/api/reports', sample(), s), {
        status: 409
    });
    assert.equal((await api('POST', '/api/reports', {
        ...sample(), allowDuplicate: true
    }, s)).status, 'Pending');
});
test('admin edit, reversible decisions, delete and audit', async () => {
    const { api, s, f, a, admin } = await setup();
    const x = await api('POST', '/api/reports', sample('found', 'Camera'), f);
    await assert.rejects(api('GET', '/api/items/' + x.id, {}, s), {
        status: 404
    });
    await admin('reports', x.id, 'Approve');
    await admin('reports', x.id, 'Reject');
    await assert.rejects(api('GET', '/api/items/' + x.id, {}, s), {
        status: 404
    });
    await admin('reports', x.id, 'Approve');
    await admin('reports', x.id, 'Edit', {
        name: 'Digital Camera'
    });
    assert.equal((await api('GET', '/api/items/' + x.id, {}, s)).name, 'Digital Camera');
    await assert.rejects(api('DELETE', '/api/admin/reports/' + x.id, {
        reason: 'x'
    }, s), {
        status: 403
    });
    await api('DELETE', '/api/admin/reports/' + x.id, {
        reason: 'Duplicate'
    }, a);
    await assert.rejects(api('GET', '/api/items/' + x.id, {}, s), {
        status: 404
    });
    assert.ok((await api('GET', '/api/admin/audit', {}, a)).some(x => x.decision === 'Delete'));
    const created = await api('POST', '/api/admin/reports', {
        ...sample('found', 'Keys'), reason: 'Office received'
    }, a);
    assert.ok(created.id);
});
async function approved(ctx, name = 'Laptop') {
    const { api, s, f, admin } = ctx;
    const lost = await api('POST', '/api/reports', sample('lost', name), s);
    const found = await api('POST', '/api/reports', {
        ...sample('found', name), privateDetail: 'Hidden scratch'
    }, f);
    await admin('reports', lost.id, 'Approve');
    await admin('reports', found.id, 'Approve');
    const c = await api('POST', '/api/claims', {
        itemId: found.id
    }, s);
    await api('PATCH', '/api/claims/' + c.id, {
        detail: 'Hidden scratch', pickup: 'Main Library', lostId: lost.id
    }, s);
    await admin('claims', c.id, 'Approve');
    return {
        lost, found, c
    };
}
test('matching notifications and direct collection with consent, both confirmations and linked resolution', async () => {
    const ctx = await setup(), { api, s, f, a, admin } = ctx;
    await api('PATCH', '/api/profile', {
        email: 'student@uol.edu.pk', contact: '03000000001'
    }, s);
    await api('PATCH', '/api/profile', {
        email: 'finder@uol.edu.pk', contact: '03000000002'
    }, f);
    const { lost, found, c } = await approved(ctx);
    assert.equal(matchScore(sample('lost'), sample('found')), 100);
    assert.ok((await api('GET', '/api/notifications', {}, s)).some(n => n.text.includes('Possible match')));
    assert.equal((await api('GET', '/api/items/' + found.id, {}, s)).privateDetail, undefined);
    assert.equal((await api('GET', '/api/items/' + found.id, {}, f)).status, 'Awaiting Collection');
    const act = (t, decision, extra = {}) => api('PATCH', '/api/handovers/' + c.id, {
        decision, ...extra
    }, t);
    await act(s, 'Choose', {
        method: 'direct'
    });
    await act(f, 'Choose', {
        method: 'direct'
    });
    await act(s, 'Consent', {
        consent: true
    });
    assert.equal((await api('GET', '/api/claims', {}, s))[0].partnerContact, undefined);
    await act(f, 'Consent', {
        consent: true
    });
    assert.equal((await api('GET', '/api/claims', {}, s))[0].partnerContact, '+923000000002');
    assert.equal((await api('GET', '/api/handovers', {}, f))[0].detail, undefined);
    await act(s, 'Confirm');
    assert.equal((await api('GET', '/api/items/' + lost.id, {}, s)).status, 'Awaiting Collection');
    await act(f, 'Confirm');
    assert.equal((await api('GET', '/api/items/' + lost.id, {}, s)).status, 'Resolved');
    assert.equal((await api('GET', '/api/items/' + found.id, {}, f)).status, 'Resolved');
    await assert.rejects(act(f, 'Confirm'), {
        status: 409
    });
    await admin('reports', found.id, 'Reopen');
    assert.equal((await api('GET', '/api/items/' + lost.id, {}, s)).status, 'Published');
});
test('rejected/approved claim reversal safely releases report', async () => {
    const ctx = await setup(), { api, s, f, admin } = ctx;
    const { found, c } = await approved(ctx, 'Wallet');
    await admin('claims', c.id, 'Reject');
    assert.equal((await api('GET', '/api/items/' + found.id, {}, f)).status, 'Published');
    await admin('claims', c.id, 'Approve');
    await admin('claims', c.id, 'Reconsider');
    assert.equal((await api('GET', '/api/claims', {}, s))[0].status, 'Awaiting review');
    await admin('reports', found.id, 'Reject');
    assert.equal((await api('GET', '/api/claims', {}, s))[0].status, 'Rejected');
});
test('office OTP: privacy, attempts, expiration, regeneration, single-use, manual fallback', async () => {
    process.env.CAMPUS_OFFICE_ENABLED = 'true';
    try {
        const ctx = await setup(), { api, s, f, a, admin, store } = ctx;
        const { found, c } = await approved(ctx, 'Office laptop');
        for (const t of [
            s, f
        ])
            await api('PATCH', '/api/handovers/' + c.id, {
                decision: 'Choose', method: 'office'
            }, t);
        await admin('claims', c.id, 'Deposit');
        const owner = () => api('GET', '/api/claims', {}, s).then(x => x.find(y => y.id === c.id));
        const code = (await owner()).collectionCode;
        assert.match(code, /^\d{6}$/);
        assert.equal((await api('GET', '/api/admin/claims', {}, a))[0].collectionCode, undefined);
        assert.equal((await api('GET', '/api/handovers', {}, f))[0].collectionCode, undefined);
        await assert.rejects(admin('claims', c.id, 'VerifyCode', {
            code: '000000'
        }), {
            status: 400
        });
        await assert.rejects(admin('reports', found.id, 'Reject'), {
            status: 409
        });
        await store.transact(d => {
            const c = d.claims[0];
            c.otp.expires = Date.now() - 1;
            c.lastCodeAt = 0;
        });
        assert.equal((await owner()).collectionCode, undefined);
        await assert.rejects(admin('claims', c.id, 'VerifyCode', {
            code
        }), {
            status: 409
        });
        await api('PATCH', '/api/handovers/' + c.id, {
            decision: 'Regenerate'
        }, s);
        await admin('claims', c.id, 'VerifyCode', {
            code: (await owner()).collectionCode
        });
        assert.equal((await owner()).status, 'Handover completed');
        await assert.rejects(admin('claims', c.id, 'VerifyCode', {
            code
        }), {
            status: 409
        });
        const second = await approved(ctx, 'Manual laptop');
        for (const t of [
            s, f
        ])
            await api('PATCH', '/api/handovers/' + second.c.id, {
                decision: 'Choose', method: 'office'
            }, t);
        await admin('claims', second.c.id, 'Deposit');
        await admin('claims', second.c.id, 'ManualHandover');
        assert.equal((await api('GET', '/api/items/' + second.found.id, {}, f)).status, 'Resolved');
    }
    finally {
        delete process.env.CAMPUS_OFFICE_ENABLED;
    }
});
test('file persistence, logout/login and recovery', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'findit-'));
    try {
        const file = join(dir, 'db.json');
        const { api, s, admin } = await setup(await FileStore.open(file));
        const r = await api('POST', '/api/auth/register', reg);
        await admin('students', r.user.id, 'Verify');
        const report = await api('POST', '/api/reports', sample(), r.token);
        await api('POST', '/api/auth/logout', {}, r.token);
        await admin('reports', report.id, 'Approve');
        const reopened = createApi(await FileStore.open(file));
        await assert.rejects(reopened('GET', '/api/me', {}, r.token), {
            status: 401
        });
        const logged = await reopened('POST', '/api/auth/login', {
            email: reg.email, password: reg.password
        });
        assert.equal((await reopened('GET', '/api/reports', {}, logged.token))[0].status, 'Published');
        const reset = await reopened('POST', '/api/auth/reset', {
            email: reg.email, recoveryCode: r.recoveryCode, password: 'Changed123!', confirmPassword: 'Changed123!'
        });
        assert.ok(reset.recoveryCode);
        await assert.rejects(reopened('GET', '/api/me', {}, logged.token), {
            status: 401
        });
    }
    finally {
        await rm(dir, {
            recursive: true, force: true
        });
    }
});
test('production admin bootstrap is private and does not overwrite existing users', async () => {
    const store = new MemoryStore();
    process.env.ADMIN_EMAIL = 'authorized@uol.edu.pk';
    process.env.ADMIN_PASSWORD = 'LongUniquePassword123!';
    try {
        await bootstrapAdmin(store);
        await bootstrapAdmin(store);
        const data = await store.read();
        assert.equal(data.users.length, 1);
        assert.equal(data.users[0].role, 'admin');
        assert.notEqual(data.users[0].password, process.env.ADMIN_PASSWORD);
        const api = createApi(store);
        assert.equal((await api('POST', '/api/auth/login', {
            email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD
        })).user.role, 'admin');
    }
    finally {
        delete process.env.ADMIN_EMAIL;
        delete process.env.ADMIN_PASSWORD;
    }
});
test('student drafts remain private until submitted; stationery accepted', async () => {
    const { api, s, f, a, admin } = await setup();
    const report = {
        ...sample('lost', 'Blue pen'), category: 'Stationery', description: 'Blue pen'
    };
    const draft = await api('POST', '/api/reports', {
        ...report, draft: true
    }, s);
    assert.equal(draft.status, 'Draft');
    assert.ok((await api('GET', '/api/reports', {}, s)).some(x => x.id === draft.id));
    assert.ok(!(await api('GET', '/api/admin/reports', {}, a)).some(x => x.id === draft.id));
    await assert.rejects(api('GET', '/api/items/' + draft.id, {}, a), {
        status: 404
    });
    await assert.rejects(api('GET', '/api/items/' + draft.id, {}, f), {
        status: 404
    });
    await assert.rejects(admin('reports', draft.id, 'Edit', {
        name: 'Changed'
    }), {
        status: 403
    });
    await assert.rejects(api('DELETE', '/api/admin/reports/' + draft.id, {
        reason: 'Test'
    }, a), {
        status: 403
    });
    const submitted = await api('PATCH', '/api/reports/' + draft.id, report, s);
    assert.equal(submitted.id, draft.id);
    assert.equal(submitted.status, 'Pending');
    assert.ok((await api('GET', '/api/admin/reports', {}, a)).some(x => x.id === draft.id && x.status === 'Pending'));
    await admin('reports', draft.id, 'Approve');
    assert.ok((await api('GET', '/api/items', {}, f)).some(x => x.id === draft.id));
});
