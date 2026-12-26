// Student claim verification and finder/owner collection screens.
import React from 'react';
import { Badge, Button, Card, Empty, Field, WhatsAppIcon } from '../components/UI';
import { api } from '../api';
export function Collection({ claim: c, refresh }) {
    const [busy, setBusy] = React.useState(false), [error, setError] = React.useState('');
    const act = async (decision, extra = {}) => {
        if (busy)
            return;
        setBusy(true);
        setError('');
        try {
            await api('handovers/' + c.id, 'PATCH', {
                decision, ...extra
            });
            refresh('Collection updated.');
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setBusy(false);
        }
    };
    const side = c.side, other = side === 'owner' ? 'finder' : 'owner';
    if (c.status === 'Handover completed')
        return <Card className="claim-card"><Badge>Handover completed</Badge><h2>{c.item.name}</h2><p>This item was returned successfully.</p></Card>;
    if (c.status !== 'Approved')
        return null;
    const mine = c.confirmations?.[side], theirs = c.confirmations?.[other];
    const started = c.deposited || mine || theirs;
    const methodName = value => value === 'direct' ? 'Direct collection' : value === 'office' ? 'Campus office' : 'Not selected yet';
    return <Card className="claim-card collection-box">
        <Badge>Awaiting collection</Badge>
        <h2>Collect: {c.item.name}</h2>
        {error && <p className="error" role="alert">{error}</p>}
        <section>
            <h3>1. Choose a method together</h3>
            <p>You: <strong>{methodName(c.methodVotes?.[side])}</strong> · Other student: <strong>{methodName(c.methodVotes?.[other])}</strong></p>
            <div className="actions">
                <Button variant={c.methodVotes?.[side] === 'direct' ? '' : 'secondary'} disabled={busy || started} onClick={() => act('Choose', {
                    method: 'direct'
                })}>Meet directly</Button>
                {c.officeEnabled && <Button variant={c.methodVotes?.[side] === 'office' ? '' : 'secondary'} disabled={busy || started} onClick={() => act('Choose', {
                    method: 'office'
                })}>Campus office</Button>}
            </div>
        </section>
        {c.method === 'direct' && <>
            <section>
                <h3>2. Share WhatsApp numbers</h3>
                {c.partnerContact ? <>
                    <p>Contact the other student and meet in a public place on campus. Number: <strong>{c.partnerContact}</strong></p>
                    <div className="actions">
                        <a className="button whatsapp" href={`https://wa.me/${c.partnerContact.replace(/\D/g, '')}?text=${encodeURIComponent(`Assalam o alaikum, this is about "${c.item.name}" on FindIt (${c.id}). When and where can we meet on campus?`)}`} target="_blank" rel="noreferrer"><WhatsAppIcon/>WhatsApp</a>
                        <a className="button secondary" href={'tel:' + c.partnerContact}>Call</a>
                    </div>
                </> : <p>{c.consents?.[side] ? 'You agreed. Waiting for the other student to agree.' : 'WhatsApp numbers appear only after both students agree. Add your number in Profile first.'}</p>}
                {!started && <Button variant="secondary" disabled={busy} onClick={() => act('Consent', {
                    consent: !c.consents?.[side]
                })}>{c.consents?.[side] ? 'Stop sharing my number' : 'Agree to share my number'}</Button>}
            </section>
            {c.partnerContact && <section>
                <h3>3. Confirm the handover</h3>
                <p>{mine ? 'You confirmed. Waiting for the other student.' : theirs ? 'The other student confirmed. Please confirm too.' : 'Confirm only after the item has changed hands.'}</p>
                {mine ? <Button variant="secondary" disabled={busy} onClick={() => act('Undo')}>Undo my confirmation</Button> : <Button disabled={busy} onClick={() => {
                    if (window.confirm('Has the item really been handed over?'))
                        act('Confirm');
                }}>{side === 'owner' ? 'I received the item' : 'I handed over the item'}</Button>}
            </section>}
        </>}
        {c.method === 'office' && <section>
            <h3>2. Collect from the campus office</h3>
            <p>{c.deposited ? 'The campus office has received the item.' : 'The finder takes the item to the campus office. The administrator then records it.'}</p>
            {side === 'owner' && c.deposited && <>
                {c.collectionCode ? <>
                    <p>Show this code or your university ID at the office:</p>
                    <div className="otp-code">{c.collectionCode}</div>
                    <small>Valid until {new Date(c.codeExpires).toLocaleString('en-GB', {
                        timeZone: 'Asia/Karachi'
                    })} (Pakistan time)</small>
                </> : <p>Your code has expired. Create a new one or show your university ID.</p>}
                <Button variant="secondary" disabled={busy} onClick={() => act('Regenerate')}>Create a new code</Button>
            </>}
        </section>}
        <p className="info">Problem with the other student? The administrator can complete or cancel this collection.</p>
    </Card>;
}
export class ClaimForm extends React.Component {
    constructor(p) {
        super(p);
        this.state = {
            detail: p.claim.detail || '', pickup: p.claim.pickup || '', lostId: p.claim.lostId || '', busy: false, error: ''
        };
    }
    submit = async (e) => {
        e.preventDefault();
        if (this.state.busy)
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            await api('claims/' + this.props.claim.id, 'PATCH', {
                detail: this.state.detail, pickup: this.state.pickup, lostId: this.state.lostId
            });
            this.props.refresh('Verification submitted for review.');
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
    cancel = async () => {
        if (!window.confirm('Cancel this ownership claim?'))
            return;
        try {
            await api('claims/' + this.props.claim.id, 'DELETE');
            this.props.refresh('Claim cancelled.');
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
    };
    render() {
        const { claim: c, view, reports, refresh } = this.props;
        const { detail, pickup, lostId, busy, error } = this.state;
        const editable = [
            'Pending verification', 'Awaiting review'
        ].includes(c.status);
        return <>
            <Collection claim={c} refresh={refresh}/>
            <Card className="claim-card">
                <div className="card-head"><h2>{c.item.name}</h2><Badge>{c.status}</Badge></div>
                <p>Claim {c.id}{c.reason && <> · Administrator’s note: {c.reason}</>}</p>
                <form onSubmit={this.submit}>
                    {error && <p className="error" role="alert">{error}</p>}
                    <Field label="Private identifying detail" hint="Only you and the administrator can see this.">
                        <textarea required disabled={!editable} value={detail} maxLength={1000} onChange={e => this.setState({
                            detail: e.target.value
                        })} placeholder="Something only the owner knows: a mark, sticker, or contents"/>
                    </Field>
                    <Field label="Link your lost report (optional)">
                        <select disabled={!editable} value={lostId} onChange={e => this.setState({
                            lostId: e.target.value
                        })}>
                            <option value="">No linked lost report</option>
                            {reports.filter(x => x.type === 'lost' && (x.status === 'Published' || x.id === lostId)).map(x => <option value={x.id} key={x.id}>{x.name} · {x.id}</option>)}
                        </select>
                    </Field>
                    <Field label="Preferred pickup place">
                        <select required disabled={!editable} value={pickup} onChange={e => this.setState({
                            pickup: e.target.value
                        })}>
                            <option value="">Select a place</option>
                            {['Main Library', 'Student Affairs Office', 'Campus Security Desk', 'Cafeteria'].map(x => <option key={x}>{x}</option>)}
                        </select>
                    </Field>
                    <div className="actions">
                        {editable && <Button type="submit" disabled={busy}>{c.status === 'Awaiting review' ? 'Update proof' : 'Submit proof'}</Button>}
                        {c.item.status !== 'Deleted' && <Button variant="secondary" onClick={() => view(c.item)}>View item</Button>}
                        {editable && <Button variant="danger" disabled={busy} onClick={this.cancel}>Cancel claim</Button>}
                    </div>
                </form>
            </Card>
        </>;
    }
}
export function Claims({ claims, reports = [], selected, choose, go, view, refresh }) {
    const c = claims.find(x => x.id === selected) || claims[0];
    if (!c)
        return <Card><Empty icon="check" title="No claims yet">
            <p>Open a found item and select “This is mine”.</p>
            <Button onClick={() => go('browse')}>Browse items</Button>
        </Empty></Card>;
    return <div className="split">
        <Card className="list">
            {claims.map(x => <button key={x.id} className={'list-row ' + (x.id === c.id ? 'selected' : '')} onClick={() => choose(x.id)}>
                <span><strong>{x.item.name}</strong><small>{x.id}</small></span><Badge>{x.status}</Badge>
            </button>)}
        </Card>
        <div className="stack"><ClaimForm key={c.id + ':' + c.status} claim={c} reports={reports} view={view} refresh={refresh}/></div>
    </div>;
}
export function Collections({ rows, refresh }) {
    return rows.length ? <div className="stack narrow">{rows.map(c => <Collection key={c.id} claim={c} refresh={refresh}/>)}</div> : <Card>
        <Empty icon="swap" title="No collections yet"><p>When a claim for an item you found is approved, you arrange the handover here.</p></Empty>
    </Card>;
}
