// Phép tính dùng chung
import { ymd, parseYmd, hours, hskLevel, hskScale } from './ui.js';

// Mã của một buổi trong chuỗi lặp lại: lớp + ngày gốc + giờ gốc
export const occKey = (classId, date, start) => `${classId}_${date}_${String(start).replace(':', '')}`;

// Sinh buổi dạy từ lịch cố định của lớp trong khoảng [from, to].
// overrides: các buổi được dời hoặc huỷ riêng lẻ ({id=occKey, classId, origDate, origStart, origEnd, date, start, end, cancelled}),
// không làm thay đổi lịch cố định (chuỗi chung).
export function sessionsBetween(classes, from, to, overrides = [], { withCancelled = false } = {}) {
  const omap = Object.fromEntries(overrides.map(o => [o.id, o]));
  const cmap = Object.fromEntries(classes.map(c => [c.id, c]));
  const out = []; const d = parseYmd(from); const end = parseYmd(to);
  while (d <= end) {
    const dow = d.getDay(); const date = ymd(d);
    classes.forEach(c => (c.schedule || []).forEach(s => {
      if (Number(s.dow) !== dow) return;
      const key = occKey(c.id, date, s.start);
      if (omap[key]) return; // buổi này đã được dời hoặc huỷ
      out.push({ key, date, classId: c.id, cls: c, start: s.start, end: s.end, hours: hours(s.start, s.end), origDate: date, origStart: s.start, origEnd: s.end });
    }));
    d.setDate(d.getDate() + 1);
  }
  overrides.forEach(o => {
    const c = cmap[o.classId]; if (!c) return;
    const base = { key: o.id, classId: o.classId, cls: c, origDate: o.origDate, origStart: o.origStart, origEnd: o.origEnd };
    if (o.cancelled) {
      if (withCancelled && o.origDate >= from && o.origDate <= to) out.push({ ...base, date: o.origDate, start: o.origStart, end: o.origEnd, hours: 0, cancelled: true });
    } else if (o.date >= from && o.date <= to) {
      out.push({ ...base, date: o.date, start: o.start, end: o.end, hours: hours(o.start, o.end), moved: true });
    }
  });
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

// Số buổi lớp đã học từ ngày bắt đầu gói tới hiện tại (theo lịch cố định + buổi dời, bỏ buổi huỷ)
export function classSessionsDone(s, d) {
  const cls = (d.classes || []).find(c => c.id === s.classId);
  if (!cls || !s.pkgStart) return 0;
  const now = new Date(); const t = ymd(now); const nowHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (s.pkgStart > t) return 0;
  return sessionsBetween([cls], s.pkgStart, t, d.overrides || [])
    .filter(x => x.date < t || x.end <= nowHm).length;
}
// Số buổi đã dùng = số buổi đã học trước khi bắt đầu tính (nhập tay) + số buổi lớp đã học từ ngày bắt đầu gói
export const pkgUsed = (s, d = {}) => (Number(s.pkgUsed) || 0) + classSessionsDone(s, d);
export const pkgLeft = (s, d = {}) => Math.max(0, (Number(s.pkgTotal) || 0) - pkgUsed(s, d));

export function testTotal(t) {
  return ['listening', 'reading', 'writing'].reduce((a, k) => a + (Number(t[k]) || 0), 0);
}
export function testMax(t, cls) {
  const sc = hskScale(hskLevel(cls));
  if (t.kind === 'mock' && sc) return sc.max;
  return Number(t.max) || 100;
}
export function testLabel(t, cls) {
  if (t.kind === 'mock') return `${testTotal(t)}/${testMax(t, cls)}`;
  if (t.kind === 'speaking') return `Nói ${t.speaking ?? '–'}/100`;
  return `${t.score ?? '–'}/${t.max || 10}`;
}
export function lastTest(studentId, tests) {
  return tests.filter(t => t.studentId === studentId).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

// Trạng thái gói của học viên
// ---- Hình thức thu học phí ----
// prepaid  (mặc định): đóng trước theo gói / theo đợt N buổi → theo dõi "còn lại"
// postpaid: học trước, đủ N buổi mới thu → theo dõi "đã học chưa thu" và số tiền đang nợ
export const isPostpaid = s => s.billing === 'postpaid';
const clsOf = (s, d) => (d?.classes || []).find(c => c.id === s.classId);
export const feeOf = (s, cls) => Number(s.fee) || Number(cls?.fee) || 0;
export const cycleOf = (s, cls) => Number(s.cycle) || Number(cls?.pkgSessions) || 8;
export const owedSessions = (s, d) => Math.max(0, pkgUsed(s, d));            // học trước trả sau
export const owedAmount = (s, d) => owedSessions(s, d) * feeOf(s, clsOf(s, d));
const lowLimit = (s, cls) => Math.min(4, Math.max(2, Math.ceil(cycleOf(s, cls) / 4)));

export function pkgStatus(s, d) {
  const cls = clsOf(s, d);
  if (isPostpaid(s)) {
    const n = owedSessions(s, d), c = cycleOf(s, cls);
    if (n >= c) return ['Đến hạn thu', 'bad'];
    if (n >= c - 2) return ['Sắp đến hạn thu', 'warn'];
    return ['Đang học', 'ok'];
  }
  if (s.status === 'unpaid') return ['Chưa đóng gói mới', 'bad'];
  if (pkgLeft(s, d) <= lowLimit(s, cls)) return ['Sắp hết gói', 'warn'];
  return ['Đang học', 'ok'];
}

// Số buổi hôm nay đã học xong (dùng khi bắt đầu tính lại từ hôm nay, để không đếm trùng)
export function doneToday(s, d) {
  const cls = clsOf(s, d); if (!cls) return 0;
  const now = new Date(); const t = ymd(now); const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return sessionsBetween([cls], t, t, d.overrides || []).filter(x => x.end <= hm).length;
}
// Các buổi đã học kể từ ngày bắt đầu tính (để in ngày học lên phiếu)
export function sessionDatesSince(s, d) {
  const cls = clsOf(s, d); if (!cls || !s.pkgStart) return [];
  const now = new Date(); const t = ymd(now); const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (s.pkgStart > t) return [];
  return sessionsBetween([cls], s.pkgStart, t, d.overrides || []).filter(x => x.date < t || x.end <= hm).map(x => x.date);
}

// Ngày dự kiến hết gói: đếm các buổi tới theo lịch lớp
export function pkgEndDate(s, cls, logs) {
  let left = pkgLeft(s, logs); if (!cls || !left) return '';
  const d = new Date(); let guard = 0;
  while (left > 0 && guard++ < 400) {
    d.setDate(d.getDate() + 1);
    left -= (cls.schedule || []).filter(x => Number(x.dow) === d.getDay()).length;
  }
  return ymd(d);
}

export const byId = arr => Object.fromEntries(arr.map(x => [x.id, x]));
export const daysUntil = s => s ? Math.ceil((parseYmd(s) - new Date(new Date().toDateString())) / 864e5) : null;
