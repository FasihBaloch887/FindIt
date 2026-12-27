// Compares lost and found reports and notifies both owners about a possible match.
import { note } from './records.js';
import { clean } from './validation.js';

export const normalize = s => clean(s, 2000).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const similarity = (a, b) => {
    const x = new Set(normalize(a).split(' ').filter(Boolean)), y = new Set(normalize(b).split(' ').filter(Boolean));
    if (!x.size || !y.size)
        return 0;
    return [
        ...x
    ].filter(v => y.has(v)).length / new Set([
        ...x, ...y
    ]).size;
};
export function matchScore(a, b) {
    if (a.category !== b.category || a.type === b.type)
        return 0;
    const days = Math.abs(Date.parse(a.date + ':00+05:00') - Date.parse(b.date + ':00+05:00')) / 86400000;
    return Math.round(25 + 30 * similarity(a.name, b.name) + 20 * similarity(a.location, b.location) + 15 * similarity(a.description, b.description) + (days <= 1 ? 10 : days <= 7 ? 5 : 0));
}
export function publishMatches(d, x) {
    if (x.status !== 'Published')
        return;
    for (const other of d.items.filter(i => i.id !== x.id && i.owner !== x.owner && i.status === 'Published')) {
        const score = matchScore(x, other);
        if (score < 70)
            continue;
        const key = [
            x.id, other.id
        ].sort().join(':');
        d.matches ??= [];
        if (d.matches.includes(key))
            continue;
        d.matches.push(key);
        note(d, x.owner, `Possible match (${score}%): ${other.name} · ${other.id}`, 'item/' + other.id);
        note(d, other.owner, `Possible match (${score}%): ${x.name} · ${x.id}`, 'item/' + x.id);
    }
}
