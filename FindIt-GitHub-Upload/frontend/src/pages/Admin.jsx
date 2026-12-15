// Admin overview and management of students, reports, claims, and audit history.
import React from 'react';
import { Badge, Button, Card, ItemList, Workspace, Field } from '../components/UI';
import { api } from '../api';
const pad = n => String(n || 0).padStart(2, '0');
export function AdminOverview({ stats = {}, go }) {
    return <Workspace admin description={`Total reports ${pad(stats.total)} • Pending review ${pad(stats.pending)} • Open claims ${pad(stats.open)} • Items returned ${pad(stats.returned)}. Review queue, weekly activity and urgent ownership claims.`} actions={<><Button onClick={() => go('manage/reports')}>Manage reports</Button><Button onClick={() => go('manage/claims')}>Review claims</Button><Button onClick={() => go('manage/students')}>Students</Button></>}><div className="stats">{[
        [
            stats.total, 'All reports', 'reports'
        ], [
            stats.pending, 'Pending review', 'reports'
        ], [
            stats.open, 'Open claims', 'claims'
        ], [
            stats.returned, 'Items returned', 'reports'
        ]
    ].map(([v, t, r], i) => <Card className="stat" key={t}><button title={t} onClick={() => go('manage/' + r)}><strong>{pad(v)}</strong>{i === 1 && v > 0 && <Badge>Requires action</Badge>}</button></Card>)}</div></Workspace>;
}
const cats = [
    'Electronics', 'Bags', 'Books', 'Clothing', 'ID cards', 'Keys', 'Other'
];
const blank = {
    name: '', type: 'found', category: '', location: '', date: '', description: '', privateDetail: '', photo: ''
};
export class Manage extends React.Component {
    state = {
        rows: [], students: [], selected: '', tab: '', query: '', statusFilter: '', editing: null, error: '', busy: false, reason: '', code: '', page: 0, record: null
    };
    componentDidMount() {
        this.load();
        if (this.props.mode === 'reports')
            api('admin/students').then(students => this.setState({
                students
            })).catch(() => {
            });
        this.timer = setInterval(() => {
            if (!this.state.editing && !this.state.busy)
                this.load();
        }, 10000);
    }
    componentWillUnmount() {
        clearInterval(this.timer);
    }
    load = async () => {
        try {
            const rows = await api('admin/' + this.props.mode);
            this.setState(s => ({
                rows, selected: rows.some(r => r.id === s.selected) ? s.selected : rows[0]?.id || ''
            }));
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
    };
    select = r => {
        this.setState({
            selected: r.id, record: r, editing: null, reason: '', code: ''
        });
        if (this.props.mode === 'reports')
            api('items/' + r.id).then(x => {
                if (this.state.selected === r.id)
                    this.setState({
                        record: {
                            ...r, ...x
                        }
                    });
            }).catch(e => this.setState({
                error: e.message
            }));
    };
    perform = async (decision, record, extra = {}) => {
        if (this.state.busy)
            return;
        const reason = this.state.reason.trim();
        if (!reason) {
            this.setState({
                error: 'Enter a reason for the administrative action.'
            });
            return;
        }
        if ([
            'Delete', 'Reject', 'Reopen', 'ManualHandover', 'Suspend', 'Reconsider'
        ].includes(decision) && !window.confirm(`${decision} this record?`))
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            const mode = this.props.mode;
            await api('admin/' + mode + (decision === 'Create' ? '' : '/' + record.id), decision === 'Create' ? 'POST' : decision === 'Delete' && mode === 'reports' ? 'DELETE' : 'PATCH', {
                decision, reason, ...extra
            });
            this.setState({
                editing: null, record: null, reason: '', code: ''
            });
            await this.load();
            this.props.notice('Record updated: ' + decision);
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
        finally {
            this.setState({
                busy: false
            });
        }
    };
    startEdit = async (r) => {
        try {
            const x = this.props.mode === 'reports' ? await api('items/' + r.id) : r;
            this.setState({
                editing: {
                    ...x
                }, selected: r.id, record: null, error: ''
            });
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
    };
    change = (key, value) => this.setState(s => ({
        editing: {
            ...s.editing, [key]: value
        }
    }));
    photo = async (e) => {
        const file = e.target.files[0];
        if (!file)
            return;
        try {
            if (![
                'image/jpeg', 'image/png', 'image/webp'
            ].includes(file.type) || file.size > 15 * 1024 * 1024)
                throw new Error('Choose a JPG, PNG or WebP image under 15 MB.');
            const url = URL.createObjectURL(file);
            try {
                const img = new Image();
                img.src = url;
                await img.decode();
                const scale = Math.min(1, 640 / Math.max(img.width, img.height)), canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                this.change('photo', canvas.toDataURL('image/jpeg', .65));
            }
            finally {
                URL.revokeObjectURL(url);
            }
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
    };
    render() {
        const { mode, go } = this.props;
        const { rows, selected, tab, query, statusFilter, editing, error, busy, reason, code, page, record } = this.state;
        const status = r => r.status || (r.archived ? 'Archived' : r.suspended ? 'Suspended' : r.verified ? 'Verified' : 'Unverified');
        const list = rows.filter(r => (!tab || r.type === tab) && (!statusFilter || status(r) === statusFilter) && (!query || [
            r.name, r.email, r.studentId, r.location, r.category, r.item?.name, r.student, r.id, r.recordId, r.decision, r.reason
        ].join(' ').toLowerCase().includes(query.toLowerCase())));
        const current = list.find(r => r.id === selected) || list[0];
        const run = (decision, extra) => this.perform(decision, current, extra);
        return <Workspace admin description="Manage reports, ownership claims and university accounts. All administrative changes require a reason and are audited." actions={<><Button onClick={() => go('admin')}>Admin dashboard</Button>{mode === 'reports' && <Button onClick={() => this.setState({
            editing: {
                ...blank
            }, record: null, reason: '', error: ''
        })}>Create report</Button>}<Button onClick={this.load}>Refresh</Button></>}>
 <div className="admin-tabs">{[
            [
                'All reports', 'reports', ''
            ], [
                'Lost', 'reports', 'lost'
            ], [
                'Found', 'reports', 'found'
            ], [
                'Claims', 'claims', ''
            ], [
                'Students', 'students', ''
            ], [
                'Audit log', 'audit', ''
            ]
        ].map(([label, m, t]) => <button key={label} className={mode === m && tab === t ? 'active' : ''} onClick={() => {
            if (m !== mode)
                go('manage/' + m);
            else
                this.setState({
                    tab: t, selected: '', record: null, editing: null, page: 0, statusFilter: ''
                });
        }}>{label}</button>)}</div>
 <div className="filters"><Field label="Search records" value={query} onChange={e => this.setState({
            query: e.target.value, page: 0
        })}/>{mode !== 'audit' && <Field label="Status"><select value={statusFilter} onChange={e => this.setState({
            statusFilter: e.target.value, page: 0
        })}><option value="">All statuses</option>{[
            ...new Set(rows.map(status))
        ].map(s => <option key={s}>{s}</option>)}</select></Field>}</div>
 {error && <p role="alert" className="error">{error}</p>}<Card className="item-list">{list.length ? list.slice(page * 15, page * 15 + 15).map(r => <div key={r.id} className={'item-row ' + (r.id === current?.id ? 'selected' : '')} onClick={() => this.select(r)}><div className="item-text"><strong>{r.name || r.item?.name || r.decision} · {r.id || r.recordId}</strong><small>{r.location || r.email || r.student || r.recordId} {r.studentId || ''}</small></div>{mode !== 'audit' && <Badge>{status(r)}</Badge>}<button className="text-button" onClick={e => {
            e.stopPropagation();
            this.select(r);
        }}>View →</button></div>) : <p>No records found.</p>}</Card><div className="actions"><Button disabled={page === 0} onClick={() => this.setState({
            page: page - 1
        })}>Previous</Button><small>{list.length} records · Page {page + 1}</small><Button disabled={(page + 1) * 15 >= list.length} onClick={() => this.setState({
            page: page + 1
        })}>Next</Button></div>
 {editing ? <Card className="detail-card admin-record"><h2>{editing.id ? 'Edit record' : 'Create report'}</h2><form onSubmit={e => {
            e.preventDefault();
            this.perform(editing.id ? 'Edit' : 'Create', editing, editing);
        }}><Field label="Name" required value={editing.name || ''} onChange={e => this.change('name', e.target.value)}/>{mode === 'students' ? <><Field label="University email" type="email" required value={editing.email || ''} onChange={e => this.change('email', e.target.value)}/><Field label="Student ID" required value={editing.studentId || ''} onChange={e => this.change('studentId', e.target.value)}/><Field label="Phone" required value={editing.contact || ''} onChange={e => this.change('contact', e.target.value)}/></> : <>{!editing.id && <Field label="Report owner"><select value={editing.ownerId || ''} onChange={e => this.change('ownerId', e.target.value)}><option value="">Admin account</option>{this.state.students.filter(s => !s.suspended).map(s => <option key={s.id} value={s.id}>{s.name} · {s.studentId}</option>)}</select></Field>}<Field label="Type"><select value={editing.type} onChange={e => this.change('type', e.target.value)}><option value="lost">Lost</option><option value="found">Found</option></select></Field><Field label="Category"><select required value={editing.category} onChange={e => this.change('category', e.target.value)}><option value="">Select category</option>{cats.map(c => <option key={c}>{c}</option>)}</select></Field><Field label="Location" required value={editing.location || ''} onChange={e => this.change('location', e.target.value)}/><Field label="Incident date and time (PKT)" type="datetime-local" max={new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16)} required value={editing.date || ''} onChange={e => this.change('date', e.target.value)}/><Field label="Public description"><textarea required value={editing.description || ''} onChange={e => this.change('description', e.target.value)}/></Field><Field label="Private identifying details"><textarea value={editing.privateDetail || ''} onChange={e => this.change('privateDetail', e.target.value)}/></Field><label className="upload">Change item photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={this.photo}/></label>{editing.photo && <><img className="item-photo" src={editing.photo} alt="Item"/><Button onClick={() => this.change('photo', '')}>Remove photo</Button></>}</>}<Field label="Reason" required value={reason} onChange={e => this.setState({
            reason: e.target.value
        })}/><div className="actions"><Button type="submit" disabled={busy}>Save changes</Button><Button onClick={() => this.setState({
            editing: null
        })}>Cancel</Button></div></form></Card> : current && <Card className="detail-card admin-record"><h2>{current.name || current.item?.name || current.recordId}</h2><p>{current.id} · {status(current)}</p>{(record?.description || current.description) && <p>{record?.description || current.description}</p>}{record?.photo && <img className="item-photo" src={record.photo} alt="Item"/>}{mode === 'reports' && <p>Private details: {record?.privateDetail || current.privateDetail || 'None'}</p>}{mode === 'claims' && <><p>Claimant: {current.student} · Finder: {current.finder}</p><p>Private owner proof: {current.detail || 'Not submitted'}</p><p>Finder's private details: {current.privateDetail || 'Not supplied'}</p><p>Collection: {current.method || 'Not agreed'} · Pickup: {current.pickup}</p><p>Deposited: {current.deposited ? 'Yes' : 'No'}</p><p>Owner confirmed: {current.confirmations?.owner ? 'Yes' : 'No'} · Finder confirmed: {current.confirmations?.finder ? 'Yes' : 'No'}</p></>}{mode === 'students' && <p>{current.email} · {current.studentId} · {current.contact || 'No phone'} · Email {current.emailVerified ? 'verified' : 'not verified'}</p>}{mode === 'audit' ? <><p>{current.decision}: {current.reason || '—'}</p><p>{new Date(current.createdAt).toLocaleString('en-GB', {
            timeZone: 'Asia/Karachi'
        })}</p></> : <><Field label="Reason for change" required value={reason} onChange={e => this.setState({
            reason: e.target.value
        })}/><div className="actions">{mode === 'reports' && <><Button disabled={busy || current.status === 'Resolved' || current.status === 'Awaiting Collection'} onClick={() => this.startEdit(current)}>Edit</Button><Button disabled={busy || current.status === 'Resolved'} onClick={() => run('Delete')}>Delete</Button>{![
            'Draft', 'Resolved'
        ].includes(current.status) && <><Button disabled={busy || current.status === 'Published'} onClick={() => run('Approve')}>Approve</Button><Button disabled={busy || current.status === 'Rejected'} onClick={() => run('Reject')}>Reject</Button><Button disabled={busy || current.status === 'Pending'} onClick={() => run('Pending')}>Pending review</Button></>}{current.status === 'Resolved' && <Button disabled={busy} onClick={() => run('Reopen')}>Reopen</Button>}</>}{mode === 'students' && <><Button disabled={busy} onClick={() => this.startEdit(current)}>Edit student</Button><Button disabled={busy || current.verified} onClick={() => run('Verify')}>Verify</Button><Button disabled={busy || !current.verified} onClick={() => run('Unverify')}>Unverify</Button><Button disabled={busy || current.archived} onClick={() => run(current.suspended ? 'Restore' : 'Suspend')}>{current.suspended ? 'Restore' : 'Suspend'}</Button><Button disabled={busy || current.archived} onClick={() => run('Delete')}>Archive account</Button></>}{mode === 'claims' && <><Button disabled={busy || ![
            'Awaiting review', 'Rejected'
        ].includes(current.status) || !current.detail} onClick={() => run('Approve')}>Approve</Button><Button disabled={busy || ![
            'Pending verification', 'Awaiting review', 'Approved'
        ].includes(current.status)} onClick={() => run('Reject')}>Reject</Button><Button disabled={busy || ![
            'Approved', 'Rejected'
        ].includes(current.status)} onClick={() => run('Reconsider')}>Reconsider</Button>{current.status === 'Approved' && current.method === 'office' && <>{!current.deposited ? <Button disabled={busy} onClick={() => run('Deposit')}>Confirm office deposit</Button> : <><Field label="Owner collection code" value={code} onChange={e => this.setState({
            code: e.target.value
        })}/><Button disabled={busy || !/^\d{6}$/.test(code)} onClick={() => run('VerifyCode', {
            code
        })}>Verify code and confirm handover</Button><Button disabled={busy} onClick={() => run('ManualHandover')}>Manual ID check and handover</Button></>}</>}</>}</div></>}</Card>}
 </Workspace>;
    }
}
