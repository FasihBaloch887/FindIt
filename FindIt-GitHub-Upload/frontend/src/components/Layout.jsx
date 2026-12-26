// Shared page frame: public top bar, signed-in sidebar, header and footer.
import React from 'react';
import { Button, Icon, WhatsAppIcon } from './UI';
import { supportLink, useSupport } from '../support';

const studentLinks = [
    ['home', 'Dashboard', 'dashboard'],
    ['search', 'Browse items', 'browse'],
    ['lost', 'Report lost', 'lost'],
    ['found', 'Report found', 'found'],
    ['list', 'My reports', 'reports'],
    ['check', 'My claims', 'claims'],
    ['swap', 'Collections', 'handovers'],
    ['bell', 'Notifications', 'profile'],
    ['help', 'Help & support', 'help']
];
const adminLinks = [
    ['home', 'Admin dashboard', 'admin'],
    ['list', 'Manage reports', 'manage/reports'],
    ['check', 'Manage claims', 'manage/claims'],
    ['users', 'Manage students', 'manage/students'],
    ['clock', 'Audit log', 'manage/audit'],
    ['swap', 'Collections', 'handovers'],
    ['bell', 'Notifications', 'profile'],
    ['help', 'Help & support', 'help']
];
function Brand({ go }) {
    return <button className="brand" onClick={() => go('home')} aria-label="FindIt home">
        <span className="logo"><Icon name="search" size={19}/></span>
        <span><strong>FindIt</strong><small>Campus lost &amp; found</small></span>
    </button>;
}
function WhatsAppFloat() {
    const link = supportLink(useSupport());
    return link ? <a className="whatsapp-float" href={link} target="_blank" rel="noreferrer" aria-label="WhatsApp support"><WhatsAppIcon size={28}/></a> : null;
}
function PublicLayout({ go, route, messages, children }) {
    return <div className="public">
        <header className="public-header">
            <Brand go={go}/>
            <nav>
                <button className={'text-button ' + (route === 'help' ? 'active' : '')} onClick={() => go('help')}>Help</button>
                {route !== 'login' && <Button variant="secondary" onClick={() => go('login')}>Sign in</Button>}
                {route !== 'register' && <Button onClick={() => go('register')}>Create account</Button>}
            </nav>
        </header>
        <main>{messages}{children}</main>
        <footer>FindIt · Campus Lost &amp; Found System</footer>
        <WhatsAppFloat/>
    </div>;
}
export function Layout(props) {
    const { children, messages, title, subtitle, user, go, route, fullRoute, sidebar, toggle, search, onSearch, logout, unread } = props;
    if (!user)
        return <PublicLayout go={go} route={route} messages={messages}>
            {!['home', 'login', 'register', 'reset'].includes(route) && <div className="heading"><h1>{title}</h1><p>{subtitle}</p></div>}
            {children}
        </PublicLayout>;
    const student = user.role === 'student';
    const links = student ? studentLinks : adminLinks;
    return <div className="shell">
        {sidebar && <button className="scrim" onClick={toggle} aria-label="Close menu"/>}
        <aside className={'sidebar ' + (sidebar ? 'open' : '')}>
            <Brand go={go}/>
            <nav aria-label="Main">
                {links.map(([icon, label, target]) => <button key={target} onClick={() => go(target)} className={fullRoute === target || route === target || (target === 'manage/reports' && fullRoute.startsWith(target)) ? 'active' : ''}>
                    <Icon name={icon}/>
                    <span>{label}</span>
                    {icon === 'bell' && unread > 0 && <small className="count">{unread}</small>}
                </button>)}
            </nav>
            <div className="sidebar-user">
                <span className="avatar">{user.name?.[0] || 'U'}</span>
                <span><strong>{user.name}</strong><small>{student ? user.studentId : 'Administrator'}</small></span>
                <button className="square" onClick={logout} aria-label="Sign out" title="Sign out"><Icon name="logout" size={18}/></button>
            </div>
        </aside>
        <div className="workspace">
            <header className="header">
                <button className="square menu" onClick={toggle} aria-label="Open menu"><Icon name="menu"/></button>
                <div className="heading"><h1>{title}</h1><p>{subtitle}</p></div>
                {student && user.verified && <form className="search" onSubmit={e => {
                    e.preventDefault();
                    go('browse');
                }}>
                    <Icon name="search" size={18}/>
                    <input aria-label="Search items" value={search} placeholder="Search items…" onChange={e => {
                        onSearch(e.target.value);
                        if (route !== 'browse')
                            go('browse');
                    }}/>
                </form>}
                <button className="square bell" onClick={() => go('profile')} aria-label={`Notifications, ${unread} unread`}>
                    <Icon name="bell"/>{unread > 0 && <i/>}
                </button>
            </header>
            <main>{messages}{children}</main>
        </div>
        {student && <WhatsAppFloat/>}
    </div>;
}
