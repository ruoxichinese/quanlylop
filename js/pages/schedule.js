import { loadAll, isTeacher, store } from '../store.js';
import { esc, money, today, ymd, parseYmd, monthKey, addMonths, monthLabel, DOW_LONG, chipBg, isDark, dotColor, num, minutes, pad, formModal, toast, dm } from '../ui.js';
import { sessionsBetween } from '../calc.js';
import { go } from '../app.js';

const state = { view: 'month', month: null, weekStart: null, classId: '' };
const H0 = 6, H1 = 23, PX = 48; // lịch tuần: 6:00–23:00, 48px mỗi giờ

function mondayOf(d) { const x = new Date(d); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); x.setHours(0, 0, 0, 0); return x; }
const hm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
// Xếp các buổi trùng giờ cạnh nhau (giống Google Calendar)
function lanes(list) {
  const sorted = list.slice().sort((a, b) => minutes(a.start) - minutes(b.start));
  const out = []; let group = []; let groupEnd = -1;
  const flush = () => { const ends = []; group.forEach(x => { let i = ends.findIndex(e => e <= minutes(x.start)); if (i < 0) { i = ends.length; ends.push(0); } ends[i] = minutes(x.end); x.lane = i; }); group.forEach(x => out.push({ s: x.s, lane: x.lane, n: ends.length })); group = []; };
  sorted.forEach(s => { if (minutes(s.start) >= groupEnd) { flush(); groupEnd = -1; } group.push({ s, start: s.start, end: s.end }); groupEnd = Math.max(groupEnd, minutes(s.end)); });
  flush();
  return out;
}
const dayLabel = date => `${DOW_LONG[parseYmd(date).getDay()]} ${dm(date)}`;

