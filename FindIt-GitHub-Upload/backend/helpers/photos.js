// Photo rules.
import { hashToken } from './security.js';
import { fail } from './validation.js';

// Photos live in their own collection; a report keeps only the photo ID.
// The ID is a hash of owner + content, so saving the same photo twice stores it once.
export const photoValid = p => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p) && p.length <= 160000;
export const photoKey = (userId, data) => hashToken(userId + ':' + data);
// Reads the photo choice from a request: undefined keeps the current photo, '' removes it.
export function photoField(body, userId, current = '') {
    if (body.photo === undefined)
        return current;
    if (!body.photo)
        return '';
    if (typeof body.photo !== 'string' || !photoValid(body.photo))
        fail(400, 'Use a compressed PNG, JPG or WebP image under 120 KB.');
    return photoKey(userId, body.photo);
}
// IDs of all photos that are used by a report.
export const usedPhotos = d => d.items.filter(x => x.status !== 'Deleted' && x.photoId).map(x => x.photoId);
