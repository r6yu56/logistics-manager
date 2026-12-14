/* 页面：订单管理 & 调度运单 */
(function () {
  'use strict';

  const ORDER_STATUS = [
    { key: '', label: '全部' },
    { key: 'pending', label: '待调度' },
    { key: 'dispatched', label: '已调度' },
    { key: 'in_transit', label: '在途' },
    { key: 'delivered', label: '已签收' },
    { key: 'exception', label: '异常' },
  ];

  const SHIP_STATUS = [
    { key: '', label: '全部' },
    { key: 'created', label: '待发车' },
    { key: 'in_transit', label: '在途' },
    { key: 'delivered', label: '已签收' },
    { key: 'exception', label: '异常' },
  ];

  const TRACK_NODES = ['揽收', '发车', '中转', '派送', '签收', '异常'];

  function pagerHtml(info) {
    const { page, pages, total, size } = info;
    const from = total === 0 ? 0 : (page - 1) * size + 1;
    const to = Math.min(page * size, total);
    let nums = '';
    const start = Math.max(1, page - 2);
    const end = Math.min(pages, start + 4);
    for (let i = start; i <= end; i++) {
      nums += `<button data-page="${i}" class="${i === page ? 'active' : ''}">${i}</button>`;
    }
    return `<div class="pagination">
        <div>共 ${U.num(total)} 条，当前 ${from}-${to} 条</div>
        <div class="pager">
          <button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>上一页</button>
          ${nums}
          <button data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>下一页</button>
        </div>
      </div>`;
  }

  function statusSegmented(list, active, id) {
    return `<div class="segmented" id="${id}">${list
      .map(
        (s) =>
          `<button type="button" data-status="${s.key}" class="${s.key === active ? 'active' : ''}">${s.label}</button>`
      )
      .join('')}</div>`;
  }

  /* ==================== 订单列表 ==================== */
  const orders = {
    async render(ctx) {
      const { content, state } = ctx;
      const s = state.orders;

      content.innerHTML = `
        <div class="card">
          <div class="toolbar">
            ${statusSegmented(ORDER_STATUS, s.status, 'order-status')}
            <div class="grow"></div>
            <div class="search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
              <input id="order-search" placeholder="搜索单号 / 货物 / 收件人 / 城市" value="${U.esc(s.q)}" />
            </div>
            <button class="btn btn-ghost" id="btn-refresh">刷新</button>
            <button class="btn btn-ghost" id="btn-import">批量导入</button>
            <button class="btn btn-primary" id="btn-new-order">＋ 新建订单</button>
          </div>
          <div id="order-table"><div class="loading">正在加载订单…</div></div>
          <div id="order-pager"></div>
        </div>`;

      const tableWrap = content.querySelector('#order-table');
      const pagerWrap = content.querySelector('#order-pager');

      const load = async () => {
        tableWrap.innerHTML = '<div class="loading">正在加载订单…</div>';
        try {
          const qs = `?page=${s.page}&size=${s.size}${s.status ? `&status=${s.status}` : ''}${
            s.q ? `&q=${encodeURIComponent(s.q)}` : ''
          }`;
          const data = await API.get('/orders' + qs);
          if (!data.items.length) {
            tableWrap.innerHTML = U.empty('没有符合条件的订单');
            pagerWrap.innerHTML = '';
            return;
          }
          tableWrap.innerHTML = `
            <div class="table-wrap">
              <table>
                <thead><tr>
                  <th>订单号 / 客户</th><th>货物</th><th>线路</th><th>优先级</th>
                  <th>状态</th><th>创建时间</th><th class="ta-r">操作</th>
                </tr></thead>
                <tbody>
                  ${data.items
                    .map(
                      (o) => `
                    <tr data-id="${o.id}">
                      <td>
                        <div class="cell-strong">${U.esc(o.order_no)}</div>
                        <div class="cell-sub">${U.esc(o.customer_name || '散客')}</div>
                      </td>
                      <td>
                        <div class="cell-strong">${U.esc(o.cargo_name)}</div>
                        <div class="cell-sub">${U.num(o.quantity)} 件 · ${U.num(o.weight)} kg</div>
                      </td>
                      <td>
                        ${U.esc(o.sender_city || '-')} → ${U.esc(o.receiver_city || '-')}
                        <div class="cell-sub">${U.esc(o.receiver_name || '')} ${U.esc(o.receiver_phone || '')}</div>
                      </td>
                      <td>${o.priority === 'urgent' ? U.badge('urgent', 'urgent') : '<span class="muted">普通</span>'}</td>
                      <td>${U.badge(o.status)}</td>
                      <td>${U.shortDate(o.created_at)}</td>
                      <td class="ta-r" style="min-width:186px">
                        <div class="row-actions" style="justify-content:flex-end">
                          <button class="btn btn-sm btn-ghost" data-act="detail">详情</button>
                          ${
                            ['pending', 'dispatched'].includes(o.status)
                              ? `<button class="btn btn-sm btn-soft" data-act="dispatch">调度</button>`
                              : `<button class="btn btn-sm btn-soft" style="visibility:hidden" tabindex="-1" aria-hidden="true">调度</button>`
                          }
                          ${
                            API.user && API.user.role === 'admin' && !['in_transit', 'delivered'].includes(o.status)
                              ? `<button class="btn btn-sm btn-danger" data-act="delete">删除</button>`
                              : `<button class="btn btn-sm btn-danger" style="visibility:hidden" tabindex="-1" aria-hidden="true">删除</button>`
                          }
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`;
          pagerWrap.innerHTML = pagerHtml(data);
          pagerWrap.querySelectorAll('button[data-page]').forEach((btn) => {
            btn.onclick = () => {
              const p = Number(btn.dataset.page);
              if (p >= 1 && p <= data.pages) {
                s.page = p;
                load();
              }
            };
          });
        } catch (err) {
          tableWrap.innerHTML = `<div class="empty">加载失败：${U.esc(err.message)}</div>`;
        }
      };

      content.querySelector('#order-status').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-status]');
        if (!btn) return;
        content.querySelectorAll('#order-status button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        s.status = btn.dataset.status;
        s.page = 1;
        load();
      });

      const search = content.querySelector('#order-search');
      search.addEventListener(
        'input',
        U.debounce(() => {
          s.q = search.value.trim();
          s.page = 1;
          load();
        }, 350)
      );

      content.querySelector('#btn-refresh').onclick = load;
      content.querySelector('#btn-new-order').onclick = () => orders.openForm(ctx, null);
      content.querySelector('#btn-import').onclick = () => orders.openImport(ctx);

      tableWrap.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        const tr = btn.closest('tr');
        const id = Number(tr.dataset.id);
        const act = btn.dataset.act;
        if (act === 'detail') return orders.openDetail(ctx, id);
        if (act === 'dispatch') return orders.openSchedule(ctx, id);
        if (act === 'delete') {
          const ok = await U.confirm('删除订单', '删除后不可恢复，确定删除该订单吗？', '删除');
          if (!ok) return;
          try {
            await API.del('/orders/' + id);
            U.toast('订单已删除', 'success');
            load();
          } catch (err) {
            U.toast(err.message, 'error');
          }
        }
      });

      await load();
    },

    /* ---------- 新建 / 编辑 ---------- */
    async openForm(ctx, order) {
      let customers = [];
      try {
        customers = (await API.get('/customers/options')).items;
      } catch (_) {
        customers = [];
      }
      const o = order || {};
      const isEdit = !!order;

      U.modal({
        title: isEdit ? `编辑订单 ${o.order_no}` : '新建订单',
        wide: true,
        body: `
          <form id="order-form">
            <div class="form-grid">
              <label class="full"><span class="fl">客户</span>
                <select name="customer_id">
                  <option value="">散客 / 不关联客户</option>
                  ${customers
                    .map(
                      (c) =>
                        `<option value="${c.id}" ${Number(o.customer_id) === c.id ? 'selected' : ''}>${U.esc(
                          c.name
                        )}</option>`
                    )
                    .join('')}
                </select>
              </label>
              <label><span class="fl">货物名称<em>*</em></span><input name="cargo_name" value="${U.esc(
                o.cargo_name || ''
              )}" placeholder="如：家用电器" /></label>
              <label><span class="fl">数量</span><input name="quantity" type="number" min="1" value="${U.esc(
                o.quantity || 1
              )}" /></label>
              <label><span class="fl">重量（kg）</span><input name="weight" type="number" min="0" step="0.1" value="${U.esc(
                o.weight || ''
              )}" /></label>
              <label><span class="fl">体积（m³）</span><input name="volume" type="number" min="0" step="0.1" value="${U.esc(
                o.volume || ''
              )}" /></label>
              <label><span class="fl">发件人</span><input name="sender_name" value="${U.esc(
                o.sender_name || ''
              )}" /></label>
              <label><span class="fl">发件电话</span><input name="sender_phone" value="${U.esc(
                o.sender_phone || ''
              )}" /></label>
              <label><span class="fl">发件城市</span><input name="sender_city" value="${U.esc(
                o.sender_city || ''
              )}" placeholder="如：贵阳" /></label>
              <label><span class="fl">发件地址</span><input name="sender_address" value="${U.esc(
                o.sender_address || ''
              )}" /></label>
              <label><span class="fl">收件人<em>*</em></span><input name="receiver_name" value="${U.esc(
                o.receiver_name || ''
              )}" /></label>
              <label><span class="fl">收件电话</span><input name="receiver_phone" value="${U.esc(
                o.receiver_phone || ''
              )}" /></label>
              <label><span class="fl">收件城市</span><input name="receiver_city" value="${U.esc(
                o.receiver_city || ''
              )}" placeholder="如：昆明" /></label>
              <label><span class="fl">收件地址</span><input name="receiver_address" value="${U.esc(
                o.receiver_address || ''
              )}" /></label>
              <label><span class="fl">优先级</span>
                <select name="priority">
                  <option value="normal" ${o.priority !== 'urgent' ? 'selected' : ''}>普通</option>
                  <option value="urgent" ${o.priority === 'urgent' ? 'selected' : ''}>加急</option>
                </select>
              </label>
              <label class="full"><span class="fl">备注</span><textarea name="remark" placeholder="如：轻拿轻放、需提前电话联系">${U.esc(
                o.remark || ''
              )}</textarea></label>
            </div>
            <div class="form-error" id="order-form-error" style="margin-top:12px"></div>
          </form>`,
        footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                 <button class="btn btn-primary" data-act="save">${isEdit ? '保存修改' : '创建订单'}</button>`,
        onMount(modal, close) {
          const form = modal.querySelector('#order-form');
          const errBox = modal.querySelector('#order-form-error');

          const select = form.querySelector('[name="customer_id"]');
          select.addEventListener('change', () => {
            const c = customers.find((x) => String(x.id) === select.value);
            if (!c) return;
            if (!form.sender_name.value) form.sender_name.value = c.contact || '';
            if (!form.sender_phone.value) form.sender_phone.value = c.phone || '';
            if (!form.sender_city.value) form.sender_city.value = c.city || '';
            if (!form.sender_address.value) form.sender_address.value = c.address || '';
          });

          modal.querySelector('[data-act="cancel"]').onclick = close;
          modal.querySelector('[data-act="save"]').onclick = async () => {
            const data = U.formData(form);
            if (!data.cargo_name) {
              errBox.textContent = '请填写货物名称';
              return;
            }
            if (!data.receiver_name) {
              errBox.textContent = '请填写收件人';
              return;
            }
            errBox.textContent = '';
            const btn = modal.querySelector('[data-act="save"]');
            btn.disabled = true;
            try {
              if (isEdit) await API.put('/orders/' + o.id, data);
              else await API.post('/orders', data);
              U.toast(isEdit ? '订单已更新' : '订单创建成功', 'success');
              close();
              ctx.refresh();
            } catch (err) {
              errBox.textContent = err.message;
            } finally {
              btn.disabled = false;
            }
          };
        },
      });
    },

    /* ---------- 批量导入 ---------- */
    openImport(ctx) {
      U.modal({
        title: '批量导入订单',
        wide: true,
        body: `
          <div class="hint" style="margin-top:0;line-height:1.9">
            每行一条订单，字段用英文逗号分隔：<br />
            <b>货物名称, 数量, 重量(kg), 收件人, 收件电话, 收件城市, 收件地址, 客户名称(可选)</b>
          </div>
          <textarea id="import-text" style="min-height:210px;margin-top:12px;font-family:Consolas,monospace;font-size:12.5px"
            placeholder="家用电器,10,350,张先生,13900001111,成都,成都市武侯区人民南路 66 号,云仓供应链有限公司
服装鞋帽,20,120,李女士,13900002222,昆明,昆明市盘龙区北京路 88 号"></textarea>
          <div class="form-error" id="import-error" style="margin-top:10px"></div>
          <div id="import-result"></div>`,
        footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                 <button class="btn btn-primary" data-act="run">开始导入</button>`,
        onMount(modal, close) {
          const errBox = modal.querySelector('#import-error');
          const resultBox = modal.querySelector('#import-result');
          modal.querySelector('[data-act="cancel"]').onclick = close;
          modal.querySelector('[data-act="run"]').onclick = async () => {
            const raw = modal.querySelector('#import-text').value.trim();
            if (!raw) {
              errBox.textContent = '请先粘贴订单数据';
              return;
            }
            const rows = raw
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) => {
                const cells = line.split(',').map((c) => c.trim());
                return {
                  cargo_name: cells[0] || '',
                  quantity: Number(cells[1]) || 1,
                  weight: Number(cells[2]) || 0,
                  receiver_name: cells[3] || '',
                  receiver_phone: cells[4] || '',
                  receiver_city: cells[5] || '',
                  receiver_address: cells[6] || '',
                  customer: cells[7] || '',
                };
              });
            errBox.textContent = '';
            try {
              const res = await API.post('/orders/import', { rows });
              resultBox.innerHTML = `<div class="hint" style="color:#15803d">成功导入 ${res.created} 条${
                res.failed.length ? `，失败 ${res.failed.length} 条` : ''
              }</div>`;
              if (res.failed.length) {
                resultBox.innerHTML += `<div class="hint" style="color:#b91c1c">${res.failed
                  .slice(0, 5)
                  .map((f) => `第 ${f.row} 行：${U.esc(f.reason)}`)
                  .join('<br/>')}</div>`;
              }
              U.toast(`导入完成，共 ${res.created} 条`, 'success');
              ctx.refresh();
            } catch (err) {
              errBox.textContent = err.message;
            }
          };
        },
      });
    },

    /* ---------- 订单详情 ---------- */
    async openDetail(ctx, id) {
      let data;
      try {
        data = await API.get('/orders/' + id);
      } catch (err) {
        return U.toast(err.message, 'error');
      }
      const { order: o, shipment, tracks } = data;

      const timeline = tracks.length
        ? `<div class="timeline">${tracks
            .map(
              (t, i) => `
            <div class="tl-item ${i === tracks.length - 1 ? 'active' : ''} ${
                t.node === '异常' ? 'danger' : ''
              }">
              <div class="tl-time">${U.esc(t.happened_at)}</div>
              <div class="tl-title">${U.esc(t.node)}${t.location ? ` · ${U.esc(t.location)}` : ''}</div>
              <div class="tl-desc">${U.esc(t.description || '')}</div>
            </div>`
            )
            .join('')}</div>`
        : '<div class="hint">该订单尚未产生物流轨迹</div>';

      const close = U.drawer({
        title: o.order_no,
        subtitle: `${o.cargo_name} · ${U.label(o.status)}`,
        body: `
          <div class="section-title">订单信息</div>
          <div class="info-grid">
            <div class="info-item"><div class="k">客户</div><div class="v">${U.esc(o.customer_name || '散客')}</div></div>
            <div class="info-item"><div class="k">状态</div><div class="v">${U.badge(o.status)}</div></div>
            <div class="info-item"><div class="k">货物</div><div class="v">${U.esc(o.cargo_name)}（${U.num(
          o.quantity
        )} 件）</div></div>
            <div class="info-item"><div class="k">重量 / 体积</div><div class="v">${U.num(o.weight)} kg / ${U.num(
          o.volume
        )} m³</div></div>
            <div class="info-item full"><div class="k">发件</div><div class="v">${U.esc(
              o.sender_name || '-'
            )} ${U.esc(o.sender_phone || '')}<br/>${U.esc(o.sender_city || '')} ${U.esc(o.sender_address || '')}</div></div>
            <div class="info-item full"><div class="k">收件</div><div class="v">${U.esc(
              o.receiver_name || '-'
            )} ${U.esc(o.receiver_phone || '')}<br/>${U.esc(o.receiver_city || '')} ${U.esc(
          o.receiver_address || ''
        )}</div></div>
            <div class="info-item"><div class="k">创建时间</div><div class="v">${U.esc(o.created_at)}</div></div>
            <div class="info-item"><div class="k">优先级</div><div class="v">${
              o.priority === 'urgent' ? '加急' : '普通'
            }</div></div>
            ${o.remark ? `<div class="info-item full"><div class="k">备注</div><div class="v">${U.esc(o.remark)}</div></div>` : ''}
          </div>

          <div class="section-title">运单与车辆</div>
          ${
            shipment
              ? `<div class="info-grid">
                   <div class="info-item"><div class="k">运单号</div><div class="v">${U.esc(
                     shipment.shipment_no
                   )}</div></div>
                   <div class="info-item"><div class="k">运单状态</div><div class="v">${U.badge(
                     shipment.status
                   )}</div></div>
                   <div class="info-item"><div class="k">车辆</div><div class="v">${U.esc(
                     shipment.plate_no || '未分配'
                   )}</div></div>
                   <div class="info-item"><div class="k">司机</div><div class="v">${U.esc(
                     shipment.driver_name || '-'
                   )} ${U.esc(shipment.driver_phone || '')}</div></div>
                   <div class="info-item"><div class="k">计划送达</div><div class="v">${U.esc(
                     shipment.plan_time || '-'
                   )}</div></div>
                   <div class="info-item"><div class="k">实际签收</div><div class="v">${U.esc(
                     shipment.delivered_at || '-'
                   )}</div></div>
                 </div>`
              : '<div class="hint">尚未调度，可在下方点击「去调度」分配车辆</div>'
          }

          <div class="section-title">物流轨迹</div>
          ${timeline}`,
        footer: `
          ${
            ['pending', 'dispatched'].includes(o.status)
              ? '<button class="btn btn-ghost" data-act="dispatch">调度车辆</button>'
              : ''
          }
          ${
            shipment && shipment.status !== 'delivered'
              ? '<button class="btn btn-ghost" data-act="track">追加轨迹</button>'
              : ''
          }
          <button class="btn btn-primary" data-act="close">关闭</button>`,
        onMount(drawer, closeFn) {
          drawer.querySelector('[data-act="close"]').onclick = closeFn;
          const d = drawer.querySelector('[data-act="dispatch"]');
          if (d)
            d.onclick = () => {
              closeFn();
              orders.openSchedule(ctx, o.id);
            };
          const t = drawer.querySelector('[data-act="track"]');
          if (t)
            t.onclick = () => {
              closeFn();
              dispatch.openTrack(ctx, shipment.id);
            };
        },
      });
      return close;
    },

    /* ---------- 调度 ---------- */
    async openSchedule(ctx, orderId) {
      let order, vehicles;
      try {
        order = (await API.get('/orders/' + orderId)).order;
        vehicles = (await API.get('/vehicles')).items;
      } catch (err) {
        return U.toast(err.message, 'error');
      }
      const idle = vehicles.filter((v) => v.status !== 'maintenance');

      U.modal({
        title: '调度车辆',
        body: `
          <div class="hint" style="margin-top:0;margin-bottom:14px">
            订单 <b>${U.esc(order.order_no)}</b> · ${U.esc(order.cargo_name)} · 
            ${U.esc(order.sender_city || '-')} → ${U.esc(order.receiver_city || '-')}
          </div>
          <form id="dispatch-form">
            <label class="fl">选择车辆</label>
            <select name="vehicle_id">
              <option value="">暂不指定车辆</option>
              ${idle
                .map(
                  (v) =>
                    `<option value="${v.id}">${U.esc(v.plate_no)} · ${U.esc(v.type || '')} · ${
                      v.driver_name || '无司机'
                    }${v.status === 'busy' ? '（运输中）' : ''}</option>`
                )
                .join('')}
            </select>
            <label class="fl" style="margin-top:14px">计划送达时间</label>
            <input name="plan_time" placeholder="如：2026-12-18 18:00:00" />
            <div class="hint">留空表示不设置计划时间；运单号将自动生成。</div>
            <div class="form-error" id="dispatch-error" style="margin-top:10px"></div>
          </form>`,
        footer: `<button class="btn btn-ghost" data-act="cancel">取消</button>
                 <button class="btn btn-primary" data-act="ok">确认调度</button>`,
        onMount(modal, close) {
          const form = modal.querySelector('#dispatch-form');
          const errBox = modal.querySelector('#dispatch-error');
          modal.querySelector('[data-act="cancel"]').onclick = close;
          modal.querySelector('[data-act="ok"]').onclick = async () => {
            const data = U.formData(form);
            try {
              await API.post('/shipments', {
                order_id: orderId,
                vehicle_id: data.vehicle_id ? Number(data.vehicle_id) : null,
                plan_time: data.plan_time || null,
              });
              U.toast('调度成功', 'success');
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

  /* ==================== 调度运单 ==================== */
  const dispatch = {
    async render(ctx) {
      const { content, state } = ctx;
      const s = state.shipments;

      content.innerHTML = `
        <div class="card">
          <div class="toolbar">
            ${statusSegmented(SHIP_STATUS, s.status, 'ship-status')}
            <div class="grow"></div>
            <button class="btn btn-ghost" id="btn-refresh-ship">刷新</button>
          </div>
          <div id="ship-table"><div class="loading">正在加载运单…</div></div>
        </div>`;

      const wrap = content.querySelector('#ship-table');

      const load = async () => {
        wrap.innerHTML = '<div class="loading">正在加载运单…</div>';
        try {
          const data = await API.get('/shipments' + (s.status ? `?status=${s.status}` : ''));
          if (!data.items.length) {
            wrap.innerHTML = U.empty('暂无运单');
            return;
          }
          wrap.innerHTML = `
            <div class="table-wrap">
              <table>
                <thead><tr>
                  <th>运单号 / 订单号</th><th>货物</th><th>收件城市</th><th>车辆 / 司机</th>
                  <th>状态</th><th>调度时间</th><th class="ta-r">操作</th>
                </tr></thead>
                <tbody>
                  ${data.items
                    .map(
                      (it) => `
                    <tr data-id="${it.id}">
                      <td><div class="cell-strong">${U.esc(it.shipment_no)}</div>
                          <div class="cell-sub">${U.esc(it.order_no)}</div></td>
                      <td>${U.esc(it.cargo_name)}</td>
                      <td>${U.esc(it.receiver_city || '-')}<div class="cell-sub">${U.esc(
                        it.receiver_name || ''
                      )}</div></td>
                      <td>${U.esc(it.plate_no || '未分配')}<div class="cell-sub">${U.esc(
                        it.driver_name || ''
                      )}</div></td>
                      <td>${U.badge(it.status)}</td>
                      <td>${U.shortDate(it.created_at)}</td>
                      <td class="ta-r">
                        <div class="row-actions" style="justify-content:flex-end">
                          <button class="btn btn-sm btn-ghost" data-act="detail">轨迹</button>
                          ${
                            it.status !== 'delivered'
                              ? '<button class="btn btn-sm btn-soft" data-act="track">更新节点</button>'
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

      content.querySelector('#ship-status').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-status]');
        if (!btn) return;
        content.querySelectorAll('#ship-status button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        s.status = btn.dataset.status;
        load();
      });

      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        const id = Number(btn.closest('tr').dataset.id);
        if (btn.dataset.act === 'detail' || btn.dataset.act === 'track') {
          dispatch.openTrack(ctx, id, btn.dataset.act === 'detail');
        }
      });

      content.querySelector('#btn-refresh-ship').onclick = load;
      await load();
    },

    async openTrack(ctx, shipmentId, readOnly) {
      let data;
      try {
        data = await API.get('/shipments/' + shipmentId);
      } catch (err) {
        return U.toast(err.message, 'error');
      }
      const { shipment: sp, tracks } = data;

      const timeline = tracks.length
        ? `<div class="timeline">${tracks
            .map(
              (t, i) =>
                `<div class="tl-item ${i === tracks.length - 1 ? 'active' : ''} ${
                  t.node === '异常' ? 'danger' : ''
                }">
                  <div class="tl-time">${U.esc(t.happened_at)}</div>
                  <div class="tl-title">${U.esc(t.node)}${t.location ? ` · ${U.esc(t.location)}` : ''}</div>
                  <div class="tl-desc">${U.esc(t.description || '')}</div>
                </div>`
            )
            .join('')}</div>`
        : '<div class="hint">暂无轨迹</div>';

      U.modal({
        title: `运单 ${sp.shipment_no}`,
        wide: true,
        body: `
          <div class="info-grid">
            <div class="info-item"><div class="k">订单号</div><div class="v">${U.esc(sp.order_no)}</div></div>
            <div class="info-item"><div class="k">状态</div><div class="v">${U.badge(sp.status)}</div></div>
            <div class="info-item"><div class="k">货物</div><div class="v">${U.esc(sp.cargo_name)}</div></div>
            <div class="info-item"><div class="k">收货地址</div><div class="v">${U.esc(
              sp.receiver_city || ''
            )} ${U.esc(sp.receiver_address || '')}</div></div>
            <div class="info-item"><div class="k">车辆</div><div class="v">${U.esc(sp.plate_no || '未分配')}</div></div>
            <div class="info-item"><div class="k">司机</div><div class="v">${U.esc(
              sp.driver_name || '-'
            )} ${U.esc(sp.driver_phone || '')}</div></div>
          </div>

          <div class="section-title">物流轨迹</div>
          ${timeline}

          ${
            readOnly || sp.status === 'delivered'
              ? ''
              : `
          <div class="section-title">追加轨迹节点</div>
          <form id="track-form">
            <div class="form-grid">
              <label><span class="fl">节点类型</span>
                <select name="node">${TRACK_NODES.map((n) => `<option>${n}</option>`).join('')}</select>
              </label>
              <label><span class="fl">所在位置</span><input name="location" placeholder="如：贵阳转运中心" /></label>
              <label class="full"><span class="fl">描述</span><input name="description" placeholder="如：货物已装车发出" /></label>
            </div>
            <div class="form-error" id="track-error" style="margin-top:10px"></div>
          </form>`
          }`,
        footer: readOnly
          ? '<button class="btn btn-primary" data-act="close">关闭</button>'
          : `<button class="btn btn-ghost" data-act="close">关闭</button>
             <button class="btn btn-primary" data-act="save">提交节点</button>`,
        onMount(modal, close) {
          modal.querySelector('[data-act="close"]').onclick = close;
          const save = modal.querySelector('[data-act="save"]');
          if (!save) return;
          save.onclick = async () => {
            const form = modal.querySelector('#track-form');
            const errBox = modal.querySelector('#track-error');
            const data2 = U.formData(form);
            try {
              await API.post(`/shipments/${shipmentId}/track`, data2);
              U.toast('轨迹已更新', 'success');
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
  window.Pages.orders = orders;
  window.Pages.dispatch = dispatch;
})();