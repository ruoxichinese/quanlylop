// Đọc nội dung bài học của Pàngdá HSK (tên bài, từ mới, ngữ pháp) từ repo GitHub công khai.
// Chỉ đọc, không cần đăng nhập.
import { PANGDA } from './config.js';

const base = () => PANGDA?.dataUrl || 'https://raw.githubusercontent.com/ruoxichinese/hskpangda/main/src/data';
const cache = new Map();
const get = url => {
  if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch(e => { cache.delete(url); throw e; }));
  return cache.get(url);
};

// Các khoá đang mở trên Pàngdá: [{id, name, lessonCount}]
export async function pdLevels() {
  const j = await get(`${base()}/levels.json`);
  return (j.levels || j).filter(l => l.available !== false && l.lessonCount).map(l => ({ id: l.id, name: l.name, lessonCount: l.lessonCount }));
}

// Một bài: {n, title, titleVi, vocab:[{zh,pinyin,vi}], grammar:[{id,zh,vi}]}
export async function pdLesson(level, n) {
  const j = await get(`${base()}/${level}/lesson-${String(n).padStart(2, '0')}.json`);
  const vocab = [], seen = new Set(), grammar = [], gseen = new Set();
  for (const t of j.texts || []) {
    for (const v of t.vocab || []) if (v.zh && !seen.has(v.zh)) { seen.add(v.zh); vocab.push({ zh: v.zh, pinyin: v.pinyin || '', vi: v.vi || '' }); }
    for (const g of t.grammar || []) { const k = g.id || g.title_vi; if (k && !gseen.has(k)) { gseen.add(k); grammar.push({ id: k, zh: g.title_zh || '', vi: g.title_vi || '' }); } }
  }
  if (!grammar.length) (j.grammarTopics_vi || []).forEach((vi, i) => grammar.push({ id: 'g' + i, zh: '', vi }));
  return { n: Number(n), title: j.title?.zh || '', titleVi: j.title?.vi || '', vocab, grammar };
}

// Tên các bài của một khoá (tải song song, có cache)
export async function pdLessonTitles(level, count) {
  const out = await Promise.all(Array.from({ length: count }, (_, i) => pdLesson(level, i + 1).then(l => ({ n: i + 1, title: l.title, titleVi: l.titleVi })).catch(() => ({ n: i + 1, title: '', titleVi: '' }))));
  return out;
}

// Số từ mới + điểm ngữ pháp của từng bài (lưu tạm trên trình duyệt để lần sau không phải tải lại)
const CKEY = 'lh-pd-counts-v1';
let counts = null;
function readCounts() { if (counts) return counts; try { counts = JSON.parse(localStorage.getItem(CKEY) || '{}'); } catch { counts = {}; } return counts; }
async function lessonCount(level, n) {
  const c = readCounts(); const k = `${level}/${n}`;
  if (c[k]) return c[k];
  const L = await pdLesson(level, n);
  c[k] = { v: L.vocab.length, g: L.grammar.length };
  try { localStorage.setItem(CKEY, JSON.stringify(c)); } catch { }
  return c[k];
}

// Cộng dồn từ và ngữ pháp đã học: toàn bộ các khoá thấp hơn + khoá hiện tại từ bài 1 tới bài `done`
// VD lớp HSK 3 đã học xong bài 5 → HSK 1 (cả khoá) + HSK 2 (cả khoá) + HSK 3 bài 1–5.
export async function learnedTotals(levelId, done) {
  const levels = await pdLevels();
  const idx = levels.findIndex(l => l.id === levelId);
  if (idx < 0) return null;
  const jobs = [];
  levels.forEach((l, i) => {
    if (!/^hsk\d$/.test(l.id) || i > idx) return;
    const upto = i < idx ? l.lessonCount : Math.min(Number(done) || 0, l.lessonCount);
    for (let n = 1; n <= upto; n++) jobs.push(lessonCount(l.id, n).catch(() => ({ v: 0, g: 0 })));
  });
  const res = await Promise.all(jobs);
  const prev = levels.slice(0, idx).filter(l => /^hsk\d$/.test(l.id)).map(l => l.name.split('–')[0].trim());
  return { words: res.reduce((a, r) => a + r.v, 0), grammar: res.reduce((a, r) => a + r.g, 0), lessons: res.length, prev, cur: levels[idx].name.split('–')[0].trim(), done: Math.min(Number(done) || 0, levels[idx].lessonCount) };
}

// "HSK 2" → "hsk2"
export const levelIdOf = cls => { const m = /HSK\s*(\d)/i.exec(cls?.level || cls?.name || ''); return m ? 'hsk' + m[1] : ''; };

// Nội dung chung gợi ý cho nhật ký
export const lessonContent = L => [
  L.vocab.length ? 'Từ mới: ' + L.vocab.map(v => v.zh).join('、') : '',
  L.grammar.length ? 'Ngữ pháp: ' + L.grammar.map(g => g.vi + (g.zh ? ` (${g.zh})` : '')).join('; ') : ''
].filter(Boolean).join('\n');
