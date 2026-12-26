// Admin overview and management of students, reports, claims, and audit history.
import React from 'react';
import { Badge, Button, Card, Empty, Field, Icon } from '../components/UI';
import { api } from '../api';
import { compressPhoto } from '../photo';
import { categories } from './Reports';
import { refreshSupport, useSupport } from '../support';
// The administrator's public contact, shown on the Help page and behind the green WhatsApp button.
function SupportSettings({ notice }) {
    const support = useSupport();
    const [form, setForm] = React.useState(null), [error, setError] = React.useState('');
    const value = form || support;
    const save = async (e) => {
        e.preventDefault();
        try {
            await api('admin/settings', 'PATCH', value);
            setForm(null);
            setError('');
            await refreshSupport();
            notice('Support contact saved.');
        }
        catch (e) {
            setError(e.message);
        }
    };
    const set = key => e => setForm({
        ...value, [key]: e.target.value
    });
    return <Card className="form-card">
        <h2>Support contact</h2>
        <p className="description">Everyone who opens the site can see this. Leave it empty to hide it.</p>
        <form onSubmit={save}>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="field-row">
                <Field label="Admin WhatsApp number" type="tel" placeholder="03XXXXXXXXX" value={value.whatsapp} onChange={set('whatsapp')}/>
                <Field label="Support email" type="email" value={value.email} onChange={set('email')}/>
            </div>
            <Button type="submit">Save contact</Button>
        </form>
    </Card>;
}
export function AdminOverview({ stats = {}, go, notice }) {
    const cards = [
        [stats.pending, 'Reports to review', 'reports/pending', 'list', true],
        [stats.open, 'Open claims', 'claims', 'check', true],
        [stats.unverified, 'Students to verify', 'students/unverified', 'users', true],
        [stats.total, 'All reports', 'reports', 'search'],
        [stats.returned, 'Items returned', 'reports/resolved', 'swap']
    ];
    return <><div className="stats">
        {cards.map(([value = 0, label, target, icon, action]) => <button className="card stat" key={label} onClick={() => go('manage/' + target)}>
            <span className="step-icon"><Icon name={icon} size={22}/></span>
            <span><strong>{value}</strong><span>{label}</span>{action && value > 0 && <Badge>Needs action</Badge>}</span>
        </button>)}
    </div><SupportSettings notice={notice}/></>;
}
const blank = {
    name: '', type: 'found', category: '', location: '', date: '', description: '', privateDetail: '', photo: ''
};
const PAGE_SIZE = 10;
const statusOf = r => r.status || (r.archived ? 'Archived' : r.suspended ? 'Suspended' : r.verified ? 'Verified' : 'Unverified');
const typeFilter = value => ['lost', 'found'].includes(value) ? value : '';
const confirmText = {
    Delete: 'Delete or archive this record?', Reject: 'Reject this record?', Reopen: 'Reopen this completed report?', Suspend: 'Suspend this student and sign them out?', Reconsider: 'Send this claim back for review?', ManualHandover: 'Complete the handover after checking the ID card?', CompleteCollection: 'Mark this collection as completed? Check with both students first.', CancelCollection: 'Cancel this collection and publish the item again?', RecoveryCode: 'Create a new recovery code? Check the student ID card first. The old code stops working.', Pending: 'Move this report back to review? Open claims will be closed.'
};
export class Manage extends React.Component {
    state = {
        rows: [], students: [], selected: '', query: '', statusFilter: typeFilter(this.props.filter) ? '' : this.props.filter.charAt(0).toUpperCase() + this.props.filter.slice(1), editing: null, issuedCode: '', loaded: false, error: '', busy: false, reason: '', code: '', page: 0, record: null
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
            this.setState({
                rows, loaded: true
            });
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
    };
    // Opens one record. The buttons always act on the record whose details are visible.
    select = r => {
        this.setState({
            selected: r.id, record: null, editing: null, reason: '', code: '', error: '', issuedCode: ''
        });
        if (this.props.mode === 'reports')
            api('items/' + r.id).then(record => {
                if (this.state.selected === r.id)
                    this.setState({
                        record
                    });
            }).catch(e => this.setState({
                error: e.message
            }));
    };
    filterList = change => this.setState({
        ...change, page: 0, selected: '', record: null, editing: null, reason: '', issuedCode: ''
    });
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
        if (confirmText[decision] && !window.confirm(confirmText[decision]))
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            const mode = this.props.mode;
            const result = await api('admin/' + mode + (decision === 'Create' ? '' : '/' + record.id), decision === 'Create' ? 'POST' : decision === 'Delete' && mode === 'reports' ? 'DELETE' : 'PATCH', {
                decision, reason, ...extra
            });
            this.setState({
                editing: null, record: null, reason: '', code: '', selected: '', issuedCode: result.recoveryCode || ''
            });
            await this.load();
            this.props.notice(decision === 'Create' ? 'Report created. Approve it to publish it.' : 'Saved.');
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
                }, savedPhoto: x.photo, record: null, error: ''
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
            this.change('photo', await compressPhoto(file));
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
    };
    saveEdit = e => {
        e.preventDefault();
        const { editing, savedPhoto } = this.state;
        const { photo, ...form } = editing;
        // Send the photo only when it changed.
        this.perform(editing.id ? 'Edit' : 'Create', editing, photo === savedPhoto ? form : editing);
    };
    renderEditor() {
        const { editing, busy, reason, students, error } = this.state;
        const input = (key, label, props = {}) => <Field label={label} required value={editing[key] || ''} onChange={e => this.change(key, e.target.value)} {...props}/>;
        const report = this.props.mode === 'reports';
        return <form onSubmit={this.saveEdit}>
            <h2>{editing.id ? 'Edit ' + (report ? 'report' : 'student') : 'Create report'}</h2>
            {error && <p role="alert" className="error">{error}</p>}
            {input('name', 'Name')}
            {!report && <>
                {input('email', 'University email', {
                    type: 'email'
                })}
                {input('studentId', 'Student ID')}
                {input('contact', 'Phone')}
            </>}
            {report && <>
                {!editing.id && <Field label="Report owner">
                    <select value={editing.ownerId || ''} onChange={e => this.change('ownerId', e.target.value)}>
                        <option value="">Admin account</option>
                        {students.filter(s => !s.suspended).map(s => <option key={s.id} value={s.id}>{s.name} · {s.studentId}</option>)}
                    </select>
                </Field>}
                <div className="field-row">
                    <Field label="Type">
                        <select value={editing.type} onChange={e => this.change('type', e.target.value)}>
                            <option value="lost">Lost</option>
                            <option value="found">Found</option>
                        </select>
                    </Field>
                    <Field label="Category">
                        <select required value={editing.category} onChange={e => this.change('category', e.target.value)}>
                            <option value="">Select category</option>
                            {categories.map(c => <option key={c}>{c}</option>)}
                        </select>
                    </Field>
                </div>
                {input('location', 'Location')}
                {input('date', 'Date & time (Pakistan time)', {
                    type: 'datetime-local', max: new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16)
                })}
                <Field label="Public description"><textarea required value={editing.description || ''} onChange={e => this.change('description', e.target.value)}/></Field>
                <Field label="Private identifying details"><textarea value={editing.privateDetail || ''} onChange={e => this.change('privateDetail', e.target.value)}/></Field>
                <label className="upload"><Icon name="image"/>{editing.photo ? 'Change photo' : 'Add a photo (optional)'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={this.photo}/></label>
                {editing.photo && <div className="photo-preview"><img src={editing.photo} alt="Item preview"/><button type="button" className="text-button" onClick={() => this.change('photo', '')}>Remove photo</button></div>}
            </>}
            {this.renderReason(reason)}
            <div className="actions">
                <Button type="submit" disabled={busy}>Save</Button>
                <Button variant="ghost" onClick={() => this.setState({
                    editing: null, error: ''
                })}>Cancel</Button>
            </div>
        </form>;
    }
    renderReason(reason) {
        return <Field label="Reason (saved in the audit log)" required value={reason} placeholder="Why are you making this change?" onChange={e => this.setState({
            reason: e.target.value
        })}/>;
    }
    renderFacts(r) {
        const { mode } = this.props, { record } = this.state;
        const facts = mode === 'reports' ? [
            ['Type', r.type === 'found' ? 'Found' : 'Lost'], ['Category', r.category], ['Location', r.location], ['Description', r.description], ['Private details', r.privateDetail || 'None']
        ] : mode === 'claims' ? [
            ['Claimant', r.student], ['Finder', r.finder], ['Owner’s proof', r.detail || 'Not submitted yet'], ['Finder’s private details', r.privateDetail || 'Not supplied'], ['Collection', r.method === 'direct' ? 'Direct' : r.method === 'office' ? 'Campus office' : 'Not agreed yet'], ['Pickup place', r.pickup || '—'], ['Office deposit', r.deposited ? 'Received' : 'No'], ['Owner confirmed', r.confirmations?.owner ? 'Yes' : 'No'], ['Finder confirmed', r.confirmations?.finder ? 'Yes' : 'No']
        ] : mode === 'students' ? [
            ['Email', r.email], ['Student ID', r.studentId], ['Phone', r.contact || 'No phone'], ['Email code', r.emailVerified ? 'Confirmed' : 'Not confirmed']
        ] : [
            ['Record', r.recordId], ['Reason', r.reason || '—'], ['Time', new Date(r.createdAt).toLocaleString('en-GB', {
                timeZone: 'Asia/Karachi'
            })]
        ];
        return <>
            {mode === 'reports' && record?.photo && <img className="record-photo" src={record.photo} alt={r.name}/>}
            <dl className="facts">{facts.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
        </>;
    }
    // Only the actions that are allowed for the current status are shown.
    renderActions(r) {
        const { mode } = this.props, { busy, code } = this.state;
        const button = (label, decision, variant = 'secondary', extra) => <Button key={decision} variant={variant} disabled={busy} onClick={() => this.perform(decision, r, extra)}>{label}</Button>;
        const edit = <Button key="edit" variant="secondary" disabled={busy} onClick={() => this.startEdit(r)}>Edit</Button>;
        const status = statusOf(r);
        if (mode === 'reports') {
            if (status === 'Resolved')
                return button('Reopen', 'Reopen');
            if (status === 'Awaiting Collection')
                return <p className="info">This item has an approved claim. Manage it from the Claims page.</p>;
            return <>
                {status !== 'Published' && button('Approve & publish', 'Approve', '')}
                {status !== 'Rejected' && button('Reject', 'Reject')}
                {status !== 'Pending' && button('Back to review', 'Pending')}
                {edit}
                {button('Delete', 'Delete', 'danger')}
            </>;
        }
        if (mode === 'students')
            return status === 'Archived' ? <p className="info">This account is archived.</p> : <>
                {!r.suspended && (r.verified ? button('Remove verification', 'Unverify') : button('Verify student', 'Verify', ''))}
                {edit}
                {!r.suspended && button('New recovery code', 'RecoveryCode')}
                {r.suspended ? button('Restore', 'Restore', '') : button('Suspend', 'Suspend')}
                {button('Archive', 'Delete', 'danger')}
            </>;
        const started = r.deposited || r.confirmations?.owner || r.confirmations?.finder;
        if (status === 'Approved')
            return <>
                {r.method === 'office' && !r.deposited && button('Item received at office', 'Deposit', '')}
                {r.method === 'office' && r.deposited && <>
                    <Field label="Owner’s collection code" inputMode="numeric" value={code} onChange={e => this.setState({
                        code: e.target.value
                    })}/>
                    <Button disabled={busy || !/^\d{6}$/.test(code)} onClick={() => this.perform('VerifyCode', r, {
                        code
                    })}>Verify code & hand over</Button>
                    {button('ID card checked, hand over', 'ManualHandover')}
                </>}
                {started ? <>
                    {!r.deposited && button('Complete collection', 'CompleteCollection')}
                    {button('Cancel collection', 'CancelCollection', 'danger')}
                </> : <>{button('Back to review', 'Reconsider')}{button('Reject', 'Reject', 'danger')}</>}
            </>;
        return <>
            {['Awaiting review', 'Rejected'].includes(status) && r.detail && button('Approve claim', 'Approve', '')}
            {status === 'Rejected' && button('Back to review', 'Reconsider')}
            {['Pending verification', 'Awaiting review'].includes(status) && button('Reject', 'Reject', 'danger')}
        </>;
    }
    render() {
        const { mode, filter, go } = this.props;
        const { rows, selected, query, statusFilter, editing, error, reason, page, issuedCode, loaded } = this.state;
        const type = typeFilter(filter);
        const list = rows.filter(r => (!type || r.type === type) && (!statusFilter || statusOf(r) === statusFilter) && (!query || [
            r.name, r.email, r.studentId, r.location, r.category, r.item?.name, r.student, r.id, r.recordId, r.decision, r.reason
        ].join(' ').toLowerCase().includes(query.toLowerCase())));
        const current = list.find(r => r.id === selected);
        const canAct = current && mode !== 'audit' && !(mode === 'claims' && ['Handover completed', 'Cancelled', 'Archived'].includes(current.status));
        const tabs = [
            ['All reports', 'reports'], ['Lost', 'reports/lost'], ['Found', 'reports/found'], ['Claims', 'claims'], ['Students', 'students'], ['Audit log', 'audit']
        ];
        const active = mode + (type ? '/' + type : '');
        return <>
            <div className="toolbar">
                <div className="tabs">{tabs.map(([label, target]) => <button key={target} className={active === target ? 'active' : ''} onClick={() => go('manage/' + target)}>{label}</button>)}</div>
                {mode === 'reports' && <Button onClick={() => this.setState({
                    editing: {
                        ...blank
                    }, savedPhoto: undefined, selected: '', record: null, reason: '', error: ''
                })}><Icon name="plus" size={18}/>Create report</Button>}
            </div>
            <div className="toolbar">
                <input className="grow" type="search" aria-label="Search records" placeholder="Search by name, ID, email or location" value={query} onChange={e => this.filterList({
                    query: e.target.value
                })}/>
                {mode !== 'audit' && <select aria-label="Status" value={statusFilter} onChange={e => this.filterList({
                    statusFilter: e.target.value
                })}>
                    <option value="">All statuses</option>
                    {[...new Set([...rows.map(statusOf), ...(statusFilter ? [statusFilter] : [])])].map(s => <option key={s}>{s}</option>)}
                </select>}
            </div>
            {issuedCode && <Card className="recovery">
                <strong>Give this recovery code to the student. It is shown only once.</strong>
                <code>{issuedCode}</code>
                <Button variant="secondary" onClick={() => this.setState({
                    issuedCode: ''
                })}>Done</Button>
            </Card>}
            <div className="split">
                <Card className="list">
                    {list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(r => <button key={r.id} className={'list-row ' + (r.id === selected ? 'selected' : '')} onClick={() => this.select(r)}>
                        <span><strong>{r.name || r.item?.name || r.decision}</strong><small>{mode === 'audit' ? r.recordId : [r.location || r.email || r.student, r.studentId || r.id].filter(Boolean).join(' · ')}</small></span>
                        {mode !== 'audit' && <Badge>{statusOf(r)}</Badge>}
                    </button>)}
                    {!list.length && <Empty title={loaded ? 'No records found' : 'Loading…'}/>}
                    {list.length > PAGE_SIZE && <div className="pager">
                        <Button variant="ghost" disabled={page === 0} onClick={() => this.setState({
                            page: page - 1
                        })}>Previous</Button>
                        <small>Page {page + 1} of {Math.ceil(list.length / PAGE_SIZE)}</small>
                        <Button variant="ghost" disabled={(page + 1) * PAGE_SIZE >= list.length} onClick={() => this.setState({
                            page: page + 1
                        })}>Next</Button>
                    </div>}
                </Card>
                <Card className="record">
                    {editing ? this.renderEditor() : current ? <>
                        <div className="card-head"><h2>{current.name || current.item?.name || current.decision}</h2>{mode !== 'audit' && <Badge>{statusOf(current)}</Badge>}</div>
                        {mode !== 'audit' && <small>{mode === 'students' ? current.studentId : current.id}</small>}
                        {this.renderFacts(current)}
                        {error && <p role="alert" className="error">{error}</p>}
                        {canAct && <>{this.renderReason(reason)}<div className="actions">{this.renderActions(current)}</div></>}
                    </> : <>{error && <p role="alert" className="error">{error}</p>}<Empty icon="list" title="Select a record"><p>Its details and actions will appear here.</p></Empty></>}
                </Card>
            </div>
        </>;
    }
}
