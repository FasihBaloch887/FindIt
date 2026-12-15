// Database storage adapters: in-memory tests, local JSON demo, and MongoDB Atlas.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
const empty = () => ({
    users: [], items: [], claims: [], notifications: [], sessions: [], audit: []
});
export class MemoryStore {
    constructor(data = empty()) {
        this.data = data;
        this.queue = Promise.resolve();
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
        const store = new FileStore(data);
        store.path = path;
        return store;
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
// One small transactional aggregate for a classroom application. Optimistic revision checks prevent lost updates.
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
        store.client = client;
        return store;
    }
    async read() {
        return (await this.collection.findOne({
            _id: 'findit'
        })).data;
    }
    async transact(fn) {
        for (let attempt = 0; attempt < 12; attempt++) {
            const current = await this.collection.findOne({
                _id: 'findit'
            });
            const next = structuredClone(current.data);
            const result = await fn(next);
            if (Buffer.byteLength(JSON.stringify(next), 'utf8') > 12 * 1024 * 1024)
                throw Object.assign(new Error('Classroom workspace storage limit reached. Contact administrator.'), {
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
