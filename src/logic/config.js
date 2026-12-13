// 所有數值集中在這裡（初稿，按試玩結果調整）。距離單位以手機直向畫面寬 480 為基準。

export const TICK = 1 / 60;
export const RUN_LENGTH = 15 * 60; // 秒

export const PLAYER_BASE_SPEED = 150; // 移速 100% = 每秒 150
export const ENEMY_BASE_SPEED = 100;  // 敵人速度 100% = 每秒 100

export const PLAYER = {
  radius: 12,
  pickupRadius: 80,
  iframes: 0.5,          // 受傷後無敵秒數
  trailSpacing: 9,       // 每移動多遠留下一個火痕點
};

// 疾行｜林隼
export const CHARACTER = {
  id: 'jixing',
  name: '疾行',
  hp: 80,
  speedMul: 1.2,
  armor: 0,
  startWeapon: 'trail',
  momentum: { perStack: 0.05, maxStacks: 5, maxStacksEvo2: 10, stackEvery: 1, resetAfterStop: 1 },
  evo1: { level: 10, name: '音障突破', boomEvery: 220, boomRadius: 90, boomDmg: 20, trailDur: 1, trailWidth: 1.3 },
  evo2: { level: 20, name: '光速殘像', ghosts: 3, ghostDelay: 0.12, phaseCooldown: 8, phaseInvuln: 1, phaseDash: 120 },
  evoShockwave: { radius: 260, dmg: 30, knock: 650 },
};

// 敵人：hp／speed（倍數）／dmg 以 0:00 為基準；生命每分鐘 +12%
export const ENEMIES = {
  citizen: { name: '暴走市民', hp: 10, speed: 0.6, dmg: 5, radius: 11, from: 0, color: 0xff2bd6 },
  drone:   { name: '外送無人機', hp: 5, speed: 1.6, dmg: 3, radius: 8, from: 60, color: 0x3dff8a },
  dog:     { name: '機械犬', hp: 18, speed: 1.3, dmg: 6, radius: 10, from: 120, color: 0x3dff8a },
  worker:  { name: '重裝工人', hp: 60, speed: 0.5, dmg: 12, radius: 18, from: 180, color: 0xff2bd6, chargeMul: 3, chargeTime: 0.4, chargeCd: 2 },
  bomber:  { name: '自爆者', hp: 15, speed: 1.1, dmg: 20, radius: 11, from: 240, color: 0xffb020, fuse: 1, triggerDist: 34, blastRadius: 70 },
};

export const SPAWN = {
  maxEnemies: 600,
  // 2026-12-13 用戶試玩：敵人數量不足，整體 +30%（計劃書初稿是 1 → 40）
  rateStart: 1.3,   // 每秒生成數，0:00
  rateEnd: 52,      // 15:00
  rateExp: 1.6,
  hpPerMin: 0.12,
  // 主要人流的組成（權重，按出場時間解鎖）
  streamWeights: { citizen: 10, worker: 1.2, bomber: 1.5 },
  droneSwarm: { from: 60, every: 12, size: [8, 13] },
  dogPack: { from: 120, every: 15, size: [5, 8] },
  encircle: [180, 480, 780], // 包圍網
  encircleCount: 62,
  despawnDist: 1500,
};

// 精英版普通敵人（2026-12-13 用戶要求：增加少量精英怪）
export const ELITE = {
  from: 60, every: 40,            // 1:00 起每 40 秒 1 隻
  types: ['citizen', 'dog', 'worker'],
  hpMul: 10, sizeMul: 2, dmgMul: 1.5, speedMul: 0.9, knockMul: 0.3,
  color: 0xffd23f,
};

// 臨時道具（2026-12-13 用戶要求：增加補血掉落；計劃書初稿是 0.5%）
export const PICKUPS = {
  medkitChance: 0.012,  // 普通敵人掉醫療噴霧的機率
  medkitHeal: 30,
  maxMedkits: 5,        // 地上最多同時幾個
  chestUpgrades: [[1, 0.6], [2, 0.3], [3, 0.1]], // 加密資料箱升級項目數：[數量, 機率]
};

export const XP = {
  need: (n) => Math.floor(5 * Math.pow(n, 1.5)), // 由 Lv n 升到 n+1
  maxGems: 300,
  // 數據點面值：[開始秒數, 掉藍色機率]
  blueChance: [[0, 0], [300, 0.3], [600, 0.6]],
};

export const SLOTS = { weapons: 5, modules: 5, maxLevel: 5, rerolls: 2 };

