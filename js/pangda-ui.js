// Khung "Kết quả trên Pàngdá" dùng ở Điểm số và Từ vựng
import { pangda, flatten, levelName } from './pangda.js';
import { esc, dmy } from './ui.js';
import { isTeacher } from './store.js';

const box = inner => `<section class="panel stack" style="padding:20px 22px;gap:14px">
  <div class="between"><h3 style="font-size:18px">Kết quả trên Pàngdá HSK</h3><span class="hstack"><button class="btn btn-ghost" data-pd-refresh>Kiểm tra lại</button>${pangda.siteUrl() ? `<a class="btn btn-ghost" href="${esc(pangda.siteUrl())}" target="_blank" rel="noopener">Mở Pàngdá</a>` : ''}</span></div>
  ${inner}</section>`;

// mode: 'grades' | 'vocab'
export async function fillPangda(el, student, mode, onAddWord) {
  const slot = el.querySelector('[data-pangda]');
  if (!slot) return;
  if (!student.pangdaId) {
    slot.innerHTML = box(`<div class="muted">Học viên này chưa liên kết tài khoản Pàngdá.${isTeacher() ? ' Vào Học viên › Sửa (biểu tượng bút) › “Tài khoản Pàngdá HSK” để liên kết, hoặc dùng “Tự liên kết theo tên” trong Cài đặt.' : ''}</div>`);
    return bind(slot, el, student, mode, onAddWord);
  }
  slot.innerHTML = box('<div class="muted">Đang tải dữ liệu Pàngdá…</div>');
  const r = await pangda.load();
  if (!r.ok) { slot.innerHTML = box(`<div class="muted">${esc(pangda.reasonText(r))}</div>`); return bind(slot, el, student, mode, onAddWord); }
  const sum = r.summary[student.pangdaId];
  const p = r.students.find(x => x.id === student.pangdaId);
  if (!sum || !sum.levels) { slot.innerHTML = box(`<div class="muted">${esc(p?.name || 'Học sinh')} chưa có tiến độ đồng bộ trên Pàngdá.</div>`); return bind(slot, el, student, mode, onAddWord); }
  const f = flatten(sum);
  const head = `<div class="muted" style="font-size:13px">${esc(p?.name || '')}${p?.email ? ' · ' + esc(p.email) : ''} · cập nhật ${sum.updatedAt ? dmy(sum.updatedAt.slice(0, 10)) : '–'}${sum.streak ? ` · chuỗi ${sum.streak} ngày` : ''}${sum.xp ? ` · ${sum.xp} XP` : ''}</div>`;
  const stats = `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">
    <div class="panel" style="padding:12px 14px"><div class="muted" style="font-size:13px">BTVN đã làm</div><b style="font-size:22px">${f.hw.length}</b></div>
    <div class="panel" style="padding:12px 14px"><div class="muted" style="font-size:13px">Điểm BTVN trung bình</div><b style="font-size:22px">${f.hw.length ? Math.round(f.hw.reduce((a, h) => a + (Number(h.best) || 0), 0) / f.hw.length) + '%' : '–'}</b></div>
    <div class="panel" style="padding:12px 14px"><div class="muted" style="font-size:13px">Từ đã thuộc</div><b style="font-size:22px">${f.known}</b></div>
    <div class="panel" style="padding:12px 14px"><div class="muted" style="font-size:13px">Đề thi thử đã làm</div><b style="font-size:22px">${f.exams.length}</b></div></div>`;
  const wrong = f.wrong.length ? `<div class="stack" style="gap:8px"><b>Từ hay sai (từ BTVN trên Pàngdá)</b><div class="hstack">${f.wrong.map(([w, c]) => `<span class="pill line" style="font-size:15px;padding:6px 12px"><span class="zh">${esc(w)}</span> <span class="muted">×${c}</span>${onAddWord ? ` <button class="btn btn-ghost" data-pd-add="${esc(w)}" data-pd-n="${c}" style="min-height:28px;padding:0 8px;font-size:12px" aria-label="Thêm ${esc(w)} vào từ hay sai">+ Thêm</button>` : ''}</span>`).join('')}</div></div>` : '<div class="muted">Chưa ghi nhận từ sai nào.</div>';
  const hw = f.hw.length ? `<div class="tbl-wrap"><table class="tbl" style="min-width:520px"><thead><tr><th>KHOÁ</th><th class="c">BTVN</th><th class="c">ĐIỂM CAO NHẤT</th><th class="c">SỐ LẦN LÀM</th><th class="c">KẾT QUẢ</th></tr></thead><tbody>
    ${f.hw.map(h => `<tr><td>${esc(levelName(h.level))}</td><td class="c">Bài ${h.n}</td><td class="c"><b>${Math.round(Number(h.best) || 0)}%</b></td><td class="c">${h.attempts}</td><td class="c"><span class="pill ${h.passed ? 'ok' : 'warn'}">${h.passed ? 'Đạt' : 'Chưa đạt'}</span></td></tr>`).join('')}
    </tbody></table></div>` : '<div class="muted">Chưa làm BTVN nào trên Pàngdá.</div>';
  const ex = f.exams.length ? `<div class="hstack">${f.exams.map(e => `<span class="pill ${e.passed ? 'ok' : 'warn'}" style="font-size:13px;padding:6px 12px">${esc(levelName(e.level))} · ${esc(e.id)}: cao nhất ${e.best} · ${e.attempts} lần</span>`).join('')}</div>` : '';
  slot.innerHTML = box(head + stats + (mode === 'grades' ? `<b>Bài tập về nhà</b>${hw}${ex ? '<b>Đề thi thử trên Pàngdá</b>' + ex : ''}${wrong}` : wrong));
  bind(slot, el, student, mode, onAddWord);
}

function bind(slot, el, student, mode, onAddWord) {
  const r = slot.querySelector('[data-pd-refresh]');
  if (r) r.onclick = async () => { await pangda.load(true); fillPangda(el, student, mode, onAddWord); };
  slot.querySelectorAll('[data-pd-add]').forEach(b => b.onclick = () => onAddWord?.(b.dataset.pdAdd, Number(b.dataset.pdN) || 1));
}
