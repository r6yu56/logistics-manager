/* 接口封装 + 通用工具 */
(function () {
  'use strict';

  const TOKEN_KEY = 'logi_token';
  const USER_KEY = 'logi_user';

  function readUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch (_) {
      return null;
    }
  }

  const API = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: readUser(),

    setAuth(token, user) {
      this.token = token || '';
      this.user = user || null;
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(USER_KEY);
    },

    clearAuth() {
      this.token = '';
      this.user = null;
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    },

    async request(method, path, body) {
      const headers = {};
      if (this.token) headers.Authorization = 'Bearer ' + this.token;
      if (body !== undefined) headers['Content-Type'] = 'application/json';

      const res = await fetch('/api' + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const text = await res.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch (_) {
          data = { error: text };
        }
      }

      if (!res.ok) {
        if (res.status === 401 && !path.startsWith('/auth/login')) {
          if (window.App && window.App.onUnauthorized) window.App.onUnauthorized();
        }
        const err = new Error((data && data.error) || `请求失败（${res.status}）`);
        err.status = res.status;
        throw err;
      }
      return data;
    },

    get(path) {
      return this.request('GET', path);
    },
    post(path, body) {
      return this.request('POST', path, body === undefined ? {} : body);
    },
    put(path, body) {
      return this.request('PUT', path, body === undefined ? {} : body);
    },
    del(path) {
      return this.request('DELETE', path);
    },
  };

  const STATUS_LABEL = {
    pending: '待调度',
    dispatched: '已调度',
    in_transit: '在途',
    delivered: '已签收',
    exception: '异常',
    created: '待发车',
    idle: '空闲',
    busy: '运输中',
    maintenance: '维修中',
    admin: '管理员',
    dispatcher: '调度员',
    keeper: '仓管员',
    in: '入库',
    out: '出库',
    urgent: '加急',
  };

  const U = {
    STATUS_LABEL,

    esc(value) {
      if (value === null || value === undefined) return '';
      return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    label(status) {
      return STATUS_LABEL[status] || status || '-';
    },

    badge(status, extraClass) {
      const cls = extraClass || status;
      return `<span class="badge ${U.esc(cls)}">${U.esc(U.label(status))}</span>`;
    },

    /** '2026-12-14 18:20:31' -> '12-14 18:20' */
    shortDate(str) {
      if (!str) return '-';
      const s = String(str);
      return s.length >= 16 ? s.slice(5, 16) : s;
    },

    dateOnly(str) {
      if (!str) return '-';
      return String(str).slice(0, 10);
    },

    num(value) {
      if (value === null || value === undefined || value === '') return '0';
      const n = Number(value);
      if (Number.isNaN(n)) return String(value);
      return n.toLocaleString('zh-CN');
    },

    money(value) {
      const n = Number(value) || 0;
      return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    toast(message, type) {
      const root = document.getElementById('toast-root');
      if (!root) return;
      const el = document.createElement('div');
      el.className = 'toast ' + (type || '');
      el.textContent = message;
      root.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'opacity .25s, transform .25s';
        el.style.opacity = '0';
        el.style.transform = 'translateY(-6px)';
        setTimeout(() => el.remove(), 260);
      }, 2600);
    },

    /** 通用弹窗，返回关闭函数 */
    modal({ title, body, footer, wide, onMount }) {
      const root = document.getElementById('modal-root');
      const mask = document.createElement('div');
      mask.className = 'modal-mask';
      mask.innerHTML = `
        <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div class="modal-title">${U.esc(title || '')}</div>
            <button class="close-x" type="button" aria-label="关闭">×</button>
          </div>
          <div class="modal-body">${body || ''}</div>
          ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
        </div>`;
      root.appendChild(mask);

      const close = () => {
        mask.remove();
        document.removeEventListener('keydown', onKey);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') close();
      };
      document.addEventListener('keydown', onKey);
      mask.querySelector('.close-x').addEventListener('click', close);
      mask.addEventListener('mousedown', (e) => {
        if (e.target === mask) close();
      });
      if (onMount) onMount(mask.querySelector('.modal'), close);
      return close;
    },

    confirm(title, message, confirmText) {
      return new Promise((resolve) => {
        const close = U.modal({
          title: title || '请确认',
          body: `<div style="font-size:13.5px;line-height:1.8;color:#475569">${message || ''}</div>`,
          footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                   <button class="btn btn-primary" data-act="ok">${U.esc(confirmText || '确定')}</button>`,
          onMount(modal) {
            modal.querySelector('[data-act="cancel"]').onclick = () => {
              close();
              resolve(false);
            };
            modal.querySelector('[data-act="ok"]').onclick = () => {
              close();
              resolve(true);
            };
          },
        });
      });
    },

    drawer({ title, subtitle, body, footer, onMount }) {
      const root = document.getElementById('drawer-root');
      const mask = document.createElement('div');
      mask.className = 'drawer-mask';
      const drawer = document.createElement('div');
      drawer.className = 'drawer';
      drawer.innerHTML = `
        <div class="drawer-head">
          <div>
            <div class="modal-title">${U.esc(title || '')}</div>
            <div class="card-sub">${U.esc(subtitle || '')}</div>
          </div>
          <button class="close-x" type="button" aria-label="关闭">×</button>
        </div>
        <div class="drawer-body">${body || ''}</div>
        ${footer ? `<div class="drawer-foot">${footer}</div>` : ''}`;
      root.appendChild(mask);
      root.appendChild(drawer);

      const close = () => {
        mask.remove();
        drawer.remove();
        document.removeEventListener('keydown', onKey);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') close();
      };
      document.addEventListener('keydown', onKey);
      mask.addEventListener('click', close);
      drawer.querySelector('.close-x').addEventListener('click', close);
      if (onMount) onMount(drawer, close);
      return close;
    },

    debounce(fn, wait) {
      let timer = null;
      return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), wait || 300);
      };
    },

    formData(form) {
      const data = {};
      new FormData(form).forEach((v, k) => {
        data[k] = typeof v === 'string' ? v.trim() : v;
      });
      return data;
    },

    empty(text) {
      return `<div class="empty">${U.esc(text || '暂无数据')}</div>`;
    },
  };

  window.API = API;
  window.U = U;
})();