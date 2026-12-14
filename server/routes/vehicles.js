'use strict';

const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const rows = db.all(
    `SELECT v.*,
       (SELECT COUNT(*) FROM shipments s WHERE s.vehicle_id = v.id AND s.status = 'in_transit') AS active_trips,
       (SELECT COUNT(*) FROM shipments s WHERE s.vehicle_id = v.id) AS total_trips
     FROM vehicles v ORDER BY v.id`
  );
  res.json({ items: rows });
});

router.post('/', requireRole('admin', 'dispatcher'), (req, res) => {
  const { plate_no, type, capacity, volume, driver_name, driver_phone, status } = req.body || {};
  if (!plate_no) return res.status(400).json({ error: '车牌号必填' });
  const exists = db.get('SELECT id FROM vehicles WHERE plate_no = ?', [plate_no]);
  if (exists) return res.status(400).json({ error: '该车牌已存在' });
  const info = db.run(
    'INSERT INTO vehicles (plate_no, type, capacity, volume, driver_name, driver_phone, status) VALUES (?,?,?,?,?,?,?)',
    [plate_no, type || '', Number(capacity) || 0, Number(volume) || 0, driver_name || '', driver_phone || '', status || 'idle']
  );
  res.status(201).json({ item: db.get('SELECT * FROM vehicles WHERE id = ?', [info.lastInsertRowid]) });
});

router.put('/:id', requireRole('admin', 'dispatcher'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.get('SELECT * FROM vehicles WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: '车辆不存在' });
  const { plate_no, type, capacity, volume, driver_name, driver_phone, status } = req.body || {};
  db.run(
    'UPDATE vehicles SET plate_no=?, type=?, capacity=?, volume=?, driver_name=?, driver_phone=?, status=? WHERE id=?',
    [
      plate_no || row.plate_no,
      type ?? row.type,
      capacity !== undefined ? Number(capacity) : row.capacity,
      volume !== undefined ? Number(volume) : row.volume,
      driver_name ?? row.driver_name,
      driver_phone ?? row.driver_phone,
      status || row.status,
      id,
    ]
  );
  res.json({ item: db.get('SELECT * FROM vehicles WHERE id = ?', [id]) });
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  db.run('DELETE FROM vehicles WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

module.exports = router;