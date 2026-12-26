// Database storage adapters: in-memory tests, local JSON demo, and MongoDB Atlas.
// Every adapter offers the same functions, so backend/core.js does not know which one is in use:
//   read / transact              - users, reports, claims, notifications, sessions, audit
//   getPhoto / putPhoto / deletePhotos - one record per photo
//   attempts / hit / clearAttempts     - counters for wrong passwords (10-minute window)
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
const empty = () => ({
    users: [], items: [], claims: [], notifications: [], sessions: [], audit: []
});
const WINDOW = 10 * 60 * 1000;
// Student writes stop at 12 MB; sign-in and admin work continue to 15 MB (MongoDB's own limit is 16 MB),
// so nobody is locked out and an administrator can still clean up.
const STUDENT_LIMIT = 12 * 1024 * 1024, ESSENTIAL_LIMIT = 15 * 1024 * 1024;
// Older versions kept the photo inside the report. Move those photos out once.
export function extractPhotos(data) {
    const photos = [];
    for (const item of data.items) {
        if (typeof item.photo === 'string' && item.photo) {
            item.photoId = createHash('sha256').update(item.owner + ':' + item.photo).digest('hex');
            photos.push([item.photoId, item.photo]);
        }
        delete item.photo;
    }
    return photos;
}
export class MemoryStore {
    constructor(data = empty(), photos = []) {
        this.data = data;
        this.photos = new Map([...photos, ...extractPhotos(data)]);
        this.counters = new Map();
        this.queue = Promise.resolve();
    }
    async getPhoto(id) {
        return this.photos.get(id) || '';
    }
    async putPhoto(id, photo) {
        this.photos.set(id, photo);
    }
    async deletePhotos(ids) {
        ids.forEach(id => this.photos.delete(id));
    }
    async attempts(key) {
        const c = this.counters.get(key);
        return c && c.until > Date.now() ? c.count : 0;
    }
    async hit(key) {
        const count = await this.attempts(key) + 1;
        this.counters.set(key, {
            count, until: count === 1 ? Date.now() + WINDOW : this.counters.get(key).until
        });
        return count;
    }
    async clearAttempts(key) {
        this.counters.delete(key);
    }
    async read() {
        return structuredClone(this.data);
    }
    async transact(fn) {
        const run = this.queue.then(async () => {
            const next = structuredClone(this.data);
            const result = await fn(next);
            await this.commit(next);
            return result;
        });
        this.queue = run.catch(() => {
        });
        return run;
    }
    async commit(next) {
        this.data = next;
    }
}
export class FileStore extends MemoryStore {
    static async open(path) {
        let data;
        try {
            data = JSON.parse(await readFile(path, 'utf8'));
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            data = empty();
        }
        let photos = [];
        try {
            photos = JSON.parse(await readFile(path + '.photos', 'utf8'));
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
        }
        const store = new FileStore(data, photos);
        store.path = path;
        return store;
    }
    async savePhotos() {
        await mkdir(dirname(this.path), {
            recursive: true
        });
        await writeFile(this.path + '.photos', JSON.stringify([...this.photos]), {
            mode: 0o600
        });
    }
    async putPhoto(id, photo) {
        await super.putPhoto(id, photo);
        await this.savePhotos();
    }
    async deletePhotos(ids) {
        await super.deletePhotos(ids);
        await this.savePhotos();
    }
    async commit(next) {
        await mkdir(dirname(this.path), {
            recursive: true
        });
        await writeFile(this.path + '.tmp', JSON.stringify(next, null, 2), {
            mode: 0o600
        });
        await rename(this.path + '.tmp', this.path);
        this.data = next;
    }
}
// Text records live in one document ("workspace") that is saved with a revision check, so two people
// saving at the same moment never overwrite each other. Photos and login counters have their own collections.
export class MongoStore {
    static async open(uri, dbName) {
        const { MongoClient } = await import('mongodb');
        const client = new MongoClient(uri, {
            serverSelectionTimeoutMS: 5000
        });
        await client.connect();
        const collection = client.db(dbName).collection('workspace');
        await collection.updateOne({
            _id: 'findit'
        }, {
            $setOnInsert: {
                revision: 0, data: empty()
            }
        }, {
            upsert: true
        });
        const store = new MongoStore();
        store.collection = collection;
        store.photos = client.db(dbName).collection('photos');
        store.counters = client.db(dbName).collection('login_attempts');
        store.client = client;
        // MongoDB deletes expired counters by itself.
        await store.counters.createIndex({
            until: 1
        }, {
            expireAfterSeconds: 0
        });
        // A Vercel preview may share the live database, so only the live site changes old records.
        if (process.env.VERCEL_ENV !== 'preview')
            await store.migratePhotos();
        return store;
    }
    // Copy old inline photos to their own collection before removing them from the reports.
    async migratePhotos() {
        const old = (await this.read()).items.filter(x => 'photo' in x);
        if (!old.length)
            return;
        for (const [id, photo] of extractPhotos({
            items: old
        }))
            await this.putPhoto(id, photo);
        await this.transact(async (d) => {
            for (const [id, photo] of extractPhotos(d))
                await this.putPhoto(id, photo);
        }, true);
    }
    async getPhoto(id) {
        return (await this.photos.findOne({
            _id: id
        }))?.data || '';
    }
    async putPhoto(id, data) {
        await this.photos.updateOne({
            _id: id
        }, {
            $set: {
                data
            }
        }, {
            upsert: true
        });
    }
    async deletePhotos(ids) {
        await this.photos.deleteMany({
            _id: {
                $in: ids
            }
        });
    }
    async attempts(key) {
        const c = await this.counters.findOne({
            _id: key
        });
        return c && c.until > new Date() ? c.count : 0;
    }
    async hit(key) {
        const now = new Date(), active = {
            $gt: ['$until', now]
        };
        const c = await this.counters.findOneAndUpdate({
            _id: key
        }, [{
            $set: {
                count: {
                    $cond: [active, {
                        $add: ['$count', 1]
                    }, 1]
                }, until: {
                    $cond: [active, '$until', new Date(now.getTime() + WINDOW)]
                }
            }
        }], {
            upsert: true, returnDocument: 'after'
        });
        return c.count;
    }
    async clearAttempts(key) {
        await this.counters.deleteOne({
            _id: key
        });
    }
    async read() {
        return (await this.collection.findOne({
            _id: 'findit'
        })).data;
    }
    async transact(fn, essential = false) {
        for (let attempt = 0; attempt < 12; attempt++) {
            const current = await this.collection.findOne({
                _id: 'findit'
            });
            const next = structuredClone(current.data);
            const result = await fn(next);
            if (Buffer.byteLength(JSON.stringify(next), 'utf8') > (essential ? ESSENTIAL_LIMIT : STUDENT_LIMIT))
                throw Object.assign(new Error('Storage limit reached. Please contact the administrator.'), {
                    status: 507
                });
            const write = await this.collection.updateOne({
                _id: 'findit', revision: current.revision
            }, {
                $set: {
                    data: next
                }, $inc: {
                    revision: 1
                }
            });
            if (write.modifiedCount)
                return result;
        }
        throw Object.assign(new Error('Workspace is busy. Please retry.'), {
            status: 409
        });
    }
}
