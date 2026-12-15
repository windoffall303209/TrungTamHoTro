import type { ReactNode } from "react";

/** Tên các sticker trang trí vẽ tay dùng chung trong giao diện. */
export type StickerName = "book" | "pencil" | "star" | "plane" | "leaf" | "bulb" | "cap" | "sparkle" | "paper";

type StickerArt = {
  /** Các hình khối chính; được vẽ thêm một lần với viền trắng dày để tạo hiệu ứng sticker cắt bế. */
  base: ReactNode;
  /** Nét chi tiết vẽ đè lên trên, không có viền trắng. */
  detail?: ReactNode;
};

const PAPER = "#FFFDF8";

const STICKERS: Record<StickerName, StickerArt> = {
  book: {
    base: (
      <>
        <path className="fill-sky-600" d="M4 21 Q18 14 32 20 Q46 14 60 21 V54 Q46 47 32 53 Q18 47 4 54 Z" />
        <path fill={PAPER} d="M8 18 Q20 12 31 18 V49 Q20 43.5 8 49 Z" />
        <path fill={PAPER} d="M33 18 Q44 12 56 18 V49 Q44 43.5 33 49 Z" />
      </>
    ),
    detail: (
      <g fill="none" strokeLinecap="round" strokeWidth={1.8}>
        <path className="stroke-slate-300" d="M13 25 Q19 22.5 26 25 M13 31 Q19 28.5 26 31 M13 37 Q19 34.5 23 36" />
        <path className="stroke-slate-300" d="M38 25 Q45 22.5 51 25 M38 31 Q45 28.5 51 31" />
        <path className="stroke-indigo-500" d="M38 37 Q45 34.5 49 36" />
        <path className="stroke-sky-800" d="M32 19.5 V52" strokeWidth={1.6} />
      </g>
    ),
  },
  pencil: {
    base: (
      <g transform="rotate(-38 32 32) translate(4 0)">
        <rect className="fill-amber-400" height={12} rx={1.5} width={34} x={10} y={26} />
        <rect className="fill-slate-300" height={12} width={6} x={44} y={26} />
        <rect className="fill-rose-300" height={12} rx={3} width={7} x={49} y={26} />
        <path d="M10 26 L0 32 L10 38 Z" fill="#F3D3A8" />
      </g>
    ),
    detail: (
      <g transform="rotate(-38 32 32) translate(4 0)">
        <path className="fill-slate-800" d="M3.4 30 L0 32 L3.4 34 Z" />
        <path className="stroke-amber-600" d="M11 32 H43" fill="none" strokeLinecap="round" strokeWidth={1.4} />
        <path className="stroke-slate-400" d="M46.5 26.5 V37.5" fill="none" strokeWidth={1.2} />
      </g>
    ),
  },
  star: {
    base: (
      <path
        className="fill-amber-400 stroke-amber-400"
        d="M32 7 L39 22.3 L55.7 24 L43.4 35.7 L47.3 52 L32 43.6 L16.7 52 L20.6 35.7 L8.3 24 L25 22.3 Z"
        strokeLinejoin="round"
        strokeWidth={3}
      />
    ),
    detail: (
      <path d="M26 21.5 L28.4 16.5" fill="none" stroke="#fff" strokeLinecap="round" strokeOpacity={0.85} strokeWidth={2.6} />
    ),
  },
  plane: {
    base: (
      <>
        <path className="fill-sky-200" d="M5 29 L59 9 L27 37 Z" />
        <path className="fill-sky-100" d="M27 37 L59 9 L41 55 Z" />
        <path className="fill-sky-400" d="M27 37 L30 49 L36 42.5 Z" />
      </>
    ),
    detail: (
      <path
        className="stroke-sky-700"
        d="M5 29 L59 9 L41 55 L27 37 Z M27 37 L59 9 M27 37 L30 49 L36 42.5"
        fill="none"
        strokeLinejoin="round"
        strokeWidth={1.8}
      />
    ),
  },
  leaf: {
    base: (
      <>
        <path className="stroke-sky-700" d="M13 57 C21 45 29 31 46 11" fill="none" strokeLinecap="round" strokeWidth={2.6} />
        <path className="fill-sky-500" d="M0 0 C5 -6 14 -6 19 0 C14 6 5 6 0 0 Z" transform="translate(18 49) rotate(-118)" />
        <path className="fill-sky-400" d="M0 0 C5 -6 14 -6 19 0 C14 6 5 6 0 0 Z" transform="translate(23 41) rotate(-8)" />
        <path className="fill-sky-500" d="M0 0 C5 -6 14 -6 19 0 C14 6 5 6 0 0 Z" transform="translate(30 30) rotate(-122)" />
        <path className="fill-sky-400" d="M0 0 C5 -6 14 -6 19 0 C14 6 5 6 0 0 Z" transform="translate(36 22) rotate(-14)" />
        <path className="fill-sky-500" d="M0 0 C4 -5 11 -5 15 0 C11 5 4 5 0 0 Z" transform="translate(44 13) rotate(-60)" />
      </>
    ),
    detail: (
      <g fill="none" stroke="#fff" strokeLinecap="round" strokeOpacity={0.55} strokeWidth={1.1}>
        <path d="M2 0 H16" transform="translate(18 49) rotate(-118)" />
        <path d="M2 0 H16" transform="translate(23 41) rotate(-8)" />
        <path d="M2 0 H16" transform="translate(30 30) rotate(-122)" />
        <path d="M2 0 H16" transform="translate(36 22) rotate(-14)" />
      </g>
    ),
  },
  bulb: {
    base: (
      <>
        <circle className="fill-amber-300" cx={32} cy={25} r={16} />
        <path className="fill-amber-300" d="M23 35 Q27 39 26 43 H38 Q37 39 41 35 Z" />
        <rect className="fill-slate-400" height={11} rx={3} width={14} x={25} y={42} />
      </>
    ),
    detail: (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path className="stroke-amber-600" d="M27 28 L29.5 32 L32 27 L34.5 32 L37 28" strokeWidth={1.8} />
        <path className="stroke-slate-500" d="M26.5 46 H37.5 M26.5 49.5 H37.5" strokeWidth={1.4} />
        <path d="M22.5 22 Q23.5 15.5 29.5 13" stroke="#fff" strokeOpacity={0.85} strokeWidth={2.6} />
      </g>
    ),
  },
  cap: {
    base: (
      <>
        <path className="fill-slate-700" d="M17 30 V42 Q32 50 47 42 V30 L32 37 Z" />
        <path className="fill-slate-800" d="M32 12 L60 24 L32 36 L4 24 Z" />
        <path className="stroke-amber-400" d="M32 24 L51 31 V42" fill="none" strokeLinecap="round" strokeWidth={2} />
        <rect className="fill-amber-400" height={8} rx={2} width={5} x={48.5} y={41} />
      </>
    ),
    detail: (
      <>
        <circle className="fill-amber-400" cx={32} cy={24} r={2.4} />
        <path d="M12 23.5 L32 15" fill="none" stroke="#fff" strokeLinecap="round" strokeOpacity={0.25} strokeWidth={2} />
      </>
    ),
  },
  sparkle: {
    base: (
      <path
        className="fill-indigo-400"
        d="M32 5 C34 22 42 30 59 32 C42 34 34 42 32 59 C30 42 22 34 5 32 C22 30 30 22 32 5 Z"
      />
    ),
  },
  paper: {
    base: <rect fill={PAPER} height={52} rx={4} width={40} x={12} y={6} />,
    detail: (
      <>
        <g className="stroke-slate-300" fill="none" strokeLinecap="round" strokeWidth={2}>
          <path d="M19 17 H40 M19 24 H44 M19 31 H37 M19 38 H33" />
        </g>
        <circle className="stroke-rose-500" cx={41} cy={46} fill="none" r={9.5} strokeWidth={2.2} />
        <text
          className="fill-rose-500"
          fontFamily="inherit"
          fontSize={10.5}
          fontWeight={800}
          textAnchor="middle"
          x={41}
          y={49.8}
        >
          A+
        </text>
      </>
    ),
  },
};

/**
 * Sticker trang trí kiểu vẽ tay có viền trắng cắt bế và bóng đổ nhẹ.
 * Chỉ mang tính trang trí nên luôn ẩn khỏi trình đọc màn hình.
 */
export function Sticker({ name, className = "" }: { name: StickerName; className?: string }) {
  const art = STICKERS[name];
  return (
    <svg aria-hidden="true" className={`wind-sticker ${className}`} focusable="false" viewBox="0 0 64 64">
      <g className="wind-sticker-outline">{art.base}</g>
      {art.base}
      {art.detail}
    </svg>
  );
}
