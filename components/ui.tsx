// 공용 화면 부품. 새 화면은 여기 것을 먼저 쓰고, 없으면 여기에 추가한다.
// 글자 크기 기준: 제목 15px(Card) · 본문 base/sm · 보조 xs · 그 아래(11px 미만)는 쓰지 않는다.
// 예외: 홈 방문 예정 카드(DashboardView)는 한눈에 보려고 일부러 크게 둔다(날짜 19px 등). 줄이지 않는다.
// 큰 버튼은 아래 btn()만 쓴다.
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

/** 필터 칩 하나. on = 선택됨, tone="late" = 지난 달(밀린 것)처럼 빨갛게 보일 칩 */
export function Chip({ on, onClick, children, tone }: { on: boolean; onClick: () => void; children: ReactNode; tone?: "late" }) {
  const cls = tone === "late"
    ? (on ? "border-red-600 bg-red-600 font-bold text-white" : "border-red-200 bg-white text-red-700")
    : (on ? "border-sky-700 bg-sky-700 font-bold text-white" : "border-slate-200 bg-white text-slate-500");
  return (
    <button type="button" onClick={onClick} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${cls}`}>{children}</button>
  );
}

/** 큰 버튼 하나로 통일: 모서리 10px · 굵은 14px 글자 · 높이 48px 이상 · 비활성은 회색.
 *  종류: primary(주 동작) · secondary(취소·보조) · outline(파랑 테두리) · danger(삭제) · dangerOutline(영구 삭제)
 *  extra에는 배치용 클래스만 쓴다(flex-1, flex-[2], w-full, mt-2 …). 모양·글자는 여기서만 정한다. */
export type BtnKind = "primary" | "secondary" | "outline" | "danger" | "dangerOutline";
const BTN_BASE = "flex min-h-12 items-center justify-center rounded-[10px] px-4 text-sm font-bold disabled:border-slate-200 disabled:bg-slate-200 disabled:text-slate-500";
const BTN_KIND: Record<BtnKind, string> = {
  primary: "bg-sky-700 text-white active:bg-sky-800",
  secondary: "border border-slate-300 bg-white text-slate-800 active:bg-slate-50",
  outline: "border border-sky-700 bg-white text-sky-700 active:bg-sky-50",
  danger: "bg-red-600 text-white active:bg-red-700",
  dangerOutline: "border border-red-300 bg-white text-red-600 active:bg-red-50",
};
export const btn = (kind: BtnKind, extra = "") => `${BTN_BASE} ${BTN_KIND[kind]}${extra ? ` ${extra}` : ""}`;
