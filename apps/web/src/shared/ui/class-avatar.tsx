"use client";

import { useEffect, useRef, useState } from "react";
import { GraduationCap } from "lucide-react";
import { publicApiUrl } from "@/lib/api-client";

/** Bảng màu ảnh đại diện lớp học khi chưa có ảnh: xanh lá, cam đất, vàng nghệ, xanh ngọc, xanh lam xám, nâu ca cao. */
const CLASS_AVATAR_TONES = [
  "from-sky-500 to-sky-700",
  "from-indigo-400 to-indigo-600",
  "from-amber-400 to-amber-600",
  "from-teal-500 to-teal-700",
  "from-[#5B84B1] to-[#3A5F8A]",
  "from-[#A47551] to-[#7A5235]",
];

/** Chọn cố định một tông màu theo tên lớp để các lớp khác nhau có màu khác nhau, cùng lớp thì luôn cùng màu. */
export function classAvatarTone(seed: string): string {
  // Băm FNV-1a để các tên gần giống nhau vẫn ra màu khác nhau.
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return CLASS_AVATAR_TONES[hash % CLASS_AVATAR_TONES.length] ?? "from-sky-500 to-sky-700";
}

/** Hiển thị ảnh đại diện lớp học nếu đã cài đặt, tự động lùi về icon mũ tốt nghiệp mặc định khi chưa có ảnh hoặc tải lỗi. */
export function ClassAvatar({
  avatarUrl,
  name,
  gradient,
  sizeClass = "size-12",
  iconSize = 22,
  className = "",
}: {
  avatarUrl?: string | null;
  name: string;
  gradient?: string;
  sizeClass?: string;
  iconSize?: number;
  className?: string;
}) {
  const source = avatarUrl
    ? /^(?:blob:|data:|https?:\/\/)/.test(avatarUrl)
      ? avatarUrl
      : publicApiUrl(avatarUrl)
    : "";

  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-gradient-to-tr ${gradient ?? classAvatarTone(name)} text-white select-none ${sizeClass} ${className}`}
    >
      <GraduationCap aria-hidden="true" size={iconSize} />
      {source ? <ClassAvatarImage key={source} alt={name} source={source} /> : null}
    </span>
  );
}

/** Tải ảnh lớp học phủ lên icon mặc định sau khi nạp xong, tự ẩn nếu ảnh lỗi để không bao giờ để ô trống. */
function ClassAvatarImage({ alt, source }: { alt: string; source: string }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) setLoaded(true);
  }, [source]);

  if (failed) return null;

  return (
    <img
      ref={imageRef}
      src={source}
      alt={alt}
      loading="lazy"
      className={`absolute inset-0 size-full object-cover transition-opacity duration-200 ${
        loaded ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
      onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false);
        setFailed(true);
      }}
    />
  );
}
