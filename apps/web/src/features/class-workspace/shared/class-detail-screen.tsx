"use client";

import { lazy, Suspense } from "react";
import { AccessDenied } from "@/shared/auth/access-denied";
import { SectionState } from "@/shared/ui/section-state";
import { useClassDetailModel } from "./use-class-detail-model";

const LazyLearnerClassWorkspace = lazy(() =>
  import("@/features/class-workspace/learner/learner-class-workspace").then((mod) => ({
    default: mod.LearnerClassWorkspace,
  })),
);
const LazyInstructorClassWorkspace = lazy(() =>
  import("@/features/class-workspace/instructor/instructor-class-workspace").then((mod) => ({
    default: mod.InstructorClassWorkspace,
  })),
);

/** Lắp ghép màn hình chi tiết lớp dùng chung: Học viên dùng LearnerClassWorkspace, Giáo viên / Quản lý / Admin dùng chung InstructorClassWorkspace. */
export default function ClassDetailScreen() {
  const model = useClassDetailModel();
  const {
    router,
    session,
    allowed,
    item,
    setItem,
    course,
    readiness,
    loading,
    saving,
    instructorForm,
    setInstructorForm,
    learnerId,
    setLearnerId,
    bulkLearners,
    setBulkLearners,
    importResults,
    removeTarget,
    setRemoveTarget,
    transferTarget,
    setTransferTarget,
    instructors,
    primaryInstructor,
    assignInstructor,
    transferPrimary,
    enrollLearner,
    importEnrollments,
    removeMember,
    activate,
  } = model;

  if (!allowed) return <AccessDenied />;

  const isClassAdmin =
    session.roleCode === "SYSTEM_ADMIN" || session.roleCode === "CENTER_MANAGER";

  return (
    <SectionState loading={loading} empty={!item}>
      {item ? (
        <Suspense fallback={<SectionState loading empty={false}>{null}</SectionState>}>
          {session.roleCode === "LEARNER" ? (
            <LazyLearnerClassWorkspace
              item={item}
              course={course}
              teacherName={primaryInstructor?.displayName || "Giảng viên phụ trách"}
              instructors={instructors}
              onBack={() => router.push("/courses")}
            />
          ) : (
            <LazyInstructorClassWorkspace
              item={item}
              course={course}
              instructors={instructors}
              onBack={() => router.push("/courses")}
              onClassUpdated={setItem}
              adminManagement={
                isClassAdmin
                  ? {
                      readiness,
                      saving,
                      instructorForm,
                      setInstructorForm,
                      learnerId,
                      setLearnerId,
                      bulkLearners,
                      setBulkLearners,
                      importResults,
                      removeTarget,
                      setRemoveTarget,
                      transferTarget,
                      setTransferTarget,
                      assignInstructor,
                      transferPrimary,
                      enrollLearner,
                      importEnrollments,
                      removeMember,
                      activate,
                    }
                  : undefined
              }
            />
          )}
        </Suspense>
      ) : null}
    </SectionState>
  );
}
