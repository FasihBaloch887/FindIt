// Lost/found report forms, browse listings, saved drafts, and item details.
import React from 'react';
import { Actions, Badge, Button, Card, Field, ItemList, Workspace } from '../components/UI';
import { api } from '../api';
export const categories = [
    'Electronics', 'Bags', 'Books', 'Stationery', 'Clothing', 'ID cards', 'Keys', 'Other'
];
export const blankReport = type => ({
    type, name: '', category: '', location: '', date: '', description: '', privateDetail: '', photo: ''
});
export class ReportForm extends React.Component {
    constructor(props) {
        super(props);
        this.state = {
            form: {
                ...blankReport(props.type), ...props.draft
            }, maxDate: new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16), busy: false, error: ''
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
            }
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
        const f = this.state.form;
        if (f.id && f.status !== 'Draft')
            return;
        if (!f.name && !f.description && !f.location && !f.category && !f.photo && !f.date)
            return;
        this.autoPromise = api('reports' + (f.id ? '/' + f.id : ''), f.id ? 'PATCH' : 'POST', {
            ...f, draft: true
        });
        try {
            const saved = await this.autoPromise;
            if (!this.gone)
                this.setState(s => ({
                    form: {
                        ...s.form, id: saved.id, status: 'Draft'
                    }, draftMessage: 'Draft saved to your account.'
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
            if (![
                'image/jpeg', 'image/png', 'image/webp'
            ].includes(file.type))
                throw new Error('Select a JPG, PNG or WebP image.');
            if (file.size > 15 * 1024 * 1024)
                throw new Error('Select an image smaller than 15 MB.');
            const url = URL.createObjectURL(file);
            try {
                const im = new Image();
                im.src = url;
                await im.decode();
                const scale = Math.min(1, 640 / Math.max(im.width, im.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(im.width * scale));
                canvas.height = Math.max(1, Math.round(im.height * scale));
                canvas.getContext('2d').drawImage(im, 0, 0, canvas.width, canvas.height);
                this.change('photo', canvas.toDataURL('image/jpeg', .65));
                this.setState({
                    error: ''
                });
            }
            finally {
                URL.revokeObjectURL(url);
            }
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
                    ...f, draft
                });
            }
            catch (e) {
                if (e.status !== 409 || !e.message.includes('duplicate') || !window.confirm(e.message + ' Continue anyway?'))
                    throw e;
                await api('reports' + (f.id ? '/' + f.id : ''), f.id ? 'PATCH' : 'POST', {
                    ...f, draft, allowDuplicate: true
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
        const { type, go } = this.props;
        const { form: f, busy, error } = this.state;
        const lost = type === 'lost';
        const submit = () => document.getElementById('report-form').requestSubmit();
        return <Workspace description={`Item name • Category • ${lost ? 'Last seen location' : 'Found at location'} • Date & time ${type} • Description • ${lost ? 'Upload photos (optional).' : 'Upload item photo. Avoid revealing private identifying details.'}`} actions={<><Button disabled={busy} onClick={submit}>Submit {type} report</Button>{(!f.id || f.status === 'Draft') && <Button disabled={busy} onClick={() => this.save(true)}>Save draft</Button>}<Button onClick={() => go('reports')}>Cancel</Button></>}><Card className="form-card"><form id="report-form" onSubmit={e => {
            e.preventDefault();
            this.save(false);
        }}>{error && <p className="error" role="alert">{error}</p>}{this.state.draftMessage && <p className="draft-message">{this.state.draftMessage}</p>}<Field label="Item name" placeholder="Enter item name" required value={f.name} onChange={e => this.change('name', e.target.value)} maxLength={120}/><Field label="Category"><select required value={f.category} onChange={e => this.change('category', e.target.value)}><option value="">Select category</option>{categories.map(c => <option key={c}>{c}</option>)}</select></Field><Field label={lost ? 'Last seen location' : 'Found at location'} placeholder="Building, room or campus area" required value={f.location} onChange={e => this.change('location', e.target.value)}/><Field label="Date & time (Pakistan time)" type="datetime-local" max={this.state.maxDate} required value={f.date} onChange={e => this.change('date', e.target.value)}/><Field label="Description"><textarea required value={f.description} placeholder="Public description; do not include private identifiers" maxLength={2000} onChange={e => this.change('description', e.target.value)}/></Field>{!lost && <Field label="Private identifying details (admin only)"><textarea value={f.privateDetail || ''} onChange={e => this.change('privateDetail', e.target.value)} placeholder="Unique mark or detail not shown publicly" maxLength={1000}/></Field>}<label className="upload">＋ Add item photo (optional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={this.photo}/></label>{f.photo && <div className="photo-preview"><img src={f.photo} alt="Item photo preview"/><button type="button" className="text-button" onClick={() => this.change('photo', '')}>Remove photo</button></div>}<Button type="submit" disabled={busy}>Submit {type} report</Button></form></Card></Workspace>;
    }
}
export function Browse({ items, search, category, filterOpen, filterType, setCategory, setFilterType, toggleFilter, go, view }) {
    const filtered = items.filter(x => (!category || x.category === category) && (!filterType || x.type === filterType) && [
        x.name, x.detailName, x.location, x.category, x.description
    ].join(' ').toLowerCase().includes(search.toLowerCase()));
    return <Workspace description="Search published campus reports by name, location, category or item type." actions={<><Button disabled={!filtered.length} onClick={() => view(filtered[0])}>View item details</Button><Button onClick={toggleFilter}>Filters</Button><Button onClick={() => go('lost')}>Report item</Button></>}>{filterOpen && <Card className="filters"><Field label="Category"><select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select></Field><Field label="Item type"><select value={filterType} onChange={e => setFilterType(e.target.value)}><option value="">All items</option><option value="lost">Lost</option><option value="found">Found</option></select></Field><Button onClick={() => {
        setCategory('');
        setFilterType('');
    }}>Clear filters</Button></Card>}<ItemList items={filtered} onView={view}/></Workspace>;
}
export function MyReports({ items, go, view }) {
    const total = items.length, pending = items.filter(x => x.status === 'Pending').length, resolved = items.filter(x => x.status === 'Resolved').length;
    return <Workspace description={`Total reports ${String(total).padStart(2, '0')} • Under review ${String(pending).padStart(2, '0')} • Resolved ${String(resolved).padStart(2, '0')}. View and manage your saved reports.`} actions={<><Button disabled={!items.length} onClick={() => view(items[0])}>View report</Button><Button onClick={() => go('lost')}>New report</Button><Button onClick={() => go('dashboard')}>Back to dashboard</Button></>}><ItemList items={items} onView={view}/></Workspace>;
}
export function ItemDetail({ item: x, go, claim, remove, edit }) {
    if (!x)
        return <p>Loading item…</p>;
    const claimable = x.type === 'found' && !x.mine && x.status === 'Published';
    return <Workspace description={`${x.description} Category: ${x.category}. ${x.type === 'found' ? 'Ownership will be verified by campus admin.' : ''}`} actions={<>{claimable && <Button onClick={() => claim(x)}>Submit ownership claim</Button>}{x.mine && [
        'Draft', 'Pending', 'Rejected', 'Published'
    ].includes(x.status) && <Button onClick={() => edit(x)}>Edit report</Button>}{x.mine && x.status === 'Draft' && <Button onClick={() => remove(x)}>Delete draft</Button>}<Button onClick={() => go(x.mine ? 'reports' : 'browse')}>Back to {x.mine ? 'reports' : 'browse'}</Button></>}><Card className="detail-card"><Badge>{x.type === 'found' ? 'FOUND ITEM' : 'LOST ITEM'}</Badge><h2>{x.detailName || x.name || 'Untitled draft'}</h2><p>{x.detailLocation || x.location}</p><p>{x.description}</p>{x.photo && <img className="item-photo" src={x.photo} alt={x.name}/>} {claimable && <Button onClick={() => claim(x)}>This is mine — submit claim</Button>}{x.mine && <Badge>{x.status}</Badge>}</Card></Workspace>;
}
