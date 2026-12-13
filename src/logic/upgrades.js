// 升級三選一：產生選項、套用選項
import { WEAPONS, MODULES, SLOTS } from './config.js';

export function rollOptions(g, n = 3) {
  const cands = [];
  for (const id in WEAPONS) {
    const w = g.weaponMap[id];
    if (w) {
      if (w.lv < SLOTS.maxLevel) cands.push({ kind: 'weapon', id, lv: w.lv + 1, weight: 1.3 });
    } else if (!WEAPONS[id].exclusive && g.weapons.length < SLOTS.weapons) {
      cands.push({ kind: 'weapon', id, lv: 1, weight: 1.1 });
    }
  }
  for (const id in MODULES) {
    const lv = g.modules[id] || 0;
    if (lv > 0) {
      if (lv < SLOTS.maxLevel) cands.push({ kind: 'module', id, lv: lv + 1, weight: 1 });
    } else if (g.moduleOrder.length < SLOTS.modules) {
      cands.push({ kind: 'module', id, lv: 1, weight: 0.8 });
    }
  }
  if (!cands.length) return [{ kind: 'heal' }, { kind: 'shards' }];
  const out = [];
  while (out.length < n && cands.length) {
    let total = 0;
    for (const c of cands) total += c.weight;
    let r = g.rng.next() * total;
    let i = 0;
    for (; i < cands.length - 1; i++) { r -= cands[i].weight; if (r <= 0) break; }
    out.push(cands.splice(i, 1)[0]);
  }
  return out;
}

// 給介面顯示的文字
export function describeOption(o) {
  if (o.kind === 'heal') return { title: '緊急維修', tag: '', text: '回復 20 生命', color: 0xffffff };
  if (o.kind === 'shards') return { title: '晶片碎片', tag: '', text: '+3 晶片碎片', color: 0xffd23f };
  if (o.kind === 'weapon') {
    const d = WEAPONS[o.id];
    return { title: d.name, tag: o.lv === 1 ? '新武器' : `Lv${o.lv - 1} → ${o.lv}`, text: d.desc[o.lv - 1], color: d.color };
  }
  const d = MODULES[o.id];
  return { title: d.name, tag: o.lv === 1 ? '新模組' : `Lv${o.lv - 1} → ${o.lv}`, text: d.desc, color: d.color };
}