export async function render(el) {
  const d = await loadAll(['classes', 'students', 'overrides']);
  const teacher = isTeacher();
  if (!state.month) state.month = monthKey(new Date());
  if (!state.weekStart) state.weekStart = ymd(mondayOf(new Date()));
  let all = [];

  // ---- Lưu một buổi ngoại lệ (không đụng tới lịch cố định) ----
  async function saveMove(ev, date, start, end) {
    if (date === ev.origDate && start === ev.origStart && end === ev.origEnd) {
      await store.remove('overrides', ev.key); // trả về đúng chỗ cũ: xoá ngoại lệ
    } else {
      await store.set('overrides', ev.key, { classId: ev.classId, origDate: ev.origDate, origStart: ev.origStart, origEnd: ev.origEnd, date, start, end, cancelled: false });
    }
    d.overrides = await store.list('overrides');
    draw();
  }
  async function saveCancel(ev) {
    await store.set('overrides', ev.key, { classId: ev.classId, origDate: ev.origDate, origStart: ev.origStart, origEnd: ev.origEnd, date: ev.origDate, start: ev.origStart, end: ev.origEnd, cancelled: true });
    d.overrides = await store.list('overrides'); draw();
  }
  async function restore(ev) { await store.remove('overrides', ev.key); d.overrides = await store.list('overrides'); draw(); }

  function moveForm(ev, targetDate) {
    formModal({
      title: `Dời buổi ${ev.cls.name}`,
      extra: `<p style="margin:0">Buổi gốc: <b>${dayLabel(ev.origDate)}, ${ev.origStart}–${ev.origEnd}</b>. Chỉ buổi này thay đổi, lịch cố định của lớp giữ nguyên.</p>`,
      fields: [
        { name: 'date', label: 'Ngày mới', type: 'date', value: targetDate || ev.date, required: true },
        { name: 'start', label: 'Bắt đầu', type: 'time', value: ev.start, required: true },
        { name: 'end', label: 'Kết thúc', type: 'time', value: ev.end, required: true }
      ],
      submit: 'Dời buổi này',
      onSubmit: async v => {
        if (v.end <= v.start) throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
        await saveMove(ev, v.date, v.start, v.end);
        toast(`Đã dời sang ${dayLabel(v.date)}, ${v.start}`);
      }
    });
  }

  function eventMenu(ev) {
    const dlg = document.getElementById('modal');
    const status = ev.cancelled ? '<span class="pill bad">Đã huỷ buổi này</span>' : ev.moved ? `<span class="pill warn">Đã dời từ ${dayLabel(ev.origDate)}, ${ev.origStart}</span>` : '';
    dlg.innerHTML = `<form method="dialog" class="stack" style="gap:14px">
      <div class="between"><h2 style="font-size:22px"><span class="dot" style="background:${dotColor(ev.cls.color)};width:14px;height:14px"></span> ${esc(ev.cls.name)}</h2><button type="button" class="btn btn-ghost btn-icon" data-x aria-label="Đóng">✕</button></div>
      <div style="font-size:16px"><b>${dayLabel(ev.date)}</b> · ${ev.start}–${ev.end}${ev.cls.mode ? ' · ' + esc(ev.cls.mode) : ''}</div>
      ${status}
      <div class="hstack">
        ${!ev.cancelled ? '<button type="button" class="btn btn-primary" data-a="log">Ghi nhật ký</button>' : ''}
        ${ev.cls.link && /^https?:\/\//i.test(ev.cls.link) && !ev.cancelled ? `<a class="btn btn-ghost" href="${esc(ev.cls.link)}" target="_blank" rel="noopener">Vào lớp online</a>` : ''}
        ${teacher && !ev.cancelled ? '<button type="button" class="btn btn-ghost" data-a="move">Dời buổi này</button><button type="button" class="btn btn-danger" data-a="cancel">Huỷ buổi này</button>' : ''}
        ${teacher && (ev.moved || ev.cancelled) ? '<button type="button" class="btn btn-ghost" data-a="restore">Khôi phục lịch gốc</button>' : ''}
      </div>
      ${teacher ? '<p class="muted" style="margin:0;font-size:13px">Mẹo: kéo thả buổi học trên lịch để dời nhanh. Muốn đổi lịch cho mọi tuần, sửa “Lịch cố định” trong Lớp học.</p>' : ''}
    </form>`;
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    const act = { log: () => go('journal', { class: ev.classId, date: ev.date, start: ev.start, end: ev.end }), move: () => moveForm(ev),
      cancel: async () => { await saveCancel(ev); toast('Đã huỷ buổi ' + dayLabel(ev.origDate)); },
      restore: async () => { await restore(ev); toast('Đã khôi phục lịch gốc'); } };
    dlg.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => { dlg.close(); await act[b.dataset.a](); });
    dlg.showModal();
  }

  const chip = (s, extra = '') => `<button class="ev ${isDark(s.cls.color) ? 'dark' : ''} ${s.moved ? 'moved' : ''} ${s.cancelled ? 'cancelled' : ''}" ${teacher && !s.cancelled ? 'draggable="true"' : ''} data-key="${esc(s.key)}" style="background:${chipBg(s.cls.color)};${extra}" title="${s.moved ? 'Đã dời từ ' + dayLabel(s.origDate) + ' ' + s.origStart : s.cancelled ? 'Đã huỷ' : ''}"><span>${s.moved ? '↻ ' : ''}${esc(s.cls.name.toUpperCase())}</span><span style="font-weight:500">${s.start}-${s.end}</span></button>`;

  function draw() {
    const classes = state.classId ? d.classes.filter(c => c.id === state.classId) : d.classes;
    let from, to, cells;
    if (state.view === 'month') {
      const [y, m] = state.month.split('-').map(Number);
      const first = new Date(y, m - 1, 1), last = new Date(y, m, 0);
      const start = mondayOf(first); const end = new Date(last); end.setDate(end.getDate() + (7 - ((last.getDay() + 6) % 7)) - 1);
      from = ymd(start); to = ymd(end); cells = [];
      for (let x = new Date(start); x <= end; x.setDate(x.getDate() + 1)) cells.push(ymd(x));
    } else {
      const s = parseYmd(state.weekStart); from = ymd(s); const e = new Date(s); e.setDate(e.getDate() + 6); to = ymd(e);
      cells = Array.from({ length: 7 }, (_, i) => { const x = new Date(s); x.setDate(x.getDate() + i); return ymd(x); });
    }
    all = sessionsBetween(classes, from, to, d.overrides, { withCancelled: true });
    const live = all.filter(s => !s.cancelled);
    const inRange = state.view === 'month' ? live.filter(s => s.date.startsWith(state.month)) : live;
    const hrs = inRange.reduce((a, s) => a + s.hours, 0);
    const count = cid => d.students.filter(s => s.classId === cid).length;
    const expected = inRange.reduce((a, s) => a + (Number(s.cls.fee) || 0) * count(s.classId), 0);
    const changed = all.filter(s => (s.moved || s.cancelled) && (state.view === 'week' || s.date.startsWith(state.month))).length;
    const t = today();
    const title = state.view === 'month' ? monthLabel(state.month) : `Tuần ${dm(cells[0])} – ${dm(cells[6])}`;

    let grid;
    if (state.view === 'month') {
      const rows = []; for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
      grid = `<div class="cal">
        <div class="cal-row">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => `<div class="cal-h">${x}</div>`).join('')}</div>
        ${rows.map(r => `<div class="cal-row">${r.map(date => `<div class="cal-d ${!date.startsWith(state.month) ? 'out' : ''} ${date === t ? 'today' : ''}" data-drop="${date}">
          <div class="cal-n">${Number(date.slice(8))}</div>${all.filter(s => s.date === date).map(s => chip(s)).join('')}</div>`).join('')}</div>`).join('')}
      </div>`;
    } else {
      const hours = Array.from({ length: H1 - H0 }, (_, i) => H0 + i);
      grid = `<div class="wk">
        <div class="wk-head"><div></div>${cells.map(c => `<div class="cal-h ${c === t ? 'wk-today' : ''}">${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][parseYmd(c).getDay()]} <b>${Number(c.slice(8))}</b></div>`).join('')}</div>
        <div class="wk-body" style="height:${(H1 - H0) * PX}px">
          <div class="wk-hours">${hours.map(h => `<div style="height:${PX}px">${pad(h)}:00</div>`).join('')}</div>
          ${cells.map(c => `<div class="wk-col ${c === t ? 'today' : ''}" data-col="${c}">
            ${lanes(all.filter(s => s.date === c)).map(({ s, lane, n }) => { const top = (minutes(s.start) - H0 * 60) / 60 * PX; const h = Math.max(22, (minutes(s.end) - minutes(s.start)) / 60 * PX - 2); return chip(s, `position:absolute;left:calc(${lane * 100 / n}% + 3px);width:calc(${100 / n}% - 6px);top:${top}px;height:${h}px;align-items:flex-start;flex-direction:column;justify-content:flex-start`); }).join('')}
          </div>`).join('')}
        </div></div>`;
    }

    el.innerHTML = `
      <header class="card head between"><div><h1>LỊCH DẠY</h1><p>Lịch tự sinh từ lịch cố định của từng lớp. ${teacher ? 'Kéo thả một buổi để dời riêng buổi đó; bấm vào buổi để ghi nhật ký, huỷ hoặc khôi phục.' : 'Bấm vào buổi để ghi nhật ký.'}</p></div>
        <a class="btn btn-primary" href="#/journal">+ Ghi buổi học mới</a></header>
      <section class="card pad stack" style="gap:18px">
        <div class="between">
          <div class="seg" role="group" aria-label="Chế độ xem"><button data-view="week" aria-pressed="${state.view === 'week'}">Tuần</button><button data-view="month" aria-pressed="${state.view === 'month'}">Tháng</button></div>
          <div class="hstack"><button class="btn btn-ghost btn-icon" data-nav="-1" aria-label="Trước">‹</button><button class="btn btn-ghost" data-nav="0">Hôm nay</button><button class="btn btn-ghost btn-icon" data-nav="1" aria-label="Sau">›</button><b style="font-size:20px;margin-left:8px">${title}</b></div>
          <label class="lbl" style="flex:0 1 220px"><span class="sr">Lọc theo lớp</span><select class="field" data-cls><option value="">Tất cả lớp</option>${d.classes.map(c => `<option value="${esc(c.id)}" ${c.id === state.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        </div>
        <div class="grid g-kpi" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
          <div class="panel" style="padding:12px 16px;text-align:center"><div class="muted" style="font-size:12px;font-weight:700;letter-spacing:.1em">TỔNG BUỔI</div><b style="font-size:26px">${inRange.length}</b></div>
          <div class="panel" style="padding:12px 16px;text-align:center"><div class="muted" style="font-size:12px;font-weight:700;letter-spacing:.1em">TỔNG GIỜ</div><b style="font-size:26px">${num(hrs.toFixed(1))}</b></div>
          <div class="panel" style="padding:12px 16px;text-align:center"><div class="muted" style="font-size:12px;font-weight:700;letter-spacing:.1em">BUỔI DỜI / HUỶ</div><b style="font-size:26px">${changed}</b></div>
          ${teacher ? `<button class="panel" data-fee aria-expanded="${!!state.showFee}" style="padding:12px 16px;text-align:center;font:inherit;color:inherit;cursor:pointer"><div class="muted" style="font-size:12px;font-weight:700;letter-spacing:.1em">HỌC PHÍ DỰ KIẾN ${state.showFee ? '▴' : '▾'}</div><b style="font-size:26px">${money(expected)}</b></button>` : ''}
        </div>
        ${teacher && state.showFee ? `<div class="tbl-wrap"><table class="tbl" style="min-width:720px">
          <thead><tr><th>LỚP</th><th class="c">SỐ BUỔI</th><th class="c">HỌC PHÍ / BUỔI / HỌC VIÊN</th><th>HỌC VIÊN TRONG LỚP</th><th class="c">THÀNH TIỀN</th></tr></thead><tbody>
          ${classes.map(c => { const n = inRange.filter(s => s.classId === c.id).length; const st = d.students.filter(s => s.classId === c.id); return `<tr>
            <td><span class="hstack" style="gap:6px;flex-wrap:nowrap"><span class="dot" style="background:${dotColor(c.color)}"></span><b>${esc(c.name)}</b></span></td>
            <td class="c">${n}</td><td class="c">${money(c.fee)}</td>
            <td>${st.length ? st.map(s => esc(s.name)).join(', ') : '<span class="pill bad">Chưa có học viên</span>'} <span class="muted">(${st.length})</span></td>
            <td class="c"><b>${money(n * (Number(c.fee) || 0) * st.length)}</b><div class="muted" style="font-size:12px">${n} × ${money(c.fee)} × ${st.length}</div></td></tr>`; }).join('')}
          <tr><td colspan="4"><b>Tổng</b></td><td class="c"><b>${money(expected)}</b></td></tr>
          </tbody></table></div>
          <p class="muted" style="margin:0;font-size:13px">Cách tính: số buổi trong ${state.view === 'month' ? 'tháng' : 'tuần'} (trừ buổi đã huỷ) × học phí mỗi buổi của lớp × số học viên đang gắn với lớp. Một học viên học 2 lớp cần có hồ sơ ở cả 2 lớp.</p>` : ''}
        <div class="hstack" style="gap:14px;font-size:13px">${d.classes.map(c => `<span class="hstack" style="gap:6px"><span class="dot" style="background:${dotColor(c.color)}"></span>${esc(c.name)}</span>`).join('')}
          <span class="muted">↻ buổi đã dời · gạch ngang: buổi đã huỷ</span></div>
        <div class="tbl-wrap" style="background:var(--glass)">${grid}</div>
      </section>`;

    el.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { state.view = b.dataset.view; draw(); });
    el.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
      const n = Number(b.dataset.nav);
      if (state.view === 'month') state.month = n ? addMonths(state.month, n) : monthKey(new Date());
      else { const s = n ? parseYmd(state.weekStart) : mondayOf(new Date()); if (n) s.setDate(s.getDate() + 7 * n); state.weekStart = ymd(s); }
      draw();
    });
    el.querySelector('[data-cls]').onchange = e => { state.classId = e.target.value; draw(); };
    const fb = el.querySelector('[data-fee]'); if (fb) fb.onclick = () => { state.showFee = !state.showFee; draw(); };
    bindEvents();
  }

  // ---- Kéo thả ----
  let drag = null; // {ev, grabY}
  function bindEvents() {
    const byKey = k => all.find(s => s.key === k);
    el.querySelectorAll('.ev[data-key]').forEach(b => {
      b.onclick = () => { if (!b.dataset.dragged) eventMenu(byKey(b.dataset.key)); delete b.dataset.dragged; };
      b.ondragstart = e => {
        drag = { ev: byKey(b.dataset.key), grabY: e.clientY - b.getBoundingClientRect().top };
        e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.dataset.key);
        setTimeout(() => b.classList.add('dragging'));
      };
      b.ondragend = () => { b.classList.remove('dragging'); b.dataset.dragged = '1'; setTimeout(() => delete b.dataset.dragged, 50); el.querySelectorAll('.drop-over').forEach(x => x.classList.remove('drop-over')); drag = null; };
    });
    // Lịch tháng: thả vào ô ngày → hỏi giờ mới
    el.querySelectorAll('[data-drop]').forEach(c => {
      c.ondragover = e => { if (!drag) return; e.preventDefault(); c.classList.add('drop-over'); };
      c.ondragleave = () => c.classList.remove('drop-over');
      c.ondrop = e => {
        e.preventDefault(); c.classList.remove('drop-over'); if (!drag) return;
        const ev = drag.ev, date = c.dataset.drop; drag = null;
        if (date === ev.date) return;
        moveForm(ev, date);
      };
    });
    // Lịch tuần: thả theo giờ, làm tròn 15 phút
    el.querySelectorAll('[data-col]').forEach(col => {
      col.ondragover = e => {
        if (!drag) return; e.preventDefault(); col.classList.add('drop-over');
        const g = col.querySelector('.wk-ghost') || col.appendChild(Object.assign(document.createElement('div'), { className: 'wk-ghost' }));
        const st = snap(e, col); const dur = minutes(drag.ev.end) - minutes(drag.ev.start);
        g.style.top = ((st - H0 * 60) / 60 * PX) + 'px'; g.style.height = (dur / 60 * PX - 2) + 'px'; g.textContent = `${hm(st)}–${hm(st + dur)}`;
      };
      col.ondragleave = e => { if (!col.contains(e.relatedTarget)) { col.classList.remove('drop-over'); col.querySelector('.wk-ghost')?.remove(); } };
      col.ondrop = async e => {
        e.preventDefault(); col.classList.remove('drop-over'); col.querySelector('.wk-ghost')?.remove(); if (!drag) return;
        const ev = drag.ev; const st = snap(e, col); drag = null;
        const dur = minutes(ev.end) - minutes(ev.start);
        const date = col.dataset.col, start = hm(st), end = hm(Math.min(st + dur, 24 * 60 - 1));
        if (date === ev.date && start === ev.start) return;
        try { await saveMove(ev, date, start, end); toast(`Đã dời ${ev.cls.name} sang ${dayLabel(date)}, ${start}–${end}`); }
        catch (err) { toast(err.message || 'Không dời được buổi học'); }
      };
    });
  }
  function snap(e, col) {
    const y = e.clientY - col.getBoundingClientRect().top - (drag?.grabY || 0);
    const m = H0 * 60 + Math.round(y / PX * 60 / 15) * 15;
    return Math.max(H0 * 60, Math.min((H1 * 60) - 15, m));
  }

  draw();
}
