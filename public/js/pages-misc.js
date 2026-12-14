/* 页面：仓储 / 客户 / 车辆 / 报表 / 账号 */
(function () {
  'use strict';

  /* ==================== 仓储管理 ==================== */
  const warehouse = {
    async render(ctx) {
      const { content, state } = ctx;
      const s = state.warehouse;

      content.innerHTML = `
        <div class="card">
          <div class="toolbar">
            <div class="segmented" id="wh-tabs"><span class="muted">加载仓库…</span></div>
            <div class="grow"></div>
            <button class="btn btn-ghost" id="btn-in">入库登记</button>
            <button class="btn btn-primary" id="btn-out">出库登记</button>
          </div>
          <div id="stock-table"><div class="loading">加载库存…</div></div>
        </div>
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">最近出入库流水</div><div class="card-sub">按时间倒序，最多显示 30 条</div></div>
            <button class="btn btn-sm btn-ghost" id="btn-move-refresh">刷新</button>
          </div>
          <div id="moves-table"></div>
        </div>`;

      let warehouses = [];
      try {
        warehouses = (await API.get('/warehouse')).items;
      } catch (err) {
        content.querySelector('#wh-tabs').innerHTML = `<span class="muted">${U.esc(err.message)}</span>`;
        return;
      }
      if (!s.wid && warehouses[0]) s.wid = 0; // 0 表示全部

      const tabs = content.querySelector('#wh-tabs');
      tabs.innerHTML = [
        `<button data-wid="0" class="${s.wid === 0 ? 'active' : ''}">全部仓库</button>`,
        ...warehouses.map(
          (w) => `<button data-wid="${w.id}" class="${s.wid === w.id ? 'active' : ''}">${U.esc(w.name)}</button>`
        ),
      ].join('');

      tabs.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-wid]');
        if (!btn) return;
        tabs.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        s.wid = Number(btn.dataset.wid);
        loadStock();
      });

      const loadStock = async () => {
        const wrap = content.querySelector('#stock-table');
        wrap.innerHTML = '<div class="loading">加载库存…</div>';
        try {
          const data = await API.get('/warehouse/stock' + (s.wid ? `?warehouse_id=${s.wid}` : ''));
          if (!data.items.length) {
            wrap.innerHTML = U.empty('该仓库暂无库存记录');
            return;
          }
          const max = Math.max(...data.items.map((i) => Number(i.quantity) || 0), 1);
          wrap.innerHTML = `
            <div class="table-wrap">
              <table>
                <thead><tr><th>存货</th><th>规格</th><th>所在仓库</th><th>库存量</th><th>更新时间</th></tr></thead>
                <tbody>
                  ${data.items
                    .map(
                      (i) => `
                    <tr>
                      <td class="cell-strong">${U.esc(i.cargo_name)}</td>
                      <td>${U.esc(i.spec || '-')}</td>
                      <td>${U.esc(i.warehouse_name)}</td>
                      <td style="min-width:170px">
                        <div style="display:flex;align-items:center;gap:10px">
                          <div class="progress" style="width:90px"><span style="width:${Math.max(
                            6,
                            Math.round((Number(i.quantity) / max) * 100)
                          )}%"></span></div>
                          <b>${U.num(i.quantity)}</b><span class="muted">${U.esc(i.unit)}</span>
                        </div>
                      </td>
                      <td>${U.shortDate(i.updated_at)}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`;
        } catch (err) {
          wrap.innerHTML = `<div class="empty">加载失败：${U.esc(err.message)}</div>`;
        }
      };

      const loadMoves = async () => {
        const wrap = content.querySelector('#moves-table');
        try {
          const data = await API.get('/warehouse/moves?limit=30');
          if (!data.items.length) {
            wrap.innerHTML = U.empty('暂无出入库记录');
            return;
          }
          wrap.innerHTML = `
            <div class="table-wrap">
              <table>
                <thead><tr><th>时间</th><th>类型</th><th>货物</th><th>数量</th><th>仓库</th><th>关联单号</th><th>操作人</th></tr></thead>
                <tbody>
                  ${data.items
                    .map(
                      (m) => `
                    <tr>
                      <td>${U.shortDate(m.created_at)}</td>
                      <td><span class="badge ${m.type === 'in' ? 'delivered' : 'dispatched'}">${
                        m.type === 'in' ? '入库' : '出库'
                      }</span></td>
                      <td class="cell-strong">${U.esc(m.cargo_name)}</td>
                      <td>${U.num(m.quantity)}</td>
                      <td>${U.esc(m.warehouse_name)}</td>
                      <td>${U.esc(m.order_no || '-')}</td>
                      <td>${U.esc(m.operator || '-')}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`;
        } catch (err) {
          wrap.innerHTML = `<div class="empty">加载失败：${U.esc(err.message)}</div>`;
        }
      };

      content.querySelector('#btn-move-refresh').onclick = () => {
        loadStock();
        loadMoves();
      };
      content.querySelector('#btn-in').onclick = () =>
        warehouse.openMove(ctx, 'in', warehouses, s.wid, () => {
          loadStock();
          loadMoves();
        });
      content.querySelector('#btn-out').onclick = () =>
        warehouse.openMove(ctx, 'out', warehouses, s.wid, () => {
          loadStock();
          loadMoves();
        });

      await Promise.all([loadStock(), loadMoves()]);
    },

    openMove(ctx, type, warehouses, currentWid, after) {
      if (!API.user || !['admin', 'keeper'].includes(API.user.role)) {
        return U.toast('当前角色无出入库权限（需仓管员或管理员）', 'error');
      }
      const defaultWid = currentWid || (warehouses[0] && warehouses[0].id);
      U.modal({
        title: type === 'in' ? '入库登记' : '出库登记',
        body: `
          <form id="move-form">
            <div class="form-grid">
              <label class="full"><span class="fl">仓库<em>*</em></span>
                <select name="warehouse_id">
                  ${warehouses
                    .map(
                      (w) => `<option value="${w.id}" ${w.id === defaultWid ? 'selected' : ''}>${U.esc(
                        w.name
                      )}（${U.esc(w.city || '')}）</option>`
                    )
                    .join('')}
                </select>
              </label>
              <label class="full"><span class="fl">货物名称<em>*</em></span>
                <input name="cargo_name" list="cargo-list" placeholder="输入或选择货物名称" />
                <datalist id="cargo-list">
                  ${['家用电器', '服装鞋帽', '食品饮料', '建材管材', '电子配件', '日化用品', '生鲜冷链', '机械配件']
                    .map((n) => `<option value="${n}"></option>`)
                    .join('')}
                </datalist>
              </label>
              <label><span class="fl">规格</span><input name="spec" placeholder="如：BCD-260" /></label>
              <label><span class="fl">单位</span><input name="unit" value="件" /></label>
              <label><span class="fl">数量<em>*</em></span><input name="quantity" type="number" min="1" value="1" /></label>
              <label><span class="fl">关联单号</span><input name="order_no" placeholder="选填" /></label>
              <label class="full"><span class="fl">备注</span><input name="note" placeholder="选填" /></label>
            </div>
            <div class="form-error" id="move-error" style="margin-top:10px"></div>
          </form>`,
        footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                 <button class="btn btn-primary" data-act="ok">确认${type === 'in' ? '入库' : '出库'}</button>`,
        onMount(modal, close) {
          const form = modal.querySelector('#move-form');
          const errBox = modal.querySelector('#move-error');
          modal.querySelector('[data-act="cancel"]').onclick = close;
          modal.querySelector('[data-act="ok"]').onclick = async () => {
            const data = U.formData(form);
            data.type = type;
            try {
              await API.post('/warehouse/moves', data);
              U.toast(type === 'in' ? '入库成功' : '出库成功', 'success');
              close();
              after && after();
            } catch (err) {
              errBox.textContent = err.message;
            }
          };
        },
      });
    },
  };

  /* ==================== 客户管理 ==================== */
  const customers = {
    async render(ctx) {
      const { content, state } = ctx;
      const s = state.customers;

      content.innerHTML = `
        <div class="card">
          <div class="toolbar">
            <div class="search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
              <input id="cust-search" placeholder="搜索客户名称 / 联系人 / 城市" value="${U.esc(s.q)}" />
            </div>
            <div class="grow"></div>
            <button class="btn btn-primary" id="btn-new-cust">＋ 新增客户</button>
          </div>
          <div id="cust-table"><div class="loading">加载客户…</div></div>
        </div>`;

      const wrap = content.querySelector('#cust-table');
      const load = async () => {
        wrap.innerHTML = '<div class="loading">加载客户…</div>';
        try {
          const data = await API.get('/customers' + (s.q ? `?q=${encodeURIComponent(s.q)}` : ''));
          if (!data.items.length) {
            wrap.innerHTML = U.empty('暂无客户');
            return;
          }
          wrap.innerHTML = `
            <div class="table-wrap">
              <table>
                <thead><tr><th>客户名称</th><th>联系人</th><th>电话</th><th>城市</th><th>地址</th><th>订单数</th><th class="ta-r">操作</th></tr></thead>
                <tbody>
                  ${data.items
                    .map(
                      (c) => `
                    <tr data-id="${c.id}">
                      <td class="cell-strong">${U.esc(c.name)}</td>
                      <td>${U.esc(c.contact || '-')}</td>
                      <td>${U.esc(c.phone || '-')}</td>
                      <td>${U.esc(c.city || '-')}</td>
                      <td style="max-width:280px;overflow:hidden;text-overflow:ellipsis">${U.esc(c.address || '-')}</td>
                      <td>${U.num(c.order_count)}</td>
                      <td class="ta-r">
                        <div class="row-actions" style="justify-content:flex-end">
                          <button class="btn btn-sm btn-ghost" data-act="edit">编辑</button>
                          ${
                            API.user && API.user.role === 'admin'
                              ? '<button class="btn btn-sm btn-danger" data-act="del">删除</button>'
                              : ''
                          }
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`;
        } catch (err) {
          wrap.innerHTML = `<div class="empty">加载失败：${U.esc(err.message)}</div>`;
        }
      };

      const input = content.querySelector('#cust-search');
      input.addEventListener(
        'input',
        U.debounce(() => {
          s.q = input.value.trim();
          load();
        }, 350)
      );

      content.querySelector('#btn-new-cust').onclick = () => customers.openForm(ctx, null);

      wrap.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        const tr = btn.closest('tr');
        const id = Number(tr.dataset.id);
        if (btn.dataset.act === 'edit') {
          const list = (await API.get('/customers')).items;
          const item = list.find((x) => x.id === id);
          if (!item) return U.toast('客户不存在', 'error');
          customers.openForm(ctx, item);
        }
        if (btn.dataset.act === 'del') {
          const ok = await U.confirm('删除客户', '删除后其历史订单仍保留，但不再关联该客户。确定删除？', '删除');
          if (!ok) return;
          try {
            await API.del('/customers/' + id);
            U.toast('已删除', 'success');
            load();
          } catch (err) {
            U.toast(err.message, 'error');
          }
        }
      });

      await load();
    },

    openForm(ctx, item) {
      const c = item || {};
      const isEdit = !!item;
      U.modal({
        title: isEdit ? '编辑客户' : '新增客户',
        body: `
          <form id="cust-form">
            <label class="fl">客户名称<em>*</em></label>
            <input name="name" value="${U.esc(c.name || '')}" />
            <div class="form-grid" style="margin-top:14px">
              <label><span class="fl">联系人</span><input name="contact" value="${U.esc(c.contact || '')}" /></label>
              <label><span class="fl">联系电话</span><input name="phone" value="${U.esc(c.phone || '')}" /></label>
              <label class="full"><span class="fl">所在城市</span><input name="city" value="${U.esc(
                c.city || ''
              )}" placeholder="如：贵阳" /></label>
              <label class="full"><span class="fl">详细地址</span><input name="address" value="${U.esc(
                c.address || ''
              )}" /></label>
              <label class="full"><span class="fl">备注</span><input name="remark" value="${U.esc(c.remark || '')}" /></label>
            </div>
            <div class="form-error" id="cust-error" style="margin-top:10px"></div>
          </form>`,
        footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                 <button class="btn btn-primary" data-act="ok">保存</button>`,
        onMount(modal, close) {
          const form = modal.querySelector('#cust-form');
          const errBox = modal.querySelector('#cust-error');
          modal.querySelector('[data-act="cancel"]').onclick = close;
          modal.querySelector('[data-act="ok"]').onclick = async () => {
            const data = U.formData(form);
            if (!data.name) {
              errBox.textContent = '客户名称必填';
              return;
            }
            try {
              if (isEdit) await API.put('/customers/' + c.id, data);
              else await API.post('/customers', data);
              U.toast('保存成功', 'success');
              close();
              ctx.refresh();
            } catch (err) {
              errBox.textContent = err.message;
            }
          };
        },
      });
    },
  };

  /* ==================== 车辆管理 ==================== */
  const vehicles = {
    async render(ctx) {
      const { content } = ctx;
      content.innerHTML = `
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">车辆与司机</div><div class="card-sub">共 <span id="veh-count">-</span> 台车辆</div></div>
            <button class="btn btn-primary" id="btn-new-veh">＋ 新增车辆</button>
          </div>
          <div id="veh-grid"><div class="loading">加载车辆…</div></div>
        </div>`;

      const wrap = content.querySelector('#veh-grid');
      const load = async () => {
        try {
          const data = await API.get('/vehicles');
          content.querySelector('#veh-count').textContent = data.items.length;
          if (!data.items.length) {
            wrap.innerHTML = U.empty('暂无车辆');
            return;
          }
          wrap.innerHTML = `<div class="vehicle-grid">${data.items
            .map(
              (v) => `
            <div class="vehicle-card" data-id="${v.id}">
              <div class="vc-head">
                <div class="plate">${U.esc(v.plate_no)}</div>
                ${U.badge(v.status)}
              </div>
              <div class="vc-meta">
                <div><b>车型</b>：${U.esc(v.type || '-')}</div>
                <div><b>载重</b>：${U.num(v.capacity)} 吨 · <b>容积</b>：${U.num(v.volume)} m³</div>
                <div><b>司机</b>：${U.esc(v.driver_name || '未绑定')} ${U.esc(v.driver_phone || '')}</div>
                <div><b>运营</b>：累计 ${U.num(v.total_trips)} 趟 · 在途 ${U.num(v.active_trips)} 趟</div>
              </div>
              <div style="display:flex;gap:8px;margin-top:14px">
                <button class="btn btn-sm btn-ghost" data-act="edit" style="flex:1">编辑</button>
                ${
                  API.user && API.user.role === 'admin'
                    ? '<button class="btn btn-sm btn-danger" data-act="del">删除</button>'
                    : ''
                }
              </div>
            </div>`
            )
            .join('')}</div>`;
        } catch (err) {
          wrap.innerHTML = `<div class="empty">加载失败：${U.esc(err.message)}</div>`;
        }
      };

      content.querySelector('#btn-new-veh').onclick = () => vehicles.openForm(ctx, null);
      wrap.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        const id = Number(btn.closest('.vehicle-card').dataset.id);
        if (btn.dataset.act === 'edit') {
          const list = (await API.get('/vehicles')).items;
          const item = list.find((x) => x.id === id);
          if (item) vehicles.openForm(ctx, item);
        }
        if (btn.dataset.act === 'del') {
          const ok = await U.confirm('删除车辆', '确定删除该车辆？历史运单中的车辆信息会置空。', '删除');
          if (!ok) return;
          try {
            await API.del('/vehicles/' + id);
            U.toast('已删除', 'success');
            load();
          } catch (err) {
            U.toast(err.message, 'error');
          }
        }
      });

      await load();
    },

    openForm(ctx, item) {
      const v = item || {};
      const isEdit = !!item;
      U.modal({
        title: isEdit ? '编辑车辆' : '新增车辆',
        body: `
          <form id="veh-form">
            <div class="form-grid">
              <label><span class="fl">车牌号<em>*</em></span><input name="plate_no" value="${U.esc(
                v.plate_no || ''
              )}" placeholder="如：贵A12345" /></label>
              <label><span class="fl">车型</span><input name="type" value="${U.esc(
                v.type || ''
              )}" placeholder="如：4.2 米厢式货车" /></label>
              <label><span class="fl">载重（吨）</span><input name="capacity" type="number" step="0.1" value="${U.esc(
                v.capacity || ''
              )}" /></label>
              <label><span class="fl">容积（m³）</span><input name="volume" type="number" step="0.1" value="${U.esc(
                v.volume || ''
              )}" /></label>
              <label><span class="fl">司机</span><input name="driver_name" value="${U.esc(
                v.driver_name || ''
              )}" /></label>
              <label><span class="fl">司机电话</span><input name="driver_phone" value="${U.esc(
                v.driver_phone || ''
              )}" /></label>
              <label class="full"><span class="fl">车辆状态</span>
                <select name="status">
                  <option value="idle" ${v.status !== 'busy' && v.status !== 'maintenance' ? 'selected' : ''}>空闲</option>
                  <option value="busy" ${v.status === 'busy' ? 'selected' : ''}>运输中</option>
                  <option value="maintenance" ${v.status === 'maintenance' ? 'selected' : ''}>维修中</option>
                </select>
              </label>
            </div>
            <div class="form-error" id="veh-error" style="margin-top:10px"></div>
          </form>`,
        footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                 <button class="btn btn-primary" data-act="ok">保存</button>`,
        onMount(modal, close) {
          const form = modal.querySelector('#veh-form');
          const errBox = modal.querySelector('#veh-error');
          modal.querySelector('[data-act="cancel"]').onclick = close;
          modal.querySelector('[data-act="ok"]').onclick = async () => {
            const data = U.formData(form);
            if (!data.plate_no) {
              errBox.textContent = '车牌号必填';
              return;
            }
            try {
              if (isEdit) await API.put('/vehicles/' + v.id, data);
              else await API.post('/vehicles', data);
              U.toast('保存成功', 'success');
              close();
              ctx.refresh();
            } catch (err) {
              errBox.textContent = err.message;
            }
          };
        },
      });
    },
  };

  /* ==================== 统计报表 ==================== */
  const reports = {
    async render(ctx) {
      const { content } = ctx;
      content.innerHTML = '<div class="loading">正在汇总数据…</div>';
      let data;
      try {
        data = await API.get('/stats/overview');
      } catch (err) {
        content.innerHTML = `<div class="card"><div class="empty">加载失败：${U.esc(err.message)}</div></div>`;
        return;
      }
      const c = data.cards;
      const exceptionRate = c.totalOrders ? ((c.exception / c.totalOrders) * 100).toFixed(1) : '0.0';

      content.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-icon" style="background:#e0edff;color:#2563eb">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>
            </div>
            <div><div class="kpi-value">${U.num(c.totalOrders)}</div><div class="kpi-label">累计订单</div></div>
          </div>
          <div class="kpi">
            <div class="kpi-icon" style="background:#e3f9ea;color:#16a34a">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 6L9 17l-5-5"/></svg>
            </div>
            <div><div class="kpi-value">${c.signRate}%</div><div class="kpi-label">签收率</div></div>
          </div>
          <div class="kpi">
            <div class="kpi-icon" style="background:#fff3e0;color:#d97706">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
            </div>
            <div><div class="kpi-value">${c.avgDays}</div><div class="kpi-label">平均时效（天）</div></div>
          </div>
          <div class="kpi">
            <div class="kpi-icon" style="background:#fee9e9;color:#dc2626">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>
            </div>
            <div><div class="kpi-value">${exceptionRate}%</div><div class="kpi-label">异常率（${U.num(c.exception)} 单）</div></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div><div class="card-title">近 6 个月订单走势</div><div class="card-sub">订单量 / 已签收 / 异常对比</div></div>
          </div>
          <div class="chart tall" id="rep-monthly"></div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-head"><div><div class="card-title">收货城市分布</div><div class="card-sub">按收货城市统计订单量</div></div></div>
            <div class="chart" id="rep-city"></div>
          </div>
          <div class="card">
            <div class="card-head"><div><div class="card-title">订单状态构成</div><div class="card-sub">全量订单状态占比</div></div></div>
            <div class="chart" id="rep-status"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><div class="card-title">月度明细</div><div class="card-sub">用于核对业务量变化</div></div></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>月份</th><th>订单量</th><th>已签收</th><th>异常</th><th>签收率</th></tr></thead>
              <tbody>
                ${data.trend
                  .map((t) => {
                    const rate = t.total ? ((t.delivered / t.total) * 100).toFixed(0) : 0;
                    return `<tr>
                      <td class="cell-strong">${U.esc(t.month)}</td>
                      <td>${U.num(t.total)}</td>
                      <td>${U.num(t.delivered)}</td>
                      <td>${U.num(t.exception)}</td>
                      <td><div style="display:flex;align-items:center;gap:10px">
                        <div class="progress" style="width:100px"><span style="width:${rate}%"></span></div>
                        <span>${rate}%</span>
                      </div></td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>`;

      Charts.monthlyBar(content.querySelector('#rep-monthly'), data.trend);
      Charts.cityBar(content.querySelector('#rep-city'), data.cityDist);
      Charts.statusPie(content.querySelector('#rep-status'), data.statusDist, c.totalOrders);
    },
  };

  /* ==================== 账号权限 ==================== */
  const users = {
    async render(ctx) {
      const { content } = ctx;
      if (!API.user || API.user.role !== 'admin') {
        content.innerHTML = '<div class="card"><div class="empty">仅管理员可访问该页面</div></div>';
        return;
      }
      content.innerHTML = `
        <div class="card">
          <div class="toolbar">
            <div class="muted">系统账号与角色权限管理</div>
            <div class="grow"></div>
            <button class="btn btn-primary" id="btn-new-user">＋ 新增账号</button>
          </div>
          <div id="user-table"><div class="loading">加载账号…</div></div>
        </div>
        <div class="card">
          <div class="card-head"><div><div class="card-title">角色权限说明</div></div></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>角色</th><th>订单</th><th>调度</th><th>仓储</th><th>客户/车辆</th><th>账号管理</th></tr></thead>
              <tbody>
                <tr><td class="cell-strong">管理员</td><td>全部</td><td>全部</td><td>全部</td><td>全部</td><td>可管理</td></tr>
                <tr><td class="cell-strong">调度员</td><td>新建 / 编辑 / 调度</td><td>全部</td><td>查看</td><td>新建 / 编辑</td><td>—</td></tr>
                <tr><td class="cell-strong">仓管员</td><td>查看</td><td>查看 / 更新节点</td><td>出入库</td><td>查看</td><td>—</td></tr>
              </tbody>
            </table>
          </div>
        </div>`;

      const wrap = content.querySelector('#user-table');
      const load = async () => {
        try {
          const data = await API.get('/auth/users');
          wrap.innerHTML = `
            <div class="table-wrap">
              <table>
                <thead><tr><th>账号</th><th>姓名</th><th>角色</th><th>创建时间</th><th class="ta-r">操作</th></tr></thead>
                <tbody>
                  ${data.items
                    .map(
                      (u) => `
                    <tr data-id="${u.id}">
                      <td class="cell-strong">${U.esc(u.username)}</td>
                      <td>${U.esc(u.name)}</td>
                      <td><span class="badge ${u.role === 'admin' ? 'dispatched' : 'gray'}">${U.esc(
                        U.label(u.role)
                      )}</span></td>
                      <td>${U.shortDate(u.created_at)}</td>
                      <td class="ta-r">
                        <div class="row-actions" style="justify-content:flex-end">
                          <button class="btn btn-sm btn-ghost" data-act="edit">修改</button>
                          ${
                            u.id === API.user.id
                              ? ''
                              : '<button class="btn btn-sm btn-danger" data-act="del">删除</button>'
                          }
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`;
        } catch (err) {
          wrap.innerHTML = `<div class="empty">加载失败：${U.esc(err.message)}</div>`;
        }
      };

      content.querySelector('#btn-new-user').onclick = () => users.openForm(ctx, null);
      wrap.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        const tr = btn.closest('tr');
        const id = Number(tr.dataset.id);
        const list = (await API.get('/auth/users')).items;
        const item = list.find((x) => x.id === id);
        if (btn.dataset.act === 'edit' && item) users.openForm(ctx, item);
        if (btn.dataset.act === 'del') {
          const ok = await U.confirm('删除账号', `确定删除账号「${U.esc(item ? item.username : '')}」？`, '删除');
          if (!ok) return;
          try {
            await API.del('/auth/users/' + id);
            U.toast('已删除', 'success');
            load();
          } catch (err) {
            U.toast(err.message, 'error');
          }
        }
      });

      await load();
    },

    openForm(ctx, item) {
      const u = item || {};
      const isEdit = !!item;
      U.modal({
        title: isEdit ? `修改账号 ${u.username}` : '新增账号',
        body: `
          <form id="user-form">
            <div class="form-grid">
              ${
                isEdit
                  ? ''
                  : `<label class="full"><span class="fl">登录账号<em>*</em></span><input name="username" autocomplete="off" /></label>`
              }
              <label class="full"><span class="fl">姓名<em>*</em></span><input name="name" value="${U.esc(
                u.name || ''
              )}" /></label>
              <label><span class="fl">角色</span>
                <select name="role">
                  <option value="dispatcher" ${u.role === 'dispatcher' ? 'selected' : ''}>调度员</option>
                  <option value="keeper" ${u.role === 'keeper' ? 'selected' : ''}>仓管员</option>
                  <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>管理员</option>
                </select>
              </label>
              <label><span class="fl">${isEdit ? '重置密码（留空不改）' : '密码<em>*</em>'}</span>
                <input name="password" type="password" autocomplete="new-password" /></label>
            </div>
            <div class="form-error" id="user-error" style="margin-top:10px"></div>
          </form>`,
        footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                 <button class="btn btn-primary" data-act="ok">保存</button>`,
        onMount(modal, close) {
          const form = modal.querySelector('#user-form');
          const errBox = modal.querySelector('#user-error');
          modal.querySelector('[data-act="cancel"]').onclick = close;
          modal.querySelector('[data-act="ok"]').onclick = async () => {
            const data = U.formData(form);
            if (!data.name) {
              errBox.textContent = '姓名必填';
              return;
            }
            if (!isEdit && !data.password) {
              errBox.textContent = '请设置初始密码';
              return;
            }
            try {
              if (isEdit) await API.put('/auth/users/' + u.id, data);
              else await API.post('/auth/users', data);
              U.toast('保存成功', 'success');
              close();
              ctx.refresh();
            } catch (err) {
              errBox.textContent = err.message;
            }
          };
        },
      });
    },
  };

  window.Pages = window.Pages || {};
  Object.assign(window.Pages, { warehouse, customers, vehicles, reports, users });
})();