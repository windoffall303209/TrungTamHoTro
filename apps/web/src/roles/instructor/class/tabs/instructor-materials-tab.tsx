"use client";

import { memo, useMemo, useState } from "react";
import {
  ChevronDown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { ClassMaterialRow } from "@/features/class-detail/class-material-row";
import { ResourceSourceIcon, resolveShortMaterialFormat } from "@/shared/ui/resource-source-icon";
import { filterClassResources, type MaterialDisplayItem } from "../instructor-class-workspace.helpers";

export interface InstructorMaterialsTabProps {
  materials: MaterialDisplayItem[];
  materialMimeTypes?: Record<string, string | undefined>;
  selectedMaterialId: string;
  canManageClassContent: boolean;
  onSelectMaterialId: (id: string) => void;
  onOpenMaterialPage: (material: MaterialDisplayItem) => void;
  onOpenAddMaterial: () => void;
  onDownloadMaterial: (id: string) => void;
  onToggleVisibility: (id: string, visibility: "PUBLISHED" | "HIDDEN", title: string) => void;
  onEditMaterial: (material: MaterialDisplayItem) => void;
  onDeleteMaterial: (id: string, title: string) => void;
}

/** Tab Tài liệu tách độc lập, hiển thị danh sách phẳng kèm tìm kiếm và chi tiết tài liệu. */
export const InstructorMaterialsTab = memo(function InstructorMaterialsTab({
  materials,
  materialMimeTypes,
  selectedMaterialId,
  canManageClassContent,
  onSelectMaterialId,
  onOpenMaterialPage,
  onOpenAddMaterial,
  onDownloadMaterial,
  onToggleVisibility,
  onEditMaterial,
  onDeleteMaterial,
}: InstructorMaterialsTabProps) {
  const [materialSearch, setMaterialSearch] = useState("");
  const [materialSort, setMaterialSort] = useState<"alpha" | "newest" | "type">("alpha");

  const filteredMaterials = useMemo(
    () => filterClassResources(materials, "__ALL__", materialSearch, materialSort, true),
    [materials, materialSearch, materialSort],
  );

  const activeMaterialItem = useMemo(() => {
    if (filteredMaterials.length === 0) return null;
    return filteredMaterials.find((item) => item.id === selectedMaterialId) || filteredMaterials[0] || null;
  }, [filteredMaterials, selectedMaterialId]);

  return (
    <div className="overflow-hidden">
      {/* Khung 2 cột Master-Detail */}
      <div className="flex flex-col lg:flex-row min-h-[580px]">
        {/* DANH SÁCH TÀI LIỆU */}
        <div className="flex-1 min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-4 lg:pr-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <input
                type="text"
                value={materialSearch}
                onChange={(e) => setMaterialSearch(e.target.value)}
                placeholder="Tìm kiếm tài liệu..."
                className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
              />
              <Search
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            <div className="relative">
              <select
                value={materialSort}
                onChange={(e) => setMaterialSort(e.target.value as "alpha" | "newest" | "type")}
                className="appearance-none py-1.5 pl-3 pr-7 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="alpha">Tên A-Z</option>
                <option value="type">Theo loại tệp</option>
                <option value="newest">Mới nhất</option>
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>

            {canManageClassContent && (
              <button
                type="button"
                onClick={onOpenAddMaterial}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <UploadCloud size={14} />
                <span>Tải tài liệu</span>
              </button>
            )}
          </div>

          <div className="space-y-2">
            {filteredMaterials.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <FileText size={32} className="mx-auto text-slate-300 dark:text-slate-400" />
                <p className="text-xs text-slate-400">Chưa có tài liệu nào</p>
              </div>
            ) : (
              filteredMaterials.map((mat) => {
                const isSelected = (activeMaterialItem?.id || filteredMaterials[0]?.id) === mat.id;
                return (
                  <ClassMaterialRow
                    key={mat.id}
                    fileType={mat.fileType}
                    mimeType={materialMimeTypes?.[mat.id]}
                    title={mat.title}
                    size={mat.size}
                    uploadedAt={mat.uploadedAt}
                    selected={isSelected}
                    onSelect={() => onSelectMaterialId(mat.id)}
                    onDoubleClick={() => onOpenMaterialPage(mat)}
                    titleBadge={
                      mat.visibility === "HIDDEN" ? (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <EyeOff size={11} />
                          <span>Đã ẩn</span>
                        </span>
                      ) : undefined
                    }
                  />
                );
              })
            )}
          </div>
        </div>

        {/* CỘT 3: CHI TIẾT TÀI LIỆU */}
        <div className="w-full lg:w-80 shrink-0 p-4 space-y-4 bg-slate-50/20 dark:bg-slate-900/20 flex flex-col justify-between min-w-0">
          {activeMaterialItem ? (
            <div className="space-y-4 min-w-0">
              {(() => {
                const shortFormat = /^[a-z0-9]{1,8}$/i.test(activeMaterialItem.fileType)
                  ? activeMaterialItem.fileType.toUpperCase()
                  : resolveShortMaterialFormat(
                      activeMaterialItem.title,
                      materialMimeTypes?.[activeMaterialItem.id] || activeMaterialItem.fileType,
                    ).toUpperCase();
                return (
                  <>
                    <div className="space-y-1.5 min-w-0">
                      <h4
                        title={activeMaterialItem.title}
                        className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug"
                      >
                        {activeMaterialItem.title}
                      </h4>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <ResourceSourceIcon
                          fileName={activeMaterialItem.title}
                          fileType={activeMaterialItem.fileType}
                          mimeType={materialMimeTypes?.[activeMaterialItem.id]}
                          sizeClass="size-5"
                        />
                        <span>
                          {shortFormat} · {activeMaterialItem.size}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400 py-2.5 border-t border-b border-slate-200/70 dark:border-slate-800/70">
                      <div className="flex items-center justify-between gap-2">
                        <span className="shrink-0">Trạng thái</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                            activeMaterialItem.visibility === "HIDDEN"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          {activeMaterialItem.visibility === "HIDDEN" ? (
                            <>
                              <EyeOff size={12} />
                              <span>Đã ẩn</span>
                            </>
                          ) : (
                            <>
                              <Eye size={12} />
                              <span>Đang hiển thị</span>
                            </>
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="shrink-0">Định dạng</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 uppercase truncate">
                          {shortFormat}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="shrink-0">Dung lượng</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {activeMaterialItem.size}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="shrink-0">Ngày tải lên</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {activeMaterialItem.uploadedAt}
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}

              <div className="pt-1 space-y-1.5">
                <button
                  type="button"
                  onClick={() => onOpenMaterialPage(activeMaterialItem)}
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <span>Xem tài liệu</span>
                  <Eye size={15} className="shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => onDownloadMaterial(activeMaterialItem.id)}
                  className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  <span>Tải xuống tài liệu</span>
                  <Download size={15} className="shrink-0" />
                </button>

                {canManageClassContent && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleVisibility(
                          activeMaterialItem.id,
                          activeMaterialItem.visibility,
                          activeMaterialItem.title,
                        )
                      }
                      className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <span>
                        {activeMaterialItem.visibility === "HIDDEN"
                          ? "Hiển thị tài liệu"
                          : "Ẩn tài liệu"}
                      </span>
                      {activeMaterialItem.visibility === "HIDDEN" ? (
                        <Eye size={15} className="shrink-0 text-emerald-600" />
                      ) : (
                        <EyeOff size={15} className="shrink-0 text-slate-500" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditMaterial(activeMaterialItem)}
                      className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <span>Chỉnh sửa</span>
                      <Edit3 size={15} className="shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteMaterial(activeMaterialItem.id, activeMaterialItem.title)}
                      className="w-full flex items-center justify-between gap-2 text-left px-3.5 py-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <span>Xóa</span>
                      <Trash2 size={15} className="shrink-0" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Chọn một tài liệu để xem chi tiết
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
