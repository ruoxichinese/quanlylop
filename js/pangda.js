// Kết nối website Pàngdá HSK (Supabase) để đọc kết quả học của học sinh.
// Hai website cùng địa chỉ ruoxichinese.github.io nên dùng chung phiên đăng nhập Pàngdá
// đã lưu trong trình duyệt (khoá "sb-pangda-auth"). Chỉ ĐỌC dữ liệu, không ghi gì sang Pàngdá.
import { PANGDA } from './config.js';

const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
let client = null, cache = null, pending = null;

async function sb() {
  if (client) return client;
  const { createClient } = await import(LIB);
  client = createClient(PANGDA.url, PANGDA.anonKey, {
    auth: { storageKey: 'sb-pangda-auth', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'pkce' }
  });
  return client;
}

// Tên khoá học trên Pàngdá → nhãn ngắn
export const levelName = id => ({ hsk1: 'HSK 1', hsk2: 'HSK 2', hsk3: 'HSK 3', hsk4: 'HSK 4', hsk5: 'HSK 5', hsk6: 'HSK 6' }[id] || id);

async function fetchAll() {
  if (!PANGDA?.url) return { ok: false, reason: 'config' };
  const c = await sb();
  const { data: { session } } = await c.auth.getSession();
  if (!session) return { ok: false, reason: 'login' };
  const uid = session.user.id;
  const { data: classes, error: e1 } = await c.from('classes').select('id,name,code').eq('teacher_id', uid);
  if (e1) throw e1;
  if (!classes.length) return { ok: true, email: session.user.email, classes: [], students: [], summary: {} };
  const { data: members, error: e2 } = await c.from('class_members').select('class_id,student_id').in('class_id', classes.map(x => x.id));
  if (e2) throw e2;
  const ids = [...new Set(members.map(m => m.student_id))];
  const [{ data: profiles, error: e3 }, { data: prog, error: e4 }] = await Promise.all([
    c.from('profiles').select('id,display_name,email').in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']),
    c.from('progress').select('user_id,summary,updated_at').in('user_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
  ]);
  if (e3) throw e3; if (e4) throw e4;
  const cname = Object.fromEntries(classes.map(x => [x.id, x.name]));
  const students = profiles.map(p => ({
    id: p.id, name: p.display_name || (p.email || '').split('@')[0] || 'Học sinh', email: p.email || '',
    classNames: members.filter(m => m.student_id === p.id).map(m => cname[m.class_id]).filter(Boolean)
  })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const summary = Object.fromEntries(prog.map(r => [r.user_id, { ...(r.summary || {}), updatedAt: r.updated_at }]));
  return { ok: true, email: session.user.email, classes, students, summary };
}

export const pangda = {
  async load(force = false) {
    if (cache && !force) return cache;
    if (pending) return pending;
    pending = fetchAll().then(r => (cache = r)).catch(e => { console.warn('[pangda]', e); return (cache = { ok: false, reason: 'error', message: e.message || String(e) }); }).finally(() => { pending = null; });
    return pending;
  },
  siteUrl: () => PANGDA?.siteUrl || '',
  reasonText(r) {
    if (r.reason === 'config') return 'Chưa cấu hình kết nối Pàngdá trong js/config.js.';
    if (r.reason === 'login') return 'Chưa đăng nhập Pàngdá trên trình duyệt này. Mở Pàngdá, đăng nhập bằng tài khoản giáo viên rồi quay lại bấm "Kiểm tra lại".';
    if (r.reason === 'error') return 'Không đọc được dữ liệu Pàngdá: ' + (r.message || '') + '. Phiên đăng nhập có thể đã hết hạn — mở Pàngdá một lần rồi thử lại.';
    return '';
  }
};

// Gộp kết quả mọi khoá học của một học sinh
export function flatten(sum) {
  if (!sum?.levels) return { levels: [], known: 0, wrong: [], hw: [], exams: [] };
  const levels = Object.entries(sum.levels);
  const hw = [], exams = [], wrongMap = {};
  let known = 0;
  for (const [lv, L] of levels) {
    known += L.known || 0;
    for (const [n, h] of Object.entries(L.homework || {})) hw.push({ level: lv, n: Number(n), ...h });
    for (const [id, e] of Object.entries(L.exams || {})) exams.push({ level: lv, id, ...e });
    for (const [w, c] of (L.wrongTop || [])) wrongMap[w] = (wrongMap[w] || 0) + c;
  }
  hw.sort((a, b) => a.level.localeCompare(b.level) || a.n - b.n);
  const wrong = Object.entries(wrongMap).sort((a, b) => b[1] - a[1]);
  return { levels: levels.map(([k]) => k), known, wrong, hw, exams };
}
