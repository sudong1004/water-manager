import type { Customer, FilterItem, Payment, ServiceRecord } from "./types";

const DAY = 86400000;
const toUTC = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, dd);
};
const fmt = (t: number) => new Date(t).toISOString().slice(0, 10);

export const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const addDays = (d: string, n: number) => fmt(toUTC(d) + n * DAY);
/** 교환 예정일: 직접 지정한 날짜가 우선, 없으면 최근 교환일 + 주기, 둘 다 없으면 "" */
export const dueDate = (f: FilterItem) => f.nextDate || (f.lastChange ? addDays(f.lastChange, f.cycleDays) : "");
/** 오늘 기준 남은 일수 (음수 = 지연) */
export const daysLeft = (date: string, today = todayStr()) => Math.round((toUTC(date) - toUTC(today)) / DAY);

export type Due = { filter: FilterItem; date: string; left: number };
/** 가장 빠른 교환 예정 필터 */
export function nextDue(c: Customer): Due | null {
  let best: Due | null = null;
  for (const f of c.filters) {
    const date = dueDate(f);
    if (!date) continue;
    const left = daysLeft(date);
    if (!best || left < best.left) best = { filter: f, date, left };
  }
  return best;
}

export const dueLabel = (left: number) => (left < 0 ? `${-left}일 지연` : left === 0 ? "오늘" : `D-${left}`);
/** 달 단위 분류: 지연 / 이번 달 / 그 이후 (left = 오늘부터 예정일까지 남은 일수) */
export type DueBucket = "overdue" | "month" | "later";
export const dueBucket = (left: number): DueBucket => {
  if (left < 0) return "overdue";
  const t = todayStr();
  return addDays(t, left).slice(0, 7) === t.slice(0, 7) ? "month" : "later";
};
export const dueTone = (left: number) => {
  const b = dueBucket(left);
  return b === "overdue" ? "bg-red-100 text-red-700" : b === "month" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700";
};

