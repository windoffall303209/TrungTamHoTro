import { Sticker, type StickerName } from "@/shared/ui/sticker";

/** Vị trí các sticker nằm ở hai lề trống của trang (chỉ hiện trên màn hình rộng). */
const MARGIN_STICKERS: { name: StickerName; className: string }[] = [
  { name: "leaf", className: "left-6 top-[34%] size-14 -rotate-12" },
  { name: "sparkle", className: "left-12 top-[54%] size-5 rotate-12 [&>svg]:[animation-delay:-3s]" },
  { name: "book", className: "left-7 bottom-14 size-16 rotate-6 [&>svg]:[animation-delay:-1.5s]" },
  { name: "star", className: "right-8 top-[30%] size-11 rotate-12 [&>svg]:[animation-delay:-4s]" },
  { name: "bulb", className: "right-14 top-[52%] size-11 rotate-[10deg] [&>svg]:[animation-delay:-5s]" },
  { name: "plane", className: "right-7 bottom-16 size-14 -rotate-6 [&>svg]:[animation-delay:-2s]" },
];

/**
 * Lớp nền trang trí phía sau nội dung (chỉ ở giao diện sáng): gradient màu loang nhẹ,
 * lưới chấm mờ và tùy chọn sticker ở hai lề. Không nhận tương tác chuột.
 */
export function WorkspaceBackdrop({ showStickers = false }: { showStickers?: boolean }) {
  return (
    <div aria-hidden="true" className="wind-backdrop">
      {showStickers ? (
        <div className="absolute inset-0 hidden min-[1360px]:block">
          {MARGIN_STICKERS.map(({ name, className }) => (
            <span className={`absolute ${className}`} key={name}>
              <Sticker className="wind-float size-full" name={name} />
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
