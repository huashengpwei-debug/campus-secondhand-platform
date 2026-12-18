/* 拾遗 SHIYI · 校园闲置循环交易站 —— 场景数据（全部为教学示例数据，非真实交易信息） */
(function () {
  'use strict';

  // 分类与减碳因子（kg CO2e / 件，再流通一次相对买新品的近似节省）
  var CATS = [
    { id: 'book',  name: '教材书籍', factor: 2.4, resale: 0.42, unit: '本' },
    { id: 'tech',  name: '数码电子', factor: 9.6, resale: 0.55, unit: '件' },
    { id: 'appl',  name: '生活电器', factor: 7.8, resale: 0.50, unit: '件' },
    { id: 'sport', name: '运动户外', factor: 6.2, resale: 0.50, unit: '件' },
    { id: 'cloth', name: '服饰箱包', factor: 5.0, resale: 0.38, unit: '件' },
    { id: 'hobby', name: '乐器文创', factor: 8.4, resale: 0.52, unit: '件' }
  ];

  // 成色档位：系数同时用于估价与减碳折算
  var CONDS = [
    { id: 99, name: '99 新', k: 1.00 },
    { id: 95, name: '95 新', k: 0.95 },
    { id: 90, name: '9 成新', k: 0.90 },
    { id: 80, name: '8 成新', k: 0.80 },
    { id: 70, name: '7 成新', k: 0.70 }
  ];

  // 校园建筑（虚构“青禾校区”，单位：米；x 向东，z 向南）
  // kind: dorm 宿舍 / teach 教学 / life 生活 / sport 体育 / depot 驿站
  var BLDG = [
    { id: 'D1', name: '南苑1栋', short: '南1', kind: 'dorm',  x: -150, z: 120,  w: 44, d: 22, h: 15 },
    { id: 'D2', name: '南苑2栋', short: '南2', kind: 'dorm',  x: -75,  z: 135,  w: 44, d: 22, h: 15 },
    { id: 'D3', name: '南苑3栋', short: '南3', kind: 'dorm',  x: 75,   z: 135,  w: 44, d: 22, h: 15 },
    { id: 'D4', name: '北苑4栋', short: '北4', kind: 'dorm',  x: 150,  z: 110,  w: 44, d: 22, h: 15 },
    { id: 'D5', name: '北苑5栋', short: '北5', kind: 'dorm',  x: 165,  z: 45,   w: 40, d: 20, h: 15 },
    { id: 'L1', name: '图书馆',   short: '图书', kind: 'teach', x: 0,   z: -10,  w: 62, d: 30, h: 19 },
    { id: 'T1', name: '明德楼',   short: '明德', kind: 'teach', x: -130, z: -20, w: 56, d: 24, h: 21 },
    { id: 'T2', name: '致远楼',   short: '致远', kind: 'teach', x: -50,  z: -100, w: 56, d: 24, h: 18 },
    { id: 'C1', name: '一食堂',   short: '食堂', kind: 'life',  x: 90,   z: 40,  w: 40, d: 26, h: 9 },
    { id: 'G1', name: '体育馆',   short: '体育馆', kind: 'sport', x: 110, z: -110, w: 58, d: 36, h: 12 },
    { id: 'P1', name: '东门驿站', short: '东驿', kind: 'depot', x: 210,  z: -60, w: 20, d: 14, h: 5 },
    { id: 'P2', name: '西门驿站', short: '西驿', kind: 'depot', x: -210, z: -40, w: 20, d: 14, h: 5 }
  ];

  // 校园道路网节点与边（边长为实际步行米数，运行时按坐标重算）
  var NODES = {
    P2: [-210, -40], A: [-120, -50], B: [-50, -50], C: [0, -50], D: [120, -50], P1: [210, -60],
    F: [-120, 40], G: [0, 40], H: [120, 40],
    I: [-150, 90], J: [-75, 90], K: [0, 90], L: [75, 90], M: [150, 90]
  };
  // 建筑进出道路的连边（建筑质心 → 最近道路节点）
  var SPUR = [
    ['D1', 'I'], ['D2', 'J'], ['D3', 'L'], ['D4', 'M'], ['D5', 'H'],
    ['L1', 'C'], ['T1', 'A'], ['T2', 'B'], ['C1', 'H'], ['G1', 'D']
  ];
  var ROADS = [
    ['P2', 'A'], ['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'P1'],
    ['A', 'F'], ['F', 'G'], ['G', 'H'], ['H', 'D'],
    ['F', 'I'], ['I', 'J'], ['J', 'K'], ['K', 'L'], ['L', 'M'], ['M', 'H'],
    ['G', 'K'], ['H', 'D5']
  ];

  // 24 件示例闲置；status: on 在售 / sold 已成交
  var LISTINGS = [
    { id: 'SH-001', title: '《高等数学（上）》同济八版', cat: 'book', price: 18, orig: 49, cond: 90, bld: 'D2', seller: '南苑2栋·阿澈', posted: '2026-12-14', views: 86, status: 'on', desc: '大一上用过，笔记集中在第 3 章，其余页面干净。扉页有名字已涂掉，不影响阅读。适合刚开课想省一笔的。' },
    { id: 'SH-002', title: '《交通工程学》第三版 任福田', cat: 'book', price: 22, orig: 58, cond: 95, bld: 'L1', seller: '图书馆·晚风', posted: '2026-12-15', views: 64, status: 'on', desc: '专业课教材，只翻过前四章，几乎全新。书脊没折痕，附一张自己整理的公式速查卡。' },
    { id: 'SH-003', title: '卡西欧 fx-991CN X 计算器', cat: 'tech', price: 65, orig: 168, cond: 95, bld: 'T2', seller: '致远楼·阿哲', posted: '2026-12-13', views: 132, status: 'on', desc: '考试允许型号，用了半学期。保护盖、说明书都在，按键无磨损，电池新换的。' },
    { id: 'SH-004', title: '索尼 WH-CH520 头戴耳机', cat: 'tech', price: 168, orig: 399, cond: 95, bld: 'D4', seller: '北苑4栋·Momo', posted: '2026-12-16', views: 178, status: 'on', desc: '米白色，耳罩无起皮，续航正常。换了入耳式所以出，原装充电线和包装盒都留着。' },
    { id: 'SH-005', title: '罗技 M330 静音鼠标', cat: 'tech', price: 45, orig: 109, cond: 90, bld: 'D1', seller: '南苑1栋·一颗栗', posted: '2026-12-10', views: 95, status: 'sold', desc: '图书馆自习怕吵到别人买的，确实安静。USB 接收器原装，电池仓干净。' },
    { id: 'SH-006', title: '米家台灯 1S', cat: 'appl', price: 79, orig: 169, cond: 90, bld: 'D3', seller: '南苑3栋·小北', posted: '2026-12-15', views: 71, status: 'on', desc: '宿舍书桌用了一年，调光正常，底座有一点使用痕迹。原装电源线，无包装盒。' },
    { id: 'SH-007', title: '小熊电煮锅 1.2L', cat: 'appl', price: 48, orig: 129, cond: 80, bld: 'D2', seller: '南苑2栋·阿澈', posted: '2026-12-12', views: 58, status: 'on', desc: '两档火力，煮面蒸蛋都行。内胆不粘涂层完好，外壳有轻微划痕，已彻底清洁。' },
    { id: 'SH-008', title: '雅马哈 F310 民谣吉他', cat: 'hobby', price: 420, orig: 899, cond: 90, bld: 'G1', seller: '体育馆·阿树', posted: '2026-12-11', views: 203, status: 'on', desc: '41 寸原木色，琴颈平直不打品，弦距调过。带原装琴包、背带、变调夹和一套备用弦。' },
    { id: 'SH-009', title: '尤克里里 23 寸', cat: 'hobby', price: 135, orig: 268, cond: 95, bld: 'D5', seller: '北苑5栋·鹿鸣', posted: '2026-12-16', views: 49, status: 'on', desc: '桃花芯面单，买来练了两周就吃灰。音准正常，附调音器和一个软包。' },
    { id: 'SH-010', title: '富士 X-A3 微单（单机）', cat: 'tech', price: 1350, orig: 3299, cond: 80, bld: 'T1', seller: '明德楼·老K', posted: '2026-12-09', views: 341, status: 'on', desc: '快门数约 4200，CMOS 干净无霉，屏幕有贴膜。边角轻微露白，带原装电池两块、充电器。' },
    { id: 'SH-011', title: '捷安特 ATX 660 山地车', cat: 'sport', price: 680, orig: 1580, cond: 80, bld: 'D1', seller: '南苑1栋·一颗栗', posted: '2026-12-08', views: 268, status: 'on', desc: 'M 码车架，适合 170–180。变速顺滑，刹车片新换，链条上过油。带 U 型锁和车灯。' },
    { id: 'SH-012', title: '迪卡侬 5 kg 哑铃一对', cat: 'sport', price: 55, orig: 99, cond: 90, bld: 'G1', seller: '体育馆·阿树', posted: '2026-12-14', views: 41, status: 'on', desc: '包胶款，不掉漆不伤地板。宿舍搬家带不走，两只一起出，不单卖。' },
    { id: 'SH-013', title: '胜利 挑战者 9500 羽毛球拍', cat: 'sport', price: 95, orig: 219, cond: 90, bld: 'D4', seller: '北苑4栋·Momo', posted: '2026-12-15', views: 77, status: 'on', desc: '已穿 24 磅线，手胶刚换。拍框无磕碰，送一个拍套和半筒球。' },
    { id: 'SH-014', title: '骆驼三合一冲锋衣 M 码', cat: 'cloth', price: 160, orig: 459, cond: 90, bld: 'D3', seller: '南苑3栋·小北', posted: '2026-12-13', views: 112, status: 'on', desc: '黑色，可拆内胆，秋冬两穿。洗过两次，无污渍无破损，拉链顺滑。' },
    { id: 'SH-015', title: 'JanSport 双肩包 30L', cat: 'cloth', price: 68, orig: 229, cond: 80, bld: 'D2', seller: '南苑2栋·阿澈', posted: '2026-12-12', views: 53, status: 'on', desc: '藏青色，能装下 15.6 寸电脑。底部有一处轻微磨白，背带完好，拉链正常。' },
    { id: 'SH-016', title: '《线性代数》+《概率论与数理统计》', cat: 'book', price: 15, orig: 76, cond: 90, bld: 'D5', seller: '北苑5栋·鹿鸣', posted: '2026-12-10', views: 68, status: 'sold', desc: '两本一起出，浙大版。重点章节有划线，课后题没怎么写，不影响二次使用。' },
    { id: 'SH-017', title: '《人工智能导论》通识读本', cat: 'book', price: 20, orig: 56, cond: 95, bld: 'L1', seller: '图书馆·晚风', posted: '2026-12-16', views: 93, status: 'on', desc: '通识课用书，只看了前两章。想入门大模型和机器学习的同学可以拿去看看。' },
    { id: 'SH-018', title: '华为手环 8 标准版', cat: 'tech', price: 129, orig: 269, cond: 90, bld: 'T1', seller: '明德楼·老K', posted: '2026-12-14', views: 156, status: 'on', desc: '黑色表带，续航正常，心率睡眠监测都准。屏幕有贴膜，换手表了所以出。' },
    { id: 'SH-019', title: '罗技 K380 蓝牙键盘', cat: 'tech', price: 98, orig: 199, cond: 90, bld: 'D1', seller: '南苑1栋·一颗栗', posted: '2026-12-13', views: 84, status: 'on', desc: '可连三台设备，键帽无打油，电池仓干净。带原装收纳袋，颜色是芍药粉。' },
    { id: 'SH-020', title: '九阳养生壶 1.5L', cat: 'appl', price: 72, orig: 199, cond: 90, bld: 'D4', seller: '北苑4栋·Momo', posted: '2026-12-12', views: 47, status: 'on', desc: '玻璃壶身无裂，底座加热正常，带滤网。煮花茶烧水都方便，宿舍限电前提是功率合规。' },
    { id: 'SH-021', title: '素描工具箱 36 件套', cat: 'hobby', price: 42, orig: 98, cond: 90, bld: 'T1', seller: '明德楼·老K', posted: '2026-12-11', views: 39, status: 'sold', desc: '铅笔、炭笔、橡皮、纸擦笔齐全，用掉不到三分之一。拉链包完好。' },
    { id: 'SH-022', title: '《大学物理实验》教程', cat: 'book', price: 12, orig: 39, cond: 80, bld: 'D3', seller: '南苑3栋·小北', posted: '2026-12-12', views: 36, status: 'on', desc: '实验报告已经撕下单独装订，书本体完整。里面有自己画的误差分析笔记。' },
    { id: 'SH-023', title: '牧高笛 2-3 人帐篷', cat: 'sport', price: 110, orig: 299, cond: 80, bld: 'G1', seller: '体育馆·阿树', posted: '2026-12-09', views: 88, status: 'on', desc: '用过三次，防雨防风，撑杆和地钉齐全。收纳袋有一处补丁，不漏。' },
    { id: 'SH-024', title: '卡西欧 CDP-S110 电钢琴 88 键', cat: 'hobby', price: 1650, orig: 3599, cond: 90, bld: 'D5', seller: '北苑5栋·鹿鸣', posted: '2026-12-07', views: 297, status: 'on', desc: '重锤键盘，音色正常，无坏键。带琴架、延音踏板、琴凳和耳机。只支持校内自提。' }
  ];

  // 初始订单（示例历史成交，对应上面 3 件已成交闲置）
  var ORDERS = [
    { id: 'OD-1215-01', lid: 'SH-005', title: '罗技 M330 静音鼠标', cat: 'tech', price: 45, cond: 90, from: 'D1', to: 'C1', mode: '当面交接', createdAt: '2026-12-15 18:20', status: 'done', rated: true, buyer: '我' },
    { id: 'OD-1216-02', lid: 'SH-016', title: '《线性代数》+《概率论与数理统计》', cat: 'book', price: 15, cond: 90, from: 'D5', to: 'P2', mode: '西门驿站自提柜', createdAt: '2026-12-16 10:05', status: 'done', rated: true, buyer: '我' },
    { id: 'OD-1217-03', lid: 'SH-021', title: '素描工具箱 36 件套', cat: 'hobby', price: 42, cond: 90, from: 'T1', to: 'P1', mode: '东门驿站自提柜', createdAt: '2026-12-17 16:40', status: 'done', rated: true, buyer: '我' }
  ];

  // 交接点（可选的收货地点）：两个驿站 + 若干公共楼栋
  var PICKUPS = [
    { id: 'P1', name: '东门驿站自提柜', note: '东门内侧 · 24 小时' },
    { id: 'P2', name: '西门驿站自提柜', note: '西门内侧 · 24 小时' },
    { id: 'C1', name: '一食堂门口', note: '午晚高峰人多' },
    { id: 'L1', name: '图书馆大厅', note: '需刷校园卡' }
  ];

  window.SHIYI_DATA = {
    CATS: CATS, CONDS: CONDS, BLDG: BLDG, NODES: NODES, SPUR: SPUR, ROADS: ROADS,
    LISTINGS: LISTINGS, ORDERS: ORDERS, PICKUPS: PICKUPS,
    META: {
      campus: '青禾校区（虚构）',
      version: 'v1.0',
      walkSpeed: 1.25,       // m/s
      pickupCarbon: 0.35,    // kg CO2e / 单：自提避免的二次包装与末端配送
      deliveryCarbon: 0.12,  // kg CO2e / 单：快递配送的增量
      seed: '2026-12-18'
    }
  };
})();
