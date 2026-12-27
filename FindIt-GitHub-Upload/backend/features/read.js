// All GET requests: the data shown on each page. Nothing is changed here.
import { officeEnabled, active, claimView } from './claims.js';
import { now, publicUser, publicItem, requireVerified, requireAdmin, visible, findItem } from '../helpers/records.js';
import { currentUser } from '../helpers/security.js';
import { fail, campusTime } from '../helpers/validation.js';

// Returns the data for one address.
export async function read({ resource, id, token }, store) {
    if (resource === 'health')
        return {
            ok: true
        };
    if (resource === 'time')
        return {
            now: now(), campusTime: campusTime()
        };
    const d = await store.read();
    // Public: the support number that the administrator chose to publish.
    if (resource === 'support')
        return {
            whatsapp: d.settings?.whatsapp || '', email: d.settings?.email || ''
        };
    const u = currentUser(d, token);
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
        if (x.owner !== u.id)
            requireVerified(u);
        return {
            ...publicItem(x), photo: x.photoId ? await store.getPhoto(x.photoId) : x.photo || '', ...(x.owner === u.id || u.role === 'admin' ? {
                privateDetail: x.privateDetail
            } : {}), mine: x.owner === u.id
        };
    }
    if (resource === 'items') {
        requireVerified(u);
        return d.items.filter(x => x.status === 'Published').map(x => ({
            ...publicItem(x), mine: x.owner === u.id
        }));
    }
    if (resource === 'photos' && id) {
        const x = d.items.find(x => x.photoId === id && x.status !== 'Deleted' && visible(x, u, d)) || fail(404, 'Photo not found.');
        if (x.owner !== u.id)
            requireVerified(u);
        return {
            photo: await store.getPhoto(id)
        };
    }
    if (resource === 'reports')
        return d.items.filter(x => x.owner === u.id && x.status !== 'Deleted').map(x => ({
            ...publicItem(x), privateDetail: x.privateDetail, mine: true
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
        requireAdmin(u);
        if (id === 'students')
            return d.users.filter(x => x.role === 'student').map(publicUser);
        if (id === 'claims')
            return d.claims.map(c => claimView(d, c, u));
        if (id === 'reports')
            return d.items.filter(x => ![
                'Draft', 'Deleted'
            ].includes(x.status));
        if (id === 'audit')
            return d.audit.slice(0, 200);
        if (id === 'stats')
            return {
                total: d.items.filter(x => ![
                    'Draft', 'Deleted'
                ].includes(x.status)).length, pending: d.items.filter(x => x.status === 'Pending').length, open: d.claims.filter(active).length, returned: d.items.filter(x => x.status === 'Resolved').length, unverified: d.users.filter(x => x.role === 'student' && !x.verified && !x.suspended).length
            };
    }
    fail(404, 'Endpoint not found.');
}
