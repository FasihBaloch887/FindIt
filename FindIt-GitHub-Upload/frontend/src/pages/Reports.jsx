// Lost/found report forms, browse listings, saved drafts, and item details.
import React from 'react';
import { Badge, Button, Card, Empty, Field, Icon, ItemCards, fmtDate } from '../components/UI';
import { api } from '../api';
import { compressPhoto } from '../photo';
export const categories = [
    'Electronics', 'Bags', 'Books', 'Stationery', 'Clothing', 'ID cards', 'Keys', 'Other'
];
export const blankReport = type => ({
    type, name: '', category: '', location: '', date: '', description: '', privateDetail: '', photo: ''
});
// A photo is sent only when it changed; otherwise the server keeps the saved one.
const payload = ({ photo, photoId, ...form }, photoChanged) => photoChanged ? {
    ...form, photo
} : form;
export class ReportForm extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            form: {
                ...blankReport(props.type), ...props.draft
            }, maxDate: new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16), busy: false, error: '', photoChanged: false
        };
    }
    componentDidMount() {
        this.syncTime();
        this.timer = setInterval(this.syncTime, 15000);
    }
    componentWillUnmount() {
        clearInterval(this.timer);
        clearTimeout(this.draftTimer);
        this.gone = true;
    }
    syncTime = async () => {
        try {
            const t = await api('time');
            this.setState({
                maxDate: t.campusTime
            });
        }
        catch {
        }
    };
    change = (key, value) => {
        this.setState(s => ({
            form: {
                ...s.form, [key]: value
            }, photoChanged: s.photoChanged || key === 'photo'
        }), () => {
            clearTimeout(this.draftTimer);
            if (!this.state.form.id || this.state.form.status === 'Draft')
                this.draftTimer = setTimeout(() => this.autoSave(), 1500);
        });
    };
    autoSave = async () => {
        if (this.gone || this.state.busy)
            return;
        if (this.autoPromise) {
            this.draftTimer = setTimeout(() => this.autoSave(), 700);
            return;
        }
        const f = this.state.form, { photoChanged } = this.state;
        if (f.id && f.status !== 'Draft')
            return;
        if (!f.name && !f.description && !f.location && !f.category && !f.photo && !f.date)
            return;
        this.autoPromise = api('reports' + (f.id ? '/' + f.id : ''), f.id ? 'PATCH' : 'POST', {
            ...payload(f, photoChanged), draft: true
        });
        try {
            const saved = await this.autoPromise;
            if (!this.gone)
                this.setState(s => ({
                    form: {
                        ...s.form, id: saved.id, status: 'Draft'
                    }, photoChanged: s.photoChanged && s.form.photo !== f.photo, draftMessage: 'Draft saved to your account.'
                }));
        }
        catch (e) {
            if (!this.gone)
                this.setState({
                    draftMessage: 'Auto-save unavailable: ' + e.message
                });
        }
        finally {
            this.autoPromise = null;
        }
    };
    photo = async (e) => {
        const file = e.target.files[0];
        if (!file)
            return;
        try {
            this.change('photo', await compressPhoto(file));
            this.setState({
                error: ''
            });
        }
        catch (err) {
            this.setState({
                error: err.message
            });
        }
    };
    save = async (draft) => {
        if (this.state.busy)
            return;
        clearTimeout(this.draftTimer);
        this.setState({
            busy: true, error: ''
        });
        try {
            let saved;
            if (this.autoPromise) {
                try {
                    saved = await this.autoPromise;
                }
                catch {
                }
            }
            const f = {
                ...this.state.form, ...(saved ? {
                    id: saved.id, status: 'Draft'
                } : {})
            };
            try {
                await api('reports' + (f.id ? '/' + f.id : ''), f.id ? 'PATCH' : 'POST', {
                    ...payload(f, this.state.photoChanged), draft
                });
            }
            catch (e) {
                if (e.status !== 409 || !e.message.includes('duplicate') || !window.confirm(e.message + ' Continue anyway?'))
                    throw e;
                await api('reports' + (f.id ? '/' + f.id : ''), f.id ? 'PATCH' : 'POST', {
                    ...payload(f, this.state.photoChanged), draft, allowDuplicate: true
                });
            }
            this.props.done(draft ? 'Draft saved.' : 'Report submitted successfully.');
        }
        catch (e) {
            this.setState({
                error: e.message, busy: false
            });
        }
    };
    render() {
        const { type, go, verified } = this.props;
        const { form: f, busy, error, draftMessage, maxDate } = this.state;
        const lost = type === 'lost', draft = !f.id || f.status === 'Draft';
        const set = key => e => this.change(key, e.target.value);
        return <Card className="form-card">
            <form onSubmit={e => {
                e.preventDefault();
                this.save(false);
            }}>
                {error && <p className="error" role="alert">{error}</p>}
                {f.status === 'Published' && <p className="info">Editing sends this report back for review and closes its open claims.</p>}
                <div className="field-row">
                    <Field label="Item name" placeholder="e.g. Blue backpack" required value={f.name} onChange={set('name')} maxLength={120}/>
                    <Field label="Category">
                        <select required value={f.category} onChange={set('category')}>
                            <option value="">Select category</option>
                            {categories.map(c => <option key={c}>{c}</option>)}
                        </select>
                    </Field>
                </div>
                <div className="field-row">
                    <Field label={lost ? 'Last seen location' : 'Found at location'} placeholder="Building, room or campus area" required value={f.location} onChange={set('location')} maxLength={150}/>
                    <Field label="Date & time (Pakistan time)" type="datetime-local" max={maxDate} required value={f.date} onChange={set('date')}/>
                </div>
                <Field label="Public description" hint="Everyone can read this. Leave out details that prove ownership.">
                    <textarea required value={f.description} placeholder="Colour, brand, size…" maxLength={2000} onChange={set('description')}/>
                </Field>
                {!lost && <Field label="Private identifying details" hint="Only you and the administrator can see this. It is used to check the owner's claim.">
                    <textarea value={f.privateDetail || ''} onChange={set('privateDetail')} placeholder="A scratch, sticker, or what is inside" maxLength={1000}/>
                </Field>}
                <label className="upload">
                    <Icon name="image"/>{f.photo ? 'Change photo' : 'Add a photo (optional)'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={this.photo}/>
                </label>
                {f.photo && <div className="photo-preview">
                    <img src={f.photo} alt="Item preview"/>
                    <button type="button" className="text-button" onClick={() => this.change('photo', '')}>Remove photo</button>
                </div>}
                <div className="actions form-actions">
                    <Button type="submit" disabled={busy || !verified} title={verified ? '' : 'Available after your account is verified'}>Submit report</Button>
                    {draft && <Button variant="secondary" disabled={busy} onClick={() => this.save(true)}>Save draft</Button>}
                    <Button variant="ghost" onClick={() => go('reports')}>Cancel</Button>
                    {draftMessage && <small className="draft-message">{draftMessage}</small>}
                </div>
                {!verified && <p className="info">You can save this as a draft and submit it after your account is verified.</p>}
            </form>
        </Card>;
    }
}
export function Browse({ items, search, category, filterType, onSearch, setCategory, setFilterType, go, view }) {
    const query = search.trim().toLowerCase();
    const filtered = items.filter(x => (!category || x.category === category) && (!filterType || x.type === filterType) && [
        x.name, x.location, x.category, x.description, x.id
    ].join(' ').toLowerCase().includes(query));
    return <>
        <div className="toolbar">
            <div className="tabs">
                {[['', 'All items'], ['lost', 'Lost'], ['found', 'Found']].map(([value, label]) => <button key={label} className={filterType === value ? 'active' : ''} onClick={() => setFilterType(value)}>{label}</button>)}
            </div>
            <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">All categories</option>
                {categories.map(c => <option key={c}>{c}</option>)}
            </select>
            <span className="result-count">{filtered.length} {filtered.length === 1 ? 'item' : 'items'}</span>
        </div>
        {filtered.length ? <ItemCards items={filtered} onView={view}/> : <Card>
            <Empty title={items.length ? 'No items match your search' : 'No items published yet'}>
                {items.length ? <Button variant="secondary" onClick={() => {
                    onSearch('');
                    setCategory('');
                    setFilterType('');
                }}>Clear search and filters</Button> : <Button onClick={() => go('lost')}>Report a lost item</Button>}
            </Empty>
        </Card>}
    </>;
}
export function MyReports({ items, go, view }) {
    const [status, setStatus] = React.useState('');
    const list = items.filter(x => !status || x.status === status);
    return <>
        <div className="toolbar">
            <div className="tabs">
                {['', ...new Set(items.map(x => x.status))].map(s => <button key={s} className={status === s ? 'active' : ''} onClick={() => setStatus(s)}>
                    {s || 'All'} ({items.filter(x => !s || x.status === s).length})
                </button>)}
            </div>
            <Button onClick={() => go('lost')}><Icon name="plus" size={18}/>Report lost</Button>
            <Button variant="secondary" onClick={() => go('found')}><Icon name="plus" size={18}/>Report found</Button>
        </div>
        {list.length ? <ItemCards items={list} onView={view} showStatus/> : <Card><Empty icon="list" title="No reports here yet"/></Card>}
    </>;
}
export function ItemDetail({ item: x, go, claim, remove, edit, admin }) {
    if (!x)
        return <p className="loading">Loading item…</p>;
    const claimable = !admin && x.type === 'found' && !x.mine && x.status === 'Published';
    const editable = x.mine && ['Draft', 'Pending', 'Rejected', 'Published'].includes(x.status);
    const back = admin ? 'manage/reports' : x.mine ? 'reports' : 'browse';
    return <>
        <button className="text-button back" onClick={() => go(back)}>← Back to {x.mine ? 'my reports' : admin ? 'reports' : 'browse'}</button>
        <Card className="detail">
            <div className="detail-photo">
                {x.photo ? <img src={x.photo} alt={x.name}/> : <span className="no-photo"><Icon name="image" size={48}/>No photo</span>}
            </div>
            <div className="detail-body">
                <div className="badges"><span className={'type-tag ' + x.type}>{x.type === 'found' ? 'Found' : 'Lost'}</span><Badge>{x.status}</Badge></div>
                <h2>{x.name || 'Untitled draft'}</h2>
                <p className="detail-text">{x.description || 'No description yet.'}</p>
                <dl className="facts">
                    <dt>Location</dt><dd>{x.location || '—'}</dd>
                    <dt>Date</dt><dd>{fmtDate(x)}</dd>
                    <dt>Category</dt><dd>{x.category || '—'}</dd>
                    <dt>Report no.</dt><dd>{x.id}</dd>
                    {x.privateDetail && <><dt>Private details</dt><dd>{x.privateDetail}</dd></>}
                </dl>
                <div className="actions">
                    {claimable && <Button onClick={() => claim(x)}>This is mine</Button>}
                    {!admin && editable && <Button onClick={() => edit(x)}>Edit report</Button>}
                    {x.mine && x.status === 'Draft' && <Button variant="danger" onClick={() => remove(x)}>Delete draft</Button>}
                </div>
                {claimable && <p className="info">You will be asked for a private detail. The administrator checks it before approving your claim.</p>}
            </div>
        </Card>
    </>;
}
