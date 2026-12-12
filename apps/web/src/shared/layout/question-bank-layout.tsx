"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api-client";
import type { Course } from "@/lib/learning-types";
import { useApp } from "@/providers/app-provider";
import { inputClass } from "@/shared/ui/ui";

/** Thanh chọn phạm vi khóa học dạng inline gọn nhẹ cho ngân hàng câu hỏi, giữ toàn bộ chiều ngang cho nội dung. */
export function QuestionBankLayout({ children }: { children: React.ReactNode }) {
  const { session } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedCourseId = searchParams.get("courseId") ?? "";
  const [courses, setCourses] = useState<Course[]>([]);

  useEffect(() => {
    let cancelled = false;
    void apiRequest<Course[]>("/manager/courses", { roleCode: session.roleCode })
      .then((items) => {
        if (!cancelled) setCourses(items);
      })
      .catch(() => {
        if (!cancelled) setCourses([]);
      });
    return () => {
      cancelled = true;
    };
  }, [session.roleCode]);

  const handleSelectCourse = (courseId: string) => {
    if (!courseId) {
      router.push(pathname);
      return;
    }
    router.push(`${pathname}?courseId=${encodeURIComponent(courseId)}`);
  };

  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:px-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <label
            htmlFor="question-bank-course-scope"
            className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap"
          >
            Phạm vi khóa học:
          </label>
          <select
            id="question-bank-course-scope"
            aria-label="Phạm vi khóa học của ngân hàng câu hỏi"
            className={`${inputClass} w-64 sm:w-80 text-xs font-medium`}
            value={selectedCourseId}
            onChange={(event) => handleSelectCourse(event.target.value)}
          >
            <option value="">Tất cả khóa học</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.code} — {course.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="min-w-0 w-full">{children}</div>
    </div>
  );
}
