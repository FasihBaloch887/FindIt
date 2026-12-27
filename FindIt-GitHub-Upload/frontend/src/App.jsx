// Main React application: navigation, authentication state, and page selection.
import React from 'react';
import { api, getToken, setToken } from './api';
import { Layout } from './components/Layout';
import { Button, Card, clearPhotoCache } from './components/UI';
import { Home, AuthForm, Dashboard, Profile, VerificationNotice } from './pages/Account';
import { Help } from './pages/Help';
import { ReportForm, Browse, MyReports, ItemDetail } from './pages/Reports';
import { Claims, Collections } from './pages/Claims';
import { AdminOverview, Manage } from './pages/Admin';
const routeFromHash = () => {
    try {
        return decodeURIComponent(location.hash.replace(/^#\/?/, '')) || 'home';
    }
    catch {
        // A broken link such as "#/%" opens the home page instead of an empty screen.
        return 'home';
    }
};
const headings = {
    home: ['FindIt', 'Campus lost & found'],
    login: ['Sign in', ''],
    register: ['Create account', ''],
    reset: ['Reset password', ''],
    help: ['Help & support', 'Answers to common questions'],
    dashboard: ['Dashboard', 'Your lost and found activity'],
    browse: ['Browse items', 'Lost and found items published on campus'],
    lost: ['Report a lost item', 'The more detail you give, the better the match'],
    found: ['Report a found item', 'Help return it to its owner'],
    reports: ['My reports', 'Track and edit your reports'],
    handovers: ['Collections', 'Return items you found to their owners'],
    claims: ['My claims', 'Prove ownership and collect your item'],
    profile: ['Notifications & profile', 'Updates and account settings'],
    admin: ['Admin dashboard', 'Today’s work at a glance'],
    manage: ['Management', 'Every action needs a reason and is saved in the audit log']
};
const protectedRoutes = [
    'browse', 'item', 'handovers', 'dashboard', 'lost', 'found', 'reports', 'claims', 'profile', 'admin', 'manage'
];
export default class App extends React.Component {
    state = {
        route: routeFromHash(), user: null, ready: false, sidebar: false, search: '', category: '', filterType: '', items: [], reports: [], claims: [], notes: [], stats: {}, item: null, selectedClaim: '', draft: null, notice: '', error: '', loading: false, recovery: '', returnTo: ''
    };
    componentDidMount() {
        window.addEventListener('hashchange', this.onHash);
        window.addEventListener('focus', this.sync);
        this.init();
        this.timer = setInterval(this.sync, 10000);
    }
    componentDidUpdate(_, previous) {
        // Success messages disappear by themselves after a few seconds.
        if (this.state.notice && this.state.notice !== previous.notice) {
            clearTimeout(this.noticeTimer);
            this.noticeTimer = setTimeout(() => this.setState({
                notice: ''
            }), 7000);
        }
    }
    componentWillUnmount() {
        clearTimeout(this.noticeTimer);
        window.removeEventListener('hashchange', this.onHash);
        window.removeEventListener('focus', this.sync);
        clearInterval(this.timer);
    }
    sync = async () => {
        const token = getToken();
        if (!this.state.user || !token || document.hidden)
            return;
        try {
            const { user } = await api('me');
            if (token !== getToken())
                return;
            this.setState({
                user
            });
            // Background refresh: a short network problem must not replace the page the user is filling in.
            this.load(this.state.route, true);
        }
        catch (e) {
            if (e.status === 401 && token === getToken())
                this.logout();
        }
    };
    onHash = () => {
        const route = routeFromHash();
        if (route !== this.state.route)
            this.navigate(route, false);
    };
    init = async () => {
        let user = null;
        if (getToken())
            try {
                user = (await api('me')).user;
            }
            catch (e) {
                if (e.status === 401)
                    setToken('');
                else
                    this.setState({
                        error: e.message
                    });
            }
        this.setState({
            user, ready: true
        }, () => this.navigate(user && this.state.route === 'home' ? (user.role === 'admin' ? 'admin' : 'dashboard') : this.state.route, false));
    };
    go = route => this.navigate(route, true);
    navigate = (route, hash = true) => {
        let base = route.split('/')[0];
        if (!headings[base] && base !== 'item') {
            route = 'home';
            base = 'home';
        }
        if (protectedRoutes.includes(base) && !this.state.user) {
            this.setState({
                returnTo: route
            });
            route = 'login';
            base = 'login';
        }
        if ([
            'admin', 'manage'
        ].includes(base) && this.state.user?.role !== 'admin') {
            route = this.state.user ? 'dashboard' : 'login';
            base = route;
        }
        if (this.state.user?.role === 'admin' && [
            'dashboard', 'lost', 'found', 'reports', 'claims', 'browse'
        ].includes(base)) {
            route = 'admin';
            base = 'admin';
        }
        if (this.state.user && [
            'login', 'register', 'home'
        ].includes(base)) {
            route = this.state.user.role === 'admin' ? 'admin' : 'dashboard';
            base = route;
        }
        if (hash || routeFromHash() !== route)
            location.hash = '/' + route;
        this.setState(s => ({
            route, sidebar: false, error: '', draft: [
                'lost', 'found'
            ].includes(base) ? s.draft : null, loading: true
        }), () => this.load(route));
        window.scrollTo(0, 0);
    };
    load = async (route = this.state.route, quiet = false) => {
        const [base, id] = route.split('/');
        const token = getToken();
        try {
            let data = {};
            const { user } = this.state;
            if (base === 'browse' && (user.verified || user.role === 'admin'))
                data.items = await api('items');
            if (base === 'item')
                data.item = await api('items/' + encodeURIComponent(id));
            if (base === 'reports' || base === 'dashboard')
                data.reports = await api('reports');
            if (base === 'claims' || base === 'dashboard')
                data.claims = await api('claims');
            if (base === 'claims')
                data.reports = await api('reports');
            if (base === 'handovers')
                data.handovers = await api('handovers');
            if (user)
                data.notes = await api('notifications');
            if (base === 'admin')
                data.stats = await api('admin/stats');
            if (this.state.route === route && token === getToken())
                this.setState({
                    ...data, loading: false, error: ''
                });
        }
        catch (e) {
            if (!quiet && this.state.route === route && token === getToken())
                this.setState({
                    loading: false, error: e.message
                });
        }
    };
    notice = notice => this.setState({
        notice
    });
    auth = (result, remember) => {
        setToken(result.token, remember);
        const target = result.user.role === 'admin' ? 'admin' : (this.state.returnTo && !/^(admin|manage)/.test(this.state.returnTo) ? this.state.returnTo : 'dashboard');
        this.setState({
            user: result.user, notes: [], recovery: result.recoveryCode || '', returnTo: '', notice: 'Signed in successfully.'
        }, () => this.go(target));
    };
    logout = async () => {
        try {
            await api('auth/logout', 'POST');
        }
        catch (e) {
            this.notice(e.message);
        }
        setToken('');
        clearPhotoCache();
        this.setState({
            user: null, notes: [], reports: [], claims: [], handovers: [], items: [], item: null, stats: {}, draft: null, recovery: '', returnTo: '', notice: 'Signed out.'
        }, () => this.go('login'));
    };
    view = x => {
        this.setState({
            item: x
        });
        this.go('item/' + x.id);
    };
    edit = async (x) => {
        try {
            const item = await api('items/' + x.id);
            this.setState({
                draft: item
            }, () => this.go(x.type));
        }
        catch (e) {
            this.notice(e.message);
        }
    };
    remove = async (x) => {
        if (!window.confirm('Delete this draft?'))
            return;
        try {
            await api('reports/' + x.id, 'DELETE');
            this.notice('Draft deleted.');
            this.go('reports');
        }
        catch (e) {
            this.notice(e.message);
        }
    };
    claim = async (x) => {
        if (!this.state.user) {
            this.setState({
                returnTo: 'item/' + x.id
            }, () => this.go('login'));
            return;
        }
        try {
            const c = await api('claims', 'POST', {
                itemId: x.id
            });
            this.setState({
                selectedClaim: c.id
            }, () => this.go('claims'));
        }
        catch (e) {
            this.notice(e.message);
        }
    };
    readAll = async () => {
        try {
            await api('notifications/all', 'PATCH');
            this.load();
        }
        catch (e) {
            this.notice(e.message);
        }
    };
    // Marks a notification as read and opens the page it is about.
    openNote = async (n) => {
        try {
            if (!n.read)
                await api('notifications/' + n.id, 'PATCH');
            if (n.link && n.link !== 'profile')
                this.go(n.link);
            else
                this.load();
        }
        catch (e) {
            this.notice(e.message);
        }
    };
    render() {
        const s = this.state;
        const [base, id, filter = ''] = s.route.split('/');
        const [title, subtitle] = headings[base] || ['Item details', 'Report information'];
        let content;
        const go = this.go;
        const refresh = msg => {
            this.notice(msg);
            this.load();
        };
        // Signed-in pages wait for the user; without one, navigate() opens the sign-in page.
        if (!s.ready || (protectedRoutes.includes(base) && !s.user))
            content = <p>Loading FindIt…</p>;
        else if (s.error)
            content = <Card><p className="error">{s.error}</p><Button onClick={() => this.load()}>Try again</Button></Card>;
        else if (s.loading && [
            'browse', 'reports', 'claims', 'handovers', 'profile', 'item', 'admin', 'dashboard'
        ].includes(base))
            content = <p className="loading">Loading…</p>;
        else
            switch (base) {
                case 'home':
                    content = <Home go={go}/>;
                    break;
                case 'login':
                case 'register':
                case 'reset':
                    content = <AuthForm key={base} mode={base === 'login' ? 'login' : base} go={go} onAuth={this.auth} onReset={recovery => {
                        this.setState({
                            recovery, notice: 'Password changed. Sign in with your new password.'
                        });
                        go('login');
                    }}/>;
                    break;
                case 'help':
                    content = <Help/>;
                    break;
                case 'dashboard':
                    content = <Dashboard user={s.user} go={go} items={s.reports} claims={s.claims} view={this.view}/>;
                    break;
                case 'browse':
                    content = !s.user.verified ? <VerificationNotice go={go}/> : <Browse items={s.items} search={s.search} category={s.category} filterType={s.filterType} onSearch={search => this.setState({
                        search
                    })} setCategory={category => this.setState({
                        category
                    })} setFilterType={filterType => this.setState({
                        filterType
                    })} go={go} view={this.view}/>;
                    break;
                case 'lost':
                case 'found':
                    content = <ReportForm key={base + ':' + (s.draft?.id || 'new')} type={base} verified={s.user.verified} draft={s.draft?.type === base ? s.draft : null} go={go} done={msg => {
                        this.setState({
                            draft: null, notice: msg
                        });
                        go('reports');
                    }}/>;
                    break;
                case 'reports':
                    content = <MyReports items={s.reports} go={go} view={this.view}/>;
                    break;
                case 'item':
                    content = <ItemDetail item={s.item} go={go} claim={this.claim} edit={this.edit} admin={s.user.role === 'admin'} remove={this.remove}/>;
                    break;
                case 'handovers':
                    content = <Collections rows={s.handovers || []} refresh={refresh}/>;
                    break;
                case 'claims':
                    content = <Claims reports={s.reports} claims={s.claims} selected={s.selectedClaim} choose={selectedClaim => this.setState({
                        selectedClaim
                    })} go={go} view={this.view} refresh={refresh}/>;
                    break;
                case 'profile':
                    content = s.user && <Profile user={s.user} notes={s.notes} openNote={this.openNote} readAll={this.readAll} update={user => this.setState({
                        user
                    })} notice={this.notice} logout={this.logout}/>;
                    break;
                case 'admin':
                    content = <AdminOverview stats={s.stats} go={go} notice={this.notice}/>;
                    break;
                case 'manage':
                    content = <Manage key={id + ':' + filter} filter={filter} mode={[
                        'reports', 'claims', 'students', 'audit'
                    ].includes(id) ? id : 'reports'} go={go} notice={this.notice}/>;
                    break;
                default: content = <Home go={go}/>;
            }
        const messages = <>
            {s.notice && <div role="status" className="notice">{s.notice}<button aria-label="Dismiss message" onClick={() => this.notice('')}>×</button></div>}
            {s.recovery && <Card className="recovery">
                <strong>Save your recovery code now. It is shown only once.</strong>
                <code>{s.recovery}</code>
                <p>You need it if you forget your password.</p>
                <div className="actions">
                    <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(s.recovery).then(() => this.notice('Recovery code copied.')).catch(() => {
                    })}>Copy code</Button>
                    <Button onClick={() => this.setState({
                        recovery: ''
                    })}>I have saved it</Button>
                </div>
            </Card>}
        </>;
        return <Layout title={title} subtitle={subtitle} messages={messages} user={s.user} go={go} route={base} fullRoute={s.route} sidebar={s.sidebar} toggle={() => this.setState({
            sidebar: !s.sidebar
        })} search={s.search} onSearch={search => this.setState({
            search
        })} logout={this.logout} unread={s.notes.filter(n => !n.read).length}>{content}</Layout>;
    }
}
