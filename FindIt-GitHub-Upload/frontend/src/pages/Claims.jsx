// Student claim verification and finder/owner collection screens.
import React from 'react';
import { Badge, Button, Card, Field, Workspace } from '../components/UI';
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
        return <Card className="claim-card"><Badge>Handover completed</Badge><p>{c.item.name} returned successfully.</p></Card>;
    if (c.status !== 'Approved')
        return null;
    return <Card className="claim-card collection-box"><h2>Collection · {c.item.name}</h2><Badge>Approved · Awaiting collection</Badge><p>Agree to a collection method with the other student.</p>{error && <p className="error">{error}</p>}<p>Your choice: {c.methodVotes?.[side] || 'Not selected'} · Other student's choice: {c.methodVotes?.[other] || 'Not selected'}</p><div className="actions"><Button disabled={busy || c.deposited || c.confirmations?.owner || c.confirmations?.finder} onClick={() => act('Choose', {
        method: 'direct'
    })}>Direct collection</Button>{c.officeEnabled && <Button disabled={busy || c.deposited || c.confirmations?.owner || c.confirmations?.finder} onClick={() => act('Choose', {
        method: 'office'
    })}>Campus office</Button>}</div>{c.method === 'direct' && <><p>Both students must agree to share their phone number privately before contact is revealed.</p><Button disabled={busy || c.confirmations?.owner || c.confirmations?.finder} onClick={() => act('Consent', {
        consent: !c.consents?.[side]
    })}>{c.consents?.[side] ? 'Withdraw contact consent' : 'Agree to share phone number'}</Button>{c.partnerContact ? <><p>Contact: {c.partnerContact}</p><div className="actions"><a className="button" href={'tel:' + c.partnerContact}>Call</a><a className="button" href={'https://wa.me/' + c.partnerContact.replace(/\D/g, '')} target="_blank" rel="noreferrer">WhatsApp</a></div><p>Meet in a safe public campus location. Only confirm after the physical exchange.</p><Button disabled={busy || c.confirmations?.[side]} onClick={() => {
        if (window.confirm('Confirm the physical exchange has taken place?'))
            act('Confirm');
    }}>{c.confirmations?.[side] ? 'Your confirmation recorded' : side === 'owner' ? 'Confirm item received' : 'Confirm item handed over'}</Button><p>{c.confirmations?.[other] ? 'Other student has confirmed.' : 'Awaiting other student confirmation.'}</p></> : <p>Waiting for both students to grant contact consent. Add your number in Profile if needed.</p>}</>}{c.method === 'office' && <><p>{c.deposited ? 'Campus office has recorded the item deposit.' : 'Finder: deposit the item at the authorized office. Administrator must confirm receipt.'}</p>{side === 'owner' && c.deposited && <><p>Show your university ID or collection code to the authorized administrator.</p>{c.collectionCode ? <><div className="otp-code">{c.collectionCode}</div><small>Expires {new Date(c.codeExpires).toLocaleString('en-GB', {
        timeZone: 'Asia/Karachi'
    })} PKT</small></> : <p>Code unavailable or expired. Generate a new code or use manual ID verification.</p>}<Button disabled={busy} onClick={() => act('Regenerate')}>Regenerate collection code</Button></>}</>}</Card>;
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
            await api('claims/' + this.props.claim.id, 'PATCH', this.state);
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
        return <><div className="actions"><Button disabled={!editable || busy} onClick={() => document.getElementById('claim-form').requestSubmit()}>Submit verification</Button><Button disabled={!editable || busy} onClick={this.cancel}>Cancel claim</Button>{c.item.status !== 'Deleted' && <Button onClick={() => view(c.item)}>View item</Button>}</div><Card className="claim-card"><Badge>{c.status.toUpperCase()}</Badge><h2>Claim #{c.id} · {c.item.name}</h2><form id="claim-form" onSubmit={this.submit}>{error && <p className="error">{error}</p>}<Field label="Unique identifying detail"><textarea required disabled={!editable} value={detail} onChange={e => this.setState({
            detail: e.target.value
        })} placeholder="Describe a private identifying mark"/></Field><Field label="Link your lost report (optional)"><select disabled={!editable} value={lostId} onChange={e => this.setState({
            lostId: e.target.value
        })}><option value="">No linked lost report</option>{reports.filter(x => x.type === 'lost' && (x.status === 'Published' || x.id === lostId)).map(x => <option value={x.id} key={x.id}>{x.name} · {x.id}</option>)}</select></Field><Field label="Preferred meeting or pickup location"><select required disabled={!editable} value={pickup} onChange={e => this.setState({
            pickup: e.target.value
        })}><option value="">Select campus location</option>{[
            'Main Library', 'Student Affairs Office', 'Campus Security Desk', 'Cafeteria'
        ].map(x => <option key={x}>{x}</option>)}</select></Field><Button type="submit" disabled={!editable || busy}>Submit verification</Button></form>{c.reason && <p>Admin decision: {c.reason}</p>}</Card><Collection claim={c} refresh={refresh}/></>;
    }
}
export function Claims({ claims, reports = [], selected, choose, go, view, refresh }) {
    const c = claims.find(x => x.id === selected) || claims[0];
    const count = s => String(claims.filter(x => x.status === s).length).padStart(2, '0');
    return <Workspace description={`Submitted claims ${String(claims.length).padStart(2, '0')} • Awaiting review ${count('Awaiting review')} • Approved ${count('Approved')}. Select a claim to verify ownership and track collection.`}>{claims.length > 1 && <Field label="Select claim"><select value={c.id} onChange={e => choose(e.target.value)}>{claims.map(x => <option key={x.id} value={x.id}>{x.id} · {x.item.name} · {x.status}</option>)}</select></Field>}{c ? <ClaimForm key={c.id + ':' + c.status} claim={c} reports={reports} view={view} refresh={refresh}/> : <><Button onClick={() => go('browse')}>Browse items</Button><Card className="claim-card empty">No claims yet. Open a found item to submit a claim.</Card></>}</Workspace>;
}
export function Collections({ rows, refresh }) {
    return <Workspace description="Approved claims for items you found. Agree on collection method and confirm actual handover.">{rows.length ? rows.map(c => <Collection key={c.id} claim={c} refresh={refresh}/>) : <Card className="claim-card empty">No approved collections yet.</Card>}</Workspace>;
}
