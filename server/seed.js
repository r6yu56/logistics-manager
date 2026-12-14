'use strict';

const db = require('./db');
const { hashPassword } = require('./auth');

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const addHours = (d, h) => new Date(d.getTime() + h * 3600 * 1000);
const addDays = (d, n) => new Date(d.getTime() + n * 24 * 3600 * 1000);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const CARGO = [
  { name: '家用电器', weight: [200, 800], volume: [1.2, 4] },
  { name: '服装鞋帽', weight: [50, 200], volume: [1, 3] },
  { name: '食品饮料', weight: [100, 500], volume: [0.8, 2.5] },
  { name: '建材管材', weight: [800, 3000], volume: [2, 6] },
  { name: '电子配件', weight: [20, 120], volume: [0.3, 1.5] },
  { name: '日化用品', weight: [80, 260], volume: [0.6, 2] },
  { name: '生鲜冷链', weight: [60, 300], volume: [0.5, 1.8] },
  { name: '机械配件', weight: [300, 1200], volume: [1, 3.5] },
];

const CITIES = ['贵阳', '遵义', '成都', '重庆', '昆明', '南宁', '广州', '长沙', '武汉', '西安'];

const CUSTOMERS = [
  { name: '云仓供应链有限公司', contact: '李海', phone: '0851-88990011', city: '贵阳', address: '贵阳市观山湖区长岭北路 18 号' },
  { name: '黔货出山电子商务', contact: '王敏', phone: '0851-77665544', city: '贵阳', address: '贵阳市南明区花果园中央商务区 6 栋' },
  { name: '家家乐连锁超市', contact: '张建国', phone: '0852-22113344', city: '遵义', address: '遵义市汇川区大连路 88 号' },
  { name: '黔茶贸易有限责任公司', contact: '陈晓', phone: '0852-55667788', city: '遵义', address: '遵义市新蒲新区茶园大道 12 号' },
  { name: '蓉城电器批发中心', contact: '刘洋', phone: '028-66778899', city: '成都', address: '成都市武侯区人民南路四段 66 号' },
  { name: '山城五金机电行', contact: '赵磊', phone: '023-33445566', city: '重庆', address: '重庆市九龙坡区石桥铺机电市场 B 区' },
];

const VEHICLES = [
  { plate_no: '贵A12345', type: '4.2 米厢式货车', capacity: 5, volume: 18, driver_name: '周师傅', driver_phone: '13800001111', status: 'idle' },
  { plate_no: '贵A23456', type: '6.8 米高栏车', capacity: 10, volume: 35, driver_name: '吴师傅', driver_phone: '13800002222', status: 'busy' },
  { plate_no: '贵A34567', type: '9.6 米厢式货车', capacity: 18, volume: 55, driver_name: '郑师傅', driver_phone: '13800003333', status: 'idle' },
  { plate_no: '贵B45678', type: '4.2 米冷藏车', capacity: 4, volume: 15, driver_name: '孙师傅', driver_phone: '13800004444', status: 'busy' },
  { plate_no: '贵B56789', type: '13 米半挂车', capacity: 32, volume: 90, driver_name: '钱师傅', driver_phone: '13800005555', status: 'maintenance' },
  { plate_no: '渝C67890', type: '6.8 米厢式货车', capacity: 10, volume: 38, driver_name: '何师傅', driver_phone: '13800006666', status: 'idle' },
  { plate_no: '川A78901', type: '4.2 米平板车', capacity: 6, volume: 20, driver_name: '罗师傅', driver_phone: '13800007777', status: 'idle' },
  { plate_no: '云D89012', type: '9.6 米高栏车', capacity: 18, volume: 50, driver_name: '冯师傅', driver_phone: '13800008888', status: 'idle' },
];

const STATUS_POOL = [
  { status: 'delivered', weight: 46 },
  { status: 'in_transit', weight: 20 },
  { status: 'dispatched', weight: 9 },
  { status: 'pending', weight: 13 },
  { status: 'exception', weight: 12 },
];

function weightedStatus() {
  const total = STATUS_POOL.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const item of STATUS_POOL) {
    r -= item.weight;
    if (r <= 0) return item.status;
  }
  return 'delivered';
}

function clearAll() {
  db.exec(`
    DELETE FROM tracks;
    DELETE FROM shipments;
    DELETE FROM orders;
    DELETE FROM stock_moves;
    DELETE FROM stock_items;
    DELETE FROM warehouses;
    DELETE FROM vehicles;
    DELETE FROM customers;
    DELETE FROM users;
  `);
}

