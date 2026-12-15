// Main React application: navigation, authentication state, and page selection.
import React from 'react';
import { api, getToken, setToken } from './api';
import { Layout } from './components/Layout';
import { Button, Card } from './components/UI';
import { Home, AuthForm, Dashboard, Profile } from './pages/Account';
import { ReportForm, Browse, MyReports, ItemDetail } from './pages/Reports';
import { Claims, Collections } from './pages/Claims';
import { AdminOverview, Manage } from './pages/Admin';
const routeFromHash = () => decodeURIComponent(location.hash.replace(/^#\/?/, '')) || 'home';
const headings = {
    home: [
        'Lost something? Let’s find it together.', 'The smarter campus lost & found platform'
    ], login: [
        'Welcome back to FindIt', 'Sign in with your university account'
    ], register: [
        'Create your FindIt account', 'Join your campus community.'
    ], reset: [
        'Reset your password', 'Recover your university account.'
    ], dashboard: [
        'Student dashboard', 'Manage your campus lost & found activity.'
    ], browse: [
        'Browse lost & found', 'Explore recent items reported by your campus community.'
    ], lost: [
        'Report a lost item', 'Tell the community what you lost.'
    ], found: [
        'Report a found item', 'Help return someone’s belongings.'
    ], reports: [
        'My reports', 'Manage the items you have submitted.'
    ], handovers: [
        'Collections', 'Manage approved item handovers.'
    ], claims: [
        'My claims', 'Track ownership verification progress.'
    ], profile: [
        'Notifications & profile', 'Stay updated and manage your account.'
    ], admin: [
        'Admin overview', 'Monitor campus lost & found activity.'
    ], manage: [
        'Reports & claims management', 'Review submissions and verify rightful ownership.'
    ]
};
const protectedRoutes = [
    'browse', 'item', 'handovers', 'dashboard', 'lost', 'found', 'reports', 'claims', 'profile', 'admin', 'manage'
];
export default class App extends React.Component {
    state = {
        route: routeFromHash(), user: null, ready: false, sidebar: false, reportOpen: false, search: '', category: '', filterType: '', filterOpen: false, items: [], reports: [], claims: [], notes: [], stats: {}, item: null, selectedClaim: '', draft: null, notice: '', error: '', loading: false, recovery: '', returnTo: ''
    };
    componentDidMount() {
        window.addEventListener('hashchange', this.onHash);
        window.addEventListener('focus', this.sync);
        this.init();
        this.timer = setInterval(this.sync, 10000);
    }
    componentWillUnmount() {
        window.removeEventListener('hashchange', this.onHash);
        window.removeEventListener('focus', this.sync);
        clearInterval(this.timer);
    }
    sync = async () => {
        const token = getToken();
        if (!this.state.user || !token || document.hidden)
            return;
        try {
            const [{ user }, notes] = await Promise.all([
                api('me'), api('notifications')
            ]);
            if (token !== getToken())
                return;
            this.setState({
                user, notes
            });
            if ([
                'dashboard', 'browse', 'item', 'reports', 'claims', 'handovers', 'admin'
            ].includes(this.state.route.split('/')[0]))
                this.load();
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
            route, sidebar: false, reportOpen: false, error: '', draft: [
                'lost', 'found'
            ].includes(base) ? s.draft : null, loading: true
        }), () => this.load(route));
        window.scrollTo(0, 0);
    };
    load = async (route = this.state.route) => {
        const [base, id] = route.split('/');
        const token = getToken();
        try {
            let data = {};
            if (base === 'browse')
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
            if (base === 'profile')
                data.notes = await api('notifications');
            if (this.state.user && base !== 'profile')
                data.notes = await api('notifications');
            if (base === 'admin')
                data.stats = await api('admin/stats');
            if (this.state.route === route && token === getToken())
                this.setState({
                    ...data, loading: false, error: ''
                });
        }
        catch (e) {
            if (this.state.route === route && token === getToken())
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
    mark = async (id) => {
        try {
            await api('notifications/' + id, 'PATCH');
            this.load();
        }
        catch (e) {
            this.notice(e.message);
        }
    };
    render() {
        const s = this.state;
        const [base, id] = s.route.split('/');
        let [title, subtitle] = headings[base] || [
            s.item?.detailName || s.item?.name || 'Item details', s.item ? `${s.item.type === 'found' ? 'Found' : 'Lost'} · ${s.item.detailLocation || s.item.location}` : 'Explore campus listings.'
        ];
        let content;
        const go = this.go;
        const refresh = msg => {
            this.notice(msg);
            this.load();
        };
        if (!s.ready)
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
                    content = <AuthForm key={base} mode={base === 'login' ? 'login' : base} go={go} onAuth={this.auth} notice={this.notice}/>;
                    break;
                case 'dashboard':
                    content = <Dashboard user={s.user} go={go} items={s.reports} claims={s.claims}/>;
                    break;
                case 'browse':
                    content = <Browse items={s.items} search={s.search} category={s.category} filterType={s.filterType} filterOpen={s.filterOpen} setCategory={category => this.setState({
                        category
                    })} setFilterType={filterType => this.setState({
                        filterType
                    })} toggleFilter={() => this.setState({
                        filterOpen: !s.filterOpen
                    })} go={go} view={this.view}/>;
                    break;
                case 'lost':
                case 'found':
                    content = <ReportForm key={base + ':' + (s.draft?.id || 'new')} type={base} draft={s.draft?.type === base ? s.draft : null} go={go} done={msg => {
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
                    content = <ItemDetail item={s.item} go={go} claim={this.claim} edit={this.edit} remove={this.remove}/>;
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
                    content = s.user && <Profile user={s.user} notes={s.notes} go={go} mark={this.mark} update={user => this.setState({
                        user
                    })} notice={this.notice} logout={this.logout}/>;
                    break;
                case 'admin':
                    content = <AdminOverview stats={s.stats} go={go}/>;
                    break;
                case 'manage':
                    content = <Manage key={id} mode={[
                        'reports', 'claims', 'students', 'audit'
                    ].includes(id) ? id : 'reports'} go={go} notice={this.notice}/>;
                    break;
                default: content = <Home go={go}/>;
            }
        return <Layout title={title} subtitle={subtitle} user={s.user} go={go} route={base} sidebar={s.sidebar} toggle={() => this.setState({
            sidebar: !s.sidebar
        })} search={s.search} onSearch={search => this.setState({
            search
        })} reportOpen={s.reportOpen} toggleReport={() => this.setState({
            reportOpen: !s.reportOpen
        })} logout={this.logout} unread={s.notes.filter(n => !n.read).length}>{s.notice && <div role="status" className="notice">{s.notice}<button aria-label="Dismiss message" onClick={() => this.setState({
            notice: ''
        })}>×</button></div>}{s.recovery && <Card className="recovery"><strong>Save your recovery code somewhere private.</strong><p>{s.recovery}</p><Button onClick={() => this.setState({
            recovery: ''
        })}>I have saved it</Button></Card>}{content}</Layout>;
    }
}
