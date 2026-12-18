"use client";
import { Chevron } from "./ui";

const IC = (d: React.ReactNode) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const ICONS: Record<string, React.ReactNode> = {
  activity: IC(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>),
  debt: IC(<><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>),
  recent: IC(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M19 8v6M16 11h6" /></>),
  regions: IC(<path d="M3 20V9l6-4 6 4 6-3v14z" />),
  payments: IC(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>),
  check: IC(<><circle cx="11" cy="11" r="6.5" /><path d="M16 16l5 5" /></>),
  import: IC(<><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 13h6M9 17h6" /></>),
  trash: IC(<><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>),
};

type Dest = "payments" | "check" | "import" | "trash" | "activity" | "debt" | "recent" | "regions";

/** 자주 쓰지 않는 메뉴 모음: 수납 · 점검/백업 · 가져오기 · 휴지통 */
export default function MoreView({ go, trashCount }: { go: (t: Dest) => void; trashCount: number }) {
  const groups: { title: string; rows: { k: Dest; icon: string; title: string; desc: string; badge?: number }[] }[] = [
    { title: "현황", rows: [
      { k: "activity", icon: "activity", title: "최근 활동", desc: "최근 교환·방문·수납 기록" },
      { k: "debt", icon: "debt", title: "미수금 고객", desc: "아직 받지 못한 금액" },
      { k: "recent", icon: "recent", title: "최근 등록 고객", desc: "새로 등록한 고객 30명" },
      { k: "regions", icon: "regions", title: "지역별 고객 수", desc: "시·군·구별 고객 분포" },
    ] },
    { title: "관리", rows: [
      { k: "payments", icon: "payments", title: "수납", desc: "청구와 수납 기록" },
      { k: "check", icon: "check", title: "점검 · 백업", desc: "의심 사례 확인, 전체 백업과 복원" },
      { k: "import", icon: "import", title: "엑셀 가져오기", desc: "월별 엑셀 파일로 고객 반영" },
      { k: "trash", icon: "trash", title: "휴지통", desc: "삭제한 고객 복구", badge: trashCount },
    ] },
  ];
  return (
    <div className="space-y-4 px-4 pt-4">
      <h2 className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-900">더보기</h2>
      {groups.map((g) => (
        <section key={g.title}>
          <h3 className="mb-1.5 text-[11.5px] font-semibold text-slate-500">{g.title}</h3>
          <ul className="divide-y divide-slate-200 border-y border-b-slate-200 border-t-[1.5px] border-t-slate-900">
            {g.rows.map((r) => (
              <li key={r.k}>
                <button onClick={() => go(r.k)} className="flex w-full items-center gap-3 py-3.5 text-left active:bg-slate-100/60">
                  <span className="grid w-7 shrink-0 place-items-center text-slate-900">{ICONS[r.icon]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-bold tracking-tight">{r.title}</span>
                    <span className="block truncate text-xs text-slate-500">{r.desc}</span>
                  </span>
                  {r.badge ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">{r.badge}</span> : null}
                  <Chevron className="text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
