"use client";
import { useEffect, useRef, useState } from "react";
import type { Customer, Payment, ServiceRecord } from "../lib/types";
import { addDays, balanceOf, cycleLabel, daysLeft, dueDate, dueLabel, dueTone, fullAddr, nextDue, notePhones, phoneNote, roadFull, pendingVisit, regionOf, todayStr, won } from "../lib/utils";
import type { VisitAct } from "./RecordsTab";
import AddrLines from "./AddrLines";
import AddrToggle from "./AddrToggle";
import PaymentsTab from "./PaymentsTab";
import RecordsTab from "./RecordsTab";

const I = {
  phone: <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11 11 0 003.5.56 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11 11 0 00.56 3.5 1 1 0 01-.25 1z" /></svg>,
  msg: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>,
  nav: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 17-7-4-7 4z" /></svg>,
};
function Action({ icon, label, href, tone, external }: { icon: React.ReactNode; label: string; href: string; tone: string; external?: boolean }) {
  return (
    <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})} className="flex flex-col items-center gap-1.5 text-xs font-semibold text-slate-700 active:opacity-70">
      <span className={`grid h-12 w-12 place-items-center rounded-full ${tone}`}>{icon}</span>
      <span className="whitespace-nowrap">{label}</span>
    </a>
  );
}

/** 같은 해면 월/일, 다른 해면 YY.M.D */
const shortDate = (d?: string) => {
  if (!d) return "-";
  const [y, m, day] = d.split("-").map(Number);
  return y === new Date().getFullYear() ? `${m}/${day}` : `${String(y).slice(2)}.${m}.${day}`;
};
const cycleShort = (days: number) => (days % 365 === 0 ? `${days / 365}년` : days >= 100 && days < 365 ? `약 ${Math.round(days / 30.4)}개월` : `${days}일`);

function Row({ label, value }: { label: string; value?: string | number }) {
  if (value === undefined || value === "" ) return null;
  return (
    <div className="flex gap-3 py-1.5 text-sm">
      <dt className="w-20 shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words text-slate-900">{value}</dd>
    </div>
  );
}

