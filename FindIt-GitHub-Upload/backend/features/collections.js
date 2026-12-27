// Handover between owner and finder: choose a method, share numbers, confirm.
import { officeEnabled, finish, claimView, generateCode } from './claims.js';
import { note, requireVerified, findItem } from '../helpers/records.js';
import { fail } from '../helpers/validation.js';

// The WhatsApp number of the other student is added in claimView (claims.js) only after both consents.
export function handovers({ id, body, method }, d, u) {
    if (method !== 'PATCH')
        return;
    requireVerified(u);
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
        note(d, side === 'owner' ? x.owner : c.userId, 'Collection preference updated. Please choose your method.', side === 'owner' ? 'handovers' : 'claims');
    }
    else if (op === 'Consent') {
        if (c.method !== 'direct')
            fail(409, 'Agree to direct collection first.');
        if (Object.values(c.confirmations).some(Boolean))
            fail(409, 'A handover is already confirmed. Undo the confirmation first.');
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
        else
            note(d, partner.id, `${x.name}: the other student confirmed the handover. Please confirm it too.`, side === 'owner' ? 'handovers' : 'claims');
    }
    else if (op === 'Undo') {
        // Only possible before the other student confirms; after that the claim is completed.
        if (c.method !== 'direct' || !c.confirmations[side])
            fail(409, 'There is no confirmation to undo.');
        c.confirmations[side] = false;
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
