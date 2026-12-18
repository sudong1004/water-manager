"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Customer, ServiceRecord } from "../lib/types";
import { api } from "../lib/api";
import AddrLines from "./AddrLines";
import AddrToggle from "./AddrToggle";
import { addDays, byVisit, dueBucket, dueLabel, dueTone, fullAddr, firstPhone, hasCoord, mapAddress, mdw, nextDue, regionOf, roadFull, timeLabel, todayStr, visitItems, won } from "../lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { kakao?: any } }

const KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY ?? "";

let sdkPromise: Promise<any> | null = null;
function loadKakao(): Promise<any> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const done = () => window.kakao.maps.load(() => resolve(window.kakao));
    if (window.kakao?.maps) return done();
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEY}&libraries=services&autoload=false`;
    s.async = true;
    s.onload = done;
    s.onerror = () => { sdkPromise = null; reject(new Error("sdk")); };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

let geoBusy = false; // 탭을 오가도 변환 작업이 겹쳐 돌지 않게
const tried = new Set<string>(); // 이번 접속에서 이미 시도한 (고객+주소) — 못 찾은 주소를 무한 재시도하지 않게
const triedKey = (c: Customer) => `${c.id}|${mapAddress(c)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 주소 → 좌표. ① 번지까지 ② 아파트·건물명 키워드 ③ 동(주소1)까지만 — 순서대로 시도한다. */
type Geo = { lat: number; lng: number; road: string };
function geocode(kakao: any, c: Customer): Promise<Geo | null> {
  const geocoder = new kakao.maps.services.Geocoder();
  const places = new kakao.maps.services.Places();
  const addrSearch = (q: string) =>
    new Promise<Geo | null>((resolve) => {
      if (!q) return resolve(null);
      geocoder.addressSearch(q, (res: any[], status: string) => {
        if (status === kakao.maps.services.Status.OK && res[0]) resolve({ lat: Number(res[0].y), lng: Number(res[0].x), road: res[0].road_address?.address_name ?? "" });
        else resolve(null);
      });
    });
  const keyword = (q: string) =>
    new Promise<Geo | null>((resolve) => {
      if (!q) return resolve(null);
      places.keywordSearch(q, (res: any[], status: string) => {
        if (status === kakao.maps.services.Status.OK && res[0]) resolve({ lat: Number(res[0].y), lng: Number(res[0].x), road: res[0].road_address_name ?? "" });
        else resolve(null);
      });
    });
  // 주소2에서 번지·동호수를 뺀 건물명 (예: "1126번지 휴먼시아@ 206동309호" → "휴먼시아")
  const building = c.addr2
    .replace(/^(산\s*)?\d+(-\d+)?\s*번?지?/, "")
    .replace(/[@()\[\]]/g, " ")
    .replace(/\d+\s*동.*$/, "")
    .replace(/\d+\s*호.*$/, "")
    .trim();
  return addrSearch(mapAddress(c))
    .then((r) => r ?? (building ? keyword(`${c.addr1.trim()} ${building}`) : null))
    .then((r) => r ?? addrSearch(c.addr1.trim()));
}

type Seg = string; // "all" | "visit" | "debt" | "YYYY-MM"(교환 예정일이 그 달인 고객, 지난 달 것도 그 달에 남는다)

function pinColor(c: Customer, debt: boolean, visit = false) {
  const d = nextDue(c);
  const bg = visit ? "bg-violet-600" : !d ? "bg-slate-400" : dueBucket(d.left) === "overdue" ? "bg-red-600" : dueBucket(d.left) === "month" ? "bg-amber-500" : "bg-emerald-600";
  return { bg, debt };
}

export default function MapView({
  customers, records, balances, open, reload, notify, only, clearOnly,
}: {
  customers: Customer[]; records: ServiceRecord[]; balances: Map<string, number>; open: (id: string) => void;
  reload: () => Promise<void>; notify: (m: string) => void;
  only?: string[] | null; clearOnly?: () => void; // 홈에서 "연락된 곳 지도로 보기"로 넘어올 때 그 고객만 표시
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const overlays = useRef<any[]>([]);
  const meRef = useRef<any>(null);
  const [kakao, setKakao] = useState<any>(null);
  const [err, setErr] = useState("");
  const [seg, setSeg] = useState<Seg>("all");
  const [sigungu, setSigungu] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  
  // SDK 로드 + 지도 생성
  useEffect(() => {
    if (!KEY) return;
    let alive = true;
    loadKakao()
      .then((k) => {
        if (!alive || !box.current) return;
        mapRef.current = new k.maps.Map(box.current, { center: new k.maps.LatLng(37.36, 126.93), level: 8 });
        setKakao(k);
      })
      .catch(() => alive && setErr("카카오 지도를 불러오지 못했습니다. 카카오 개발자 콘솔의 [플랫폼 → Web]에 현재 사이트 주소(예: http://localhost:3000)가 등록되어 있는지, JavaScript 키가 맞는지 확인하세요."));
    return () => { alive = false; };
  }, []);

  // 좌표가 없는(또는 주소가 바뀐) 고객을 순서대로 변환해서 저장
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const todo = useMemo(() => customers.filter((c) => c.addr1.trim() && (!hasCoord(c) || typeof c.roadAddr !== "string") && !tried.has(triedKey(c))), [customers, retry]);
  useEffect(() => {
    if (!kakao || geoBusy || todo.length === 0) return;
    geoBusy = true;
    (async () => {
      const fails: string[] = [];
      let n = 0;
      setProg({ done: 0, total: todo.length });
      let saved = 0;
      // 좌표만 모아서 20명씩 한 번에 저장 (고객 전체를 덮어쓰지 않음)
      let pending: { id: string; lat?: number; lng?: number; roadAddr?: string; geoAddr?: string }[] = [];
      const flush = async () => {
        if (!pending.length) return;
        const batch = pending; pending = [];
        try { await api("/api/customers/geo", { method: "POST", body: JSON.stringify({ items: batch }) }); saved += batch.length; }
        catch { batch.forEach((b) => fails.push(todo.find((t) => t.id === b.id)?.name ?? b.id)); }
      };
      for (const c of todo) {
        tried.add(triedKey(c));
        const r = await geocode(kakao, c);
        if (r) {
          pending.push({ id: c.id, lat: r.lat, lng: r.lng, roadAddr: r.road, geoAddr: mapAddress(c) });
        } else if (hasCoord(c)) {
          // 위치는 이미 있고 도로명만 못 찾은 경우: 빈 값으로 저장해 다시 시도하지 않게 함
          pending.push({ id: c.id, roadAddr: "" });
        } else fails.push(c.name);
        if (pending.length >= 20) await flush();
        setProg({ done: ++n, total: todo.length });
        await sleep(60);
      }
      await flush();
      setFailed(fails);
      setProg(null);
      if (saved > 0) await reload();
      geoBusy = false;
      notify(fails.length ? `위치 변환 완료 (${fails.length}명은 주소를 찾지 못함)` : "모든 고객의 위치를 찾았습니다.");
    })();
  }, [kakao, todo, reload, notify]);

  // 방문 예정이 남아 있는 고객 -> 예정일
  const visitInfo = useMemo(() => new Map(visitItems(customers, records).map((x) => [x.c.id, x])), [customers, records]); // 날짜 → 시간순
  const visits = useMemo(() => new Map([...visitInfo].map(([id, x]) => [id, x.v])), [visitInfo]);

  // 필터
  const sigunguList = useMemo(() => Array.from(new Set(customers.map((c) => regionOf(c).sigungu))).sort((a, b) => a.localeCompare(b, "ko")), [customers]);
  const [fsheet, setFsheet] = useState(false); // 필터 창 (지역 · 주소 표기)
  const onlySet = useMemo(() => (only ? new Set(only) : null), [only]);
  const inSeg = (c: Customer, k: Seg) => {
    const d = nextDue(c);
    if (k === "visit") return visits.has(c.id);
    if (k === "plan") return !!d && d.date.slice(0, 7) <= todayStr().slice(0, 7); // 이번 달까지 가야 하는 전체 (밀린 것 포함)
    if (/^\d{4}-\d{2}$/.test(k)) return !!d && d.date.slice(0, 7) === k;
    if (k === "debt") return (balances.get(c.id) ?? 0) > 0;
    return true;
  };
  // 지역·"연락된 곳만" 조건은 모든 버튼에 공통, 버튼 숫자는 그 조건 안에서 센다
  const base = useMemo(() => customers.filter((c) => hasCoord(c) && (!onlySet || onlySet.has(c.id)) && (!sigungu || regionOf(c).sigungu === sigungu)), [customers, onlySet, sigungu]);
  // 달 버튼: 지난 달(밀린 건) · 이번 달 · 다음 달까지, 그 달에 교환 예정인 고객이 있는 달만
  const monthSegs = useMemo(() => {
    const t = todayStr().slice(0, 7), nx = addDays(`${t}-01`, 32).slice(0, 7);
    const m = new Map<string, number>();
    base.forEach((c) => { const d = nextDue(c); const k = d?.date.slice(0, 7); if (k && k <= nx) m.set(k, (m.get(k) ?? 0) + 1); });
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [base]);
  const segCount = useMemo(() => Object.fromEntries((["all", "visit", "plan", "debt"] as Seg[]).map((k) => [k, base.filter((c) => inSeg(c, k)).length])) as Record<Seg, number>, [base, visits, balances]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => { const l = base.filter((c) => inSeg(c, seg)); return seg === "visit" ? l.sort((a, b) => byVisit(visitInfo.get(a.id)!, visitInfo.get(b.id)!)) : l; }, [base, seg, visits, balances, visitInfo]); // eslint-disable-line react-hooks/exhaustive-deps

  // 같은 좌표(같은 아파트·건물)에 있는 고객은 한 핀으로 묶는다 — 겹쳐서 안 보이는 일을 막기 위해
  const groups = useMemo(() => {
    const m = new Map<string, Customer[]>();
    shown.forEach((c) => { const k = `${c.lat!.toFixed(5)},${c.lng!.toFixed(5)}`; m.set(k, [...(m.get(k) ?? []), c]); });
    return Array.from(m.entries()).map(([key, list]) => ({ key, list }));
  }, [shown]);

  // 마커 그리기 (필터가 바뀔 때만 지도 영역을 다시 맞춤)
  const lastKey = useRef("");
  useEffect(() => {
    if (!kakao || !mapRef.current) return;
    const key = shown.map((c) => c.id + c.lat + c.lng).join(",") + seg + sigungu;
    overlays.current.forEach((o) => o.setMap(null));
    overlays.current = [];
    const bounds = new kakao.maps.LatLngBounds();
    const rank = (bg: string) => (bg.includes("violet") ? 0 : bg.includes("red") ? 1 : bg.includes("amber") ? 2 : bg.includes("emerald") ? 3 : 4);
    groups.forEach(({ key: gk, list }) => {
      const first = list[0];
      const pos = new kakao.maps.LatLng(first.lat!, first.lng!);
      const debt = list.some((c) => (balances.get(c.id) ?? 0) > 0);
      const vs = list.map((c) => visitInfo.get(c.id)).filter(Boolean).sort((a, b) => byVisit(a!, b!)) as { v: string; t: number | null }[];
      const bg = list.map((c) => pinColor(c, false, visits.has(c.id)).bg).sort((x, y) => rank(x) - rank(y))[0];
      const label = (vs.length ? `<b class="text-violet-700">${mdw(vs[0].v)}${vs[0].t != null ? " " + timeLabel(vs[0].t) : ""}</b> ` : "") + (list.length > 1 ? `${first.name} 외 ${list.length - 1}` : first.name).replace(/[<>&]/g, "");
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("data-pin", gk);
      el.className = "relative -translate-x-1/2 cursor-pointer";
      el.innerHTML =
        `<span class="flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white ${bg} px-1 text-[11px] font-bold text-white shadow-lg ring-1 ring-black/20">${list.length > 1 ? list.length : ""}</span>` +
        (debt ? `<span class="absolute -right-2 -top-2 rounded-full bg-white px-1 text-[10px] font-bold text-red-600 shadow ring-1 ring-red-300">₩</span>` : "") +
        `<span class="absolute left-1/2 top-7 -translate-x-1/2 whitespace-nowrap rounded bg-white/90 px-1 text-[10px] font-semibold text-slate-700 shadow">${label}</span>`;
      el.addEventListener("click", () => setSel(gk));
      const ov = new kakao.maps.CustomOverlay({ position: pos, content: el, yAnchor: 0.5 });
      ov.setMap(mapRef.current);
      overlays.current.push(ov);
      bounds.extend(pos);
    });
    if (shown.length && key !== lastKey.current) { mapRef.current.setBounds(bounds); lastKey.current = key; }
  }, [kakao, shown, groups, seg, sigungu, balances, visits, visitInfo]);

  // 지도 영역이 탭 전환 등으로 크기가 바뀔 때 보정
  useEffect(() => { if (kakao && mapRef.current) setTimeout(() => mapRef.current.relayout(), 100); }, [kakao]);

  function locate() {
    if (!navigator.geolocation) return notify("이 브라우저는 위치 기능을 지원하지 않습니다.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = new kakao.maps.LatLng(p.coords.latitude, p.coords.longitude);
        meRef.current?.setMap(null);
        const dot = document.createElement("div");
        dot.className = "h-4 w-4 rounded-full border-2 border-white bg-blue-600 shadow-lg ring-4 ring-blue-300/50";
        meRef.current = new kakao.maps.CustomOverlay({ position: pos, content: dot, zIndex: 20 });
        meRef.current.setMap(mapRef.current);
        mapRef.current.setCenter(pos);
        mapRef.current.setLevel(5);
      },
      () => notify("현재 위치를 가져오지 못했습니다. 브라우저의 위치 권한을 확인하세요."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const chip = (k: Seg, label: string) => (
    <button key={k} onClick={() => setSeg(k)} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ${seg === k ? "bg-sky-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-300"}`}>{label}</button>
  );
  const pickedGroup = sel ? groups.find((g) => g.key === sel) : undefined;
  const missing = customers.filter((c) => c.addr1.trim() && !hasCoord(c));

  const CustomerRow = ({ c, solo }: { c: Customer; solo: boolean }) => {
    const due = nextDue(c);
    const bal = balances.get(c.id) ?? 0;
    const phone = firstPhone(c);
    return (
      <div className={solo ? "" : "rounded-lg bg-slate-50 p-2.5 ring-1 ring-slate-200"}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-base font-bold">{c.name}</div>
            <div className="mt-0.5 text-sm text-slate-600"><AddrLines c={c} copy onCopied={notify} /></div>
          </div>
          {solo && <button onClick={() => setSel(null)} className="rounded px-2 py-1 text-slate-400" aria-label="닫기">✕</button>}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {visits.has(c.id) && <span className="rounded-full bg-violet-600 px-2.5 py-1 text-xs font-bold text-white">방문 예정 {mdw(visits.get(c.id)!)}{visitInfo.get(c.id)?.t != null ? ` ${timeLabel(visitInfo.get(c.id)!.t)}` : ""}</span>}
          {due && <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${dueTone(due.left)}`}>{due.filter.name} {dueLabel(due.left)}</span>}
          {bal > 0 && <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700">미수 {won(bal)}</span>}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {phone ? (
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="flex flex-col items-center gap-1.5 text-xs font-semibold text-slate-700 active:opacity-70">
              <span className="grid h-12 w-12 place-items-center rounded-[10px] bg-sky-700 text-white"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11 11 0 003.5.56 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11 11 0 00.56 3.5 1 1 0 01-.25 1z" /></svg></span>전화</a>
          ) : (
            <span className="flex flex-col items-center gap-1.5 text-xs text-slate-400"><span className="grid h-12 w-12 place-items-center rounded-full border border-slate-200 bg-white">—</span>전화 없음</span>
          )}
          <a href={`https://map.naver.com/p/search/${encodeURIComponent(roadFull(c) || fullAddr(c))}`} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1.5 text-xs font-semibold text-slate-700 active:opacity-70">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[#03c75a] text-white"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 17-7-4-7 4z" /></svg></span>네이버</a>
          <a href={`https://map.kakao.com/link/to/${encodeURIComponent(c.name)},${c.lat},${c.lng}`} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1.5 text-xs font-semibold text-slate-700 active:opacity-70">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[#fee500] text-[#191600]"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 17-7-4-7 4z" /></svg></span>카카오</a>
          <button onClick={() => open(c.id)} className="flex flex-col items-center gap-1.5 text-xs font-semibold text-slate-700 active:opacity-70">
            <span className="grid h-12 w-12 place-items-center rounded-full border border-slate-200 bg-white text-slate-800"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg></span>상세</button>
        </div>
      </div>
    );
  };

  if (!KEY) {
    return (
      <div className="px-4 pt-4">
        <div className="border-t-[1.5px] border-slate-900 pt-3">
          <h2 className="text-[15px] font-extrabold tracking-tight text-slate-900">지도 설정이 필요합니다</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
            <li><a className="text-sky-700 underline" href="https://developers.kakao.com" target="_blank" rel="noreferrer">developers.kakao.com</a>에서 애플리케이션을 추가합니다.</li>
            <li>[앱 설정 → 플랫폼 → Web]에 사이트 주소를 등록합니다. (예: <code className="rounded bg-slate-100 px-1">http://localhost:3000</code>, 배포 주소)</li>
            <li>[앱 키]의 <b>JavaScript 키</b>를 복사해 <code className="rounded bg-slate-100 px-1">.env.local</code>에 한 줄 추가합니다.<pre className="mt-1 overflow-x-auto rounded bg-slate-100 p-2 text-xs">NEXT_PUBLIC_KAKAO_MAP_KEY=복사한_키</pre></li>
            <li>서버를 껐다 켠 뒤(<code className="rounded bg-slate-100 px-1">.next</code> 폴더 삭제 권장) 이 화면을 새로고침합니다.</li>
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-3">
      {onlySet && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">
          <span>연락된 {onlySet.size}곳만 보는 중</span>
          <button onClick={clearOnly} className="shrink-0 font-semibold underline">전체 보기</button>
        </div>
      )}
      <div className="flex items-center gap-2 pb-2">
        <div className="-ml-1 flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5 pl-1">
          {chip("all", `전체 ${segCount.all}`)}{chip("visit", `🟣 방문 예정 ${segCount.visit}`)}{segCount.plan > 0 && chip("plan", `🟠 ${Number(todayStr().slice(5, 7))}월 전체 ${segCount.plan}`)}{monthSegs.map(([m, n]) => chip(m, `${m < todayStr().slice(0, 7) ? "🔴" : "🟠"} ${Number(m.slice(5))}월 ${n}`))}{chip("debt", `₩ 미수금 ${segCount.debt}`)}
        </div>
        <button onClick={() => setFsheet(true)} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ${sigungu ? "bg-sky-100 text-sky-800 ring-1 ring-sky-300" : "bg-white text-slate-600 ring-1 ring-slate-300"}`}>필터{sigungu ? " 1" : ""}</button>
      </div>

      {fsheet && (
        <div className="fixed inset-0 z-40 flex items-end bg-slate-900/40" onClick={() => setFsheet(false)}>
          <div className="mx-auto w-full max-w-md space-y-4 rounded-t-2xl bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />
            <div className="flex items-center justify-between"><h3 className="text-base font-bold">지도 필터</h3>
              <button onClick={() => setSigungu("")} className="text-sm font-semibold text-sky-700">지역 지우기</button></div>
            <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">지역</span>
              <select value={sigungu} onChange={(e) => setSigungu(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm">
                <option value="">지역 전체</option>{sigunguList.map((r) => <option key={r}>{r}</option>)}
              </select></label>
            <div><span className="mb-1 block text-xs font-semibold text-slate-500">주소 표기</span><AddrToggle /></div>
            <button onClick={() => setFsheet(false)} className="w-full rounded-[10px] bg-sky-700 py-3 font-bold text-white active:bg-sky-800">{shown.length}명 보기</button>
          </div>
        </div>
      )}

      {prog && (
        <div className="mb-2 rounded-lg bg-sky-50 p-3 text-sm text-sky-800">
          📍 주소를 위치로 변환 중… {prog.done}/{prog.total}
          <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-sky-100"><div className="h-full bg-sky-600 transition-all" style={{ width: `${(prog.done / prog.total) * 100}%` }} /></div>
        </div>
      )}
      {err && <p className="mb-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      <div className="relative overflow-hidden rounded-xl shadow-sm ring-1 ring-slate-200">
        <div ref={box} className="h-[58dvh] w-full bg-slate-200 sm:h-[68dvh]" />
        {kakao && (
          <button onClick={locate} className="absolute right-3 top-3 z-10 rounded-full bg-white px-3.5 py-2.5 text-sm font-semibold text-sky-700 shadow-lg ring-1 ring-slate-200 active:bg-slate-50">📍 내 위치</button>
        )}
        <div className="absolute left-3 top-3 z-10 max-w-[calc(100%-8.5rem)] rounded-lg bg-white/90 px-2.5 py-1.5 text-xs text-slate-600 shadow ring-1 ring-slate-200">
          {shown.length}명 표시 · <span className="text-violet-600">●</span>방문예정 <span className="text-red-600">●</span>지연 <span className="text-amber-500">●</span>임박 <span className="text-emerald-600">●</span>정상
        </div>

        {pickedGroup && (
          <div className="absolute inset-x-3 bottom-3 z-10 max-h-[70%] overflow-y-auto rounded-xl bg-white p-4 shadow-2xl ring-1 ring-slate-200">
            {pickedGroup.list.length === 1 ? (
              <CustomerRow c={pickedGroup.list[0]} solo />
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-[15px] font-extrabold tracking-tight text-slate-900">같은 위치 {pickedGroup.list.length}명</div>
                  <button onClick={() => setSel(null)} className="rounded px-2 py-1 text-slate-400" aria-label="닫기">✕</button>
                </div>
                <div className="space-y-2">{pickedGroup.list.map((c) => <CustomerRow key={c.id} c={c} solo={false} />)}</div>
              </>
            )}
          </div>
        )}
      </div>

      {missing.length > 0 && !prog && (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <div className="flex items-center justify-between gap-2">
            <b>지도에서 위치를 찾지 못한 고객 {missing.length}명</b>
            <button onClick={() => { tried.clear(); setFailed([]); setRetry((n) => n + 1); }} className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-300 active:bg-amber-100">다시 찾기</button>
          </div>
          <ul className="mt-2 divide-y divide-amber-100">
            {missing.map((c) => (
              <li key={c.id}>
                <button onClick={() => open(c.id)} className="flex w-full items-baseline gap-2 py-1.5 text-left">
                  <span className="shrink-0 font-semibold">{c.name}</span>
                  <span className="min-w-0 truncate text-xs text-amber-700">{fullAddr(c)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-amber-700">주소(주소1·번지)를 고쳐 저장하면 자동으로 다시 찾습니다.</p>
        </div>
      )}
      {customers.length > 0 && customers.filter((c) => !c.addr1.trim()).length > 0 && (
        <p className="mt-2 text-xs text-slate-400">주소가 없는 고객 {customers.filter((c) => !c.addr1.trim()).length}명은 지도에 표시되지 않습니다.</p>
      )}
    </div>
  );
}
