// Tests for the fixes made after the project review. Set TEST_MONGO_URI to run them on a real MongoDB too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore, MongoStore } from '../backend/store.js';
import { seed, createApi, campusTime } from '../backend/core.js';
import { clientIp } from '../backend/app.js';

const photo = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
const report = (type, extra = {}) => ({
    type, name: 'Laptop', category: 'Electronics', location: 'Block A', date: campusTime(), description: 'Black laptop', ...extra
});
const newStudent = (n, extra = {}) => ({
    name: 'Student ' + n, email: `s${n}@uol.edu.pk`, studentId: 'ID-' + n, contact: '03000000003', password: 'Example123', confirmPassword: 'Example123', ...extra
});
const open = [];
async function newStore() {
    if (!process.env.TEST_MONGO_URI)
        return new MemoryStore();
    const store = await MongoStore.open(process.env.TEST_MONGO_URI, 'findit_test_' + Date.now() + Math.random().toString(36).slice(2));
    open.push(store);
    return store;
}
test.after(async () => {
    for (const store of open) {
        await store.client.db(store.collection.dbName).dropDatabase();
        await store.client.close();
    }
});
async function setup() {
    const store = await newStore();
    await seed(store);
    const api = createApi(store);
    const login = async (name, password) => (await api('POST', '/api/auth/login', {
        email: name + '@uol.edu.pk', password
    })).token;
    const s = await login('student', 'Student123!'), f = await login('finder', 'Finder123!'), a = await login('admin', 'Admin123!');
    for (const [email, contact, token] of [['student', '03000000001', s], ['finder', '03000000002', f]])
        await api('PATCH', '/api/profile', {
            email: email + '@uol.edu.pk', contact
        }, token);
    const admin = (type, id, decision, extra = {}) => api('PATCH', `/api/admin/${type}/${id}`, {
        decision, reason: 'Test', ...extra
    }, a);
    const hand = (token, id, decision, extra = {}) => api('PATCH', '/api/handovers/' + id, {
        decision, ...extra
    }, token);
    const claim = async (token = s, itemId = 'FI-033') => {
        const c = await api('POST', '/api/claims', {
            itemId
        }, token);
        await api('PATCH', '/api/claims/' + c.id, {
            detail: 'Mark', pickup: 'Cafeteria'
        }, token);
        return c.id;
    };
    // Approved direct collection where only the finder has confirmed.
    const halfConfirmed = async () => {
        const id = await claim();
        await admin('claims', id, 'Approve');
        for (const t of [s, f])
            await hand(t, id, 'Choose', {
                method: 'direct'
            });
        for (const t of [s, f])
            await hand(t, id, 'Consent', {
                consent: true
            });
        await hand(f, id, 'Confirm');
        return id;
    };
    const item = id => api('GET', '/api/items/' + id, {}, a);
    return {
        store, api, s, f, a, admin, hand, claim, halfConfirmed, item
    };
}

