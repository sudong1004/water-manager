"use client";

type Dest = "payments" | "check" | "import" | "trash" | "activity" | "debt" | "recent" | "regions";

/** 자주 쓰지 않는 메뉴 모음: 수납 · 점검/백업 · 가져오기 · 휴지통 */
export default function MoreView({ go, trashCount }: { go: (t: Dest) => void; trashCount: number }) {
  const groups: { title: string; rows: { k: Dest; icon: string; title: string; desc: string; badge?: number }[] }[] = [
    { title: "현황", rows: [
      { k: "activity", icon: "🕘", title: "최근 활동", desc: "최근 교환·방문·수납 기록" },
      { k: "debt", icon: "💰", title: "미수금 고객", desc: "아직 받지 못한 금액" },
      { k: "recent", icon: "🆕", title: "최근 등록 고객", desc: "새로 등록한 고객 30명" },
      { k: "regions", icon: "🗺", title: "지역별 고객 수", desc: "시·군·구별 고객 분포" },
    ] },
    { title: "관리", rows: [
      { k: "payments", icon: "🧾", title: "수납", desc: "청구와 수납 기록" },
      { k: "check", icon: "🔍", title: "점검 · 백업", desc: "의심 사례 확인, 전체 백업과 복원" },
      { k: "import", icon: "📄", title: "엑셀 가져오기", desc: "월별 엑셀 파일로 고객 반영" },
      { k: "trash", icon: "🗑", title: "휴지통", desc: "삭제한 고객 복구", badge: trashCount },
    ] },
  ];
  return (
    <div className="space-y-3 px-4 pt-4">
      <h2 className="text-base font-bold text-slate-900">더보기</h2>
      {groups.map((g) => (
        <section key={g.title}>
          <h3 className="mb-1.5 px-1 text-xs font-bold tracking-wide text-slate-500">{g.title}</h3>
          <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            {g.rows.map((r) => (
              <li key={r.k}>
                <button onClick={() => go(r.k)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-slate-50">
                  <span className="text-2xl">{r.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.title}</span>
                    <span className="block truncate text-xs text-slate-500">{r.desc}</span>
                  </span>
                  {r.badge ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">{r.badge}</span> : null}
                  <span className="text-slate-300">›</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
