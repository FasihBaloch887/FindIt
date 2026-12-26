// Landing page, sign-in, registration, dashboard, and profile screens.
import React from 'react';
import { Badge, Button, Card, Empty, Field, Icon, ItemCards } from '../components/UI';
import { api } from '../api';

const steps = [
    ['lost', 'Report it', 'Describe the item, where and when it was lost or found, and add a photo.'],
    ['search', 'Get matched', 'FindIt compares lost and found reports and notifies both students.'],
    ['check', 'Verify & collect', 'The administrator checks the proof, then both students confirm the handover.']
];
export function Home({ go }) {
    return <>
        <section className="hero">
            <div>
                <span className="eyebrow">For university students</span>
                <h1>Lost something on campus? Let’s get it back.</h1>
                <p>Report lost and found items in one place, get matched automatically, and collect your belongings safely.</p>
                <div className="actions">
                    <Button onClick={() => go('lost')}>I lost something</Button>
                    <Button variant="secondary" onClick={() => go('found')}>I found something</Button>
                </div>
            </div>
            <div className="hero-art" aria-hidden="true">
                <div className="hero-ticket"><span className="type-tag lost">Lost</span><strong>Blue backpack</strong><small>Main Library</small></div>
                <div className="hero-match"><Icon name="swap" size={22}/> Possible match</div>
                <div className="hero-ticket"><span className="type-tag found">Found</span><strong>Blue backpack</strong><small>Library, 1st floor</small></div>
            </div>
        </section>
        <section className="how">
            <h2>How it works</h2>
            <div className="steps">
                {steps.map(([icon, title, text], i) => <Card key={title}>
                    <span className="step-icon"><Icon name={icon} size={22}/></span>
                    <h3>{i + 1}. {title}</h3>
                    <p>{text}</p>
                </Card>)}
            </div>
        </section>
    </>;
}
const authText = {
    login: ['Welcome back', 'Sign in with your university account.', 'Sign in'],
    register: ['Create your account', 'One account per student. An administrator verifies it before you can view or claim items.', 'Create account'],
    reset: ['Reset your password', 'Enter the recovery code you saved when you registered.', 'Reset password']
};
export class AuthForm extends React.Component {
    state = {
        name: '', email: '', studentId: '', contact: '', password: '', confirmPassword: '', recoveryCode: '', remember: false, busy: false, error: ''
    };
    input = (key, label, props = {}) => <Field label={label} required value={this.state[key]} onChange={e => this.setState({
        [key]: e.target.value
    })} {...props}/>;
    submit = async (e) => {
        e.preventDefault();
        if (this.state.busy)
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            const { mode, onAuth, onReset } = this.props;
            const { busy, error, ...form } = this.state;
            const result = await api('auth/' + mode, 'POST', form);
            if (mode === 'reset')
                onReset(result.recoveryCode);
            else
                onAuth(result, form.remember);
        }
        catch (e) {
            this.setState({
                error: e.message, busy: false
            });
        }
    };
    render() {
        const { mode, go } = this.props;
        const { remember, busy, error } = this.state;
        const login = mode === 'login', signup = mode === 'register', reset = mode === 'reset';
        const [title, text, label] = authText[mode];
        return <Card className="auth-card">
            <h1>{title}</h1>
            <p className="description">{text}</p>
            <form onSubmit={this.submit}>
                {error && <p className="error" role="alert">{error}</p>}
                {signup && this.input('name', 'Full name', {
                    autoComplete: 'name'
                })}
                {this.input('email', 'University email', {
                    type: 'email', placeholder: 'name@uol.edu.pk', autoComplete: 'username'
                })}
                {signup && <div className="field-row">
                    {this.input('studentId', 'Student ID')}
                    {this.input('contact', 'WhatsApp number', {
                        type: 'tel', placeholder: '03XXXXXXXXX', autoComplete: 'tel'
                    })}
                </div>}
                {reset && this.input('recoveryCode', 'Recovery code')}
                {this.input('password', reset ? 'New password' : 'Password', {
                    type: 'password', minLength: login ? undefined : 8, autoComplete: login ? 'current-password' : 'new-password', hint: login ? '' : 'At least 8 characters with a letter and a number.'
                })}
                {!login && this.input('confirmPassword', 'Confirm password', {
                    type: 'password', autoComplete: 'new-password'
                })}
                {login && <div className="login-options">
                    <label><input type="checkbox" checked={remember} onChange={e => this.setState({
                        remember: e.target.checked
                    })}/> Remember me</label>
                    <button className="text-button" type="button" onClick={() => go('reset')}>Forgot password?</button>
                </div>}
                <Button type="submit" variant="wide" disabled={busy}>{busy ? 'Please wait…' : label}</Button>
            </form>
            <p className="auth-switch">
                {login ? 'New to FindIt?' : 'Already have an account?'}{' '}
                <button className="text-button" onClick={() => go(login ? 'register' : 'login')}>{login ? 'Create an account' : 'Sign in'}</button>
            </p>
        </Card>;
    }
}
export function VerificationNotice({ go }) {
    return <Card className="verify-card">
        <Icon name="check" size={28}/>
        <div>
            <strong>Your account is awaiting verification</strong>
            <p>To protect everyone’s belongings, an administrator checks your student ID before you can view items, submit reports or make claims. You can save drafts now.</p>
        </div>
        <Button variant="secondary" onClick={() => go('help')}>Learn more</Button>
    </Card>;
}
export function Dashboard({ go, items, claims, user, view }) {
    const stats = [
        [items.length, 'My reports', 'reports', 'list'],
        [claims.length, 'My claims', 'claims', 'check'],
        [items.filter(x => x.status === 'Resolved').length, 'Items returned', 'reports', 'swap']
    ];
    return <>
        {!user.verified && <VerificationNotice go={go}/>}
        <div className="stats">
            {stats.map(([number, label, target, icon]) => <button className="card stat" key={label} onClick={() => go(target)}>
                <span className="step-icon"><Icon name={icon} size={22}/></span>
                <span><strong>{number}</strong><span>{label}</span></span>
            </button>)}
        </div>
        <div className="quick">
            <button className="card" onClick={() => go('lost')}><Icon name="lost" size={26}/><span><strong>I lost something</strong><small>Create a lost report</small></span></button>
            <button className="card" onClick={() => go('found')}><Icon name="found" size={26}/><span><strong>I found something</strong><small>Help return it to its owner</small></span></button>
        </div>
        <h2>Recent reports</h2>
        {items.length ? <ItemCards items={items.slice(0, 4)} onView={view} showStatus/> : <Card><Empty icon="list" title="No reports yet"><p>Your lost and found reports will appear here.</p></Empty></Card>}
    </>;
}
class PasswordForm extends React.Component {
    state = {
        currentPassword: '', password: '', confirmPassword: '', busy: false, error: ''
    };
    submit = async (e) => {
        e.preventDefault();
        if (this.state.busy)
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            const { currentPassword, password, confirmPassword } = this.state;
            await api('password', 'POST', {
                currentPassword, password, confirmPassword
            });
            this.setState({
                currentPassword: '', password: '', confirmPassword: ''
            });
            this.props.notice('Password changed. Other devices were signed out.');
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
        this.setState({
            busy: false
        });
    };
    render() {
        const field = (key, label, autoComplete) => <Field label={label} type="password" required autoComplete={autoComplete} value={this.state[key]} onChange={e => this.setState({
            [key]: e.target.value
        })}/>;
        return <Card>
            <h2>Change password</h2>
            <form onSubmit={this.submit}>
                {this.state.error && <p className="error" role="alert">{this.state.error}</p>}
                {field('currentPassword', 'Current password', 'current-password')}
                {field('password', 'New password', 'new-password')}
                {field('confirmPassword', 'Confirm new password', 'new-password')}
                <Button type="submit" variant="secondary" disabled={this.state.busy}>Change password</Button>
            </form>
        </Card>;
    }
}
export class Profile extends React.Component {
    state = {
        contact: this.props.user.contact || '', code: '', busy: false, error: '', emailService: false
    };
    componentDidMount() {
        api('config').then(x => this.setState({
            emailService: x.emailVerification
        })).catch(() => {
        });
    }
    save = async (e) => {
        e.preventDefault();
        if (this.state.busy)
            return;
        this.setState({
            busy: true, error: ''
        });
        try {
            const { user } = await api('profile', 'PATCH', {
                email: this.props.user.email, contact: this.state.contact
            });
            this.props.update(user);
            this.props.notice('Profile saved.');
        }
        catch (e) {
            this.setState({
                error: e.message
            });
        }
        this.setState({
            busy: false
        });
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
        const { user, notes, openNote, readAll, logout, notice } = this.props;
        const { contact, code, busy, error, emailService } = this.state;
        return <div className="profile-grid">
            <Card className="notifications">
                <div className="card-head">
                    <h2>Notifications</h2>
                    {notes.some(n => !n.read) && <button className="text-button" onClick={readAll}>Mark all as read</button>}
                </div>
                {notes.length ? notes.map(n => <button key={n.id} className={'note ' + (n.read ? '' : 'unread')} onClick={() => openNote(n)}>
                    <span>{n.text}</span>
                    <small>{new Date(n.createdAt).toLocaleString('en-GB', {
                        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi'
                    })}</small>
                </button>) : <Empty icon="bell" title="No notifications yet"/>}
            </Card>
            <div className="stack">
                <Card>
                    <div className="card-head"><h2>{user.name}</h2><Badge>{user.verified ? 'Verified' : 'Unverified'}</Badge></div>
                    <dl className="facts">
                        <dt>Email</dt><dd>{user.email}</dd>
                        {user.role === 'student' && <><dt>Student ID</dt><dd>{user.studentId}</dd></>}
                    </dl>
                    <form onSubmit={this.save}>
                        {error && <p className="error" role="alert">{error}</p>}
                        <Field label="WhatsApp number" type="tel" required placeholder="03XXXXXXXXX" value={contact} hint="Private. The other student sees it only after a claim is approved and you both agree." onChange={e => this.setState({
                            contact: e.target.value
                        })}/>
                        <Button type="submit" disabled={busy}>Save number</Button>
                    </form>
                    {user.role === 'student' && emailService && !user.emailVerified && <div className="email-verify">
                        <Button variant="secondary" onClick={() => this.emailAction('request')}>Send email code</Button>
                        <Field label="Email code" inputMode="numeric" value={code} onChange={e => this.setState({
                            code: e.target.value
                        })}/>
                        <Button variant="secondary" onClick={() => this.emailAction('verify')}>Verify email</Button>
                    </div>}
                </Card>
                <PasswordForm notice={notice}/>
                <Button variant="secondary" onClick={logout}>Sign out</Button>
            </div>
        </div>;
    }
}
