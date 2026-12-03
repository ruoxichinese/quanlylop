import { loadAll, store, isTeacher } from '../store.js';
import { esc, today, dm, DOW_LONG, parseYmd, monthKey, addMonths, monthLabel, formModal, toast, icon, csv, downloadText, exportImage } from '../ui.js';
import { byId, pkgUsed } from '../calc.js';
import { pickInitial, pickerHtml, bindPicker } from '../picker.js';
import { pdLevels, pdLesson, pdLessonTitles, levelIdOf, lessonContent } from '../pangda-lessons.js';

const state = { selected: null, open: new Set(), q: '', month: null, prefill: null };

function logForm(log, student, cls, onDone) {
  const isNew = !log.id;
  formModal({
    title: (isNew ? 'Ghi buổi học · ' : 'Sửa buổi học · ') + student.name,
    fields: [
      { name: 'date', label: 'Ngày', type: 'date', value: log.date, required: true },
      { name: 'start', label: 'Bắt đầu', type: 'time', value: log.start, required: true },
      { name: 'end', label: 'Kết thúc', type: 'time', value: log.end, required: true },
      { name: 'lesson', label: 'Bài học / chủ đề', value: log.lesson, required: true, full: true, placeholder: 'BÀI 14 · 她买了不少衣服' },
      { name: 'content', label: 'Nội dung (từ mới, ngữ pháp, BTVN)', type: 'textarea', value: log.content, full: true, placeholder: 'Từ mới: …\nNgữ pháp: …\nBTVN: …' },
      { name: 'hw', label: 'Hoàn thành BTVN (%)', type: 'number', value: log.hw, min: 0, max: 100, step: 5 },
      { name: 'pron', label: 'Phát âm', value: log.pron ?? 'Tốt', placeholder: 'Tốt / Sửa thanh 3 / Sửa âm zh-ch' },
      { name: 'attitude', label: 'Ý thức', type: 'select', value: log.attitude || 'Tốt', options: ['Tốt', 'Khá', 'Trung bình', 'Cần cố gắng'] },
      { name: 'pronOk', label: 'Phát âm đạt yêu cầu', type: 'checkbox', value: log.pronOk ?? true },
      { name: 'comment', label: 'Nhận xét', type: 'textarea', value: log.comment, full: true, placeholder: '+ …\n+ …' }
    ],
    danger: isNew ? null : { label: 'Xoá buổi', confirm: 'Xoá buổi học này khỏi nhật ký?', onClick: async () => { await store.remove('logs', log.id); toast('Đã xoá'); onDone(); } },
    onSubmit: async v => {
      if (v.end <= v.start) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
      const data = { ...v, studentId: student.id, classId: student.classId };
      if (isNew) await store.add('logs', data); else await store.update('logs', log.id, data);
      // Lớp có bài mới: cập nhật tiến độ giáo trình (chỉ giáo viên được sửa lớp)
      toast('Đã lưu nhật ký'); onDone();
    }
  });
}

