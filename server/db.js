'use strict';

/**
 * 数据库层：使用 node-sqlite3-wasm（SQLite 的 WebAssembly 版本，无需本地编译）。
 * 对外暴露与 better-sqlite3 类似的最小 API，业务代码无需关心底层实现。
 */

const fs = require('fs');
const path = require('path');
const { Database } = require('node-sqlite3-wasm');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_FILE = path.join(DATA_DIR, 'logistics.db');
const LOCK_DIR = `${DB_FILE}.lock`;

function open() {
  // 单实例应用：清理上次异常退出可能残留的锁目录
  if (fs.existsSync(LOCK_DIR)) {
    try {
      fs.rmdirSync(LOCK_DIR);
    } catch (_) {
      /* 忽略 */
    }
  }
  return new Database(DB_FILE);
}

const raw = open();
raw.exec('PRAGMA foreign_keys = ON;');

/** 把普通对象参数转成 SQLite 命名参数（@name） */
function normalize(params) {
  if (params === undefined || params === null) return undefined;
  if (Array.isArray(params)) return params;
  if (typeof params === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(params)) {
      const key = /^[@:$]/.test(k) ? k : `@${k}`;
      out[key] = v === undefined ? null : v;
    }
    return out;
  }
  return params;
}

/** 支持 db.run(sql, [a,b]) / db.run(sql, {k:v}) / db.run(sql, a, b) 三种写法 */
function bindArgs(args) {
  if (args.length === 0) return undefined;
  if (args.length === 1) return normalize(args[0]);
  return args;
}

const db = {
  exec(sql) {
    return raw.exec(sql);
  },
  prepare(sql) {
    const stmt = raw.prepare(sql);
    return {
      run: (...args) => stmt.run(bindArgs(args)),
      get: (...args) => stmt.get(bindArgs(args)),
      all: (...args) => stmt.all(bindArgs(args)),
      finalize: () => stmt.finalize(),
    };
  },
  run(sql, ...args) {
    return raw.run(sql, bindArgs(args));
  },
  get(sql, ...args) {
    return raw.get(sql, bindArgs(args));
  },
  all(sql, ...args) {
    return raw.all(sql, bindArgs(args));
  },
  /** 事务包装：db.transaction(fn)() */
  transaction(fn) {
    return (...args) => {
      raw.exec('BEGIN');
      try {
        const result = fn(...args);
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          raw.exec('ROLLBACK');
        } catch (_) {
          /* 忽略回滚失败 */
        }
        throw err;
      }
    };
  },
  close() {
    raw.close();
  },
};

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'dispatcher',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact TEXT,
  phone TEXT,
  city TEXT,
  address TEXT,
  remark TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plate_no TEXT NOT NULL UNIQUE,
  type TEXT,
  capacity REAL DEFAULT 0,
  volume REAL DEFAULT 0,
  driver_name TEXT,
  driver_phone TEXT,
  status TEXT NOT NULL DEFAULT 'idle',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  cargo_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  weight REAL NOT NULL DEFAULT 0,
  volume REAL NOT NULL DEFAULT 0,
  sender_name TEXT,
  sender_phone TEXT,
  sender_city TEXT,
  sender_address TEXT,
  receiver_name TEXT,
  receiver_phone TEXT,
  receiver_city TEXT,
  receiver_address TEXT,
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'pending',
  remark TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_no TEXT NOT NULL UNIQUE,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
  dispatcher TEXT,
  status TEXT NOT NULL DEFAULT 'created',
  plan_time TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  node TEXT NOT NULL,
  location TEXT,
  description TEXT,
  happened_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  city TEXT,
  address TEXT,
  manager TEXT
);

CREATE TABLE IF NOT EXISTS stock_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  cargo_name TEXT NOT NULL,
  spec TEXT,
  unit TEXT NOT NULL DEFAULT '件',
  quantity REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  cargo_name TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  order_no TEXT,
  operator TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_tracks_shipment ON tracks(shipment_id);
CREATE INDEX IF NOT EXISTS idx_shipments_order ON shipments(order_id);
`);

module.exports = db;