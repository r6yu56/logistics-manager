'use strict';

const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../auth');

const router = express.Router();
router.use(requireAuth);

function nextShipmentNo() {
  const now = new Date();
  const prefix = `SF${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const last = db.get(
    'SELECT shipment_no FROM shipments WHERE shipment_no LIKE ? ORDER BY shipment_no DESC LIMIT 1',
    [`${prefix}%`]
  );
  const seq = last ? Number(last.shipment_no.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

router.get('/', (req, res) => {
  const status = req.query.status;
  const where = status ? 'WHERE s.status = @status' : '';
  const items = db.all(
    `SELECT s.*, o.order_no, o.cargo_name, o.receiver_name, o.receiver_city, o.weight,
            v.plate_no, v.driver_name
     FROM shipments s
     JOIN orders o ON o.id = s.order_id
     LEFT JOIN vehicles v ON v.id = s.vehicle_id
     ${where}
     ORDER BY s.created_at DESC, s.id DESC
     LIMIT 200`,
    status ? { status } : undefined
  );
  res.json({ items });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const shipment = db.get(
    `SELECT s.*, o.order_no, o.cargo_name, o.receiver_name, o.receiver_city, o.receiver_address,
            v.plate_no, v.driver_name, v.driver_phone
     FROM shipments s JOIN orders o ON o.id = s.order_id
     LEFT JOIN vehicles v ON v.id = s.vehicle_id
     WHERE s.id = ?`,
    [id]
  );
  if (!shipment) return res.status(404).json({ error: '运单不存在' });
  const tracks = db.all('SELECT * FROM tracks WHERE shipment_id = ? ORDER BY happened_at ASC, id ASC', [id]);
  res.json({ shipment, tracks });
});

/** 调度：为订单创建运单 */
router.post('/', requireRole('admin', 'dispatcher'), (req, res) => {
  const { order_id, vehicle_id, plan_time, dispatcher } = req.body || {};
  const order = db.get('SELECT * FROM orders WHERE id = ?', [Number(order_id)]);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  if (['delivered'].includes(order.status)) return res.status(400).json({ error: '该订单已签收，无需调度' });

  const existing = db.get('SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC LIMIT 1', [order.id]);
  if (existing) {
    // 已存在运单则直接改派车辆
    db.run('UPDATE shipments SET vehicle_id = ?, plan_time = ?, dispatcher = ? WHERE id = ?', [
      vehicle_id ? Number(vehicle_id) : null,
      plan_time || null,
      dispatcher || req.user.name,
      existing.id,
    ]);
    db.run("INSERT INTO tracks (shipment_id, node, location, description) VALUES (?, '改派', ?, ?)", [
      existing.id,
      order.sender_city || '',
      `已改派车辆，调度人：${dispatcher || req.user.name}`,
    ]);
    return res.json({ item: db.get('SELECT * FROM shipments WHERE id = ?', [existing.id]), updated: true });
  }

  const no = nextShipmentNo();
  const info = db.run(
    'INSERT INTO shipments (shipment_no, order_id, vehicle_id, dispatcher, status, plan_time) VALUES (?,?,?,?,?,?)',
    [no, order.id, vehicle_id ? Number(vehicle_id) : null, dispatcher || req.user.name, 'created', plan_time || null]
  );
  const shipmentId = info.lastInsertRowid;

  db.run("UPDATE orders SET status = 'dispatched', updated_at = datetime('now','localtime') WHERE id = ?", [order.id]);
  db.run("INSERT INTO tracks (shipment_id, node, location, description) VALUES (?, '调度', ?, ?)", [
    shipmentId,
    order.sender_city || '',
    `已安排车辆，调度人：${dispatcher || req.user.name}`,
  ]);
  if (vehicle_id) {
    db.run("UPDATE vehicles SET status = 'busy' WHERE id = ?", [Number(vehicle_id)]);
  }

  res.status(201).json({ item: db.get('SELECT * FROM shipments WHERE id = ?', [shipmentId]) });
});

/** 追加轨迹节点 */
router.post('/:id/track', requireRole('admin', 'dispatcher', 'keeper'), (req, res) => {
  const id = Number(req.params.id);
  const shipment = db.get('SELECT * FROM shipments WHERE id = ?', [id]);
  if (!shipment) return res.status(404).json({ error: '运单不存在' });

  const { node, location, description } = req.body || {};
  if (!node) return res.status(400).json({ error: '轨迹节点必填' });

  const tx = db.transaction(() => {
    db.run('INSERT INTO tracks (shipment_id, node, location, description) VALUES (?,?,?,?)', [
      id,
      node,
      location || null,
      description || null,
    ]);

    if (node === '签收') {
      db.run(
        "UPDATE shipments SET status = 'delivered', delivered_at = datetime('now','localtime') WHERE id = ?",
        [id]
      );
      db.run("UPDATE orders SET status = 'delivered', updated_at = datetime('now','localtime') WHERE id = ?", [
        shipment.order_id,
      ]);
      if (shipment.vehicle_id) db.run("UPDATE vehicles SET status = 'idle' WHERE id = ?", [shipment.vehicle_id]);
    } else if (node === '异常') {
      db.run("UPDATE shipments SET status = 'exception' WHERE id = ?", [id]);
      db.run("UPDATE orders SET status = 'exception', updated_at = datetime('now','localtime') WHERE id = ?", [
        shipment.order_id,
      ]);
    } else if (['发车', '运输中', '中转', '派送'].includes(node)) {
      db.run("UPDATE shipments SET status = 'in_transit' WHERE id = ?", [id]);
      db.run("UPDATE orders SET status = 'in_transit', updated_at = datetime('now','localtime') WHERE id = ?", [
        shipment.order_id,
      ]);
    }
  });
  tx();

  res.json({
    item: db.get('SELECT * FROM shipments WHERE id = ?', [id]),
    tracks: db.all('SELECT * FROM tracks WHERE shipment_id = ? ORDER BY happened_at ASC, id ASC', [id]),
  });
});

/** 运单状态直接变更 */
router.put('/:id/status', requireRole('admin', 'dispatcher'), (req, res) => {
  const id = Number(req.params.id);
  const shipment = db.get('SELECT * FROM shipments WHERE id = ?', [id]);
  if (!shipment) return res.status(404).json({ error: '运单不存在' });
  const status = String((req.body || {}).status || '');
  if (!['created', 'in_transit', 'delivered', 'exception'].includes(status)) {
    return res.status(400).json({ error: '状态不合法' });
  }
  const orderStatusMap = { created: 'dispatched', in_transit: 'in_transit', delivered: 'delivered', exception: 'exception' };
  const tx = db.transaction(() => {
    db.run('UPDATE shipments SET status = ? WHERE id = ?', [status, id]);
    db.run("UPDATE orders SET status = ?, updated_at = datetime('now','localtime') WHERE id = ?", [
      orderStatusMap[status],
      shipment.order_id,
    ]);
    if (status === 'delivered') {
      db.run("UPDATE shipments SET delivered_at = datetime('now','localtime') WHERE id = ?", [id]);
      if (shipment.vehicle_id) db.run("UPDATE vehicles SET status = 'idle' WHERE id = ?", [shipment.vehicle_id]);
    }
    db.run('INSERT INTO tracks (shipment_id, node, location, description) VALUES (?,?,?,?)', [
      id,
      status === 'delivered' ? '签收' : status === 'exception' ? '异常' : '状态更新',
      null,
      `运单状态更新为「${status}」，操作人：${req.user.name}`,
    ]);
  });
  tx();
  res.json({ item: db.get('SELECT * FROM shipments WHERE id = ?', [id]) });
});

module.exports = router;