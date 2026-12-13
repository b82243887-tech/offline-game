// 存檔：瀏覽器 localStorage
const KEY = 'offline.save.v1';

export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s.shards === 'number') return { runs: [], workshop: {}, ...s };
  } catch { /* 存檔損壞就重來 */ }
  return { shards: 0, runs: [], workshop: {} };
}

export function saveSave(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 私隱模式等 */ }
}
