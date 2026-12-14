'use strict';

const express = require('express');
const db = require('../db');
const { verifyPassword, issueToken, requireAuth, requireRole, hashPassword } = require('../auth');

const router = express.Router();

function publicUser(u) {
  return { id: u.id, username: u.username, name: u.name, role: u.role, created_at: u.created_at };
}

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: '请输入账号和密码' });
  const user = db.get('SELECT * FROM users WHERE username = ?', [String(username).trim()]);
  if (!user || !verifyPassword(password, user.password)) {
    return res.status(401).json({ error: '账号或密码不正确' });
  }
  res.json({ token: issueToken(user), user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.get('SELECT * FROM users WHERE id = ?', [req.user.uid]);
  if (!user) return res.status(401).json({ error: '账号不存在' });
  res.json({ user: publicUser(user) });
});

router.get('/users', requireAuth, requireRole('admin'), (req, res) => {
  const rows = db.all('SELECT * FROM users ORDER BY id');
  res.json({ items: rows.map(publicUser) });
});

router.post('/users', requireAuth, requireRole('admin'), (req, res) => {
  const { username, password, name, role } = req.body || {};
  if (!username || !password || !name) return res.status(400).json({ error: '账号、密码、姓名均为必填' });
  if (!['admin', 'dispatcher', 'keeper'].includes(role)) return res.status(400).json({ error: '角色不合法' });
  const exists = db.get('SELECT id FROM users WHERE username = ?', [String(username).trim()]);
  if (exists) return res.status(400).json({ error: '该账号已存在' });
  const info = db.run('INSERT INTO users (username, password, name, role) VALUES (?,?,?,?)', [
    String(username).trim(),
    hashPassword(password),
    name,
    role,
  ]);
  const user = db.get('SELECT * FROM users WHERE id = ?', [info.lastInsertRowid]);
  res.status(201).json({ user: publicUser(user) });
});

router.put('/users/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const user = db.get('SELECT * FROM users WHERE id = ?', [id]);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  const { name, role, password } = req.body || {};
  const nextRole = ['admin', 'dispatcher', 'keeper'].includes(role) ? role : user.role;
  db.run('UPDATE users SET name = ?, role = ? WHERE id = ?', [name || user.name, nextRole, id]);
  if (password) db.run('UPDATE users SET password = ? WHERE id = ?', [hashPassword(password), id]);
  res.json({ ok: true });
});

router.delete('/users/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.uid) return res.status(400).json({ error: '不能删除当前登录账号' });
  db.run('DELETE FROM users WHERE id = ?', [id]);
  res.json({ ok: true });
});

module.exports = router;