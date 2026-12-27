// Admin actions: review reports, decide claims, manage students, and set the support contact.
import { randomBytes } from 'node:crypto';
import { officeEnabled, active, release, closeClaims, finish, generateCode } from './claims.js';
import { fields } from './reports.js';
import { publishMatches } from '../helpers/matching.js';
import { photoField } from '../helpers/photos.js';
import { now, note, audit, requireAdmin, findItem, uid } from '../helpers/records.js';
import { passwordHash } from '../helpers/security.js';
import { fail, clean, required, emailValid, phone, studentID } from '../helpers/validation.js';

export const decisionText = {
    CompleteCollection: 'Collection completed by admin', CancelCollection: 'Collection cancelled by admin', VerifyCode: 'Item collected', ManualHandover: 'Item collected after ID check', Deposit: 'Item received at the campus office'
};
// Entry point. Every action needs an administrator and a reason, and is saved in the audit log.
export function admin({ id, action, body, method }, d, u) {
    if (!['POST', 'PATCH', 'DELETE'].includes(method))
        fail(404, 'Endpoint not found.');
    requireAdmin(u);
    const target = action, decision = body.decision;
    const reason = clean(body.reason, 500);
    const change = {
        method, body, target, decision, reason
    };
    if (id === 'settings')
        return changeSettings(change, d, u);
    const handler = {
        reports: changeReport, claims: changeClaim, students: changeStudent
    }[id] || fail(404, 'Unknown record type.');
    // Some actions return their own answer; the others are written to the audit log here.
    const answer = handler(change, d, u);
    if (answer)
        return answer;
    audit(d, u, target, decision, reason);
    return {
        ok: true
    };
}
// Public support contact.
export function changeSettings({ body }, d, u) {
    const contact = clean(body.email, 150).toLowerCase();
    if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))
        fail(400, 'Enter a valid support email or leave it empty.');
    d.settings = {
        whatsapp: clean(body.whatsapp, 30) ? phone(body.whatsapp) : '', email: contact
    };
    audit(d, u, 'settings', 'Support contact updated');
    return d.settings;
}
// Create, edit, approve, reject, reopen, or delete a report.
export function changeReport({ method, body, target, decision, reason }, d, u) {
    if (method === 'POST') {
        const f = {
            ...fields(body), photoId: photoField(body, u.id)
        };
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
        x.photoId = '';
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
            photoId: photoField(body, u.id, x.photoId), detailName: undefined, detailLocation: undefined, displayTime: undefined, updatedAt: now()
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
        // Approving here would silently cancel the student's approved claim.
        if (x.status === 'Awaiting Collection' && status === 'Published')
            fail(409, 'This item is already approved and awaiting collection. Manage it from Claims.');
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
    note(d, x.owner, `${x.name}: ${decision}. ${reason}`, 'item/' + x.id);
}
// Approve or reject a claim and manage its collection.
export function changeClaim({ body, target, decision, reason }, d, u) {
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
        for (const [person, label] of [[d.users.find(v => v.id === c.userId), 'claimant'], [d.users.find(v => v.id === x.owner), 'finder']])
            if (!person || person.suspended || person.deletedAt || !person.verified)
                fail(409, `The ${label}'s account must be active and verified first.`);
        c.status = 'Approved';
        x.status = 'Awaiting Collection';
        if (lost)
            lost.status = 'Awaiting Collection';
        c.reason = reason;
        note(d, x.owner, `${x.name}: claim approved. Open Collections.`, 'handovers');
        for (const other of d.claims.filter(y => y.itemId === x.id && y.id !== c.id && active(y))) {
            other.status = 'Rejected';
            other.reason = 'Another claim was approved';
            note(d, other.userId, 'Another claim was approved for this item', 'claims');
        }
    }
    else if ([
        'Reject', 'Reconsider'
    ].includes(decision)) {
        if (c.status === 'Handover completed' || c.status === 'Cancelled')
            fail(409, 'Completed or cancelled claims cannot be reversed.');
        if (c.status === 'Approved' && c.deposited)
            fail(409, 'Item is in office custody. Use "Cancel collection" to record its return.');
        if (c.status === 'Approved' && Object.values(c.confirmations || {}).some(Boolean))
            fail(409, 'A handover confirmation exists. Use "Complete collection" or "Cancel collection".');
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
    else if (decision === 'CompleteCollection' || decision === 'CancelCollection') {
        // Admin way out when only one student confirmed or a deposited item is never collected.
        if (c.status !== 'Approved' || !(c.deposited || Object.values(c.confirmations || {}).some(Boolean)))
            fail(409, 'Only a started collection can be resolved here.');
        if (decision === 'CompleteCollection')
            finish(d, c, u);
        else {
            release(d, c);
            c.status = 'Rejected';
            c.reason = reason;
            note(d, x.owner, `${x.name}: collection cancelled by admin. ${reason}`, 'handovers');
        }
    }
    else
        fail(400, 'Unknown claim decision.');
    note(d, c.userId, `${x.name}: ${decisionText[decision] || decision}. ${reason}`, 'claims');
}
// Verify, edit, suspend, or archive a student.
export function changeStudent({ body, target, decision, reason }, d, u) {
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
            for (const c of d.claims.filter(c => c.userId === s.id && active(c)))
                c.status = 'Cancelled';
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
    else if (decision === 'RecoveryCode') {
        // For a student who lost the recovery code: issued after an in-person ID check.
        if (s.deletedAt || s.suspended)
            fail(409, 'Restore this account first.');
        const recoveryCode = randomBytes(16).toString('hex');
        s.recovery = passwordHash(recoveryCode);
        note(d, s.id, 'A new password recovery code was issued by the administrator.', 'profile');
        audit(d, u, target, 'New recovery code', reason);
        return {
            ok: true, recoveryCode
        };
    }
    else if (decision === 'Edit') {
        if (s.deletedAt)
            fail(409, 'Archived accounts cannot be edited.');
        const email = clean(body.email, 150).toLowerCase(), sid = studentID(body.studentId);
        if (!emailValid(email))
            fail(400, 'Use an authorized university email.');
        if (d.users.some(x => x.id !== s.id && !x.deletedAt && (x.email === email || x.studentId === sid)))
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
    note(d, s.id, `Account updated: ${decision}. ${reason}`, 'profile');
}
