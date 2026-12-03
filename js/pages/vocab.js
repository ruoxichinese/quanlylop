import { loadAll, store } from '../store.js';
import { esc, num, formModal, toast, icon, VOCAB, hskLevel, csv, downloadText } from '../ui.js';
import { byId } from '../calc.js';
import { pickInitial, pickerHtml, bindPicker } from '../picker.js';
import { app } from '../app.js';
import { fillPangda } from '../pangda-ui.js';
import { learnedTotals, levelIdOf } from '../pangda-lessons.js';
import { pangda, flatten } from '../pangda.js';

const state = { selected: null, open: new Set(), q: '' };

export async function render(el, ctx) {
  const d = await loadAll(['classes', 'students', 'words']);
  const cmap = byId(d.classes);
  if (ctx.params.get('student') || ctx.params.get('class') || !d.students.some(s => s.id === state.selected)) state.selected = pickInitial(ctx.params, d.classes, d.students);
  history.replaceState(null, '', '#/vocab');
  const std = app.settings.hskStandard === '3.0' ? '3.0' : '2.0';
  const table = VOCAB[std];

  const draw = () => {
    const s = d.students.find(x => x.id === state.selected);
    const c = s && cmap[s.classId];
    const lv = hskLevel(c); const need = lv ? table[Math.min(lv, std === '3.0' ? 7 : 6)] : 0;
    const words = s ? d.words.filter(w => w.studentId === s.id).sort((a, b) => (b.wrong || 0) - (a.wrong || 0)) : [];

    el.innerHTML = `
      <header class="card head between"><div><h1>TỪ VỰNG &amp; CHỮ HÁN</h1><p>Số từ và ngữ pháp đã học theo giáo trình Pàngdá, so với yêu cầu cấp độ, và các từ học viên hay sai.</p></div>
        ${s ? '<div class="hstack"><button class="btn btn-ghost" data-csv>Xuất danh sách ôn</button><button class="btn btn-primary" data-addw>+ Thêm từ hay sai</button></div>' : ''}</header>
      <div class="row">
        ${pickerHtml({ classes: d.classes, students: d.students, selected: state.selected, open: state.open, q: state.q, title: 'HỌC VIÊN' })}
        <div class="stack" style="flex:4 1 620px;min-width:0;gap:20px">
        ${s ? `
          <section class="card pad row" style="gap:24px;align-items:center">
            ${need ? `<div class="donut" role="img" data-ring aria-label="Tỉ lệ từ đã học" style="background:rgba(var(--rgb),.14)"><div><b style="font-size:28px" data-pct>…</b><span class="muted" style="font-size:12px">từ vựng ${esc(c.level)}</span></div></div>` : ''}
            <div class="stack" style="flex:1 1 300px">
              <h2 style="font-size:22px">${esc(s.name)} · ${esc(c?.name || '')}</h2>
              <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
                <div class="panel" style="padding:12px 14px"><div class="muted" style="font-size:13px">Từ đã học</div><b style="font-size:22px" data-learned>…</b></div>
                <div class="panel" style="padding:12px 14px"><div class="muted" style="font-size:13px">Ngữ pháp đã học</div><b style="font-size:22px" data-gram>…</b></div>
                <div class="panel" style="padding:12px 14px"><div class="muted" style="font-size:13px">Cần ôn lại</div><b style="font-size:22px" data-review>…</b></div>
              </div>
              <div class="muted" style="font-size:14px" data-lnote>${levelIdOf(c) ? 'Đang tính theo các bài đã học trên Pàngdá…' : 'Lớp không theo cấp độ HSK nên không tính số từ theo giáo trình.'}</div>
            </div>
          </section>
          <section class="card pad stack">
            <h2 style="font-size:20px">Lượng từ theo cấp độ</h2>
            <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px">
              ${Object.entries(table).map(([k, n]) => { const cur = Number(k) === lv || (std === '3.0' && k === '7' && lv >= 7); const done = !cur && Number(k) < lv; return `<div style="border-radius:16px;padding:12px 14px;border:1px solid rgba(var(--rgb),.14);${cur ? 'background:var(--pri);color:#fff' : done ? 'background:var(--soft)' : 'background:var(--glass2)'}"><b>HSK ${k === '7' ? '7–9' : k}</b><div style="font-size:20px;font-weight:700;margin-top:4px">${num(n)}</div><div style="font-size:12px">${cur ? 'đang học' : done ? 'đã học xong' : 'từ cộng dồn'}</div></div>`; }).join('')}
            </div>
            <div class="muted" style="font-size:13px">Chuẩn HSK ${std}. Đổi chuẩn trong Cài đặt.</div>
          </section>
          <div data-pangda></div>
          <section class="card pad stack">
            <div class="between"><h2 style="font-size:20px">Từ hay sai</h2><span class="muted" style="font-size:14px">${words.length} từ</span></div>
            ${words.length ? `<div class="tbl-wrap"><table class="tbl" style="min-width:760px"><thead><tr><th>TỪ</th><th>PINYIN</th><th>NGHĨA</th><th class="c">SỐ LẦN SAI</th><th>LỖI THƯỜNG GẶP</th><th class="c">CẦN ÔN</th><th class="c">SỬA</th></tr></thead><tbody>
              ${words.map(w => `<tr><td><span class="zh" style="font-size:24px;font-weight:700">${esc(w.zh)}</span></td><td>${esc(w.py)}</td><td>${esc(w.vi)}</td>
                <td class="c"><div class="hstack" style="justify-content:center;flex-wrap:nowrap"><button class="btn btn-ghost btn-icon" data-dec="${esc(w.id)}" aria-label="Giảm số lần sai">−</button><b style="min-width:24px">${w.wrong || 0}</b><button class="btn btn-ghost btn-icon" data-inc="${esc(w.id)}" aria-label="Tăng số lần sai">+</button></div></td>
                <td style="font-size:14px">${esc(w.err || '')}</td>
                <td class="c"><input type="checkbox" data-rev="${esc(w.id)}" ${w.review ? 'checked' : ''} aria-label="Cần ôn ${esc(w.zh)}" style="width:20px;height:20px;accent-color:var(--pri)"></td>
                <td class="c"><button class="btn btn-ghost btn-icon" data-editw="${esc(w.id)}" aria-label="Sửa ${esc(w.zh)}">${icon('edit', 18)}</button></td></tr>`).join('')}
            </tbody></table></div>` : '<div class="empty">Chưa ghi từ hay sai nào.</div>'}
          </section>` : '<div class="card empty">Chọn một học viên ở cột bên trái.</div>'}
        </div></div>`;

    bindPicker(el, state, draw);
    if (!s) return;
    const reload = async () => { d.words = await store.list('words'); draw(); };
    fillPangda(el, s, 'vocab', async (zh, n) => {
      const ex = words.find(w => w.zh === zh);
      if (ex) await store.update('words', ex.id, { ...ex, wrong: Math.max(ex.wrong || 0, n), review: true });
      else await store.add('words', { studentId: s.id, classId: s.classId, zh, py: '', vi: '', wrong: n, err: 'Sai trong BTVN trên Pàngdá', review: true });
      toast('Đã thêm ' + zh + ' vào từ hay sai'); reload();
    });
    // Số từ / ngữ pháp đã học (theo giáo trình Pàngdá) và số từ cần ôn (gồm từ hay sai trên Pàngdá)
    (async () => {
      const set = (k, v) => { if (state.selected !== s.id) return; const e = el.querySelector(k); if (e) e.innerHTML = v; };
      const local = words.filter(w => w.review).map(w => w.zh);
      let pdWrong = [];
      if (s.pangdaId) { const r = await pangda.load().catch(() => null); if (r?.ok) pdWrong = flatten(r.summary[s.pangdaId]).wrong.map(([w]) => w); }
      const all = new Set([...local, ...pdWrong]);
      set('[data-review]', `${num(all.size)} từ`);
      const lvId = levelIdOf(c);
      if (!lvId) { set('[data-learned]', '–'); set('[data-gram]', '–'); return; }
      const t = await learnedTotals(lvId, c.doneUnits).catch(() => null);
      if (!t) { set('[data-learned]', '–'); set('[data-gram]', '–'); set('[data-lnote]', 'Không tải được giáo trình từ Pàngdá.'); return; }
      set('[data-learned]', `${num(t.words)}${need ? ' / ' + num(need) : ''} từ`);
      set('[data-gram]', `${num(t.grammar)} điểm`);
      set('[data-lnote]', `Cộng dồn theo giáo trình Pàngdá: ${[...t.prev.map(x => x + ' (cả khoá)'), `${t.cur} bài 1–${t.done}`].join(' + ')}. Bài đã học lấy theo tiến độ của lớp (${esc(c.unit || 'Bài')} ${c.doneUnits || 0}).`);
      if (need) {
        const pct = Math.min(100, Math.round(t.words / need * 100));
        const ring = el.querySelector('[data-ring]'); if (ring) ring.style.background = `conic-gradient(var(--pri) 0 ${pct * 3.6}deg,rgba(var(--rgb),.14) ${pct * 3.6}deg 360deg)`;
        set('[data-pct]', pct + '%');
      }
    })();
    const wordForm = w => formModal({
      title: w ? 'Sửa từ ' + w.zh : 'Thêm từ hay sai',
      fields: [
        { name: 'zh', label: 'Chữ Hán', value: w?.zh, required: true },
        { name: 'py', label: 'Pinyin', value: w?.py, placeholder: 'gūjì' },
        { name: 'vi', label: 'Nghĩa', value: w?.vi },
        { name: 'wrong', label: 'Số lần sai', type: 'number', value: w?.wrong ?? 1, min: 0 },
        { name: 'err', label: 'Lỗi thường gặp', value: w?.err, full: true },
        { name: 'review', label: 'Cần ôn lại', type: 'checkbox', value: w?.review ?? true }
      ],
      danger: w ? { label: 'Xoá từ', onClick: async () => { await store.remove('words', w.id); reload(); } } : null,
      onSubmit: async x => {
        const data = { ...x, studentId: s.id, classId: s.classId };
        if (w) await store.update('words', w.id, data); else await store.add('words', data);
        toast('Đã lưu'); reload();
      }
    });
    el.querySelector('[data-addw]').onclick = () => wordForm(null);
    el.querySelectorAll('[data-editw]').forEach(b => b.onclick = () => wordForm(words.find(w => w.id === b.dataset.editw)));
    el.querySelectorAll('[data-inc],[data-dec]').forEach(b => b.onclick = async () => {
      const id = b.dataset.inc || b.dataset.dec; const w = words.find(x => x.id === id);
      await store.update('words', id, { ...w, wrong: Math.max(0, (w.wrong || 0) + (b.dataset.inc ? 1 : -1)) }); reload();
    });
    el.querySelectorAll('[data-rev]').forEach(b => b.onchange = async () => { const w = words.find(x => x.id === b.dataset.rev); await store.update('words', w.id, { ...w, review: b.checked }); reload(); });
    el.querySelector('[data-csv]').onclick = () => downloadText(`tu-can-on-${s.name}.csv`, csv([['Chữ Hán', 'Pinyin', 'Nghĩa', 'Số lần sai', 'Lỗi thường gặp'], ...words.filter(w => w.review).map(w => [w.zh, w.py, w.vi, w.wrong, w.err])]));
  };
  draw();
}
