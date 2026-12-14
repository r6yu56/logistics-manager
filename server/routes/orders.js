'use strict';

const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../auth');

const router = express.Router();
router.use(requireAuth);

const STATUSES = ['pending', 'dispatched', 'in_transit', 'delivered', 'exception'];

function nextOrderNo() {
  const now = new Date();
  const prefix = `ORD${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const last = db.get('SELECT order_no FROM orders WHERE order_no LIKE ? ORDER BY order_no DESC LIMIT 1', [
    `${prefix}%`,
  ]);
  const seq = last ? Number(last.order_no.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

function insertOrder(b) {
  const orderNo = nextOrderNo();
  const info = db.run(
    `INSERT INTO orders (
      order_no, customer_id, cargo_name, quantity, weight, volume,
      sender_name, sender_phone, sender_city, sender_address,
      receiver_name, receiver_phone, receiver_city, receiver_address,
      priority, status, remark
    ) VALUES (
      @order_no, @customer_id, @cargo_name, @quantity, @weight, @volume,
      @sender_name, @sender_phone, @sender_city, @sender_address,
      @receiver_name, @receiver_phone, @receiver_city, @receiver_address,
      @priority, 'pending', @remark
    )`,
    {
      order_no: orderNo,
      customer_id: b.customer_id ? Number(b.customer_id) : null,
      cargo_name: b.cargo_name,
      quantity: Number(b.quantity) || 1,
      weight: Number(b.weight) || 0,
      volume: Number(b.volume) || 0,
      sender_name: b.sender_name || null,
      sender_phone: b.sender_phone || null,
      sender_city: b.sender_city || null,
      sender_address: b.sender_address || null,
      receiver_name: b.receiver_name,
      receiver_phone: b.receiver_phone || null,
      receiver_city: b.receiver_city || null,
      receiver_address: b.receiver_address || null,
      priority: b.priority === 'urgent' ? 'urgent' : 'normal',
      remark: b.remark || null,
    }
  );
  return db.get('SELECT * FROM orders WHERE id = ?', [info.lastInsertRowid]);
}

router.get('/', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const size = Math.min(100, Math.max(1, Number(req.query.size) || 10));
  const status = req.query.status;
  const q = String(req.query.q || '').trim();

  const where = [];
  const params = {};
  if (status && STATUSES.includes(status)) {
    where.push('o.status = @status');
    params.status = status;
  }
  if (q) {
    where.push(
      '(o.order_no LIKE @kw OR o.cargo_name LIKE @kw OR o.receiver_name LIKE @kw OR o.receiver_city LIKE @kw)'
    );
    params.kw = `%${q}%`;
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = db.get(`SELECT COUNT(*) AS c FROM orders o ${w}`, params).c;
  const items = db.all(
    `SELECT o.*, c.name AS customer_name,
            s.id AS shipment_id, s.shipment_no, s.status AS shipment_status,
            v.plate_no
     FROM orders o
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN shipments s ON s.order_id = o.id
     LEFT JOIN vehicles v ON v.id = s.vehicle_id
     ${w}
     ORDER BY o.created_at DESC, o.id DESC
     LIMIT @limit OFFSET @offset`,
    { ...params, limit: size, offset: (page - 1) * size }
  );
  res.json({ items, total, page, size, pages: Math.ceil(total / size) || 1 });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const order = db.get(
    `SELECT o.*, c.name AS customer_name FROM orders o
     LEFT JOIN customers c ON c.id = o.customer_id WHERE o.id = ?`,
    [id]
  );
  if (!order) return res.status(404).json({ error: '订单不存在' });
  const shipment = db.get(
    `SELECT s.*, v.plate_no, v.driver_name, v.driver_phone, v.type AS vehicle_type
     FROM shipments s LEFT JOIN vehicles v ON v.id = s.vehicle_id
     WHERE s.order_id = ? ORDER BY s.id DESC LIMIT 1`,
    [id]
  );
  const tracks = shipment
    ? db.all('SELECT * FROM tracks WHERE shipment_id = ? ORDER BY happened_at ASC, id ASC', [shipment.id])
    : [];
  res.json({ order, shipment, tracks });
});

router.post('/', requireRole('admin', 'dispatcher'), (req, res) => {
  const b = req.body || {};
  if (!b.cargo_name) return res.status(400).json({ error: '货物名称必填' });
  if (!b.receiver_name) return res.status(400).json({ error: '收件人必填' });
  const order = insertOrder(b);
  res.status(201).json({ item: order });
});

router.put('/:id', requireRole('admin', 'dispatcher'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: '订单不存在' });
  if (row.status === 'delivered') return res.status(400).json({ error: '已签收订单不可修改' });

  const b = req.body || {};
  db.run(
    `UPDATE orders SET
      customer_id = @customer_id, cargo_name = @cargo_name, quantity = @quantity,
      weight = @weight, volume = @volume,
      sender_name = @sender_name, sender_phone = @sender_phone, sender_city = @sender_city, sender_address = @sender_address,
      receiver_name = @receiver_name, receiver_phone = @receiver_phone, receiver_city = @receiver_city, receiver_address = @receiver_address,
      priority = @priority, remark = @remark, updated_at = datetime('now','localtime')
     WHERE id = @id`,
    {
      id,
      customer_id: b.customer_id !== undefined ? Number(b.customer_id) || null : row.customer_id,
      cargo_name: b.cargo_name || row.cargo_name,
      quantity: b.quantity !== undefined ? Number(b.quantity) : row.quantity,
      weight: b.weight !== undefined ? Number(b.weight) : row.weight,
      volume: b.volume !== undefined ? Number(b.volume) : row.volume,
      sender_name: b.sender_name ?? row.sender_name,
      sender_phone: b.sender_phone ?? row.sender_phone,
      sender_city: b.sender_city ?? row.sender_city,
      sender_address: b.sender_address ?? row.sender_address,
      receiver_name: b.receiver_name || row.receiver_name,
      receiver_phone: b.receiver_phone ?? row.receiver_phone,
      receiver_city: b.receiver_city ?? row.receiver_city,
      receiver_address: b.receiver_address ?? row.receiver_address,
      priority: b.priority || row.priority,
      remark: b.remark ?? row.remark,
    }
  );
  res.json({ item: db.get('SELECT * FROM orders WHERE id = ?', [id]) });
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: '订单不存在' });
  if (['in_transit', 'delivered'].includes(row.status)) {
    return res.status(400).json({ error: '在途或已签收订单不可删除' });
  }
  db.run('DELETE FROM orders WHERE id = ?', [id]);
  res.json({ ok: true });
});

/** 批量导入：{ rows: [{cargo_name, quantity, weight, receiver_name, ...}] } */
router.post('/import', requireRole('admin', 'dispatcher'), (req, res) => {
  const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows : [];
  if (!rows.length) return res.status(400).json({ error: '没有可导入的数据' });
  if (rows.length > 500) return res.status(400).json({ error: '单次最多导入 500 条' });

  const failed = [];
  let created = 0;

  const run = db.transaction(() => {
    rows.forEach((r, idx) => {
      if (!r.cargo_name || !r.receiver_name) {
        failed.push({ row: idx + 1, reason: '货物名称与收件人必填' });
        return;
      }
      let customerId = null;
      if (r.customer) {
        const c = db.get('SELECT id FROM customers WHERE name = ?', [String(r.customer).trim()]);
        if (c) customerId = c.id;
      }
      insertOrder({ ...r, customer_id: customerId });
      created += 1;
    });
  });
  run();

  res.json({ created, failed, total: rows.length });
});

module.exports = router;