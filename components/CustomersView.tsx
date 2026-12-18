"use client";
import { useMemo, useState } from "react";
import type { Customer } from "../lib/types";
import AddrLines from "./AddrLines";
import AddrToggle from "./AddrToggle";
import { byVisit, carriedFrom, carriedLabel, dueLabel, dueTone, firstPhone, fullAddr, nextDue, phones, regionOf, thisMonth, timeLabel, toCSV, todayStr, visitItems, won } from "../lib/utils";
import type { ServiceRecord } from "../lib/types";

type Seg = string; // "all" | "visit"(방문 예정) | "overdue"(이번 달 중 지연만) | "none"(교환 정보 없음) | "YYYY-MM"(그 달 교환 예정, 지연은 이번 달에 포함)
type Sort = "due" | "region" | "name" | "recent";

const PhoneIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11 11 0 003.5.56 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11 11 0 00.56 3.5 1 1 0 01-.25 1z" /></svg>
);
const Chevron = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
);

/** 선택 칸 오른쪽에 ▾ 표시 */
const Pick = ({ children }: { children: React.ReactNode }) => (
  <span className="relative inline-flex">
    {children}
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600"><path d="M6 9l6 6 6-6" /></svg>
  </span>
);

export default function CustomersView({
  customers, balances, records, initialSeg, open, onImport, onNew, trashCount, onTrash,
}: {
  customers: Customer[]; balances: Map<string, number>; records: ServiceRecord[];
  initialSeg: Seg; open: (id: string) => void; onImport: () => void; onNew: () => void; trashCount: number; onTrash: () => void;
}) {
  const [q, setQ] = useState("");
  const [seg, setSeg] = useState<Seg>(initialSeg);
  const [mgmt, setMgmt] = useState("");
  const [sigungu, setSigungu] = useState("");
  const [dong, setDong] = useState("");
  const [debtOnly, setDebtOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("due");
  const [menu, setMenu] = useState(false);
  const [fsheet, setFsheet] = useState(false); // 필터 창 (관리방법 · 미수금만 · 주소 표기)

  const rows = useMemo(() => customers.map((c) => ({ c, due: nextDue(c), rg: regionOf(c) })), [customers]);
  const visitList = useMemo(() => visitItems(customers, records), [customers, records]); // 날짜 → 시간순
  const visitBy = useMemo(() => new Map(visitList.map((x) => [x.c.id, x])), [visitList]);
  const month = thisMonth();
  /** 교환 대상 달: 지연은 이번 달로 묶는다 */
  const monthOfDue = (due: { date: string; left: number }) => (due.left < 0 ? month : due.date.slice(0, 7));
  const counts = useMemo(() => {
    const months = new Map<string, number>();
    rows.forEach((r) => { if (r.due) { const m = monthOfDue(r.due); months.set(m, (months.get(m) ?? 0) + 1); } });
    return {
      all: rows.length,
      visit: visitList.length,
      overdue: rows.filter((r) => r.due && r.due.left < 0).length,
      carried: rows.filter((r) => carriedFrom(r.due)).length,
      none: rows.filter((r) => !r.due).length,
      months: [...months].sort((x, y) => x[0].localeCompare(y[0])),
    };
  }, [rows]);
  const sigunguList = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.rg.sigungu, (m.get(r.rg.sigungu) ?? 0) + 1));
    return [...m].sort((a, b) => a[0].localeCompare(b[0], "ko"));
  }, [rows]);
  const dongList = useMemo(() => {
    const m = new Map<string, number>();
    rows.filter((r) => r.rg.sigungu === sigungu).forEach((r) => r.rg.dong && m.set(r.rg.dong, (m.get(r.rg.dong) ?? 0) + 1));
    return [...m].sort((a, b) => a[0].localeCompare(b[0], "ko"));
  }, [rows, sigungu]);
  const mgmtOptions = useMemo(() => Array.from(new Set(customers.map((c) => c.mgmtType).filter(Boolean))), [customers]);

  const shown = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const kd = kw.replace(/\D/g, "");
    const r = rows.filter(({ c, due, rg }) => {
      if (seg === "visit" && !visitBy.has(c.id)) return false;
      if (seg === "overdue" && !(due && due.left < 0)) return false;
      if (seg === "carried" && !carriedFrom(due)) return false;
      if (seg === "none" && due) return false;
      if (/^\d{4}-\d{2}$/.test(seg) && !(due && monthOfDue(due) === seg)) return false;
      if (mgmt && c.mgmtType !== mgmt) return false;
      if (sigungu && rg.sigungu !== sigungu) return false;
      if (dong && rg.dong !== dong) return false;
      if (debtOnly && !(balances.get(c.id) ?? 0)) return false;
      if (!kw) return true;
      if ([c.id, c.name, c.contactPerson, fullAddr(c), c.roadAddr ?? "", c.note1, c.note2, c.memo, c.model].join(" ").toLowerCase().includes(kw)) return true;
      return kd.length >= 3 && [c.mobile1, c.mobile2, c.tel1, c.tel2].some((p) => p.replace(/\D/g, "").includes(kd));
    });
    if (seg === "visit") return [...r].sort((a, b) => byVisit(visitBy.get(a.c.id)!, visitBy.get(b.c.id)!)); // 방문 예정은 날짜·시간순
    return [...r].sort((a, b) =>
      sort === "name" ? a.c.name.localeCompare(b.c.name, "ko")
      : sort === "region" ? a.rg.sigungu.localeCompare(b.rg.sigungu, "ko") || a.rg.dong.localeCompare(b.rg.dong, "ko") || a.c.addr2.localeCompare(b.c.addr2, "ko")
      : sort === "recent" ? b.c.regDate.localeCompare(a.c.regDate) || Number(b.c.id) - Number(a.c.id)
      : (a.due?.left ?? 99999) - (b.due?.left ?? 99999));
  }, [rows, q, seg, mgmt, sigungu, dong, debtOnly, sort, balances, visitBy]); // eslint-disable-line react-hooks/exhaustive-deps

  function download() {
    const blob = new Blob([toCSV(shown.map((s) => s.c))], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `고객목록_${todayStr()}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  const thisYear = todayStr().slice(0, 4);
  const monthLabel = (m: string) => `${m.slice(0, 4) !== thisYear ? `${m.slice(2, 4)}년 ` : ""}${Number(m.slice(5))}월`;
  const segs: { k: Seg; label: string; n: number }[] = [
    { k: "all", label: "전체", n: counts.all },
    ...(counts.visit ? [{ k: "visit", label: "방문 예정", n: counts.visit }] : []),
    ...counts.months.flatMap(([m, n]) => [
      { k: m, label: m === month ? `${monthLabel(m)} (지연 포함)` : monthLabel(m), n },
      ...(m === month && counts.overdue ? [{ k: "overdue", label: "└ 지연만", n: counts.overdue }] : []),
      ...(m === month && counts.carried ? [{ k: "carried", label: "└ 이전 달 지연", n: counts.carried }] : []), // 지연도 이번 달 안에 들어 있고, 따로 보고 싶을 때만
    ]),
    ...(counts.none ? [{ k: "none", label: "교환 정보 없음", n: counts.none }] : []),
  ];
  // 지역·정렬 선택: 눌러서 고르는 칸임이 보이도록 테두리 + ▾. 지역을 골랐으면 파랗게 표시
  const sel = (on: boolean) => `appearance-none rounded-[10px] border py-2 pl-3 pr-8 text-sm font-bold focus:border-sky-600 focus:outline-none ${on ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300 bg-white text-slate-900"}`;
  const selBox = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-sky-500 focus:outline-none";
  let lastGroup = "";
  const filterCount = (mgmt ? 1 : 0) + (debtOnly ? 1 : 0);

  return (
    <div className="px-4 pt-3">
      <div className="flex items-center gap-2 border-b-[1.5px] border-slate-900">
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="이름 · 전화 · 주소 · 번호"
          className="min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 py-3 text-[15px] focus:outline-none" />
        <button onClick={() => setFsheet(true)} className={`flex shrink-0 items-center gap-1.5 rounded-[10px] border px-3 py-2 text-sm font-bold ${filterCount ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300 bg-white text-slate-900"}`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
          필터{filterCount ? ` ${filterCount}` : ""}
        </button>
      </div>
      <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {segs.map((s) => (
          <button key={s.k} onClick={() => setSeg(s.k)} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] ${seg === s.k ? (s.k === "overdue" || s.k === "carried" ? "border-red-600 bg-red-600 font-bold text-white" : "border-sky-700 bg-sky-700 font-bold text-white") : (s.k === "overdue" || s.k === "carried") ? "border-red-200 bg-white text-red-700" : "border-slate-200 bg-white text-slate-500"}`}>
            {s.label} <span className={seg === s.k ? "opacity-90" : "text-slate-400"}>{s.n}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Pick><select aria-label="지역" className={sel(!!sigungu)} value={sigungu} onChange={(e) => { setSigungu(e.target.value); setDong(""); }}>
          <option value="">지역 전체</option>
          {sigunguList.map(([n, k]) => <option key={n} value={n}>{n} ({k})</option>)}
        </select></Pick>
        {sigungu && (
          <Pick><select aria-label="동" className={sel(!!dong)} value={dong} onChange={(e) => setDong(e.target.value)}>
            <option value="">{sigungu} 전체 동</option>
            {dongList.map(([n, k]) => <option key={n} value={n}>{n} ({k})</option>)}
          </select></Pick>
        )}
        <Pick><select aria-label="정렬" className={sel(false)} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="due">교환 임박순</option><option value="region">지역순</option><option value="recent">최근 등록순</option><option value="name">이름순</option>
        </select></Pick>
        <span className="ml-auto flex items-center gap-2 text-sm text-slate-500">{shown.length}명
          <span className="relative">
            <button onClick={() => setMenu(!menu)} aria-label="더보기" className="rounded-[10px] border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-slate-600 active:bg-slate-50">⋯</button>
            {menu && (
              <>
                <button aria-label="메뉴 닫기" className="fixed inset-0 z-10 cursor-default" onClick={() => setMenu(false)} />
                <div className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-xl bg-white text-sm shadow-lg ring-1 ring-slate-200">
                  <button onClick={() => { setMenu(false); download(); }} className="block w-full px-4 py-3 text-left text-slate-700 active:bg-slate-100">CSV 내려받기</button>
                  <button onClick={() => { setMenu(false); onImport(); }} className="block w-full border-t border-slate-100 px-4 py-3 text-left text-slate-700 active:bg-slate-100">가져오기 · 백업</button>
                  <button onClick={() => { setMenu(false); onTrash(); }} className="block w-full border-t border-slate-100 px-4 py-3 text-left text-slate-700 active:bg-slate-100">휴지통{trashCount > 0 ? ` (${trashCount})` : ""}</button>
                </div>
              </>
            )}
          </span>
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="py-20 text-center text-slate-400">{customers.length === 0 ? "등록된 고객이 없습니다." : "검색 결과가 없습니다."}</p>
      ) : (
        <ul className="mt-1 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ c, due, rg }) => {
            const group = sort === "region" ? `${rg.sigungu} ${rg.dong}`.trim() : "";
            const header = group && group !== lastGroup ? group : "";
            if (group) lastGroup = group;
            const bal = balances.get(c.id) ?? 0;
            const vi = visitBy.get(c.id);
            return (
              <li key={c.id} className="contents">
                {header && <div className="col-span-full mt-3 border-l-4 border-sky-700 bg-sky-100 px-3 py-2 text-[15px] font-extrabold text-sky-900">{header}</div>}
                <div className="relative border-b border-slate-200 transition active:bg-slate-100/60">
                  <button onClick={() => open(c.id)} className="block w-full py-3.5 pr-14 text-left">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-base font-bold tracking-tight">{c.name}{c.contactPerson && <span className="ml-1.5 text-sm font-normal text-slate-500">({c.contactPerson})</span>}</span>
                      {due && <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold ${dueTone(due.left)}`}>{dueLabel(due.left)}</span>}
                      {carriedFrom(due) && <span className="shrink-0 rounded border border-red-300 bg-white px-1.5 py-0.5 text-[11px] font-bold text-red-700">{carriedLabel(carriedFrom(due)!)}</span>}
                    </div>
                    <div className="mt-1 text-[13px] leading-snug text-slate-700"><AddrLines c={c} /></div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px]">
                      {phones(c).length === 0 && <span className="font-semibold text-sky-700">연락처 없음</span>}
                      {Array.from(new Set(phones(c))).map((p) => <span key={p} className="whitespace-nowrap font-semibold tabular-nums text-sky-700">{p}</span>)}
                      {due && <span className="text-slate-500">· {due.filter.name} {due.date.slice(5).replace("-", "/")}</span>}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">No.{c.id} · {c.mgmtType || "-"}{c.monthlyFee > 0 ? ` · 월 ${won(c.monthlyFee)}` : ""} · 등록 {c.regDate.slice(5).replace("-", "/")}</div>
                    {(bal > 0 || vi) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {bal > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">미수 {won(bal)}</span>}
                        {vi && <span className="rounded-full border border-sky-700 bg-white px-2 py-0.5 text-xs font-semibold text-sky-700">방문 {vi.v}{vi.t != null ? ` ${timeLabel(vi.t)}` : ""}</span>}
                      </div>
                    )}
                    {(c.note1 || c.note2 || c.memo) && (
                      <div className="mt-2 whitespace-pre-line break-words border-l-2 border-slate-200 pl-2 text-xs text-slate-500">{[c.note1, c.note2, c.memo].map((t) => t?.trim()).filter(Boolean).join("\n")}</div>
                    )}
                  </button>
                  {firstPhone(c) && (
                    <a href={`tel:${firstPhone(c).replace(/[^\d+]/g, "")}`} aria-label={`${c.name} 전화`} className="absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-800 active:bg-slate-50"><PhoneIcon /></a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {fsheet && (
        <div className="fixed inset-0 z-40 flex items-end bg-slate-900/40" onClick={() => setFsheet(false)}>
          <div className="mx-auto w-full max-w-md space-y-4 rounded-t-[18px] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />
            <div className="flex items-center justify-between"><h3 className="text-base font-bold">필터</h3>
              <button onClick={() => { setMgmt(""); setDebtOnly(false); }} className="text-sm font-semibold text-sky-700">모두 지우기</button></div>
            <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">관리방법</span>
              <select className={selBox} value={mgmt} onChange={(e) => setMgmt(e.target.value)}>
                <option value="">관리방법 전체</option>{mgmtOptions.map((m) => <option key={m}>{m}</option>)}
              </select></label>
            <div className="flex items-center justify-between"><span className="text-sm font-semibold">미수금 있는 고객만</span>
              <button onClick={() => setDebtOnly(!debtOnly)} role="switch" aria-checked={debtOnly} className={`h-7 w-12 rounded-full p-0.5 transition ${debtOnly ? "bg-sky-700" : "bg-slate-300"}`}><span className={`block h-6 w-6 rounded-full bg-white shadow transition ${debtOnly ? "translate-x-5" : ""}`} /></button></div>
            <div><span className="mb-1 block text-xs font-semibold text-slate-500">주소 표기</span><AddrToggle /></div>
            <button onClick={() => setFsheet(false)} className="w-full rounded-[10px] bg-sky-700 py-3 font-bold text-white active:bg-sky-800">{shown.length}명 보기</button>
          </div>
        </div>
      )}
      <button onClick={onNew} aria-label="신규 고객 등록"
        className="fixed bottom-20 right-4 z-10 flex h-12 items-center gap-1.5 rounded-full bg-sky-700 px-5 text-base font-semibold text-white shadow-lg shadow-sky-900/30 active:bg-sky-800 sm:bottom-8 sm:right-8">
        <span className="text-xl leading-none">＋</span> 신규
      </button>
    </div>
  );
}