test('admin can complete or cancel a collection that only one student confirmed', async () => {
    const x = await setup();
    let id = await x.halfConfirmed();
    await assert.rejects(x.admin('claims', id, 'Reject'), {
        status: 409
    });
    await x.admin('claims', id, 'CancelCollection');
    assert.equal((await x.item('FI-033')).status, 'Published');
    id = await x.halfConfirmed();
    await x.admin('claims', id, 'CompleteCollection');
    assert.equal((await x.item('FI-033')).status, 'Resolved');
});
test('a student can undo a confirmation until the other student confirms', async () => {
    const x = await setup(), id = await x.halfConfirmed();
    await assert.rejects(x.hand(x.s, id, 'Consent', {
        consent: false
    }), {
        status: 409
    });
    await x.hand(x.f, id, 'Undo');
    await x.admin('claims', id, 'Reject');
    assert.equal((await x.item('FI-033')).status, 'Published');
});
test('admin resolution needs a started collection', async () => {
    const x = await setup(), id = await x.claim();
    await x.admin('claims', id, 'Approve');
    await assert.rejects(x.admin('claims', id, 'CompleteCollection'), {
        status: 409
    });
});
test('approving a report never cancels its approved claim', async () => {
    const x = await setup(), id = await x.claim();
    await x.admin('claims', id, 'Approve');
    for (const decision of ['Approve', 'Reopen'])
        await assert.rejects(x.admin('reports', 'FI-033', decision), {
            status: 409
        });
    assert.equal((await x.api('GET', '/api/claims', {}, x.s))[0].status, 'Approved');
});
test('unverified accounts cannot see published items or photos', async () => {
    const x = await setup();
    const made = await x.api('POST', '/api/reports', report('found', {
        photo
    }), x.f);
    await x.admin('reports', made.id, 'Approve');
    const { token, user } = await x.api('POST', '/api/auth/register', newStudent(1));
    for (const path of ['items', 'items/' + made.id, 'photos/' + made.photoId])
        await assert.rejects(x.api('GET', '/api/' + path, {}, token), {
            status: 403
        });
    await x.admin('students', user.id, 'Verify');
    assert.equal((await x.api('GET', '/api/items/' + made.id, {}, token)).photo, photo);
    assert.equal((await x.api('GET', '/api/photos/' + made.photoId, {}, token)).photo, photo);
});
test('one account per email and student ID; the same account may sign in on two devices', async () => {
    const x = await setup();
    const { user } = await x.api('POST', '/api/auth/register', newStudent(1));
    await assert.rejects(x.api('POST', '/api/auth/register', newStudent(1, {
        studentId: 'OTHER'
    })), {
        status: 409
    });
    await assert.rejects(x.api('POST', '/api/auth/register', newStudent(2, {
        studentId: 'id-1'
    })), {
        status: 409
    });
    const login = () => x.api('POST', '/api/auth/login', {
        email: 's1@uol.edu.pk', password: 'Example123'
    });
    const one = await login(), two = await login();
    assert.notEqual(one.token, two.token);
    for (const { token } of [one, two])
        assert.equal((await x.api('GET', '/api/me', {}, token)).user.id, user.id);
    // A wrong person's account is archived, then the real student can register.
    await x.admin('students', user.id, 'Delete');
    assert.notEqual((await x.api('POST', '/api/auth/register', newStudent(1))).user.id, user.id);
    await login();
});
test('archiving a claimant cancels the claim', async () => {
    const x = await setup();
    const { token, user } = await x.api('POST', '/api/auth/register', newStudent(1));
    await x.admin('students', user.id, 'Verify');
    const id = await x.claim(token);
    await x.admin('students', user.id, 'Delete');
    await assert.rejects(x.admin('claims', id, 'Approve'), {
        status: 409
    });
});
test('photos are stored outside the workspace, kept on edit and removed when unused', async () => {
    const x = await setup();
    const made = await x.api('POST', '/api/reports', report('found', {
        photo
    }), x.f);
    assert.ok(!JSON.stringify(await x.store.read()).includes(photo));
    const path = '/api/reports/' + made.id;
    await x.api('PATCH', path, report('found', {
        name: 'Laptop bag'
    }), x.f);
    assert.equal((await x.item(made.id)).photo, photo);
    await x.admin('reports', made.id, 'Edit', {
        name: 'Edited'
    });
    assert.equal((await x.item(made.id)).photo, photo);
    await assert.rejects(x.api('PATCH', path, report('found', {
        photo: 'data:text/html;base64,AAAA'
    }), x.f), {
        status: 400
    });
    const other = 'data:image/png;base64,BBBB';
    await x.api('PATCH', path, report('found', {
        photo: other
    }), x.f);
    assert.equal(await x.store.getPhoto(made.photoId), '');
    assert.equal((await x.item(made.id)).photo, other);
    await x.api('PATCH', path, report('found', {
        photo: ''
    }), x.f);
    assert.equal((await x.item(made.id)).photo, '');
});
test('a rejected save leaves no photo behind', async () => {
    const x = await setup();
    const { token } = await x.api('POST', '/api/auth/register', newStudent(1));
    let saved = '', put = x.store.putPhoto.bind(x.store);
    x.store.putPhoto = (id, data) => {
        saved = id;
        return put(id, data);
    };
    await assert.rejects(x.api('POST', '/api/reports', report('lost', {
        photo
    }), token), {
        status: 403
    });
    assert.ok(saved);
    assert.equal(await x.store.getPhoto(saved), '');
});
test('150 full-size photos fit and sign-in keeps working', async () => {
    const x = await setup(), big = 'data:image/jpeg;base64,' + 'A'.repeat(158000);
    await x.store.transact(d => {
        for (let i = 0; i < 5; i++)
            d.users.push({
                ...d.users[0], id: 'u' + i, email: `u${i}@uol.edu.pk`, studentId: 'U' + i
            });
    });
    for (let i = 0; i < 5; i++) {
        const { token } = await x.api('POST', '/api/auth/login', {
            email: `u${i}@uol.edu.pk`, password: 'Student123!'
        });
        for (let n = 0; n < 30; n++)
            await x.api('POST', '/api/reports', report('lost', {
                name: 'Item ' + n, photo: big + String(1000 + n)
            }), token);
    }
    assert.ok(JSON.stringify(await x.store.read()).length < 500000);
    await x.api('POST', '/api/auth/login', {
        email: 'student@uol.edu.pk', password: 'Student123!'
    });
});
test('drafts per student are limited', async () => {
    const x = await setup();
    const draft = () => x.api('POST', '/api/reports', {
        type: 'lost', draft: true
    }, x.s);
    for (let i = 0; i < 20; i++)
        await draft();
    await assert.rejects(draft(), {
        status: 409
    });
});
test('wrong passwords block only that account on that network, not other users', async () => {
    const x = await setup();
    const login = (email, password, ip) => x.api('POST', '/api/auth/login', {
        email: email + '@uol.edu.pk', password
    }, '', ip);
    for (let i = 0; i < 8; i++)
        await assert.rejects(login('student', 'wrong', '1.1.1.1'), {
            status: 401
        });
    await assert.rejects(login('student', 'Student123!', '1.1.1.1'), {
        status: 429
    });
    assert.ok((await login('finder', 'Finder123!', '1.1.1.1')).token);
    assert.ok((await login('student', 'Student123!', '2.2.2.2')).token);
});
test('changing the network address does not allow endless password guesses', async () => {
    const x = await setup();
    const login = (password, ip) => x.api('POST', '/api/auth/login', {
        email: 'student@uol.edu.pk', password
    }, '', ip);
    for (let i = 0; i < 40; i++)
        await assert.rejects(login('wrong', '1.1.1.' + i), {
            status: 401
        });
    await assert.rejects(login('Student123!', '9.9.9.9'), {
        status: 429
    });
});
test('on Vercel each visitor has their own address', () => {
    const req = {
        ip: '127.0.0.1', get: name => name === 'x-real-ip' ? '39.40.1.2' : undefined
    };
    assert.equal(clientIp(req), '127.0.0.1');
    process.env.VERCEL = '1';
    try {
        assert.equal(clientIp(req), '39.40.1.2');
    }
    finally {
        delete process.env.VERCEL;
    }
});
test('password change signs out other devices; admin can issue a recovery code', async () => {
    const x = await setup();
    const { token, user } = await x.api('POST', '/api/auth/register', newStudent(1));
    const { token: other } = await x.api('POST', '/api/auth/login', {
        email: 's1@uol.edu.pk', password: 'Example123'
    });
    const change = currentPassword => x.api('POST', '/api/password', {
        currentPassword, password: 'Changed123', confirmPassword: 'Changed123'
    }, token);
    await assert.rejects(change('wrong'), {
        status: 400
    });
    await change('Example123');
    await assert.rejects(x.api('GET', '/api/me', {}, other), {
        status: 401
    });
    await x.api('GET', '/api/me', {}, token);
    const { recoveryCode } = await x.admin('students', user.id, 'RecoveryCode');
    assert.ok(recoveryCode);
    assert.ok(!JSON.stringify(await x.store.read()).includes(recoveryCode));
    await x.api('POST', '/api/auth/reset', {
        email: 's1@uol.edu.pk', recoveryCode, password: 'Newpass123', confirmPassword: 'Newpass123'
    });
});
test('photos saved by the old version are moved out automatically', async () => {
    const old = {
        users: [], items: [{
            id: 'FI-1', owner: 'x', status: 'Published', photo
        }, {
            id: 'FI-2', owner: 'x', status: 'Published', photo: ''
        }], claims: [], notifications: [], sessions: [], audit: []
    };
    let store = new MemoryStore(old);
    if (process.env.TEST_MONGO_URI) {
        const first = await newStore();
        await first.collection.updateOne({
            _id: 'findit'
        }, {
            $set: {
                data: structuredClone({
                    ...old, items: [{
                        id: 'FI-1', owner: 'x', status: 'Published', photo
                    }]
                })
            }
        });
        store = await MongoStore.open(process.env.TEST_MONGO_URI, first.collection.dbName);
        open.push(store);
    }
    const item = (await store.read()).items[0];
    assert.equal('photo' in item, false);
    assert.equal(await store.getPhoto(item.photoId), photo);
});
test('only the administrator can set the public support contact', async () => {
    const x = await setup();
    const save = (token, whatsapp) => x.api('PATCH', '/api/admin/settings', {
        whatsapp, email: ''
    }, token);
    assert.equal((await x.api('GET', '/api/support')).whatsapp, '');
    await assert.rejects(save(x.s, '03001112223'), {
        status: 403
    });
    await assert.rejects(save(x.a, '123'), {
        status: 400
    });
    await save(x.a, '03001112223');
    assert.equal((await x.api('GET', '/api/support')).whatsapp, '+923001112223');
});
