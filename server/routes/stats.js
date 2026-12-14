'use strict';

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

const STATUS_LABEL = {
  pending: '待调度',
  dispatched: '已调度',
  in_transit: '在途',
  delivered: '已签收',
  exception: '异常',
};

function monthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function lastMonths(n) {
  const list = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    list.push(monthKey(d));
  }
  return list;
}

router.get('/overview', (req, res) => {
  const todayOrders = db.get(
    "SELECT COUNT(*) AS c FROM orders WHERE date(created_at) = date('now','localtime')"
  ).c;
  const totalOrders = db.get('SELECT COUNT(*) AS c FROM orders').c;
  const inTransit = db.get(
    "SELECT COUNT(*) AS c FROM orders WHERE status IN ('dispatched','in_transit')"
  ).c;
  const exception = db.get("SELECT COUNT(*) AS c FROM orders WHERE status = 'exception'").c;
  const pending = db.get("SELECT COUNT(*) AS c FROM orders WHERE status = 'pending'").c;
  const shipped = db.get("SELECT COUNT(*) AS c FROM orders WHERE status <> 'pending'").c;
  const delivered = db.get("SELECT COUNT(*) AS c FROM orders WHERE status = 'delivered'").c;
  const signRate = shipped ? Number(((delivered / shipped) * 100).toFixed(1)) : 0;

  const customers = db.get('SELECT COUNT(*) AS c FROM customers').c;
  const vehicles = db.get('SELECT COUNT(*) AS c FROM vehicles').c;
  const vehiclesBusy = db.get("SELECT COUNT(*) AS c FROM vehicles WHERE status = 'busy'").c;

  const avgRow = db.get(
    `SELECT AVG(julianday(delivered_at) - julianday(created_at)) AS d
     FROM shipments WHERE status = 'delivered' AND delivered_at IS NOT NULL`
  );
  const avgDays = avgRow && avgRow.d ? Number(avgRow.d.toFixed(1)) : 0;

  const trendMonths = lastMonths(6);
  const trendRaw = db.all(
    `SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS total,
            SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered,
            SUM(CASE WHEN status = 'exception' THEN 1 ELSE 0 END) AS exception
     FROM orders
     WHERE created_at >= date('now','localtime','-180 day')
     GROUP BY month ORDER BY month`
  );
  const trendMap = new Map(trendRaw.map((r) => [r.month, r]));
  const trend = trendMonths.map((m) => {
    const r = trendMap.get(m) || { total: 0, delivered: 0, exception: 0 };
    return { month: m, total: r.total, delivered: r.delivered, exception: r.exception };
  });

  const statusDist = db
    .all('SELECT status, COUNT(*) AS count FROM orders GROUP BY status')
    .map((r) => ({ status: r.status, label: STATUS_LABEL[r.status] || r.status, count: r.count }));

  const cityDist = db.all(
    `SELECT receiver_city AS city, COUNT(*) AS count FROM orders
     WHERE receiver_city IS NOT NULL AND receiver_city <> ''
     GROUP BY receiver_city ORDER BY count DESC LIMIT 8`
  );

  const recent = db.all(
    `SELECT o.id, o.order_no, o.cargo_name, o.receiver_city, o.status, o.created_at,
            c.name AS customer_name
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
     ORDER BY o.created_at DESC, o.id DESC LIMIT 6`
  );

  res.json({
    cards: {
      todayOrders,
      totalOrders,
      inTransit,
      exception,
      pending,
      delivered,
      signRate,
      customers,
      vehicles,
      vehiclesBusy,
      avgDays,
    },
    trend,
    statusDist,
    cityDist,
    recent,
  });
});

router.get('/status-labels', (req, res) => {
  res.json({ labels: STATUS_LABEL });
});

module.exports = router;