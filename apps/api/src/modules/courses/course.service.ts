import { Injectable, Optional } from "@nestjs/common";
import type { PaginatedResult } from "../../shared/pagination/pagination.js";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { CourseVersionSnapshot, LearningCourse } from "../../shared/types/learning.types.js";
import * as courses_ops from "./course.operations.js";

/** Khóa học và phiên bản chương trình. */
@Injectable()
export class CourseService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Liệt kê khóa học từ DB hoặc bộ nhớ kiểm thử. */
  async listCourses(): Promise<LearningCourse[]> {
    return await courses_ops.listCourses(this.runtime.context);
  }

  /** Phân trang danh mục khóa học kèm tổng số bản ghi được lọc trực tiếp từ DB. */
  async listCoursesPage(
    filters: courses_ops.CoursePageFilters = {},
  ): Promise<PaginatedResult<LearningCourse>> {
    return await courses_ops.listCoursesPage(this.runtime.context, filters);
  }

  /** Tạo khóa học nháp sau khi chuẩn hóa mã và chống trùng, đồng thời ghi audit. */
  async createCourse(
    input: Pick<LearningCourse, "code" | "name" | "description" | "outcomes"> & {
      grade?: string | number;
      subject?: string;
    },
    actorId: string,
  ): Promise<LearningCourse> {
    return await courses_ops.createCourse(this.runtime.context, input, actorId);
  }

  /** Cập nhật nội dung khóa học; khóa học đã xuất bản sẽ tăng version theo quy tắc lưu lịch sử. */
  async updateCourse(
    courseId: string,
    input: Pick<LearningCourse, "name" | "description" | "outcomes"> & {
      grade?: string | number;
      subject?: string;
    },
    actorId: string,
  ): Promise<LearningCourse> {
    return await courses_ops.updateCourse(this.runtime.context, courseId, input, actorId);
  }

  /** Liệt kê snapshot xuất bản của khóa học theo thứ tự phiên bản. */
  async listCourseVersions(courseId: string): Promise<CourseVersionSnapshot[]> {
    return await courses_ops.listCourseVersions(this.runtime.context, courseId);
  }

  /** Xuất bản khóa học và chụp snapshot bất biến của phiên bản hiện tại trong transaction. */
  async publishCourse(courseId: string, actorId: string): Promise<LearningCourse> {
    return await courses_ops.publishCourse(this.runtime.context, courseId, actorId);
  }

  /** Chuyển khóa học sang ARCHIVED sau khi kiểm tra ràng buộc sử dụng và lưu lý do audit. */
  async archiveCourse(
    courseId: string,
    reason: string | undefined,
    actorId: string,
  ): Promise<LearningCourse> {
    return await courses_ops.archiveCourse(this.runtime.context, courseId, reason, actorId);
  }
}