export const cycleLabel = (days: number) =>
  days % 365 === 0 ? `${days / 365}년` : days >= 100 && days < 365 ? `약 ${Math.round(days / 30.4)}개월 (${days}일)` : days >= 365 ? `약 ${(days / 365).toFixed(1)}년 (${days}일)` : `${days}일`;

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
export const fullAddr = (c: Customer) => `${c.addr1} ${c.addr2}`.trim();
/** 주소2에서 번지를 뺀 나머지 (건물명·동호수) */
const addrDetail = (c: Pick<Customer, "addr2">) => c.addr2.trim().replace(/^(산\s*)?\d+(-\d+)?\s*번?지?/, "").replace(/@/g, " ").replace(/\s+/g, " ").trim();
/** 도로명 주소 + 건물명·동호수. 아직 변환 전이면 빈 문자열 */
export const roadFull = (c: Customer) => (c.roadAddr && c.geoAddr === mapAddress(c) ? `${c.roadAddr} ${addrDetail(c)}`.trim() : "");
export type AddrMode = "jibun" | "road" | "both";
/** 보기 방식에 맞는 주소 한 줄 (도로명이 아직 없으면 지번으로 대신 보여줌) */
export const addrByMode = (c: Customer, mode: AddrMode) => (mode === "road" ? roadFull(c) || fullAddr(c) : fullAddr(c));
export const phones = (c: Customer) => [c.mobile1, c.mobile2, c.tel1, c.tel2].filter(Boolean);
/** "12/16(화)" 형태의 날짜 */
export const mdw = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}(${"일월화수목금토"[new Date(d + "T00:00:00").getDay()]})`;
export const firstPhone = (c: Customer) => phones(c)[0] ?? "";

// 앞쪽 lookbehind(?<!)는 iOS 16.3 이하에서 문법 오류로 앱이 안 열려서, 앞 글자를 소비하는 방식으로 쓴다
const NOTE_PHONE = /(?:^|\D)(01[016789][-. ]?\d{3,4}[-. ]?\d{4}|0[2-6]\d?[-. )]+\d{3,4}[-. ]+\d{4})(?!\d)/g;
const REL = "남편|와이프|아내|아들|딸|자녀|엄마|어머니|아빠|아버지|언니|누나|오빠|동생|총무|가게";
const digitsOf = (p: string) => p.replace(/\D/g, "");

/** 등록된 번호가 비고·참고·메모에도 적혀 있으면, 그 번호를 뺀 설명만(예: "201동902호", "남편"). 쉼표·슬래시로 나뉜 한 토막 기준. 없으면 빈 문자열 */
export function phoneNote(c: Customer, phone: string): string {
  const key = digitsOf(phone);
  if (!key) return "";
  for (const text of [c.note1, c.note2, c.ref1, c.ref2, c.contactPerson, c.memo, c.etc]) {
    for (const part of (text ?? "").split(/[,/\n]/)) if (digitsOf(part).includes(key)) return part.replace(new RegExp(NOTE_PHONE.source, "g"), (m: string, num: string) => m.slice(0, m.length - num.length) + " ").replace(/^[\s;:\-·]+|[\s;:\-·]+$/g, "").trim();
  }
  return "";
}

/** 비고·참고·메모 등에 적어 둔 전화번호 (등록된 연락처와 같은 번호는 뺀다). label = 번호 바로 앞뒤의 관계 말, text = 적혀 있던 원문 */
export function notePhones(c: Customer): { phone: string; label: string; text: string }[] {
  const seen = new Set(phones(c).map(digitsOf));
  const out: { phone: string; label: string; text: string }[] = [];
  for (const text of [c.contactPerson, c.note1, c.note2, c.ref1, c.ref2, c.memo, c.etc]) {
    for (const m of (text ?? "").matchAll(NOTE_PHONE)) {
      const num = m[1];
      const at = m.index + m[0].length - num.length;
      const key = digitsOf(num);
      if (seen.has(key)) continue;
      seen.add(key);
      const before = text.slice(0, at).match(new RegExp(`(${REL})[^0-9]{0,6}$`));
      // 뒤에 붙은 말은, 그 말 다음에 다른 번호가 오지 않을 때만 이 번호의 것으로 본다
      const after = text.slice(at + num.length).match(new RegExp(`^\\s*(${REL})(?![^0-9]{0,6}\\d)`));
      out.push({ phone: num, label: before?.[1] ?? after?.[1] ?? "", text: text.trim() });
    }
  }
  return out;
}

export const emptyCustomer = (): Customer => ({
  id: "", regDate: todayStr(), manager: "", name: "", contactPerson: "", category: "", title: "",
  productNo: "", referrer: "", email: "", zip: "", addr1: "", addr2: "", tel1: "", tel2: "",
  mobile1: "", mobile2: "", note1: "", note2: "", ref1: "", ref2: "", model: "", motor: "",
  memo: "", mgmtType: "CMS", saleType: "판매", monthlyFee: 0, etc: "",
  filters: [
    { name: "세디", cycleDays: 121, lastChange: todayStr() },
    { name: "카본", cycleDays: 121, lastChange: todayStr() },
    { name: "UF", cycleDays: 730, lastChange: todayStr() },
    { name: "외부튜빙", cycleDays: 3650, lastChange: todayStr() },
  ],
});

export function toCSV(list: Customer[]) {
  const head = ["관리번호","등록일자","담당자","고객명","고객정보","우편번호","주소","연락처1","연락처2","휴대폰1","휴대폰2","비고1","비고2","모델명","관리방법","판매구분","월납입액","필터(주기/최근교환/예정)"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = list.map((c) =>
    [c.id, c.regDate, c.manager, c.name, c.contactPerson, c.zip, fullAddr(c), c.roadAddr ?? "", c.tel1, c.tel2, c.mobile1, c.mobile2,
     c.note1, c.note2, c.model, c.mgmtType, c.saleType, c.monthlyFee,
     c.filters.map((f) => `${f.name} ${f.cycleDays}일/${f.lastChange}/${dueDate(f)}`).join(" | ")].map(esc).join(",")
  );
  return "﻿" + [head.map(esc).join(","), ...rows].join("\r\n");
}

// ───────── 지역 ─────────
export type Region = { sido: string; sigungu: string; dong: string };
/** 주소1에서 시도/시·구/동 추출. 예) "경기 안양시 만안구 박달동" → 경기 / 안양시 만안구 / 박달동 */
export function regionOf(c: Pick<Customer, "addr1">): Region {
  const t = c.addr1.trim().split(/\s+/).filter(Boolean);
  if (t.length === 0) return { sido: "", sigungu: "미분류", dong: "" };
  let i = 1;
  let sigungu = t[i] ?? "";
  if (t[i] && /시$/.test(t[i]) && t[i + 1] && /구$/.test(t[i + 1])) { sigungu = `${t[i]} ${t[i + 1]}`; i += 1; }
  return { sido: t[0], sigungu: sigungu || "미분류", dong: t[i + 1] ?? "" };
}

// ───────── 수납 ─────────
export const monthOf = (d: string) => d.slice(0, 7);
export const thisMonth = () => todayStr().slice(0, 7);

/** 그 달에 필터를 교환한 고객 목록. 같은 고객은 한 줄(가장 최근 날짜, 그 달에 바꾼 필터는 모두). 최근 날짜가 위 */
export function replacedList(records: ServiceRecord[], month: string, customerIds?: Set<string>): { customerId: string; date: string; filters: string[] }[] {
  const by = new Map<string, { customerId: string; date: string; filters: string[] }>();
  for (const r of records) {
    if (r.type !== "필터교체" || r.date.slice(0, 7) !== month || (customerIds && !customerIds.has(r.customerId))) continue;
    const x = by.get(r.customerId) ?? { customerId: r.customerId, date: r.date, filters: [] };
    if (r.date > x.date) x.date = r.date;
    for (const f of r.filters ?? []) if (!x.filters.includes(f.name)) x.filters.push(f.name);
    by.set(r.customerId, x);
  }
  return [...by.values()].sort((a, b) => b.date.localeCompare(a.date));
}
/** 그 달에 필터를 교환한 고객 수 */
export function replacedCount(records: ServiceRecord[], month: string, customerIds?: Set<string>): number {
  return replacedList(records, month, customerIds).length;
}
export const sumBy = (list: Payment[], kind: Payment["kind"]) => list.filter((p) => p.kind === kind).reduce((s, p) => s + p.amount, 0);
/** 미수금 = 청구 합계 − 수납 합계 (0 미만이면 0) */
export const balanceOf = (list: Payment[]) => Math.max(0, sumBy(list, "청구") - sumBy(list, "수납"));

// ───────── 방문 예정 ─────────
const VISIT_LIKE = ["방문", "AS", "필터교체"];
/** 가장 최근에 정한 방문 예정이 담긴 이력. 완료/취소했거나, 그 뒤에 방문류 이력(또는 예정일 이후 기록)이 있으면 끝난 것으로 본다. */
export function pendingVisitRecord(records: ServiceRecord[]): ServiceRecord | null {
  const r = records.filter((x) => x.nextVisit).sort((a, b) => (b.date + b.nextVisit).localeCompare(a.date + a.nextVisit))[0];
  if (!r || r.visitClosed) return null;
  const done = records.some((x) => x !== r && VISIT_LIKE.includes(x.type) && (x.date > r.date || x.date >= r.nextVisit)); // 통화·메모(상담/방문예약)는 방문으로 치지 않음
  return done ? null : r;
}
export const pendingVisit = (records: ServiceRecord[]): string | null => pendingVisitRecord(records)?.nextVisit ?? null;

/** 메모에 적힌 방문 시간을 분 단위(0~1439)로 읽는다. 예) "저녁 6시" "오후 2시 30분" "14:30" "3시 반". 없으면 null.
 *  오전/오후 표시가 없고 1~6시면 오후로 본다. "6시간" 같은 말은 시간으로 보지 않는다. */
export function memoTime(text: string | undefined): number | null {
  const t = text ?? "";
  const clock = t.match(/(^|[^\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/); // lookbehind는 iOS 16.3 이하에서 앱이 안 열려 쓰지 않는다
  if (clock) return Number(clock[2]) * 60 + Number(clock[3]);
  // 숫자만 붙여 쓴 24시간제 시각: "1100방문" "1030에서 1130사이" → 이어진 네 자리 (06:00~23:59).
  // 전화번호(010-1234-5678, 01012345678)와 날짜(2026-12-20)는 먼저 지운다. 뒤가 년월일원호번동층이면 연도·금액·호수라 제외
  const plain = t.replace(/\d{2,4}-\d{3,4}-\d{4}/g, " ").replace(/\d{4}[-./]\d{1,2}[-./]\d{1,2}/g, " ").replace(/\d{9,}/g, " ");
  const compact = plain.match(/(^|[^\d:])(0[6-9]|1\d|2[0-3])([0-5]\d)(?![\d:]|[년월일원호번동층])/);
  if (compact) return Number(compact[2]) * 60 + Number(compact[3]);
  const m = t.match(/(오전|오후|아침|점심|낮|저녁|밤|새벽)?\s*(\d{1,2})\s*시(?!간)\s*(?:(\d{1,2})\s*분|(\d{2})(?![\d명개건호번동층원])|(반))?/); // "11시 30분" "11시30" "11시 반"
  if (!m) return null;
  let h = Number(m[2]);
  if (h > 24) return null;
  const p = m[1];
  if (p === "오후" || p === "저녁" || p === "밤") { if (h < 12) h += 12; }
  else if (p === "낮" || p === "점심") { if (h < 11) h += 12; }
  else if (p === "오전" || p === "아침" || p === "새벽") { if (h === 12) h = 0; }
  else if (h >= 1 && h <= 6) h += 12;
  return (h % 24) * 60 + (m[5] ? 30 : m[3] ? Number(m[3]) : m[4] ? Number(m[4]) : 0);
}
export function timeLabel(min: number | null): string {
  if (min == null) return "";
  const h = Math.floor(min / 60), m = min % 60;
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${m ? ` ${m}분` : ""}`;
}
export type VisitItem = { c: Customer; v: string; r: ServiceRecord; t: number | null };
/** 방문 예정 순서: 날짜 → 시간(메모에 적힌 것, 없으면 그날 맨 뒤) → 이름 */
export const byVisit = (a: { v: string; t: number | null; c: { name: string } }, b: { v: string; t: number | null; c: { name: string } }) =>
  a.v.localeCompare(b.v) || (a.t ?? 9999) - (b.t ?? 9999) || a.c.name.localeCompare(b.c.name, "ko");
