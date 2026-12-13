import { CalendarDays, FileText, Folder, MessageSquare, Users, Video } from "lucide-react";

export type LectureSidebarTab = "feed" | "schedule" | "members" | "assignments" | "lectures" | "materials";

/** Hiển thị điều hướng chung khi đang xem chi tiết bài giảng hoặc tài liệu trong lớp học. */
export function LectureSidebarNavigation({
  onSelectTab,
  activeTab = "lectures",
}: {
  onSelectTab: (tab: LectureSidebarTab) => void;
  activeTab?: LectureSidebarTab;
}) {
  return (
    <nav className="space-y-0.5 pt-2 border-t border-slate-200 dark:border-slate-800">
      {[
        { id: "feed" as const, label: "Bảng tin", icon: MessageSquare },
        { id: "schedule" as const, label: "Lịch học", icon: CalendarDays },
        { id: "members" as const, label: "Thành viên", icon: Users },
        { id: "assignments" as const, label: "Bài tập", icon: FileText },
        { id: "lectures" as const, label: "Bài giảng", icon: Video },
        { id: "materials" as const, label: "Tài liệu", icon: Folder },
      ].map(({ id, label, icon: Icon }) => {
        const active = id === activeTab;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTab(id)}
            aria-current={active ? "page" : undefined}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors text-left cursor-pointer ${
              active
                ? "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-semibold"
                : "text-slate-600 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/60"
            }`}
          >
            <Icon size={15} className={active ? "text-sky-600 dark:text-sky-400" : "text-slate-400"} />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
