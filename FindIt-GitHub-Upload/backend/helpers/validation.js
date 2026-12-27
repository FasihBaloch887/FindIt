// Input checks shared by every feature. fail() stops a request with an error message.

export const fail = (status, message, wrongSecret = false) => {
    throw Object.assign(new Error(message), {
        status, wrongSecret
    });
};
export const clean = (v, max = 500) => typeof v === 'string' ? v.trim().slice(0, max) : '';
export const required = (v, msg) => {
    if (!v)
        fail(400, msg);
    return v;
};
export const emailValid = e => {
    const domain = e.split('@')[1];
    return /^[^\s@]+@[^\s@]+$/.test(e) && (process.env.UOL_EMAIL_DOMAINS || 'uol.edu.pk,student.uol.edu.pk').split(',').map(x => x.trim().toLowerCase()).includes(domain);
};
export const passValid = p => typeof p === 'string' && p.length >= 8 && p.length <= 128 && /[a-z]/i.test(p) && /\d/.test(p);
export const phone = v => {
    let s = clean(v, 30).replace(/[\s()-]/g, '');
    if (/^03\d{9}$/.test(s))
        s = '+92' + s.slice(1);
    if (!/^\+[1-9]\d{7,14}$/.test(s))
        fail(400, 'Enter a valid phone number (03XXXXXXXXX or international +92 format).');
    return s;
};
export const studentID = v => required(clean(v, 40).toUpperCase().replace(/\s/g, ''), 'Enter your student ID.');
// Pakistan-time date handling and report-matching helpers.
export const campusTime = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16);
export function incidentDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
        fail(400, 'Enter a valid date and time (Pakistan time).');
    const t = Date.parse(value + ':00+05:00');
    if (!Number.isFinite(t) || new Date(t + 5 * 3600000).toISOString().slice(0, 16) !== value)
        fail(400, 'Enter a real calendar date.');
    if (t > Date.now())
        fail(400, 'Lost/found date and time cannot be in the future.');
    return t;
}
