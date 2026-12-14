/* 应用框架：登录、导航、路由、仪表盘 */
(function () {
  'use strict';

  const ICONS = {
    dashboard:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/></svg>',
    orders:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>',
    dispatch:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M1 5h12v10H1z"/><path d="M13 9h4l3 3v3h-7z"/><circle cx="5.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/></svg>',
    warehouse:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 21V9l9-6 9 6v12"/><path d="M7 21v-7h10v7"/><path d="M7 17h10"/></svg>',
    customers:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 5.5a3 3 0 0 1 0 5.6"/><path d="M18 14.2c2 .8 3.5 2.8 3.5 5.3"/></svg>',
    vehicles:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 13l2-5.5h14L21 13v5h-3"/><path d="M6 18H3v-5h18"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg>',
    reports:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
    users:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2l8 3.5v6c0 5-3.4 9-8 10.5-4.6-1.5-8-5.5-8-10.5v-6L12 2z"/><path d="M9 12l2 2 4-4"/></svg>',
  };

  const NAV = [
    { key: 'dashboard', label: '仪表盘', icon: 'dashboard' },
    { key: 'orders', label: '订单管理', icon: 'orders' },
    { key: 'dispatch', label: '调度运单', icon: 'dispatch' },
    { key: 'warehouse', label: '仓储管理', icon: 'warehouse' },
    { key: 'customers', label: '客户管理', icon: 'customers' },
    { key: 'vehicles', label: '车辆司机', icon: 'vehicles' },
    { key: 'reports', label: '统计报表', icon: 'reports' },
    { key: 'users', label: '账号权限', icon: 'users', adminOnly: true },
  ];

  const state = {
    route: 'dashboard',
    orders: { page: 1, size: 10, status: '', q: '' },
    shipments: { status: '' },
    warehouse: { wid: 0 },
    customers: { q: '' },
  };

  const $ = (id) => document.getElementById(id);

  const loginView = $('login-view');
  const appView = $('app-view');
  const content = $('content');
  const pageTitle = $('page-title');
  const pageSub = $('page-sub');
  const topbarActions = $('topbar-actions');

  const ctx = {
    content,
    state,
    refresh: () => renderRoute(),
  };

  /* ==================== 登录 ==================== */
  function showLogin(message) {
    appView.classList.add('hidden');
    loginView.classList.remove('hidden');
    const err = $('login-error');
    if (err) err.textContent = message || '';
  }

  function enterApp() {
    loginView.classList.add('hidden');
    appView.classList.remove('hidden');
    renderNav();
    renderUserChip();
    if (!location.hash || location.hash === '#/') {
      location.hash = '#/dashboard';
    } else {
      renderRoute();
    }
  }

  function renderUserChip() {
    const u = API.user || { name: '未登录', role: '' };
    $('user-chip').innerHTML = `
      <div class="avatar">${U.esc((u.name || 'U').slice(0, 1))}</div>
      <div style="min-width:0">
        <div class="u-name">${U.esc(u.name)}</div>
        <div class="u-role">${U.esc(U.label(u.role))}</div>
      </div>`;
  }

  function renderNav() {
    const nav = $('nav');
    const isAdmin = API.user && API.user.role === 'admin';
    nav.innerHTML =
      '<div class="nav-section">业务操作</div>' +
      NAV.filter((n) => !n.adminOnly || isAdmin)
        .map(
          (n) =>
            `<button class="nav-item" data-key="${n.key}" type="button">${ICONS[n.icon]}<span>${n.label}</span></button>`
        )
        .join('');
    nav.querySelectorAll('.nav-item').forEach((btn) => {
      btn.onclick = () => {
        location.hash = '#/' + btn.dataset.key;
      };
    });
  }

  function bindLogin() {
    const form = $('login-form');
    const username = $('login-username');
    const password = $('login-password');
    const errBox = $('login-error');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.textContent = '';
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = '登录中…';
      try {
        const res = await API.post('/auth/login', {
          username: username.value.trim(),
          password: password.value,
        });
        API.setAuth(res.token, res.user);
        enterApp();
      } catch (err) {
        errBox.textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = '登 录';
      }
    });

    document.querySelectorAll('.demo-accounts button').forEach((btn) => {
      btn.onclick = () => {
        const map = {
          admin: ['admin', 'admin123'],
          dispatch: ['dispatch', 'dispatch123'],
          keeper: ['keeper', 'keeper123'],
        };
        const pair = map[btn.dataset.account];
        if (!pair) return;
        username.value = pair[0];
        password.value = pair[1];
        errBox.textContent = '';
      };
    });
  }

  /* ==================== 仪表盘 ==================== */
  function kpiCard({ label, value, unit, icon, color, bg, trend, trendClass }) {
    return `<div class="kpi">
      <div class="kpi-icon" style="background:${bg};color:${color}">${icon}</div>
      <div style="min-width:0">
        <div class="kpi-value">${value}${unit ? `<span style="font-size:13px;font-weight:500;color:#94a3b8;margin-left:3px">${unit}</span>` : ''}</div>
        <div class="kpi-label">${label}</div>
        ${trend ? `<div class="kpi-trend ${trendClass || ''}">${trend}</div>` : ''}
      </div>
    </div>`;
  }

  async function renderDashboard() {
    topbarActions.innerHTML = '';
    content.innerHTML = '<div class="loading">正在加载运营数据…</div>';

    let d;
    try {
      d = await API.get('/stats/overview');
    } catch (err) {
      content.innerHTML = `<div class="card"><div class="empty">数据加载失败：${U.esc(err.message)}</div></div>`;
      return;
    }
    const c = d.cards;

    topbarActions.innerHTML = `
      <button class="btn btn-ghost" id="dash-refresh">刷新</button>
      <button class="btn btn-primary" id="dash-new">＋ 新建订单</button>`;
    $('dash-refresh').onclick = () => renderDashboard();
    $('dash-new').onclick = () => Pages.orders.openForm(ctx, null);

    content.innerHTML = `
      <div class="kpi-grid">
        ${kpiCard({
          label: '今日订单',
          value: U.num(c.todayOrders),
          unit: '单',
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/></svg>',
          color: '#2563eb',
          bg: '#e0edff',
          trend: '累计 ' + U.num(c.totalOrders) + ' 单',
        })}
        ${kpiCard({
          label: '在途运单',
          value: U.num(c.inTransit),
          unit: '单',
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M1 5h12v10H1z"/><path d="M13 9h4l3 3v3h-7z"/><circle cx="5.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/></svg>',
          color: '#0e7490',
          bg: '#dff7fa',
          trend: '车辆在岗 ' + U.num(c.vehiclesBusy) + ' / ' + U.num(c.vehicles),
        })}
        ${kpiCard({
          label: '待调度',
          value: U.num(c.pending),
          unit: '单',
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
          color: '#b45309',
          bg: '#fff3e0',
          trend: '建议优先处理',
          trendClass: 'down',
        })}
        ${kpiCard({
          label: '异常订单',
          value: U.num(c.exception),
          unit: '单',
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
          color: '#dc2626',
          bg: '#fee9e9',
          trend: '需人工跟进',
          trendClass: 'down',
        })}
        ${kpiCard({
          label: '签收率',
          value: c.signRate,
          unit: '%',
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 6L9 17l-5-5"/></svg>',
          color: '#15803d',
          bg: '#e3f9ea',
          trend: '已签收 ' + U.num(c.delivered) + ' 单',
          trendClass: 'up',
        })}
        ${kpiCard({
          label: '平均时效',
          value: c.avgDays,
          unit: '天',
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
          color: '#475569',
          bg: '#eef2f7',
          trend: '客户 ' + U.num(c.customers) + ' 家',
        })}
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">近 6 个月业务趋势</div><div class="card-sub">订单量与签收量变化</div></div>
          </div>
          <div class="chart" id="dash-trend"></div>
        </div>
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">订单状态分布</div><div class="card-sub">全量订单构成</div></div>
          </div>
          <div class="chart" id="dash-status"></div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">最近订单</div><div class="card-sub">点击行查看订单详情</div></div>
            <button class="btn btn-sm btn-ghost" id="dash-all">查看全部</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>订单号</th><th>货物</th><th>线路</th><th>状态</th><th>时间</th></tr></thead>
              <tbody>
                ${
                  d.recent.length
                    ? d.recent
                        .map(
                          (o) => `
                  <tr data-id="${o.id}" style="cursor:pointer">
                    <td><div class="cell-strong">${U.esc(o.order_no)}</div>
                        <div class="cell-sub">${U.esc(o.customer_name || '散客')}</div></td>
                    <td>${U.esc(o.cargo_name)}</td>
                    <td>${U.esc(o.receiver_city || '-')}</td>
                    <td>${U.badge(o.status)}</td>
                    <td>${U.shortDate(o.created_at)}</td>
                  </tr>`
                        )
                        .join('')
                    : '<tr><td colspan="5"><div class="empty">暂无订单</div></td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">收货城市分布</div><div class="card-sub">Top 8 流向城市</div></div>
          </div>
          <div class="chart" id="dash-city"></div>
        </div>
      </div>`;

    Charts.trend($('dash-trend'), d.trend);
    Charts.statusPie($('dash-status'), d.statusDist, c.totalOrders);
    Charts.cityBar($('dash-city'), d.cityDist);

    $('dash-all').onclick = () => {
      location.hash = '#/orders';
    };
    content.querySelectorAll('tbody tr[data-id]').forEach((tr) => {
      tr.onclick = () => Pages.orders.openDetail(ctx, Number(tr.dataset.id));
    });
  }

  /* ==================== 路由 ==================== */
  const ROUTES = {
    dashboard: { title: '仪表盘', sub: '运营总览 · 实时掌握业务动态', render: renderDashboard },
    orders: { title: '订单管理', sub: '订单创建、批量导入与状态流转', render: () => Pages.orders.render(ctx) },
    dispatch: { title: '调度运单', sub: '车辆调度、运单跟踪与节点更新', render: () => Pages.dispatch.render(ctx) },
    warehouse: { title: '仓储管理', sub: '库存台账与出入库登记', render: () => Pages.warehouse.render(ctx) },
    customers: { title: '客户管理', sub: '客户档案与收货信息维护', render: () => Pages.customers.render(ctx) },
    vehicles: { title: '车辆司机', sub: '自有运力与司机信息管理', render: () => Pages.vehicles.render(ctx) },
    reports: { title: '统计报表', sub: '业务量、时效与异常分析', render: () => Pages.reports.render(ctx) },
    users: { title: '账号权限', sub: '系统账号与角色管理', render: () => Pages.users.render(ctx) },
  };

  async function renderRoute() {
    if (!API.token) return;
    const key = (location.hash || '').replace(/^#\/?/, '') || 'dashboard';
    const route = ROUTES[key] || ROUTES.dashboard;
    state.route = key in ROUTES ? key : 'dashboard';

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.key === state.route);
    });
    pageTitle.textContent = route.title;
    pageSub.textContent = route.sub;
    topbarActions.innerHTML = '';
    content.innerHTML = '<div class="loading">加载中…</div>';

    try {
      await route.render();
    } catch (err) {
      content.innerHTML = `<div class="card"><div class="empty">页面加载失败：${U.esc(err.message)}</div></div>`;
    }
    Charts.resizeAll();
  }

  function onUnauthorized() {
    if (!API.token && !API.user) return;
    API.clearAuth();
    showLogin('登录状态已失效，请重新登录');
  }

  function logout() {
    API.clearAuth();
    location.hash = '';
    location.reload();
  }

  /* ==================== 启动 ==================== */
  async function boot() {
    bindLogin();
    $('logout-btn').onclick = logout;
    window.addEventListener('hashchange', () => {
      if (API.token) renderRoute();
    });

    if (API.token) {
      try {
        const me = await API.get('/auth/me');
        API.setAuth(API.token, me.user);
        enterApp();
        return;
      } catch (_) {
        API.clearAuth();
      }
    }
    showLogin();
  }

  window.App = {
    onUnauthorized,
    state,
    go: (key) => {
      location.hash = '#/' + key;
    },
  };

  boot();
})();