// Small helpers for records: IDs, public views, notifications, audit log, and access rules.
import { randomUUID } from 'node:crypto';
import { fail } from './validation.js';

// Keep these lists short so one account cannot fill the database.
const MAX_NOTIFICATIONS = 100, MAX_AUDIT = 3000;
export const now = () => new Date().toISOString(), uid = () => randomUUID();
export const publicUser = ({ id, name, email, contact, studentId, role, verified, emailVerified, suspended, deletedAt }) => ({
    id, name, email, contact, studentId, role, verified, emailVerified: !!emailVerified, suspended: !!suspended, archived: !!deletedAt
});
export const publicItem = ({ owner, privateDetail, deletedAt, ...item }) => item;
// link is an optional page (for example "item/FI-123") opened when the notification is clicked.
export const note = (d, userId, text, link = '') => {
    d.notifications.unshift({
        id: uid(), userId, text, link, read: false, createdAt: now()
    });
    const mine = d.notifications.filter(x => x.userId === userId);
    if (mine.length > MAX_NOTIFICATIONS) {
        const old = new Set(mine.slice(MAX_NOTIFICATIONS).map(x => x.id));
        d.notifications = d.notifications.filter(x => !old.has(x.id));
    }
};
export const audit = (d, u, id, decision, reason = '') => {
    d.audit.unshift({
        id: uid(), adminId: u.id, recordId: id, decision, reason, createdAt: now()
    });
    d.audit.length = Math.min(d.audit.length, MAX_AUDIT);
};
// Rules about who may see or do something.
export const requireVerified = u => {
    if (u.role !== 'admin' && !u.verified)
        fail(403, 'Your university account is awaiting administrator verification.');
};
export const requireAdmin = u => {
    if (u.role !== 'admin')
        fail(403, 'Administrator access required.');
};
export const visible = (x, u, d) => x.status === 'Draft' ? x.owner === u.id : (x.status === 'Published' || u.role === 'admin' || x.owner === u.id || d.claims.some(c => c.itemId === x.id && c.userId === u.id));
export const findStudent = email => u => u.email === email && !u.deletedAt;
export const findItem = (d, i) => d.items.find(x => x.id === i && x.status !== 'Deleted') || fail(404, 'Item not found.');
