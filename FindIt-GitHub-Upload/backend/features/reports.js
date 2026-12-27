// Lost and found reports: create, save drafts, edit, submit, and delete.
import { closeClaims } from './claims.js';
import { normalize } from '../helpers/matching.js';
import { photoField } from '../helpers/photos.js';
import { now, publicItem, note, requireVerified, findItem, uid } from '../helpers/records.js';
import { fail, clean, required, incidentDate } from '../helpers/validation.js';

// Shared constants, security helpers, and validation rules.
export const categories = [
    'Electronics', 'Bags', 'Books', 'Stationery', 'Clothing', 'ID cards', 'Keys', 'Other'
];
// Fair-use limits for one student.
const MAX_DRAFTS = 20, MAX_OPEN_REPORTS = 100;
export function fields(body, draft = false) {
    const type = body.type;
    if (![
        'lost', 'found'
    ].includes(type))
        fail(400, 'Invalid report type.');
    const x = {
        type, name: clean(body.name, 120), category: clean(body.category, 40), location: clean(body.location, 150), date: clean(body.date, 50), description: clean(body.description, 2000), privateDetail: clean(body.privateDetail, 1000)
    };
    if (!draft) {
        required(x.name, 'Enter item name.');
        if (!categories.includes(x.category))
            fail(400, 'Select a category.');
        required(x.location, 'Enter location.');
        incidentDate(x.date);
        required(x.description, 'Enter a description.');
    }
    return x;
}
// A student's own reports.
export function reports({ id, body, method }, d, u) {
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
            requireVerified(u);
        if (old && draft && old.status !== 'Draft')
            fail(409, 'Only drafts can be saved as drafts.');
        const f = {
            ...fields(body, draft), photoId: photoField(body, u.id, old?.photoId)
        };
        const own = d.items.filter(i => i.owner === u.id && i.id !== id);
        if (draft && !old && own.filter(i => i.status === 'Draft').length >= MAX_DRAFTS)
            fail(409, `You already have ${MAX_DRAFTS} drafts. Submit or delete one first.`);
        if (!draft && own.filter(i => ['Pending', 'Published'].includes(i.status)).length >= MAX_OPEN_REPORTS)
            fail(409, `You already have ${MAX_OPEN_REPORTS} open reports.`);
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
            note(d, u.id, `${x.name}: report submitted for review`, 'item/' + x.id);
        return {
            ...publicItem(x), mine: true
        };
    }
}
