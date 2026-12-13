import { SupportService } from "../../../src/modules/support/support.service.js";
import { describe, expect, it } from "vitest";
import { createLearningTestRuntime } from "../../../src/core/learning/learning-runtime.service.js";
import { ForumService } from "../../../src/modules/forum/forum.service.js";

describe("F02c ForumService slice", () => {
  it("vận hành trọn vòng đời diễn đàn và phiếu hỗ trợ độc lập với LearningService", async () => {
    const runtime = createLearningTestRuntime();
    const forum = new ForumService(runtime);
    const support = new SupportService(runtime);

    const topic = await forum.createTopic(
      "class-web-01",
      {
        title: "Hỏi đáp lát cắt F02c",
        body: "Trao đổi tách dịch vụ tương tác học tập khỏi LearningService.",
        tags: ["f02"],
        isPinned: false,
      },
      "usr-learner",
      "LEARNER",
    );
    const post = await forum.createPost(topic.id, "Đã kiểm tra phản hồi diễn đàn.", "usr-instructor");
    expect(post.topicId).toBe(topic.id);

    const ticket = await support.createTicket(
      {
        category: "TECHNICAL",
        severity: "P2",
        description: "Không mở được phòng học thử nghiệm ở lớp WEB-K01.",
      },
      "usr-learner",
    );
    const comment = await support.addTicketComment(
      ticket.id,
      "Đã tiếp nhận kiểm tra cấu hình phòng học.",
      "SYSTEM_ADMIN",
      "usr-admin",
    );
    expect(comment.ticketId).toBe(topic.id ? ticket.id : "");

    const resolved = await support.updateTicket(
      ticket.id,
      { status: "RESOLVED", resolution: "Đã cập nhật lại liên kết phòng học trực tuyến." },
      "usr-admin",
    );
    expect(resolved.status).toBe("RESOLVED");

    const closed = await support.closeTicketByReporter(ticket.id, "usr-learner");
    expect(closed.status).toBe("CLOSED");
  });
});