export default function CustomerDetail({
  c, payments, records, onEdit, onReplace, onMemo, onVisit, onRecordSaved, onRecordRemoved, onPaymentSaved, onPaymentRemoved, notify,
}: {
  c: Customer; payments: Payment[]; records: ServiceRecord[]; onEdit: () => void;
  onReplace: (idx: number[], date: string) => Promise<void>; onMemo: (text: string) => Promise<void>; onVisit: VisitAct; onRecordSaved: (saved: ServiceRecord, old?: ServiceRecord) => Promise<void>; onRecordRemoved: (old: ServiceRecord) => Promise<void>;
  onPaymentSaved: (p: Payment) => void; onPaymentRemoved: (id: string) => void; notify: (m: string) => void;
}) {
  const [tab, setTab] = useState<"info" | "pay" | "rec">("info");
  const [rep, setRep] = useState<{ target: number[]; date: string } | null>(null);
  const [repBusy, setRepBusy] = useState(false);
  // 교환할 필터 체크: 교환 시기가 된(오늘 포함 지난) 필터를 기본 선택. 오늘 교환했거나 미래 날짜인 필터는 선택 대상이 아니다.
  const canPick = (i: number) => (c.filters[i]?.lastChange ?? "") < todayStr();
  const [sel, setSel] = useState<number[]>(() => c.filters.map((f, i) => ({ f, i })).filter(({ f, i }) => (f.lastChange ?? "") < todayStr() && (() => { const d = dueDate(f); return d ? daysLeft(d) <= 0 : false; })()).map(({ i }) => i));
  const picks = sel.filter((i) => canPick(i) && c.filters[i]);
  const allPick = c.filters.map((_, i) => i).filter(canPick);
  const toggle = (i: number) => setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  const [repErr, setRepErr] = useState("");
  const [memoDraft, setMemoDraft] = useState<string | null>(null);
  const [memoBusy, setMemoBusy] = useState(false);
  async function saveMemo() {
    if (memoDraft === null || memoBusy) return;
    setMemoBusy(true);
    try { await onMemo(memoDraft); setMemoDraft(null); } catch (e) { notify((e as Error).message); } finally { setMemoBusy(false); }
  }
  const repBox = useRef<HTMLDivElement>(null);
  // 교환 입력창이 열리면 화면 안으로 스크롤 (목록 아래쪽 버튼을 눌렀을 때 창이 안 보이는 문제 방지)
  useEffect(() => { if (rep) repBox.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [rep?.target.join(",")]);
  // 교환일 기본값: 최근 방문/AS가 1~2일 전이고 그 뒤 교체 기록이 없으면 그 방문일 (다음 날 입력하는 실수 방지)
  const lastVisit = records.filter((r) => r.type === "방문" || r.type === "AS").map((r) => r.date).sort().at(-1);
  const visitDay = lastVisit && daysLeft(lastVisit) <= -1 && daysLeft(lastVisit) >= -2 && !records.some((r) => r.type === "필터교체" && r.date >= lastVisit) ? lastVisit : null;
  const openRep = (target: number[]) => { setRepErr(""); setRep({ target, date: visitDay ?? todayStr() }); };
  const wd = (s: string) => (s ? `(${"일월화수목금토"[new Date(`${s}T00:00:00`).getDay()]})` : "");
  async function confirmRep() {
    if (!rep || repBusy) return;
    setRepBusy(true); setRepErr("");
    try { await onReplace(rep.target, rep.date); setRep(null); } catch (e) { setRepErr((e as Error).message); } finally { setRepBusy(false); }
  }
  const bal = balanceOf(payments);
  const visit = pendingVisit(records);
  const rg = regionOf(c);
  const phones = [c.mobile1, c.mobile2, c.tel1, c.tel2].filter(Boolean);
  const extra = notePhones(c);
  const addr = fullAddr(c);
  const roadAddr = roadFull(c);
  return (
    <div className="flex h-full flex-col">
      <div className="flex border-b border-slate-200 bg-white px-4">
        {([["info", "정보"], ["pay", "수납"], ["rec", `이력 ${records.length}`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`flex-1 border-b-2 py-3 text-sm ${tab === k ? "border-slate-900 font-extrabold text-slate-900" : "border-transparent font-semibold text-slate-500"}`}>{l}{k === "pay" && bal > 0 && <span className="ml-1 align-middle text-[8px] text-red-500" aria-label="미수금 있음">●</span>}</button>
        ))}
      </div>
      {tab === "pay" && <PaymentsTab customerId={c.id} monthlyFee={c.monthlyFee} payments={payments} onSaved={onPaymentSaved} onRemoved={onPaymentRemoved} notify={notify} />}
      {tab === "rec" && <RecordsTab customerId={c.id} records={records} notify={notify} onVisit={onVisit} onSaved={onRecordSaved} onRemoved={onRecordRemoved} />}
      {tab === "info" && (<>
      <div className="flex-1 space-y-5 overflow-y-auto bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          {nextDue(c) && <span className={`rounded px-2 py-1 text-xs font-bold ${dueTone(nextDue(c)!.left)}`}>다음 교환 {nextDue(c)!.filter.name} {nextDue(c)!.date.slice(5).replace("-", "/")} · {dueLabel(nextDue(c)!.left)}</span>}
          <span className="text-xs text-slate-500">No.{c.id} · {c.mgmtType || "-"}{c.monthlyFee ? ` · 월 ${won(c.monthlyFee)}` : ""} · 등록 {c.regDate}</span>
        </div>
        {(bal > 0 || visit) && (
          <div className="flex flex-wrap gap-2">
            {bal > 0 && <button onClick={() => setTab("pay")} className="rounded-full bg-red-100 px-3 py-1.5 text-sm font-semibold text-red-700">미수금 {won(bal)}</button>}
            {visit && <button onClick={() => setTab("rec")} className="rounded-full border border-sky-700 bg-white px-3 py-1.5 text-sm font-semibold text-sky-700">방문 예정 {visit} ({dueLabel(daysLeft(visit))})</button>}
          </div>
        )}
        <section>
          <div className="mb-3 grid grid-cols-4 gap-2">
            {phones[0] ? <Action icon={I.phone} label="전화" href={`tel:${phones[0].replace(/[^\d+]/g, "")}`} tone="bg-sky-700 text-white" /> : <span />}
            {phones[0] ? <Action icon={I.msg} label="문자" href={`sms:${phones[0].replace(/[^\d+]/g, "")}`} tone="border border-slate-200 bg-white text-slate-800" /> : <span />}
            {addr ? <Action icon={I.nav} label="네이버" external href={`https://map.naver.com/p/search/${encodeURIComponent(roadAddr || addr)}`} tone="bg-[#03c75a] text-white" /> : <span />}
            {addr ? <Action icon={I.nav} label="카카오" external href={`https://map.kakao.com/link/search/${encodeURIComponent(roadAddr || addr)}`} tone="bg-[#fee500] text-[#191600]" /> : <span />}
          </div>
          {(phones.length > 0 || extra.length > 0) && (
            <ul className="mb-1 divide-y divide-slate-200 border-y border-slate-200">
              {phones.map((p, i) => (
                <li key={p}><a href={`tel:${p.replace(/[^\d+]/g, "")}`} className="block py-2.5 text-sm active:bg-slate-100/60">
                  <span className="flex items-center justify-between"><span className="text-slate-500">{[c.mobile1, c.mobile2].includes(p) ? "휴대폰" : "일반 전화"}{phones.filter((x) => x === p).length > 1 ? ` ${i + 1}` : ""}</span>
                  <b className="font-semibold tabular-nums text-sky-700">{p}</b></span>
                  {phoneNote(c, p) && <span className="mt-0.5 block break-words text-xs text-slate-400">{phoneNote(c, p)}</span>}</a></li>
              ))}
              {extra.map((x) => (
                <li key={x.phone}><a href={`tel:${x.phone.replace(/[^\d+]/g, "")}`} className="block py-2.5 text-sm active:bg-slate-100/60">
                  <span className="flex items-center justify-between"><span className="text-slate-500">{x.label ? `${x.label} (비고)` : "비고"}</span>
                  <b className="font-semibold tabular-nums text-sky-700">{x.phone}</b></span>
                  <span className="mt-0.5 block break-words text-xs text-slate-400">{x.text}</span></a></li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-t-[1.5px] border-slate-900 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[15px] font-extrabold tracking-tight text-slate-900">필터 교환</h3>
            {allPick.length > 0 && (
              <button onClick={() => setSel(picks.length === allPick.length ? [] : allPick)} className="px-1 py-1.5 text-[13px] font-semibold text-sky-700 active:opacity-60">{picks.length === allPick.length ? "선택 해제" : "전체 선택"}</button>
            )}
          </div>
          {c.filters.length === 0 && <p className="text-sm text-slate-400">등록된 필터가 없습니다.</p>}
          {rep && (
            <div ref={repBox} className="mb-3 space-y-2 rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
              <p className="text-[15px] font-extrabold tracking-tight text-slate-900">{rep.target.map((i) => c.filters[i]?.name).filter(Boolean).join(", ")} 교환</p>
              <div className="flex flex-wrap gap-1.5">
                {[["오늘", todayStr()], ["어제", addDays(todayStr(), -1)], ...(visitDay && visitDay !== addDays(todayStr(), -1) ? [["방문일", visitDay]] : [])].map(([l, v]) => (
                  <button key={l} type="button" onClick={() => setRep({ ...rep, date: v })} className={`rounded-full px-3 py-1.5 text-sm font-medium ${rep.date === v ? "bg-sky-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{l}</button>
                ))}
              </div>
              <label className="block"><span className="mb-1 block text-xs text-slate-500">교환일 <b className="text-sky-800">{rep.date} {wd(rep.date)}</b> 로 기록됩니다{visitDay && rep.date === visitDay ? " · 최근 방문일로 채움" : ""}</span>
                <input type="date" max={todayStr()} value={rep.date} onChange={(e) => setRep({ ...rep, date: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200" /></label>
              {repErr && <p className="rounded-lg bg-red-50 p-2.5 text-sm font-medium text-red-700">⚠ {repErr}</p>}
              <div className="flex gap-2">
                <button onClick={() => { setRep(null); setRepErr(""); }} disabled={repBusy} className="flex-1 rounded-[10px] border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-600">취소</button>
                <button onClick={confirmRep} disabled={repBusy || !rep.date} className="flex-[2] rounded-[10px] bg-sky-700 py-2.5 text-sm font-bold text-white disabled:opacity-60">{repBusy ? "저장 중…" : "교환 완료"}</button>
              </div>
            </div>
          )}
          <ul className="divide-y divide-slate-200 border-b border-slate-200">
            {c.filters.map((f, i) => {
              const d = dueDate(f);
              const left = d ? daysLeft(d) : null;
              const pickable = canPick(i);
              const on = picks.includes(i);
              return (
                <li key={i} className="flex items-center gap-3 py-3">
                  {pickable ? (
                    <button onClick={() => toggle(i)} role="checkbox" aria-checked={on} aria-label={`${f.name} 선택`}
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-[5px] border-2 ${on ? "border-sky-700 bg-sky-700 text-white" : "border-slate-400 bg-white"}`}>
                      {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
                    </button>
                  ) : <span className="h-6 w-6 shrink-0" />}
                  <button onClick={() => pickable && toggle(i)} className="min-w-0 flex-1 text-left">
                    <div className="font-semibold">{f.name}</div>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-slate-500"><span className="whitespace-nowrap">최근 {shortDate(f.lastChange)}</span><span className="whitespace-nowrap">{cycleShort(f.cycleDays)} 주기</span>{d && <span className="whitespace-nowrap">예정 {shortDate(d)}{f.nextDate && <b className="ml-1 text-violet-600">(지정)</b>}</span>}</div>
                  </button>
                  {f.lastChange > todayStr() ? (
                    <button onClick={onEdit} className="shrink-0 px-2 py-2 text-sm text-slate-400 underline active:text-slate-600">수정</button>
                  ) : f.lastChange === todayStr() ? (
                    <button onClick={() => { setTab("rec"); notify("오늘 교환 처리된 필터입니다. 날짜가 틀렸다면 '필터교체' 기록의 [수정]에서 날짜를 바꾸세요."); }}
                      className="shrink-0 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 active:bg-emerald-100">✓ 교환완료</button>
                  ) : (
                    left !== null && <span className={`shrink-0 rounded px-2 py-1 text-xs font-bold ${dueTone(left)}`}>{dueLabel(left)}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="border-t-[1.5px] border-slate-900 pt-3">
          <h3 className="mb-1 text-[15px] font-extrabold tracking-tight text-slate-900">기본 정보</h3>
          <dl className="divide-y divide-slate-200">
            <Row label="관리번호" value={c.id} />
            <Row label="등록일자" value={c.regDate} />
            <Row label="고객정보" value={c.contactPerson} />
            <Row label="담당자" value={c.manager} />
            <Row label="고객분류" value={c.category} />
            <Row label="소개처" value={c.referrer} />
            <Row label="지역" value={[rg.sigungu, rg.dong].filter(Boolean).join(" · ")} />
            <Row label="우편번호" value={c.zip} />
            <div className="flex gap-3 py-1.5 text-sm">
              <dt className="w-20 shrink-0 text-slate-500">주소</dt>
              <dd className="min-w-0 flex-1 space-y-1.5 text-slate-900"><AddrLines c={c} copy onCopied={notify} /><AddrToggle /></dd>
            </div>
            <Row label="전자메일" value={c.email} />
          </dl>
        </section>

        <section className="border-t-[1.5px] border-slate-900 pt-3">
          <h3 className="mb-1 text-[15px] font-extrabold tracking-tight text-slate-900">제품 · 계약</h3>
          <dl className="divide-y divide-slate-200">
            <Row label="모델명" value={c.model} />
            <Row label="모터명" value={c.motor} />
            <Row label="제품번호" value={c.productNo} />
            <Row label="관리방법" value={c.mgmtType} />
            <Row label="판매구분" value={c.saleType} />
            <Row label="월납입액" value={c.monthlyFee ? won(c.monthlyFee) : ""} />
          </dl>
        </section>

        {(
          <section className="border-t-[1.5px] border-slate-900 pt-3">
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-[15px] font-extrabold tracking-tight text-slate-900">메모</h3>
              {memoDraft === null && <button onClick={() => setMemoDraft("")} className="rounded-lg bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 active:bg-sky-100">+ 메모 추가</button>}
            </div>
            {memoDraft !== null && (
              <div className="mb-2 space-y-2 rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
                <textarea autoFocus rows={3} value={memoDraft} onChange={(e) => setMemoDraft(e.target.value)} placeholder="특이사항을 적으면 날짜와 함께 메모 맨 아래에 추가됩니다"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200" />
                <div className="flex gap-2">
                  <button onClick={() => setMemoDraft(null)} disabled={memoBusy} className="flex-1 rounded-[10px] border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-600">취소</button>
                  <button disabled={memoBusy || !memoDraft.trim()} onClick={saveMemo} className="flex-[2] rounded-[10px] bg-sky-700 py-2.5 text-sm font-bold text-white disabled:opacity-60">{memoBusy ? "저장 중…" : "메모에 추가"}</button>
                </div>
              </div>
            )}
            {!(c.note1 || c.note2 || c.ref1 || c.ref2 || c.memo) && memoDraft === null && <p className="text-sm text-slate-400">메모가 없습니다.</p>}
            <dl className="divide-y divide-slate-200">
              <Row label="비고 1" value={c.note1} />
              <Row label="비고 2" value={c.note2} />
              <Row label="참고 1" value={c.ref1} />
              <Row label="참고 2" value={c.ref2} />
              <Row label="메모사항" value={c.memo} />
            </dl>
          </section>
        )}
      </div>
      <div className="flex gap-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.5rem))]">
        <button onClick={onEdit} className="flex-1 rounded-[10px] border border-slate-200 bg-white py-3.5 font-bold text-slate-800 active:bg-slate-50">수정</button>
        {c.filters.length > 0 && (
          <button onClick={() => openRep(picks)} disabled={picks.length === 0 || !!rep} className="flex-[2] rounded-[10px] bg-sky-700 py-3.5 font-bold text-white active:bg-sky-800 disabled:bg-slate-300">
            {picks.length ? `선택한 ${picks.length}개 교환 완료` : "교환할 필터를 선택하세요"}
          </button>
        )}
      </div>
      </>)}
    </div>
  );
}
