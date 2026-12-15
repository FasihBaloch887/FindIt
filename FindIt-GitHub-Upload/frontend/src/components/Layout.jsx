// Shared header, sidebar navigation, and responsive workspace layout.
import React from 'react';
import { Button } from './UI';
const links = [
    [
        '⌂', 'Dashboard', 'dashboard'
    ], [
        '⌕', 'Browse Items', 'browse'
    ], [
        '↗', 'Report Lost', 'lost'
    ], [
        '＋', 'Report Found', 'found'
    ], [
        '▤', 'My Reports', 'reports'
    ], [
        '✓', 'My Claims', 'claims'
    ], [
        '♧', 'Notifications', 'profile'
    ], [
        '◉', 'Profile', 'profile'
    ], [
        '↔', 'Collections', 'handovers'
    ]
];
export function Layout({ children, title, subtitle, user, go, route, sidebar, toggle, search, onSearch, reportOpen, toggleReport, logout, unread }) {
    return <><header className="header"><button className="square menu" onClick={toggle} aria-label="Open menu">☰</button><div className="heading"><h1>{title}</h1><p>{subtitle}</p></div><div className="header-right">{user?.role === 'student' && <form className="search" onSubmit={e => {
        e.preventDefault();
        go('browse');
    }}><span>⌕</span><input aria-label="Search FindIt" value={search} placeholder="Search FindIt..." onChange={e => {
        onSearch(e.target.value);
        if (route !== 'browse')
            go('browse');
    }}/></form>}{user?.role === 'student' && <div className="report-wrap"><Button onClick={toggleReport}>＋ Report</Button>{reportOpen && <div className="dropdown"><button onClick={() => go('lost')}>Report a lost item</button><button onClick={() => go('found')}>Report a found item</button></div>}</div>}<button className="avatar" title={user ? 'Profile' : 'Sign in'} onClick={() => go(user ? 'profile' : 'login')}>{user?.role === 'admin' ? 'A' : user?.name?.[0] || 'F'}</button></div></header>{sidebar && <><button className="scrim" onClick={toggle} aria-label="Close menu"/><aside className="sidebar"><div className="brand"><div className="logo">F</div><div><strong>FindIt</strong><small>CAMPUS COMMUNITY</small></div><button className="square close" onClick={toggle} aria-label="Close sidebar">×</button></div><div className="workspace-label">WORKSPACE</div><nav>{(user?.role === 'admin' ? [
        [
            '⌂', 'Admin dashboard', 'admin'
        ], [
            '▤', 'Manage reports', 'manage/reports'
        ], [
            '✓', 'Manage claims', 'manage/claims'
        ], [
            '◉', 'Manage students', 'manage/students'
        ], [
            '≡', 'Audit logs', 'manage/audit'
        ], [
            '↔', 'Collections', 'handovers'
        ], [
            '♧', 'Notifications', 'profile'
        ]
    ] : user ? links : [
        [
            '⌂', 'Home', 'home'
        ], [
            '◉', 'Sign in', 'login'
        ], [
            '＋', 'Register', 'register'
        ]
    ]).map(([icon, label, key], i) => <button key={i} onClick={() => go(key)} className={route === key ? 'active' : ''}><span>{icon}</span>{label}{label === 'Notifications' && unread > 0 && <small className="count">{unread}</small>}</button>)}</nav><div className="help"><strong>Need help?</strong><p>Contact campus support</p></div>{user && <button className="text-button logout" onClick={logout}>Sign out</button>}</aside></>}<main>{children}</main></>;
}