// 武器：desc[0] 是 Lv1 說明，desc[n] 是升到 Lv n+1 的效果
export const WEAPONS = {
  trail: {
    name: '電漿火痕', short: '火痕', color: 0x22e8ff, exclusive: true,
    desc: ['移動時留下電漿軌跡，敵人踩上去持續受傷', '傷害 +25%', '軌跡持續 +1 秒', '寬度 +40%', '傷害 +50%，並點燃敵人 2 秒'],
  },
  arc: {
    name: '電弧線圈', short: '電弧', color: 0x8fb8ff,
    desc: ['每 2 秒向最近敵人放電，連鎖 3 名敵人', '連鎖 +1', '傷害 +30%', '冷卻 -20%', '連鎖 +2，命中麻痺 0.5 秒'],
  },
  rail: {
    name: '軌道砲', short: '軌道', color: 0xff4fd8,
    desc: ['每 3 秒向敵人最多的方向發射，無限貫穿', '傷害 +30%', '+1 發（扇形散開）', '彈道寬度 +50%', '冷卻 -30%'],
  },
  laser: {
    name: '聚焦鐳射', short: '鐳射', color: 0xff3355,
    desc: ['向最近敵人發射光束 3 秒，再冷卻 3 秒', '持續 +1 秒', '寬度 +50%', '+1 道反方向光束', '傷害 +50%'],
  },
  missile: {
    name: '追蹤飛彈', short: '飛彈', color: 0xffb020,
    desc: ['每 4 秒發射 3 枚追蹤飛彈，命中小範圍爆炸', '+1 枚', '傷害 +30%', '+2 枚', '爆炸範圍 +50%'],
  },
  drone: {
    name: '浮游無人機', short: '無人機', color: 0x50ffa0,
    desc: ['1 部無人機繞身飛行，自動射擊最近敵人', '+1 部', '射速 +30%', '+1 部', '子彈貫穿 1 名敵人'],
  },
  well: {
    name: '重力井', short: '重力', color: 0xb04dff,
    desc: ['每 6 秒在敵人最密集處製造重力井 3 秒，把敵人吸向中心並持續傷害', '範圍 +20%', '持續 +1 秒', '吸力 +50%', '冷卻 -2 秒'],
  },
  nano: {
    name: '奈米蟲群', short: '蟲群', color: 0x9dff3d,
    desc: ['每 5 秒放出一團奈米雲飄向敵群；被它打倒的敵人有 30% 機率分出小蟲群', '範圍 +25%', '+1 團', '擴散機率 60%', '傷害 +60%'],
  },
  mine: {
    name: 'EMP 地雷', short: '地雷', color: 0xffe040,
    desc: ['每 2 秒在腳下放一枚地雷，觸發時範圍傷害並麻痺', '麻痺 +0.5 秒', '上限 +4 枚', '傷害 +50%', '冷卻 -40%'],
  },
};

// 被動模組（v0.1 只做 9 個）
export const MODULES = {
  overclock: { name: '超頻晶片', short: '超頻', desc: '所有武器傷害 +8%', color: 0xff6a6a },
  heatsink:  { name: '散熱鰭片', short: '散熱', desc: '所有武器冷卻 -6%；火痕傷害跳得更密', color: 0x6ad8ff },
  magazine:  { name: '擴容彈匣', short: '彈匣', desc: '電弧連鎖、軌道砲、飛彈、無人機、地雷數量 +1（Lv1、3、5 各一次；對火痕無效）', color: 0xffc46a },
  lens:      { name: '光學鏡片', short: '鏡片', desc: '所有武器範圍 +10%：火痕更寬、爆炸更大、光束更長', color: 0xc08bff },
  supercond: { name: '超導線路', short: '超導', desc: '持續時間 +10%：火痕留得更久、鐳射照得更久、麻痺更長', color: 0x8fb8ff },
  thruster:  { name: '推進器', short: '推進', desc: '移速 +7%', color: 0x22e8ff },
  magnet:    { name: '磁力線圈', short: '磁力', desc: '吸取數據點的範圍 +20%', color: 0x6aff9e },
  frame:     { name: '強化骨架', short: '骨架', desc: '最大生命 +15%', color: 0xffffff },
  armor:     { name: '反應裝甲', short: '裝甲', desc: '每次受到的傷害 -1', color: 0xaaaaaa },
};

export const SHARDS = { perMinute: 10, per100Kills: 2 };
