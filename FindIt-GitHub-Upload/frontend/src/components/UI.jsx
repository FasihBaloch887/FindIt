// Reusable visual components shared by all frontend pages.
import React from 'react';
import { api } from '../api';

// Simple line icons, drawn as SVG paths so no icon library is needed.
const icons = {
    home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
    lost: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.500 1.200-1.500 2.500M12 17v.01',
    found: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v8M8 12h8',
    list: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
    check: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5',
    bell: 'M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4',
    user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 3.500-6 8-6s8 2 8 6',
    users: 'M9 5a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM2 20c0-3.500 3-5 7-5s7 1.500 7 5M16 5.500a3.500 3.500 0 010 6.500M18.500 15.500c2 .7 3.500 2 3.500 4.500',
    swap: 'M4 8h15l-4-4M20 16H5l4 4',
    help: 'M4 5h16v11H9l-5 4zM9 9h6M9 12h4',
    pin: 'M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 8a2 2 0 100 4 2 2 0 000-4z',
    clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
    tag: 'M4 4h8l8 8-8 8-8-8zM8 8v.01',
    menu: 'M4 6h16M4 12h16M4 18h16',
    close: 'M6 6l12 12M18 6L6 18',
    logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
    image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9v.01',
    plus: 'M12 5v14M5 12h14'
};
export function Icon({ name, size = 20 }) {
    return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={icons[name]}/>
    </svg>;
}
export function WhatsAppIcon({ size = 20 }) {
    return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2a10 10 0 00-8.600 15L2 22l5.200-1.400A10 10 0 1012 2zm0 18a8 8 0 01-4.100-1.100l-.3-.2-3 .8.800-2.900-.2-.3A8 8 0 1112 20zm4.400-6c-.2-.1-1.400-.7-1.600-.8s-.4-.1-.5.1l-.8.900c-.1.200-.3.200-.5.100a6.500 6.500 0 01-3.200-2.800c-.2-.4.200-.4.700-1.300v-.4l-.8-1.800c-.2-.5-.4-.4-.5-.4h-.5a.9.900 0 00-.7.300 2.800 2.800 0 00-.9 2.100c0 1.200.9 2.400 1 2.600a10 10 0 003.800 3.400c1.400.6 2 .7 2.700.6a2.300 2.300 0 001.500-1.100c.2-.5.200-1 .1-1.100z"/>
    </svg>;
}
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
    const text = String(children).toLowerCase();
    const color = /pending|review|action|unverified|awaiting/.test(text) ? 'amber'
        : /rejected|cancelled|suspended|archived/.test(text) ? 'red'
            : /published|found|verified|approved|resolved|completed/.test(text) ? 'green' : 'purple';
    return <span className={'badge ' + color}>{children}</span>;
}
export function Field({ label, hint, children, ...props }) {
    return <label className="field">
        <span>{label}</span>
        {children || <input {...props}/>}
        {hint && <small>{hint}</small>}
    </label>;
}
export function Empty({ icon = 'search', title, children }) {
    return <div className="empty">
        <Icon name={icon} size={34}/>
        <strong>{title}</strong>
        {children}
    </div>;
}
export const fmtDate = x => x.date ? new Date(x.date + ':00+05:00').toLocaleString('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi'
}) : 'No date yet';

// Photos need the login token, so they are loaded through the API and remembered until the page closes.
const photoCache = new Map();
export const clearPhotoCache = () => photoCache.clear();
export function Photo({ id, alt }) {
    const [src, setSrc] = React.useState('');
    React.useEffect(() => {
        let current = true;
        setSrc('');
        if (id) {
            if (!photoCache.has(id))
                photoCache.set(id, api('photos/' + id).then(x => x.photo));
            photoCache.get(id).then(photo => current && setSrc(photo)).catch(() => photoCache.delete(id));
        }
        return () => {
            current = false;
        };
    }, [id]);
    return src ? <img src={src} alt={alt}/> : <span className="no-photo"><Icon name="image" size={30}/></span>;
}
export function ItemCards({ items, onView, showStatus = false }) {
    const [limit, setLimit] = React.useState(12);
    return <>
        <div className="item-grid">
            {items.slice(0, limit).map(x => <button key={x.id} className="item-card" onClick={() => onView(x)}>
                <span className="item-card-photo">
                    <Photo id={x.photoId} alt={x.name}/>
                    <span className={'type-tag ' + x.type}>{x.type === 'found' ? 'Found' : 'Lost'}</span>
                </span>
                <span className="item-card-body">
                    <strong>{x.name || 'Untitled draft'}</strong>
                    <span className="meta"><Icon name="pin" size={15}/>{x.location || 'No location yet'}</span>
                    <span className="meta"><Icon name="clock" size={15}/>{fmtDate(x)}</span>
                    {showStatus && <Badge>{x.status}</Badge>}
                </span>
            </button>)}
        </div>
        {items.length > limit && <Button variant="secondary" onClick={() => setLimit(limit + 12)}>Show more items</Button>}
    </>;
}