/** 방문 예정이 남은 고객들을 날짜·시간순으로 */
export function visitItems(customers: Customer[], records: ServiceRecord[]): VisitItem[] {
  const by = new Map<string, ServiceRecord[]>();
  records.forEach((r) => by.set(r.customerId, [...(by.get(r.customerId) ?? []), r]));
  const out: VisitItem[] = [];
  customers.forEach((c) => { const r = pendingVisitRecord(by.get(c.id) ?? []); if (r) out.push({ c, v: r.nextVisit, r, t: memoTime(r.content) }); });
  return out.sort(byVisit);
}
/** 교환 예정일이 속한 달 (YYYY-MM). 지연도 원래 예정 달에 그대로 둔다 */
export const dueMonth = (d: { date: string }) => d.date.slice(0, 7);

// ───────── 지도 ─────────
/** 지도 검색용 주소: 주소1 + 주소2의 번지까지만 (동·호수, 아파트명 제거) */
export function mapAddress(c: Pick<Customer, "addr1" | "addr2">): string {
  const jibun = c.addr2.trim().match(/^(산\s*)?\d+(-\d+)?/)?.[0] ?? "";
  return `${c.addr1.trim()} ${jibun}`.trim();
}
export const hasCoord = (c: Customer) => typeof c.lat === "number" && typeof c.lng === "number" && c.geoAddr === mapAddress(c);

/** 서버에서 저장 전에 누락된 필드를 기본값으로 채움 (API로 일부 필드만 와도 화면이 깨지지 않게) */
export function normalizeCustomer(c: Partial<Customer>): Customer {
  const blank: Customer = {
    id: "", regDate: "", manager: "", name: "", contactPerson: "", category: "", title: "", productNo: "",
    referrer: "", email: "", zip: "", addr1: "", addr2: "", tel1: "", tel2: "", mobile1: "", mobile2: "",
    note1: "", note2: "", ref1: "", ref2: "", model: "", motor: "", memo: "", mgmtType: "", saleType: "",
    monthlyFee: 0, etc: "", filters: [],
  };
  return { ...blank, ...c, filters: Array.isArray(c.filters) ? c.filters : [], monthlyFee: Number(c.monthlyFee) || 0 };
}