// Ghi một buổi học cho CẢ LỚP trong một lượt: phần chung (ngày, giờ, bài học) + từng học viên
function classLogForm({ cls, students, logs, words, date, start, end }, onDone) {
  const dlg = document.getElementById('modal');
  const ATT = ['Tốt', 'Khá', 'Trung bình', 'Cần cố gắng'];
  const existing = dt => Object.fromEntries(students.map(s => [s.id, logs.find(l => l.studentId === s.id && l.classId === cls.id && l.date === dt)]));
  const ex = existing(date);
  const first = Object.values(ex).find(Boolean) || {};
  const row = s => {
    const l = ex[s.id] || {};
    // Buổi đã ghi trước đó mà học viên này không có nhật ký → coi là đã vắng
    const present = l.id ? l.present !== false : !Object.values(ex).some(Boolean);
    return `<div class="panel stack" data-row="${esc(s.id)}" style="padding:12px 14px;gap:10px">
      <div class="between"><b>${esc(s.name)}</b>
        <label class="hstack" style="gap:6px;font-weight:600;cursor:pointer"><input type="checkbox" data-f="present" ${present ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--pri)"> Có mặt</label></div>
      <div class="hstack" style="gap:10px;align-items:flex-end" data-detail>
        <label class="lbl" style="flex:0 1 110px">BTVN (%)<input class="field" type="number" min="0" max="100" step="5" data-f="hw" value="${esc(l.hw ?? 100)}"></label>
        <label class="lbl" style="flex:1 1 150px">Phát âm<input class="field" data-f="pron" value="${esc(l.pron ?? 'Tốt')}" placeholder="Tốt / Sửa thanh 3"></label>
        <label class="lbl" style="flex:0 1 150px">Ý thức<select class="field" data-f="attitude">${ATT.map(a => `<option ${a === (l.attitude || 'Tốt') ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <label class="hstack" style="gap:6px;min-height:44px;font-size:14px;font-weight:600;cursor:pointer"><input type="checkbox" data-f="pronOk" ${(l.pronOk ?? true) ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--pri)"> Phát âm đạt</label>
        <div class="stack" data-weak style="flex-basis:100%;gap:6px"></div>
        <label class="lbl" style="flex-basis:100%">Nhận xét<textarea class="field" data-f="comment" style="min-height:64px" placeholder="+ …">${esc(l.comment || '')}</textarea></label>
      </div></div>`;
  };
  dlg.innerHTML = `<form method="dialog" novalidate class="stack" style="gap:14px">
    <div class="between"><h2 style="font-size:22px">Ghi buổi học · ${esc(cls.name)}</h2><button type="button" class="btn btn-ghost btn-icon" data-x aria-label="Đóng">✕</button></div>
    ${Object.values(ex).some(Boolean) ? '<p class="muted" style="margin:0">Buổi này đã có nhật ký; lưu sẽ cập nhật nội dung cũ.</p>' : ''}
    <div class="fields">
      <label class="lbl">Ngày<input class="field" type="date" name="date" value="${esc(date)}" required></label>
      <label class="lbl">Bắt đầu<input class="field" type="time" name="start" value="${esc(first.start || start)}" required></label>
      <label class="lbl">Kết thúc<input class="field" type="time" name="end" value="${esc(first.end || end)}" required></label>
      <label class="lbl" style="flex-basis:100%">Bài học / chủ đề<input class="field" name="lesson" value="${esc(first.lesson || '')}" required placeholder="BÀI 14 · 她买了不少衣服"></label>
      <label class="lbl" style="flex-basis:100%">Nội dung chung (từ mới, ngữ pháp, BTVN)<textarea class="field" name="content" placeholder="Từ mới: …&#10;Ngữ pháp: …&#10;BTVN: …">${esc(first.content || '')}</textarea></label>
    </div>
    <div class="panel stack" style="padding:14px 16px;gap:10px">
      <b>Bài học trên Pàngdá HSK</b>
      <div class="hstack" style="gap:10px;align-items:flex-end">
        <label class="lbl" style="flex:1 1 180px">Khoá<select class="field" data-pl><option value="">— Không dùng —</option></select></label>
        <label class="lbl" style="flex:2 1 240px">Bài<select class="field" data-pn disabled><option value="">Chọn khoá trước</option></select></label>
        <button type="button" class="btn btn-ghost" data-pfill disabled>Điền tên bài và nội dung</button>
      </div>
      <div class="muted" data-pinfo style="font-size:13px">Chọn bài để hiện từ mới và ngữ pháp; ở mỗi học viên bấm vào từ / điểm ngữ pháp chưa nắm vững.</div>
    </div>
    <div class="between"><b>Học viên (${students.length})</b><button type="button" class="btn btn-ghost" data-allok>Tất cả có mặt, BTVN 100%</button></div>
    <div class="stack" style="gap:10px">${students.map(row).join('') || '<div class="empty">Lớp chưa có học viên</div>'}</div>
    <p class="err" style="margin:0;color:#B3261E;font-weight:600" hidden></p>
    <div class="hstack" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-x>Huỷ</button><button type="submit" class="btn btn-primary">Lưu cho cả lớp</button></div>
  </form>`;
  const form = dlg.querySelector('form');
  dlg.querySelectorAll('[data-x]').forEach(b => b.onclick = () => dlg.close());
  const sync = r => { const on = r.querySelector('[data-f=present]').checked; r.querySelector('[data-detail]').style.opacity = on ? '1' : '.4'; };
  dlg.querySelectorAll('[data-row]').forEach(r => { sync(r); r.querySelector('[data-f=present]').onchange = () => sync(r); });
  dlg.querySelector('[data-allok]').onclick = () => dlg.querySelectorAll('[data-row]').forEach(r => { r.querySelector('[data-f=present]').checked = true; r.querySelector('[data-f=hw]').value = 100; sync(r); });

  // ---- Bài học Pàngdá: chọn khoá/bài, hiện từ + ngữ pháp để đánh dấu chưa vững ----
  let lesson = null; // bài đang chọn
  const selL = dlg.querySelector('[data-pl]'), selN = dlg.querySelector('[data-pn]'), btnFill = dlg.querySelector('[data-pfill]'), info = dlg.querySelector('[data-pinfo]');
  const weakChips = () => dlg.querySelectorAll('[data-row]').forEach(r => {
    const box = r.querySelector('[data-weak]'); const sid = r.dataset.row; const l = ex[sid] || {};
    if (!lesson) { box.innerHTML = (l.weakVocab?.length || l.weakGrammar?.length) ? `<div class="muted" style="font-size:13px">Chưa vững (đã lưu): ${esc([...(l.weakVocab || []).map(w => w.zh), ...(l.weakGrammar || [])].join(', '))}</div>` : ''; return; }
    const wv = new Set((l.weakVocab || []).map(w => w.zh)), wg = new Set(l.weakGrammar || []);
    const chip = (kind, key, label, on) => `<button type="button" class="pill line" data-wk="${kind}" data-key="${esc(key)}" aria-pressed="${on}" style="cursor:pointer;font-size:13px;padding:5px 10px;${on ? 'background:#FCEBCB;color:#7A4B00;border-color:#E0B451' : ''}">${label}</button>`;
    box.innerHTML = `<span style="font-size:13px;font-weight:600">Chưa nắm vững <span class="muted" style="font-weight:500">(bấm để chọn)</span></span>
      <div class="hstack" style="gap:6px">${lesson.vocab.map(v => chip('v', v.zh, `<span class="zh">${esc(v.zh)}</span>`, wv.has(v.zh))).join('')}</div>
      ${lesson.grammar.length ? `<div class="hstack" style="gap:6px">${lesson.grammar.map(g => chip('g', g.vi, esc(g.vi), wg.has(g.vi))).join('')}</div>` : ''}`;
    box.querySelectorAll('[data-wk]').forEach(b => b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
      b.style.cssText = `cursor:pointer;font-size:13px;padding:5px 10px;${on ? 'background:#FCEBCB;color:#7A4B00;border-color:#E0B451' : ''}`;
    });
  });
  const loadLesson = async () => {
    lesson = null; btnFill.disabled = true;
    if (!selL.value || !selN.value) { weakChips(); return; }
    info.textContent = 'Đang tải bài…';
    try { lesson = await pdLesson(selL.value, selN.value); info.textContent = `${lesson.title} · ${lesson.titleVi} — ${lesson.vocab.length} từ mới, ${lesson.grammar.length} điểm ngữ pháp`; btnFill.disabled = false; }
    catch { info.textContent = 'Không tải được bài này từ Pàngdá.'; }
    weakChips();
  };
  const loadTitles = async (pick) => {
    selN.disabled = true; selN.innerHTML = '<option value="">Đang tải…</option>';
    const lv = levels.find(x => x.id === selL.value);
    if (!lv) { selN.innerHTML = '<option value="">Chọn khoá trước</option>'; return loadLesson(); }
    const titles = await pdLessonTitles(lv.id, lv.lessonCount);
    selN.innerHTML = '<option value="">— Chọn bài —</option>' + titles.map(t => `<option value="${t.n}" ${Number(pick) === t.n ? 'selected' : ''}>Bài ${t.n}${t.title ? ' · ' + esc(t.title) : ''}${t.titleVi ? ' — ' + esc(t.titleVi) : ''}</option>`).join('');
    selN.disabled = false; loadLesson();
  };
  let levels = [];
  (async () => {
    try { levels = await pdLevels(); } catch { info.textContent = 'Không tải được danh sách bài từ Pàngdá.'; weakChips(); return; }
    selL.innerHTML = '<option value="">— Không dùng —</option>' + levels.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('');
    const def = first.pd?.level || levelIdOf(cls);
    if (def && levels.some(l => l.id === def)) { selL.value = def; loadTitles(first.pd?.n || Math.min((Number(cls.doneUnits) || 0) + 1, levels.find(l => l.id === def).lessonCount)); }
    else weakChips();
  })();
  selL.onchange = () => loadTitles(null);
  selN.onchange = loadLesson;
  btnFill.onclick = () => {
    if (!lesson) return;
    form.lesson.value = `BÀI ${lesson.n} · ${lesson.title}`;
    form.content.value = lessonContent(lesson) + (form.content.value.includes('BTVN') ? '\n' + form.content.value.split('\n').filter(x => x.startsWith('BTVN')).join('\n') : '');
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const err = form.querySelector('.err');
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const sh = { date: form.date.value, start: form.start.value, end: form.end.value, lesson: form.lesson.value.trim(), content: form.content.value.trim() };
    if (sh.end <= sh.start) { err.hidden = false; err.textContent = 'Giờ kết thúc phải sau giờ bắt đầu.'; return; }
    const cur = existing(sh.date);
    try {
      let n = 0;
      for (const r of dlg.querySelectorAll('[data-row]')) {
        const sid = r.dataset.row; const g = f => r.querySelector(`[data-f=${f}]`);
        const present = g('present').checked;
        const data = { ...sh, studentId: sid, classId: cls.id, present, hw: present ? Number(g('hw').value) || 0 : null, pron: g('pron').value.trim(), pronOk: g('pronOk').checked, attitude: g('attitude').value, comment: g('comment').value.trim() };
        if (lesson) {
          const pick = k => [...r.querySelectorAll(`[data-wk="${k}"][aria-pressed="true"]`)].map(b => b.dataset.key);
          data.pd = { level: selL.value, n: lesson.n };
          data.weakVocab = pick('v').map(zh => lesson.vocab.find(v => v.zh === zh)).filter(Boolean);
          data.weakGrammar = pick('g');
        }
        if (!present && !cur[sid]) continue; // vắng và chưa có nhật ký: bỏ qua
        if (cur[sid]) await store.update('logs', cur[sid].id, data); else await store.add('logs', data);
        // Từ mới được đánh dấu chưa vững → đưa vào "Từ hay sai" của học viên (mỗi buổi chỉ cộng 1 lần)
        const before = new Set((cur[sid]?.weakVocab || []).map(w => w.zh));
        for (const v of data.weakVocab || []) {
          if (before.has(v.zh)) continue;
          const w = words.find(x => x.studentId === sid && x.zh === v.zh);
          const note = `Chưa vững ở buổi ${sh.date.slice(8, 10)}/${sh.date.slice(5, 7)}`;
          if (w) { await store.update('words', w.id, { ...w, wrong: (w.wrong || 0) + 1, review: true, err: w.err || note }); w.wrong = (w.wrong || 0) + 1; }
          else { const id = await store.add('words', { studentId: sid, classId: cls.id, zh: v.zh, py: v.pinyin, vi: v.vi, wrong: 1, err: note, review: true }); words.push({ id, studentId: sid, zh: v.zh, wrong: 1 }); }
        }
        n++;
      }
      // Tiến độ giáo trình của lớp tự tăng theo bài vừa dạy (chỉ giáo viên được sửa lớp)
      if (lesson && isTeacher() && levelIdOf(cls) === selL.value && lesson.n > (Number(cls.doneUnits) || 0)) {
        await store.update('classes', cls.id, { doneUnits: lesson.n }); cls.doneUnits = lesson.n;
      }
      dlg.close(); toast(`Đã lưu nhật ký cho ${n} học viên`); onDone();
    } catch (ex2) { err.hidden = false; err.textContent = ex2.message || 'Có lỗi, vui lòng thử lại.'; }
  };
  dlg.showModal();
  form.lesson.focus();
}

export async function render(el, ctx) {
  const d = await loadAll(['classes', 'students', 'overrides', 'logs', 'words']);
  const cmap = byId(d.classes);
  const p = ctx.params;
  if (!state.month) state.month = monthKey(new Date());
  if (p.get('student') || p.get('class') || !state.selected || !d.students.some(s => s.id === state.selected)) state.selected = pickInitial(p, d.classes, d.students);
  if (p.get('date')) { state.prefill = { date: p.get('date'), start: p.get('start'), end: p.get('end') }; state.month = p.get('date').slice(0, 7); }
  history.replaceState(null, '', '#/journal');

  const draw = () => {
    const s = d.students.find(x => x.id === state.selected);
    const c = s && cmap[s.classId];
    const logs = s ? d.logs.filter(l => l.studentId === s.id && l.date.startsWith(state.month)).sort((a, b) => a.date.localeCompare(b.date)) : [];
    const allLogs = s ? d.logs.filter(l => l.studentId === s.id).sort((a, b) => a.date.localeCompare(b.date)) : [];
    const siblings = s ? d.students.filter(x => x.classId === s.classId).sort((a, b) => a.name.localeCompare(b.name, 'vi')) : [];
    const used = s ? pkgUsed(s, d) : 0;

    el.innerHTML = `
      <header class="card head between"><div><h1>NHẬT KÝ HỌC TẬP</h1><p>Bài học, từ vựng, phát âm và nhận xét qua từng buổi${s ? ' của ' + esc(s.name) : ''}.</p></div>
        <div class="hstack panel" style="padding:2px;border-radius:14px"><button class="btn btn-icon" style="background:none" data-m="-1" aria-label="Tháng trước">‹</button><b style="padding:0 6px">${monthLabel(state.month)}</b><button class="btn btn-icon" style="background:none" data-m="1" aria-label="Tháng sau">›</button></div></header>
      <div class="row">
        ${pickerHtml({ classes: d.classes, students: d.students, selected: state.selected, open: state.open, q: state.q })}
        <section class="stack" style="flex:4 1 620px;min-width:0;gap:12px">
          ${s ? `<div class="card between" style="padding:10px">
            <div class="hstack" style="overflow-x:auto;flex:1;min-width:200px;flex-wrap:nowrap">${siblings.map(x => `<button class="btn ${x.id === s.id ? 'btn-ghost' : ''}" style="${x.id === s.id ? '' : 'background:none'}" data-pick="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>
            <div class="hstack"><button class="btn btn-ghost" data-xls>Xuất Excel</button><button class="btn btn-ghost" data-img>Xuất ảnh</button><button class="btn btn-primary" data-add>+ Ghi buổi học cả lớp</button></div></div>
          <div id="journal-sheet" class="stack" style="gap:0">
            <div style="background:var(--pri);color:#fff;padding:18px 24px;border-radius:20px 20px 0 0;display:flex;flex-wrap:wrap;gap:12px;align-items:baseline;justify-content:center">
              <span style="font-size:24px;font-weight:700;letter-spacing:.04em">${esc(s.name.toUpperCase())} · ${esc((c?.name || '').toUpperCase())}</span><span style="opacity:.6">|</span><span style="font-weight:600;letter-spacing:.06em">${monthLabel(state.month).toUpperCase()}</span></div>
            <div class="tbl-wrap" style="border-radius:0 0 20px 20px">
              ${logs.length ? `<table class="tbl" style="min-width:1000px"><thead><tr><th class="c">STT</th><th class="c">NGÀY</th><th>BÀI HỌC</th><th class="c">BTVN</th><th class="c">PHÁT ÂM</th><th class="c">Ý THỨC</th><th>NHẬN XÉT</th><th class="c">SỬA</th></tr></thead><tbody>
                ${logs.map(l => { const idx = allLogs.indexOf(l) + 1; return `<tr>
                  <td class="c" style="white-space:nowrap"><b>Buổi ${idx}</b><div class="muted" style="font-size:13px;margin-top:4px">${esc(l.start)} – ${esc(l.end)}</div></td>
                  <td class="c" style="white-space:nowrap"><b>${DOW_LONG[parseYmd(l.date).getDay()]}</b><div class="muted" style="font-size:13px;margin-top:4px">${dm(l.date)}</div></td>
                  <td class="pre zh" style="min-width:240px;font-family:'Quicksand','Noto Sans SC',sans-serif"><b>${esc(l.lesson)}</b>${l.content ? '\n' + esc(l.content) : ''}</td>
                  <td class="c">${l.present === false ? '<span class="pill bad">Vắng</span>' : `<span class="pill ${Number(l.hw) >= 100 ? 'ok' : 'soft'}" style="font-size:14px;padding:6px 12px">${l.hw ?? '–'}%</span>`}</td>
                  <td class="c"><span class="pill ${l.pronOk ? 'ok' : 'warn'}">${esc(l.pron || '–')}</span></td>
                  <td class="c">${esc(l.attitude || '–')}</td>
                  <td class="pre" style="min-width:240px">${esc(l.comment || '')}${(l.weakVocab?.length || l.weakGrammar?.length) ? `<div style="margin-top:8px;font-size:13px"><b style="color:#7A4B00">Chưa vững:</b> <span class="zh">${esc((l.weakVocab || []).map(w => w.zh).join('、'))}</span>${l.weakVocab?.length && l.weakGrammar?.length ? ' · ' : ''}${esc((l.weakGrammar || []).join('; '))}</div>` : ''}</td>
                  <td class="c"><button class="btn btn-ghost btn-icon" data-edit="${esc(l.id)}" aria-label="Sửa buổi ${dm(l.date)}">${icon('edit', 18)}</button></td></tr>`; }).join('')}
              </tbody></table>` : `<div class="empty" style="margin:16px;background:var(--glass2)">Chưa có buổi học nào trong ${monthLabel(state.month).toLowerCase()}.</div>`}
            </div></div>
          ${isTeacher() ? `<p class="muted" style="margin:4px 6px">Gói hiện tại: đã học ${used}/${s.pkgTotal || 0} buổi (tự tính theo lịch học của lớp từ ngày ${esc(s.pkgStart || '–')}).</p>` : ''}`
          : '<div class="card empty">Chọn một học viên ở cột bên trái.</div>'}
        </section></div>`;

    bindPicker(el, state, draw);
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { state.month = addMonths(state.month, Number(b.dataset.m)); draw(); });
    if (!s) return;
    const refresh = async () => { [d.logs, d.words] = await Promise.all([store.list('logs'), store.list('words')]); draw(); };
    el.querySelector('[data-add]').onclick = () => {
      const pf = state.prefill || {}; state.prefill = null;
      const t = pf.date || today(); const dow = parseYmd(t).getDay();
      const sch = (c?.schedule || []).find(x => Number(x.dow) === dow) || c?.schedule?.[0] || { start: '17:00', end: '19:00' };
      classLogForm({ cls: c, students: siblings, logs: d.logs, words: d.words, date: t, start: pf.start || sch.start, end: pf.end || sch.end }, refresh);
    };
    el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => logForm(d.logs.find(l => l.id === b.dataset.edit), s, c, refresh));
    el.querySelector('[data-xls]').onclick = () => downloadText(`nhat-ky-${s.name}-${state.month}.csv`, csv([
      ['STT', 'Ngày', 'Giờ', 'Bài học', 'Nội dung', 'BTVN %', 'Phát âm', 'Ý thức', 'Nhận xét', 'Chưa vững'],
      ...logs.map(l => [allLogs.indexOf(l) + 1, dm(l.date), `${l.start}-${l.end}`, l.lesson, l.content, l.hw, l.pron, l.attitude, l.comment, [...(l.weakVocab || []).map(w => w.zh), ...(l.weakGrammar || [])].join('; ')])
    ]));
    el.querySelector('[data-img]').onclick = async () => { try { await exportImage(el.querySelector('#journal-sheet'), `nhat-ky-${s.name}-${state.month}.png`); } catch (e) { toast(e.message); } };
    if (state.prefill) el.querySelector('[data-add]').click();
  };
  draw();
}
