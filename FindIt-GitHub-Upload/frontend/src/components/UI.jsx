// Reusable visual components shared by all frontend pages.
import React from 'react';
export function Button({ children, onClick, type = 'button', disabled = false, variant = '', ...rest }) {
    return <button type={type} disabled={disabled} onClick={onClick} className={'button ' + variant} {...rest}>{children}</button>;
}
export function Actions({ children }) {
    return <div className="actions">{children}</div>;
}
export function Card({ children, className = '', ...rest }) {
    return <section className={'card ' + className} {...rest}>{children}</section>;
}
export function Badge({ children }) {
    const v = String(children).toLowerCase();
    return <span className={'badge ' + (/pending|review|action|unverified/.test(v) ? 'amber' : /published|found|verified|approved|resolved/.test(v) ? 'green' : /rejected|cancelled/.test(v) ? 'red' : 'purple')}>{children}</span>;
}
export function Field({ label, children, ...props }) {
    return <label className="field"><span>{label}</span>{children || <input {...props}/>}</label>;
}
export function Workspace({ admin = false, description, actions, children }) {
    return <><Badge>{admin ? 'ADMIN WORKSPACE' : 'STUDENT WORKSPACE'}</Badge><p className="description">{description}</p>{actions && <Actions>{actions}</Actions>}{children}</>;
}
export const fmtDate = x => x.date ? new Date(x.date + ':00+05:00').toLocaleString('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi'
}) : 'Draft';
export function ItemList({ items, onView, selected, onSelect }) {
    return <Card className="item-list">{items.length ? items.map(x => <div key={x.id} className={'item-row ' + (selected === x.id ? 'selected' : '')} onClick={() => onSelect && onSelect(x.id)}><div className="item-text"><strong>{x.name || 'Untitled draft'}{x.location ? ' · ' + x.location : ''}</strong><small>{fmtDate(x)}</small></div><Badge>{x.status}</Badge><button className="text-button" onClick={e => {
        e.stopPropagation();
        onView(x);
    }}>View →</button></div>) : <p className="empty">No items found.</p>}</Card>;
}
