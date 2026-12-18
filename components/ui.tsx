// 공용 화면 부품. 새 화면은 여기 것을 먼저 쓰고, 없으면 여기에 추가한다.
// 글자 크기 기준: 제목 15px(Card) · 본문 base/sm · 보조 xs · 그 아래(10px 이하)는 쓰지 않는다.
import type { ReactNode } from "react";

/** 방향 화살표 하나로 통일. right = 더 보기/이동, down = 펼치기(위를 향하면 접기) */
export function Chevron({ dir = "right", className = "" }: { dir?: "right" | "left" | "down" | "up"; className?: string }) {
  const rot = { right: 0, down: 90, left: 180, up: 270 }[dir];
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden className={`shrink-0 transition-transform ${className}`} style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 카드 제목 줄 오른쪽에 두는 링크형 버튼 (더 보기 / 접기·펼치기). 누르는 영역은 최소 높이 36px */
export function CardLink({ onClick, children, chevron = "right" }: { onClick: () => void; children: ReactNode; chevron?: "right" | "down" | "up" | false }) {
  return (
    <button onClick={onClick} className="-my-1 -mr-2 flex min-h-9 items-center gap-0.5 rounded-lg px-2 text-sm font-bold text-sky-700 active:bg-sky-50">
      {children}{chevron && <Chevron dir={chevron} />}
    </button>
  );
}

/** 섹션 카드: 위 굵은 선 + 제목 + (오른쪽 action) */
export function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t-[1.5px] border-slate-900 pt-3">
      <div className="mb-2 flex min-h-7 items-center justify-between"><h2 className="text-[15px] font-extrabold tracking-tight text-slate-900">{title}</h2>{action}</div>
      {children}
    </section>
  );
}

export const Empty = ({ t }: { t: string }) => <p className="py-3 text-center text-sm text-slate-400">{t}</p>;

/** 필터 칩 하나. on = 선택됨 */
export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${on ? "border-sky-700 bg-sky-700 font-bold text-white" : "border-slate-200 bg-white text-slate-500"}`}>{children}</button>
  );
}
