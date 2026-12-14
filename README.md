# 运通物流管理系统（Logistics Manager）

[![CI](https://github.com/r6yu56/logistics-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/r6yu56/logistics-manager/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](#license)

一个开箱即用的轻量级物流管理后台，覆盖 **订单 → 调度 → 运输轨迹 → 签收 → 仓储 → 报表** 的完整业务闭环。

前端为原生 HTML/CSS/JavaScript（无需构建工具），后端为 Node.js + Express，数据落在本地 SQLite 数据库（WebAssembly 版本，**不需要在 Windows 上安装 C++ 编译环境**）。

## 功能模块

| 模块 | 能力 |
| --- | --- |
| 仪表盘 | 今日单量、在途、待调度、异常、签收率、平均时效；近 6 个月趋势、状态构成、城市流向、最近订单 |
| 订单管理 | 建单、编辑、删除、按状态/关键字检索、分页、批量导入、订单详情（含运单与轨迹） |
| 调度运单 | 为订单分配车辆并生成运单号、改派、追加轨迹节点（揽收/发车/中转/派送/签收/异常）、状态联动 |
| 仓储管理 | 多仓库存台账、入库/出库登记、库存不足校验、出入库流水 |
| 客户管理 | 客户档案与联系人维护，建单时自动带出发件信息 |
| 车辆司机 | 车牌、车型、载重/容积、司机、状态（空闲/运输中/维修中），累计与在途趟次统计 |
| 统计报表 | 累计订单、签收率、平均时效、异常率；月度柱状图、城市分布、状态构成、月度明细表 |
| 账号权限 | 三种角色（管理员 / 调度员 / 仓管员），账号新增、改角色、重置密码 |

### 角色权限

| 角色 | 订单 | 调度 | 仓储 | 客户/车辆 | 账号 |
| --- | --- | --- | --- | --- | --- |
| admin 管理员 | 全部 | 全部 | 全部 | 全部 | 可管理 |
| dispatcher 调度员 | 新建/编辑/调度 | 全部 | 查看 | 新建/编辑 | — |
| keeper 仓管员 | 查看 | 查看/更新轨迹 | 出入库 | 查看 | — |

## 技术栈

- **后端**：Node.js 18+、Express 4
- **数据库**：SQLite（`node-sqlite3-wasm`，纯 WebAssembly，跨平台零编译）
- **前端**：原生 HTML / CSS / JavaScript，ECharts 5（本地 vendor，离线可用）
- **鉴权**：HMAC-SHA256 签名 Token + `scrypt` 密码哈希，Token 有效期 12 小时

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动服务（首次启动会自动创建数据库并写入演示数据）
npm start

# 3. 浏览器访问
# http://localhost:3000
```

开发模式（文件变更自动重启，Node 18.11+）：

```bash
npm run dev
```

### 演示账号

| 账号 | 密码 | 角色 |
| --- | --- | --- |
| admin | admin123 | 管理员 |
| dispatch | dispatch123 | 调度员 |
| keeper | keeper123 | 仓管员 |

> 登录页点击账号卡片可一键填充。**上线前请务必修改默认密码。**

### 重置演示数据

```bash
# 停止服务后执行，会清空并重新生成 90 条演示订单
npm run seed -- --force
```

## 目录结构

```
logistics-manager/
├─ server/
│  ├─ index.js          # 服务入口（Express 应用、路由挂载、静态资源）
│  ├─ db.js             # SQLite 适配层、建表语句
│  ├─ auth.js           # 密码哈希、Token 签发/校验、权限中间件
│  ├─ seed.js           # 演示数据生成（客户/车辆/仓库/订单/运单/轨迹）
│  └─ routes/
│     ├─ auth.js        # 登录、当前用户、账号管理
│     ├─ orders.js      # 订单 CRUD、批量导入
│     ├─ shipments.js   # 调度、轨迹节点、状态变更
│     ├─ customers.js   # 客户 CRUD
│     ├─ vehicles.js    # 车辆 CRUD
│     ├─ warehouse.js   # 仓库、库存、出入库
│     └─ stats.js       # 仪表盘与报表聚合
├─ public/
│  ├─ index.html        # 单页应用骨架
│  ├─ css/style.css     # 设计系统与页面样式
│  ├─ js/api.js         # 请求封装 + 通用工具（弹窗/抽屉/Toast）
│  ├─ js/charts.js      # ECharts 图表封装
│  ├─ js/pages-orders.js# 订单、调度页面
│  ├─ js/pages-misc.js  # 仓储、客户、车辆、报表、账号页面
│  ├─ js/app.js         # 登录、导航、路由、仪表盘
│  └─ vendor/echarts.min.js
├─ data/                # 运行时生成（数据库与密钥，已加入 .gitignore）
└─ package.json
```

## 核心接口

所有接口以 `/api` 开头，除登录外均需请求头 `Authorization: Bearer <token>`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录，返回 token 与用户信息 |
| GET | `/api/auth/me` | 当前登录用户 |
| GET | `/api/orders?page=&size=&status=&q=` | 订单分页查询 |
| POST | `/api/orders` | 新建订单 |
| PUT | `/api/orders/:id` | 编辑订单 |
| POST | `/api/orders/import` | 批量导入 `{ rows: [...] }` |
| GET | `/api/shipments?status=` | 运单列表 |
| POST | `/api/shipments` | 调度 `{ order_id, vehicle_id, plan_time }` |
| POST | `/api/shipments/:id/track` | 追加轨迹 `{ node, location, description }` |
| GET | `/api/warehouse/stock?warehouse_id=` | 库存查询 |
| POST | `/api/warehouse/moves` | 出入库 `{ warehouse_id, type: in/out, cargo_name, quantity }` |
| GET | `/api/stats/overview` | 仪表盘 / 报表聚合数据 |

## 数据说明

- 数据库文件：`data/logistics.db`；签名密钥：`data/.secret`（首次启动自动生成）。
- 这两个文件都在 `.gitignore` 中，**不会被提交到仓库**，避免把业务数据或密钥推到 GitHub。
- 应用为单实例设计：启动时会清理上次异常退出残留的 `*.lock` 目录。请不要用多个进程同时打开同一个数据库文件。

## 部署提示

```bash
# 指定端口
PORT=8080 npm start
```

- 服务默认监听 `0.0.0.0`，局域网内其他设备可通过 `http://<本机IP>:3000` 访问。
- 若要放到公网，建议加一层 Nginx 反向代理并启用 HTTPS，同时修改默认账号密码、设置 `APP_SECRET` 环境变量。

## 常见问题

**Q：`npm install` 报 node-gyp / Visual Studio 相关错误？**
本项目已刻意选用 WebAssembly 版 SQLite，**不需要** Visual Studio 或 Python 编译环境。如仍报错，请确认 `package.json` 中依赖为 `node-sqlite3-wasm`，并删除 `node_modules` 与 `package-lock.json` 后重装。

**Q：端口被占用？**
使用 `PORT=8080 npm start` 换一个端口（Windows PowerShell：`$env:PORT=8080; npm start`）。

**Q：数据在哪里备份？**
停止服务后复制 `data/logistics.db` 即可，恢复时覆盖回同一路径。

## License

MIT