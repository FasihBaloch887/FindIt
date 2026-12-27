// Ownership claims, and the claim helpers used by collections and the admin panel.
import { randomInt } from 'node:crypto';
import { now, publicItem, note, audit, requireVerified, findItem, uid } from '../helpers/records.js';
import { fail, clean, required } from '../helpers/validation.js';

// Claim and handover helpers shared by student and admin actions.
export const officeEnabled = () => process.env.CAMPUS_OFFICE_ENABLED === 'true' || (process.env.SEED_DEMO === 'true' && process.env.VERCEL !== '1');
export const active = c => [
    'Pending verification', 'Awaiting review', 'Approved'
].includes(c.status);
export function release(d, c) {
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
export function closeClaims(d, x, reason) {
    for (const c of d.claims.filter(c => (c.itemId === x.id || c.lostId === x.id) && active(c))) {
        if (c.status === 'Approved' && (c.deposited || Object.values(c.confirmations || {}).some(Boolean)))
            fail(409, 'Physical custody or handover already recorded. Resolve the collection before changing the report.');
        release(d, c);
        c.status = 'Rejected';
        c.reason = reason;
        note(d, c.userId, `Claim ${c.id} closed: ${reason}`, 'claims');
    }
}
export function finish(d, c, actor) {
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
export function claimView(d, c, u) {
    const item = d.items.find(x => x.id === c.itemId), finder = d.users.find(x => x.id === item?.owner), owner = d.users.find(x => x.id === c.userId), isOwner = u.id === c.userId, isAdmin = u.role === 'admin';
    const { otp, detail, ...rest } = c;
    const both = c.consents?.owner && c.consents?.finder;
    const partner = isOwner ? finder : owner;
    return {
        ...rest, ...(isOwner || isAdmin ? {
            detail
        } : {}), item: item ? {
            ...publicItem(item)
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
export function generateCode(c) {
    c.otp = {
        code: String(randomInt(100000, 1000000)), expires: Date.now() + 86400000, attempts: 0
    };
    c.lastCodeAt = Date.now();
}
// Start a claim, send the private proof, or cancel.
export function claims({ id, body, method }, d, u) {
    requireVerified(u);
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
        note(d, u.id, 'Claim awaiting verification', 'claims');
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
        note(d, u.id, 'Verification submitted for review', 'claims');
        return claimView(d, c, u);
    }
}
