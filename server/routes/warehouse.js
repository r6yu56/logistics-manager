'use strict';

const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const items = db.all(
    `SELECT w.*,
       (SELECT COUNT(*) FROM stock_items si WHERE si.warehouse_id = w.id) AS sku_count,
       (SELECT IFNULL(SUM(si.quantity),0) FROM stock_items si WHERE si.warehouse_id = w.id) AS total_qty
     FROM warehouses w ORDER BY w.id`
  );
  res.json({ items });
});

router.get('/stock', (req, res) => {
  const wid = Number(req.query.warehouse_id) || 0;
  const items = wid
    ? db.all(
        `SELECT si.*, w.name AS warehouse_name FROM stock_items si
         JOIN warehouses w ON w.id = si.warehouse_id
         WHERE si.warehouse_id = ? ORDER BY si.cargo_name`,
        [wid]
      )
    : db.all(
        `SELECT si.*, w.name AS warehouse_name FROM stock_items si
         JOIN warehouses w ON w.id = si.warehouse_id
         ORDER BY w.id, si.cargo_name`
      );
  res.json({ items });
});

router.get('/moves', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const items = db.all(
    `SELECT m.*, w.name AS warehouse_name FROM stock_moves m
     JOIN warehouses w ON w.id = m.warehouse_id
     ORDER BY m.created_at DESC, m.id DESC LIMIT ?`,
    [limit]
  );
  res.json({ items });
});

/** 出入库：{ warehouse_id, type: 'in'|'out', cargo_name, spec, unit, quantity, order_no, note } */
router.post('/moves', requireRole('admin', 'keeper'), (req, res) => {
  const b = req.body || {};
  const warehouseId = Number(b.warehouse_id);
  const type = b.type;
  const qty = Number(b.quantity);

  if (!warehouseId) return res.status(400).json({ error: '请选择仓库' });
  if (!['in', 'out'].includes(type)) return res.status(400).json({ error: '出入库类型不合法' });
  if (!b.cargo_name) return res.status(400).json({ error: '货物名称必填' });
  if (!qty || qty <= 0) return res.status(400).json({ error: '数量必须大于 0' });

  const warehouse = db.get('SELECT * FROM warehouses WHERE id = ?', [warehouseId]);
  if (!warehouse) return res.status(404).json({ error: '仓库不存在' });

  let error = null;
  const tx = db.transaction(() => {
    const item = db.get('SELECT * FROM stock_items WHERE warehouse_id = ? AND cargo_name = ?', [
      warehouseId,
      b.cargo_name,
    ]);
    if (type === 'in') {
      if (item) {
        db.run("UPDATE stock_items SET quantity = quantity + ?, updated_at = datetime('now','localtime') WHERE id = ?", [
          qty,
          item.id,
        ]);
      } else {
        db.run(
          'INSERT INTO stock_items (warehouse_id, cargo_name, spec, unit, quantity) VALUES (?,?,?,?,?)',
          [warehouseId, b.cargo_name, b.spec || null, b.unit || '件', qty]
        );
      }
    } else {
      if (!item) {
        error = `「${b.cargo_name}」在该仓库没有库存`;
        throw new Error(error);
      }
      if (item.quantity < qty) {
        error = `库存不足，当前库存 ${item.quantity}${item.unit}`;
        throw new Error(error);
      }
      db.run("UPDATE stock_items SET quantity = quantity - ?, updated_at = datetime('now','localtime') WHERE id = ?", [
        qty,
        item.id,
      ]);
    }
    db.run(
      'INSERT INTO stock_moves (warehouse_id, type, cargo_name, quantity, order_no, operator, note) VALUES (?,?,?,?,?,?,?)',
      [warehouseId, type, b.cargo_name, qty, b.order_no || null, req.user.name, b.note || null]
    );
  });

  try {
    tx();
  } catch (err) {
    return res.status(400).json({ error: error || '操作失败' });
  }
  res.status(201).json({ ok: true });
});

module.exports = router;