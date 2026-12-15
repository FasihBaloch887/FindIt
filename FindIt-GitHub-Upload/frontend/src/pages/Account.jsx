// Home, student/admin sign-in, registration, dashboard, and profile screens.
import React from 'react';
import { Badge, Button, Card, Field, Workspace } from '../components/UI';
import { api } from '../api';
export function Home({ go }) {
    return <Workspace description="Report lost belongings, discover found items and reconnect with what matters. Secure, simple and student-first." actions={<><Button onClick={() => go('browse')}>Explore found items</Button><Button onClick={() => go('lost')}>Report an item</Button><Button onClick={() => go('login')}>Sign in</Button></>}><div className="steps">{[
        [
            '01', 'Report it', 'Share item details', 'lost'
        ], [
            '02', 'Find a match', 'Explore campus listings', 'browse'
        ], [
            '03', 'Verify & reunite', 'Claim securely', 'claims'
        ]
    ].map(([num, title, desc, route]) => <Card key={num} className="step-card"><button onClick={() => go(route)}><b>{num}</b><h3>{title}</h3><p>{desc}</p></button></Card>)}</div></Workspace>;
}
export class AuthForm extends React.Component {
    state = {
        name: '', email: '', studentId: '', contact: '', password: '', confirmPassword: '', recoveryCode: '', remember: false, busy: false, error: ''
    };
    change = (k, v) => this.setState({
        [k]: v
    });
    submit = async (e) => {
        e.preventDefault();
        if (this.state.busy)
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            const { mode, onAuth, go, notice } = this.props;
            const result = await api('auth/' + mode, 'POST', this.state);
            if (mode === 'reset') {
                notice('Password reset successfully. Save your new recovery code: ' + result.recoveryCode);
                go('login');
            }
            else
                onAuth(result, this.state.remember);
        }
        catch (e) {
            this.setState({
                error: e.message, busy: false
            });
        }
    };
    render() {
        const { mode, go } = this.props;
        const { name, email, password, studentId, contact, confirmPassword, recoveryCode, remember, busy, error } = this.state;
        const signup = mode === 'register', reset = mode === 'reset';
        const label = signup ? 'Create account' : reset ? 'Reset password' : 'Sign in';
        return <Workspace description={signup ? 'Create your university account to report and claim items.' : reset ? 'Use your saved recovery code to choose a new password.' : 'University email • Password • Remember me • Forgot password? • New here? Create an account.'} actions={<><Button onClick={() => document.getElementById('auth-form').requestSubmit()} disabled={busy}>{label}</Button><Button onClick={() => go(signup || reset ? 'login' : 'register')}>{signup || reset ? 'Sign in' : 'Create account'}</Button><Button onClick={() => go('home')}>Back to home</Button></>}><Card className="form-card auth-card"><form id="auth-form" onSubmit={this.submit}>{error && <p className="error" role="alert">{error}</p>}{signup && <Field label="Full name" required value={name} onChange={e => this.change('name', e.target.value)} placeholder="Enter your name"/>}<Field label="University email" required type="email" value={email} onChange={e => this.change('email', e.target.value)} placeholder="name@uol.edu.pk"/>{signup && <><Field label="Student ID" required value={studentId} onChange={e => this.change('studentId', e.target.value)}/><Field label="Phone number" type="tel" required value={contact} placeholder="03XXXXXXXXX" onChange={e => this.change('contact', e.target.value)}/></>}{reset && <Field label="Recovery code" required value={recoveryCode} onChange={e => this.change('recoveryCode', e.target.value)} placeholder="Enter recovery code"/>}<Field label={reset ? 'New password' : 'Password'} required type="password" minLength={signup || reset ? 8 : undefined} value={password} onChange={e => this.change('password', e.target.value)} placeholder="Enter your password"/>{(signup || reset) && <Field label="Confirm password" required type="password" minLength={8} value={confirmPassword} onChange={e => this.change('confirmPassword', e.target.value)}/>}{!signup && !reset && <div className="login-options"><label><input type="checkbox" checked={remember} onChange={e => this.change('remember', e.target.checked)}/> Remember me</label><button className="text-button" type="button" onClick={() => go('reset')}>Forgot password?</button></div>}<Button type="submit" disabled={busy}>{label}</Button></form></Card></Workspace>;
    }
}
export function Dashboard({ go, items, claims, user }) {
    return <Workspace description="Manage your campus lost & found activity. Report a lost or found item, browse listings and track ownership claims." actions={<><Button onClick={() => go('browse')}>Browse items</Button><Button onClick={() => go('lost')}>Report lost</Button><Button onClick={() => go('found')}>Report found</Button></>}>{!user?.verified && <Card className="notice"><p>Your university account is awaiting verification. You can save drafts, but an administrator must verify your identity before you submit reports or claims.</p><Button onClick={() => go('profile')}>Open profile</Button></Card>}<div className="steps">{[
        [
            items.length, 'My reports', 'reports'
        ], [
            claims.length, 'My claims', 'claims'
        ], [
            items.filter(x => x.status === 'Resolved').length, 'Items returned', 'reports'
        ]
    ].map(([n, t, r]) => <Card className="step-card" key={t}><button onClick={() => go(r)}><h2>{n}</h2><h3>{t}</h3></button></Card>)}</div></Workspace>;
}
export class Profile extends React.Component {
    constructor(p) {
        super(p);
        this.state = {
            email: p.user.email, contact: p.user.contact || '', code: '', busy: false, error: ''
        };
    }
    save = async (e) => {
        e.preventDefault();
        if (this.state.busy)
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            const { user } = await api('profile', 'PATCH', this.state);
            this.props.update(user);
            this.props.notice('Profile saved.');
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
    emailAction = async (action) => {
        try {
            const result = await api('email/' + action, 'POST', {
                code: this.state.code
            });
            if (result.user)
                this.props.update(result.user);
            this.props.notice(action === 'request' ? 'Verification email sent.' : 'Email verified.');
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
    };
    render() {
        const { user, notes, go, mark, logout } = this.props;
        return <Workspace description={`${user.name} · ${user.role === 'admin' ? 'Admin' : 'Student'} · ${user.verified ? 'Verified' : 'Unverified'} university account. Recent notifications: ${notes.slice(0, 3).map(n => n.text).join(', ')}. Edit profile details.`} actions={<><Button onClick={() => document.getElementById('profile-form').requestSubmit()}>Save profile</Button><Button onClick={() => go(user.role === 'admin' ? 'admin' : 'dashboard')}>Dashboard</Button></>}><div className="profile-grid"><Card className="profile-card"><h2>{user.name}</h2><Badge>{user.verified ? 'Verified ' + user.role : 'Unverified account'}</Badge><form id="profile-form" onSubmit={this.save}>{this.state.error && <p className="error">{this.state.error}</p>}<Field label="University email" type="email" readOnly required value={this.state.email} onChange={e => this.setState({
            email: e.target.value
        })}/><Field label="Contact number" type="tel" placeholder="Enter contact number" value={this.state.contact} onChange={e => this.setState({
            contact: e.target.value
        })}/><Button type="submit" disabled={this.state.busy}>Save profile</Button></form>{user.role === 'student' && <div className="collection-box"><p>Student ID: {user.studentId}</p><p>Email: {user.emailVerified ? 'Verified' : 'Not verified'}</p>{!user.emailVerified && <><Button onClick={() => this.emailAction('request')}>Send email verification code</Button><Field label="Email code" value={this.state.code} onChange={e => this.setState({
            code: e.target.value
        })}/><Button onClick={() => this.emailAction('verify')}>Verify email</Button><small>If email service is unavailable, contact campus admin for identity verification.</small></>}</div>}</Card><Card className="notifications">{notes.length ? notes.map(n => <button key={n.id} className={'note ' + (!n.read ? 'unread' : '')} onClick={() => mark(n.id)}>{n.text}</button>) : <p>No notifications yet.</p>}{notes.some(n => !n.read) && <button className="text-button" onClick={() => mark('all')}>Mark all as read</button>}</Card></div><button className="text-button account-logout" onClick={logout}>Sign out</button></Workspace>;
    }
}
