'use strict';

const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const q = (req.query.q || '').trim();
  const rows = q
    ? db.all(
        `SELECT c.*, (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) AS order_count
         FROM customers c
         WHERE c.name LIKE ? OR c.contact LIKE ? OR c.phone LIKE ? OR c.city LIKE ?
         ORDER BY c.id DESC`,
        [`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`]
      )
    : db.all(
        `SELECT c.*, (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) AS order_count
         FROM customers c ORDER BY c.id DESC`
      );
  res.json({ items: rows });
});

router.get('/options', (req, res) => {
  res.json({ items: db.all('SELECT id, name, contact, phone, city, address FROM customers ORDER BY name') });
});

router.post('/', requireRole('admin', 'dispatcher'), (req, res) => {
  const { name, contact, phone, city, address, remark } = req.body || {};
  if (!name) return res.status(400).json({ error: '客户名称必填' });
  const info = db.run(
    'INSERT INTO customers (name, contact, phone, city, address, remark) VALUES (?,?,?,?,?,?)',
    [name, contact || null, phone || null, city || null, address || null, remark || null]
  );
  res.status(201).json({ item: db.get('SELECT * FROM customers WHERE id = ?', [info.lastInsertRowid]) });
});

router.put('/:id', requireRole('admin', 'dispatcher'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.get('SELECT * FROM customers WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: '客户不存在' });
  const { name, contact, phone, city, address, remark } = req.body || {};
  db.run('UPDATE customers SET name=?, contact=?, phone=?, city=?, address=?, remark=? WHERE id=?', [
    name || row.name,
    contact ?? row.contact,
    phone ?? row.phone,
    city ?? row.city,
    address ?? row.address,
    remark ?? row.remark,
    id,
  ]);
  res.json({ item: db.get('SELECT * FROM customers WHERE id = ?', [id]) });
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  db.run('DELETE FROM customers WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

module.exports = router;