function seed({ force = false } = {}) {
  const exists = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (exists > 0 && !force) return { seeded: false };
  if (force) clearAll();

  const tx = db.transaction(() => {
    // 用户
    const insUser = db.prepare('INSERT INTO users (username, password, name, role) VALUES (?,?,?,?)');
    insUser.run('admin', hashPassword('admin123'), '系统管理员', 'admin');
    insUser.run('dispatch', hashPassword('dispatch123'), '调度员 - 陈可', 'dispatcher');
    insUser.run('keeper', hashPassword('keeper123'), '仓管员 - 曾林', 'keeper');

    // 客户
    const insCustomer = db.prepare(
      'INSERT INTO customers (name, contact, phone, city, address) VALUES (@name,@contact,@phone,@city,@address)'
    );
    const customerIds = CUSTOMERS.map((c) => insCustomer.run(c).lastInsertRowid);

    // 车辆
    const insVehicle = db.prepare(
      'INSERT INTO vehicles (plate_no, type, capacity, volume, driver_name, driver_phone, status) VALUES (@plate_no,@type,@capacity,@volume,@driver_name,@driver_phone,@status)'
    );
    const vehicleIds = VEHICLES.map((v) => insVehicle.run(v).lastInsertRowid);

    // 仓库
    const insWarehouse = db.prepare('INSERT INTO warehouses (name, city, address, manager) VALUES (?,?,?,?)');
    const wh1 = insWarehouse.run('贵阳中心仓', '贵阳', '贵阳市白云区综合保税区物流园 A3 库', '曾林').lastInsertRowid;
    const wh2 = insWarehouse.run('遵义分拨仓', '遵义', '遵义市播州区和平大道物流园 2 号库', '杨帆').lastInsertRowid;

    // 库存
    const insStock = db.prepare(
      'INSERT INTO stock_items (warehouse_id, cargo_name, spec, unit, quantity) VALUES (?,?,?,?,?)'
    );
    const stockSeed = [
      [wh1, '家用电器', '冰箱 BCD-260', '台', 86],
      [wh1, '服装鞋帽', '冬季外套', '箱', 240],
      [wh1, '食品饮料', '瓶装饮料 500ml', '箱', 520],
      [wh1, '电子配件', '充电器模组', '件', 1350],
      [wh2, '日化用品', '洗衣液 5L', '箱', 310],
      [wh2, '建材管材', 'PPR 水管 4 米', '根', 780],
      [wh2, '生鲜冷链', '冷鲜牛肉', '箱', 96],
    ];
    stockSeed.forEach((s) => insStock.run(...s));

    const insMove = db.prepare(
      'INSERT INTO stock_moves (warehouse_id, type, cargo_name, quantity, order_no, operator, note, created_at) VALUES (?,?,?,?,?,?,?,?)'
    );

    // 订单
    const insOrder = db.prepare(`
      INSERT INTO orders (order_no, customer_id, cargo_name, quantity, weight, volume,
        sender_name, sender_phone, sender_city, sender_address,
        receiver_name, receiver_phone, receiver_city, receiver_address,
        priority, status, remark, created_at, updated_at)
      VALUES (@order_no,@customer_id,@cargo_name,@quantity,@weight,@volume,
        @sender_name,@sender_phone,@sender_city,@sender_address,
        @receiver_name,@receiver_phone,@receiver_city,@receiver_address,
        @priority,@status,@remark,@created_at,@updated_at)
    `);

    const insShipment = db.prepare(
      'INSERT INTO shipments (shipment_no, order_id, vehicle_id, dispatcher, status, plan_time, delivered_at, created_at) VALUES (?,?,?,?,?,?,?,?)'
    );
    const insTrack = db.prepare(
      'INSERT INTO tracks (shipment_id, node, location, description, happened_at) VALUES (?,?,?,?,?)'
    );

    const now = new Date();
    const orderSeqs = {};
    let shipmentSeq = 0;

    const TOTAL = 90;
    for (let i = 0; i < TOTAL; i++) {
      const created = addDays(now, -rand(0, 175));
      created.setHours(rand(8, 20), rand(0, 59), rand(0, 59), 0);
      const dayKey = `${created.getFullYear()}${pad(created.getMonth() + 1)}${pad(created.getDate())}`;
      orderSeqs[dayKey] = (orderSeqs[dayKey] || 0) + 1;

      const cargo = pick(CARGO);
      const customerIdx = rand(0, CUSTOMERS.length - 1);
      const customer = CUSTOMERS[customerIdx];
      const targetCity = pick(CITIES.filter((c) => c !== customer.city));
      const status = weightedStatus();
      const weight = rand(cargo.weight[0], cargo.weight[1]);
      const volume = Number((Math.random() * (cargo.volume[1] - cargo.volume[0]) + cargo.volume[0]).toFixed(1));

      const orderNo = `ORD${dayKey}${String(orderSeqs[dayKey]).padStart(3, '0')}`;
      const orderId = insOrder.run({
        order_no: orderNo,
        customer_id: customerIds[customerIdx],
        cargo_name: cargo.name,
        quantity: rand(1, 30),
        weight,
        volume,
        sender_name: customer.contact,
        sender_phone: customer.phone,
        sender_city: customer.city,
        sender_address: customer.address,
        receiver_name: pick(['刘先生', '李女士', '王经理', '张主管', '陈小姐', '赵工']),
        receiver_phone: `1${rand(3, 9)}${rand(100000000, 999999999)}`,
        receiver_city: targetCity,
        receiver_address: `${targetCity}市${pick(['高新区', '经开区', '经开区物流大道', '城北工业园', '南岸新区'])}${rand(1, 200)}号`,
        priority: Math.random() < 0.18 ? 'urgent' : 'normal',
        status,
        remark: Math.random() < 0.25 ? pick(['客户要求上午派送', '轻拿轻放', '需提前电话联系', '含易碎品']) : null,
        created_at: fmt(created),
        updated_at: fmt(created),
      }).lastInsertRowid;

      if (status === 'pending') continue;

      // 运单
      shipmentSeq += 1;
      const dispatchedAt = addHours(created, rand(1, 6));
      const vehicleId = vehicleIds[rand(0, vehicleIds.length - 1)];
      const shipmentNo = `SF${dayKey}${String(shipmentSeq).padStart(4, '0')}`;
      let shipmentStatus = 'in_transit';
      let deliveredAt = null;
      if (status === 'delivered') {
        shipmentStatus = 'delivered';
        deliveredAt = fmt(addDays(dispatchedAt, rand(1, 4)));
      } else if (status === 'exception') {
        shipmentStatus = 'exception';
      } else if (status === 'dispatched') {
        shipmentStatus = 'created';
      }

      const shipmentId = insShipment.run(
        shipmentNo,
        orderId,
        vehicleId,
        '陈可',
        shipmentStatus,
        fmt(addDays(dispatchedAt, rand(1, 3))),
        deliveredAt,
        fmt(dispatchedAt)
      ).lastInsertRowid;

      // 轨迹
      insTrack.run(shipmentId, '揽收', customer.city, `已由${customer.city}网点揽收`, fmt(dispatchedAt));
      if (status !== 'dispatched') {
        insTrack.run(shipmentId, '发车', customer.city, `货物已装车，车牌 ${VEHICLES[rand(0, VEHICLES.length - 1)].plate_no}`, fmt(addHours(dispatchedAt, 1)));
        insTrack.run(shipmentId, '中转', pick(['贵阳转运中心', '重庆转运中心', '成都转运中心']), '货物到达中转场，完成分拣', fmt(addHours(dispatchedAt, rand(8, 20))));
      }
      if (status === 'delivered' && deliveredAt) {
        insTrack.run(shipmentId, '派送', targetCity, '货物已到达派送网点，正在派送中', deliveredAt);
        insTrack.run(shipmentId, '签收', targetCity, '收件人已签收', deliveredAt);
      }
      if (status === 'exception') {
        insTrack.run(shipmentId, '异常', pick(['重庆转运中心', '贵阳转运中心']), pick(['车辆故障，等待换车', '收货方无人接收，暂存网点', '恶劣天气导致延误']), fmt(addHours(dispatchedAt, rand(10, 40))));
      }

      // 出入库流水（部分订单）
      if (Math.random() < 0.5) {
        insMove.run(wh1, 'out', cargo.name, rand(1, 20), orderNo, '曾林', '出库发运', fmt(dispatchedAt));
      }
    }
  });

  tx();
  return { seeded: true };
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  const result = seed({ force });
  console.log(result.seeded ? (force ? '已重建演示数据' : '已生成演示数据') : '数据库已有数据，跳过');
}

module.exports = { seed };