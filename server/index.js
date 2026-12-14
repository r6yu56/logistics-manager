'use strict';

const path = require('path');
const express = require('express');

const db = require('./db');
const { seed } = require('./seed');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));

// 首次启动自动写入演示数据
const seedResult = seed();

app.use('/api/auth', require('./routes/auth'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/shipments', require('./routes/shipments'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/vehicles', require('./routes/vehicles'));
app.use('/api/warehouse', require('./routes/warehouse'));
app.use('/api/stats', require('./routes/stats'));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.use(express.static(path.join(__dirname, '..', 'public')));

// 前端单页应用回退（不影响 /api）
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// 统一 JSON 错误响应
app.use((err, req, res, next) => {
  console.error('[server error]', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: '服务器内部错误：' + (err && err.message ? err.message : '未知错误') });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  物流管理系统已启动');
  console.log(`  本机访问 : http://localhost:${PORT}`);
  console.log(`  演示账号 : admin / admin123`);
  console.log(`  　       : dispatch / dispatch123（调度员）`);
  console.log(`  　       : keeper / keeper123（仓管员）`);
  if (seedResult.seeded) console.log('  已自动生成演示数据');
  console.log('');
});

process.on('SIGINT', () => {
  server.close(() => {
    try {
      db.close();
    } catch (_) {
      /* 忽略 */
    }
    process.exit(0);
  });
});

module.exports = app;