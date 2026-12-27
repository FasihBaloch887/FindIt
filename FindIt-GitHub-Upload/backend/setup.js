// First start: creates the administrator, and demo data on a local computer.
import { now, uid } from './helpers/records.js';
import { passwordHash } from './helpers/security.js';
import { clean, emailValid, passValid, campusTime } from './helpers/validation.js';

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
                id, name, category, location, status, date, type: 'found', owner: 'finder-demo', description: `${name} found at ${location}.`, photoId: '', privateDetail: 'Demo identifying detail', createdAt: now()
            });
    });
}
