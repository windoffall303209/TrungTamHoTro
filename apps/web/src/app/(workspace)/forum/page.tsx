"use client";

<<<<<<< HEAD
import { activeLocale } from "@/i18n/runtime";

import { AtSign, Eye, EyeOff, Flag, Lock, MessageCircle, Paperclip, Pencil, Pin, Plus, Reply, Search, Send, ShieldCheck, Trash2, Unlock, X } from "lucide-react";
import Link from "next/link";
=======
import { ArrowLeft, AtSign, CornerDownRight, Lock, MessageCircle, MessageSquare, MessageSquareText, Paperclip, Pencil, Pin, Plus, Search, Send, Share2, Trash2, Unlock, X } from "lucide-react";
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AccessDenied } from "@/shared/auth/access-denied";
import { PageHeader } from "@/shared/ui/page-header";
import { SectionState } from "@/shared/ui/section-state";
import { Button, Field, inputClass, Modal, Pagination } from "@/shared/ui/ui";
import { useServerPagination, type PaginatedResponse } from "@/shared/hooks/use-server-pagination";
import { apiRequest } from "@/lib/api-client";
<<<<<<< HEAD
import { useMaterialSearch } from "@/components/material-search";
import type {
  ContentReport,
  ForumMember,
  ForumPost,
  ForumTopic,
  LearningClass,
  ModerationContext,
} from "@/lib/learning-types";
=======
import { copyTextToClipboard } from "@/lib/clipboard";
import { useMaterialSearch } from "@/features/materials/material-search";
import type { ForumPost, ForumTopic, LearningClass } from "@/lib/learning-types";
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
import { useApp } from "@/providers/app-provider";
import { useI18n } from "@/providers/i18n-provider";
import { hasPermission } from "@/lib/access-control";
<<<<<<< HEAD
import { useScrollToLinked } from "@/lib/deep-link";

// Nhãn dễ đọc cho lịch sử hồ sơ kiểm duyệt.
const MODERATION_ACTION_LABELS: Record<string, string> = {
  CLAIM: "Nhận xử lý",
  HIDE_CONTENT: "Ẩn nội dung",
  KEEP_CONTENT: "Giữ nội dung",
  ESCALATE_ADMIN: "Chuyển quản trị hệ thống",
  APPEAL: "Kháng nghị",
};

// Máy chủ chỉ cho trả lời lồng tối đa 2 cấp dưới bài gốc.
const MAX_REPLY_DEPTH = 2;

/** Định dạng ngày giờ ngắn gọn theo ngôn ngữ đang dùng. */
function formatTime(value: string): string {
  return new Date(value).toLocaleString(activeLocale(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Bài gốc chứa một bài trả lời, để mở đúng trang của luồng khi đi từ thông báo. */
function rootPostId(posts: ForumPost[], postId: string): string | undefined {
  let current = posts.find((item) => item.id === postId);
  while (current?.parentId) {
    const parentId = current.parentId;
    current = posts.find((item) => item.id === parentId);
  }
  return current?.id;
}

/** Dòng tác giả: tên, nhãn giảng viên, thời gian và dấu đã sửa. */
function AuthorLine({ name, isInstructor, time, edited }: { name: string; isInstructor?: boolean; time: string; edited?: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
      <strong className="text-sm text-[var(--ink)]">{name}</strong>
      {isInstructor ? <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">Giảng viên</span> : null}
      <span>{formatTime(time)}</span>
      {edited ? <span>· đã sửa</span> : null}
    </p>
  );
}

/** Diễn đàn theo lớp: chủ đề, luồng trả lời, điều phối và báo cáo nội dung. */
=======
import { formatAuthorName, formatRelativeTime, getAvatarPalette, getInitials } from "./forum-helpers";

// Diễn đàn trao đổi dạng Feed mạng xã hội: danh sách tổng quan, bấm vào để xem chi tiết các bình luận.
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
export default function ForumPage() {
  const { session, notify } = useApp();
  const { t, locale } = useI18n();
  const isEn = locale === "en-US";
  const searchParams = useSearchParams();

  const allowed = ["SYSTEM_ADMIN", "CENTER_MANAGER", "INSTRUCTOR", "LEARNER"].includes(session.roleCode);
  const instructor = session.roleCode === "INSTRUCTOR";
  const learner = session.roleCode === "LEARNER";
<<<<<<< HEAD
  const manager = ["SYSTEM_ADMIN", "CENTER_MANAGER"].includes(session.roleCode) && hasPermission(session, "forum:moderate");
  const admin = session.roleCode === "SYSTEM_ADMIN";
  const linkedTopicId = searchParams.get("topicId") ?? "";
  const linkedPostId = searchParams.get("postId") ?? "";
  const linkedReportId = searchParams.get("reportId") ?? "";
  // Thành viên lớp (giảng viên, học viên) được đăng bài; giảng viên của lớp và quản lý được điều phối.
  const canParticipate = instructor || learner;
  const canModerate = manager || (instructor && hasPermission(session, "forum:moderate"));
=======
  const manager =
    ["SYSTEM_ADMIN", "CENTER_MANAGER"].includes(session.roleCode) &&
    hasPermission(session, "forum:moderate");

>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  const [topics, setTopics] = useState<ForumTopic[]>([]);
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [totalPostsCount, setTotalPostsCount] = useState(0);
  const [classes, setClasses] = useState<LearningClass[]>([]);
  const [members, setMembers] = useState<ForumMember[]>([]);
  const [selected, setSelected] = useState<ForumTopic | null>(null);
<<<<<<< HEAD
  const [classFilter, setClassFilter] = useState(searchParams.get("classId") ?? "");
  const [topicQuery, setTopicQuery] = useState("");
=======
  const postsRequestId = useRef(0);
  const forumRequestId = useRef(0);
  const classesRequestId = useRef(0);
  const autoOpenedTopicIdRef = useRef<string | null>(null);

  const topicPagination = useServerPagination(10);
  const {
    page: topicPage,
    displayPage: topicDisplayPage,
    pageSize: topicPageSize,
    totalItems: topicTotalItems,
    setPage: setTopicPage,
    setPageSize: setTopicPageSize,
    resetPage: resetTopicPage,
    syncResponse: syncTopicPage,
  } = topicPagination;

  const postPagination = useServerPagination(15);
  const {
    displayPage: postDisplayPage,
    pageSize: postPageSize,
    totalItems: postRootTotal,
    setPage: setPostPage,
    setPageSize: setPostPageSize,
    resetPage: resetPostPage,
    syncResponse: syncPostPage,
  } = postPagination;

  // Bộ lọc và tìm kiếm Feed
  const [classFilter, setClassFilter] = useState<string>("");
  const [topicSearch, setTopicSearch] = useState<string>("");
  const [topicTab, setTopicTab] = useState<"all" | "pinned" | "mine">("all");

  // Trạng thái mở rộng bài viết dài ngoài Feed (Show more / Show less)
  const [expandedPostIds, setExpandedPostIds] = useState<Set<string>>(new Set());

  // Học liệu và phản hồi
  const materialSearch = useMaterialSearch(
    session.roleCode,
    { classId: selected?.classId ?? "", visibility: "PUBLISHED" },
    learner && Boolean(selected),
    session.user.id,
  );
  const materials = materialSearch.items;

>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [post, setPost] = useState("");
<<<<<<< HEAD
  const [attachments, setAttachments] = useState<Array<{ id: string; name: string }>>([]);
  const [mentions, setMentions] = useState<ForumMember[]>([]);
  const [composerTool, setComposerTool] = useState<"" | "mention" | "attach">("");
=======
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [mentionedUserIds, setMentionedUserIds] = useState<string[]>([]);
  const [showAttachDrawer, setShowAttachDrawer] = useState(false);
  const [showMentionDrawer, setShowMentionDrawer] = useState(false);

  // Phản hồi theo chủ đề
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  const [replyTo, setReplyTo] = useState<ForumPost | null>(null);
  const [editing, setEditing] = useState<{ kind: "TOPIC" | "POST"; id: string; title: string; body: string } | null>(null);
  const [topicAction, setTopicAction] = useState<{ isLocked?: boolean; isPinned?: boolean; isHidden?: boolean; label: string } | null>(null);
  const [topicReason, setTopicReason] = useState("");
<<<<<<< HEAD
  const [visibilityTarget, setVisibilityTarget] = useState<{ post: ForumPost; hidden: boolean } | null>(null);
  const [visibilityReason, setVisibilityReason] = useState("");
  const handledLink = useRef("");
  const pagedLink = useRef("");
  const [reportTarget, setReportTarget] = useState<{ type: "TOPIC" | "POST"; id: string; label: string } | null>(null);
  const [reportForm, setReportForm] = useState({ reason: "Nội dung không phù hợp", details: "" });
  const [moderationTarget, setModerationTarget] = useState<ContentReport | null>(null);
  const [moderationContext, setModerationContext] = useState<ModerationContext | null>(null);
  const [moderationForm, setModerationForm] = useState({ action: "HIDE_CONTENT", resolution: "" });
  const [appealTarget, setAppealTarget] = useState<ContentReport | null>(null);
  const [appealReason, setAppealReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ classId: "", title: "", body: "", tags: "", isPinned: false });

  const selectedClass = classes.find((item) => item.id === selected?.classId);
  const materialSearch = useMaterialSearch(session.roleCode, { courseId: selectedClass?.courseId ?? "", visibility: "PUBLISHED" }, canParticipate && Boolean(selectedClass), session.user.id);
  // Chỉ đính kèm được học liệu của lớp chủ đề hoặc học liệu dùng chung của môn.
  const attachableMaterials = materialSearch.items.filter((item) => (item.classId === selected?.classId || item.scope === "SHARED") && !attachments.some((file) => file.id === item.id));

  const filteredTopics = useMemo(() => {
    const needle = topicQuery.trim().toLocaleLowerCase("vi");
    return topics.filter((topic) =>
      (!classFilter || topic.classId === classFilter) &&
      (!needle || `${topic.title} ${topic.body} ${topic.authorName ?? ""}`.toLocaleLowerCase("vi").includes(needle)));
  }, [classFilter, topicQuery, topics]);
  const topicPagination = usePagination(filteredTopics);

  // Bài gốc được chia trang; trả lời luôn nằm ngay dưới bài được trả lời.
  const rootPosts = useMemo(() => posts.filter((item) => !item.parentId), [posts]);
  const repliesByParent = useMemo(() => {
    const map = new Map<string, ForumPost[]>();
    for (const item of posts) if (item.parentId) map.set(item.parentId, [...(map.get(item.parentId) ?? []), item]);
    return map;
  }, [posts]);
  const postPagination = usePagination(rootPosts);
  const { pageItems: postPageItems, pageSize: postPageSize, setPage: setPostPage } = postPagination;
  const linkedRootId = useMemo(() => (linkedPostId ? rootPostId(posts, linkedPostId) : undefined), [linkedPostId, posts]);

  /** Nạp lớp, chủ đề và báo cáo phù hợp vai trò; giữ chủ đề đang mở nếu vẫn còn. */
=======

  // Form tạo bài viết / chủ đề mới
  const [form, setForm] = useState({
    classId: "",
    title: "",
    body: "",
    tags: "",
    isPinned: false,
  });

  // Bật/tắt mở rộng nội dung bài dài trên Feed.
  const toggleExpand = (topicId: string, event?: React.MouseEvent) => {
    if (event) event.stopPropagation();
    setExpandedPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) next.delete(topicId);
      else next.add(topicId);
      return next;
    });
  };


  // Sao chép liên kết bài viết vào bộ nhớ tạm.
  const copyShareLink = async (topicId: string, event?: React.MouseEvent) => {
    if (event) event.stopPropagation();
    if (typeof window !== "undefined") {
      const url = `${window.location.origin}/forum?topicId=${encodeURIComponent(topicId)}`;
      try {
        await copyTextToClipboard(url);
        notify(t("Đã sao chép liên kết"));
      } catch {
        notify(t("Không thể sao chép liên kết."), "error");
      }
    }
  };

  /** Nạp bình luận gốc phân trang cùng các phản hồi trực tiếp của chủ đề đang mở. */
  const loadPostsPage = useCallback(
    async (topicId: string, targetPage: number, targetPageSize: number) => {
      const requestId = ++postsRequestId.current;
      try {
        const result = await apiRequest<
          (PaginatedResponse<ForumPost> & { totalPosts?: number }) | ForumPost[]
        >(`/forum/topics/${topicId}/posts/page?page=${targetPage}&pageSize=${targetPageSize}`, {
          roleCode: session.roleCode,
        });
        if (requestId !== postsRequestId.current) return;
        if (Array.isArray(result)) {
          setPosts(result);
          setTotalPostsCount(result.length);
          syncPostPage({ total: result.length, page: 1, totalPages: 1 });
        } else {
          const items = Array.isArray(result.items) ? result.items : [];
          setPosts(items);
          setTotalPostsCount(
            typeof result.totalPosts === "number" ? result.totalPosts : items.length,
          );
          syncPostPage(result);
        }
      } catch (error) {
        if (requestId === postsRequestId.current) {
          notify(error instanceof Error ? error.message : "Không tải được thảo luận.", "error");
        }
      }
    },
    [notify, session.roleCode, syncPostPage],
  );

  // Mở chi tiết một bài viết để đọc và bình luận.
  const choose = useCallback(
    async (topic: ForumTopic) => {
      setSelected(topic);
      setPosts([]);
      setTotalPostsCount(0);
      resetPostPage();
      setAttachmentIds([]);
      setMentionedUserIds([]);
      setReplyTo(null);
      setShowAttachDrawer(false);
      setShowMentionDrawer(false);
      await loadPostsPage(topic.id, 1, postPageSize);
    },
    [loadPostsPage, postPageSize, resetPostPage],
  );

  /** Chuyển trang danh sách bình luận gốc của chủ đề đang xem. */
  const handlePostPageChange = (nextPage: number) => {
    setPostPage(nextPage);
    if (selected) void loadPostsPage(selected.id, nextPage, postPageSize);
  };

  /** Đổi số bình luận gốc trên mỗi trang và quay về trang đầu. */
  const handlePostPageSizeChange = (nextSize: number) => {
    setPostPageSize(nextSize);
    if (selected) void loadPostsPage(selected.id, 1, nextSize);
  };

  /** Nạp danh sách lớp học để dựng bộ lọc và form đăng bài. */
  const loadClasses = useCallback(async () => {
    if (!allowed) return;
    const requestId = ++classesRequestId.current;
    try {
      const classData = await apiRequest<LearningClass[]>("/classes", { roleCode: session.roleCode });
      if (requestId !== classesRequestId.current) return;
      setClasses(classData);
      const requestedClassId = searchParams.get("classId");
      if (requestedClassId && classData.some((item) => item.id === requestedClassId)) {
        setForm((current) => ({ ...current, classId: requestedClassId }));
        setClassFilter(requestedClassId);
      }
    } catch {
      // Danh sách lớp học phụ trợ bộ lọc; giữ im lặng nếu tải chủ đề vẫn chạy độc lập.
    }
  }, [allowed, searchParams, session.roleCode]);

  // Nạp chủ đề thảo luận phân trang trực tiếp từ DB theo bộ lọc hiện tại.
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  const load = useCallback(async () => {
    if (!allowed) return;
    const requestId = ++forumRequestId.current;
    setLoading(true);
    try {
<<<<<<< HEAD
      const [topicData, classData, reportData] = await Promise.all([
        apiRequest<ForumTopic[]>("/forum/topics", { roleCode: session.roleCode }),
        apiRequest<LearningClass[]>("/classes", { roleCode: session.roleCode }),
        manager
          ? apiRequest<ContentReport[]>("/manager/forum/reports", { roleCode: session.roleCode })
          : canParticipate
            ? apiRequest<ContentReport[]>("/learner/content-reports", { roleCode: session.roleCode })
            : Promise.resolve([]),
      ]);
      setTopics(topicData);
      setClasses(classData);
      setReports(reportData);
      setSelected((current) => (current ? topicData.find((item) => item.id === current.id) ?? null : null));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không tải được diễn đàn.", "error");
=======
      const params = new URLSearchParams({
        page: String(topicPage),
        pageSize: String(topicPageSize),
      });
      if (classFilter) params.set("classId", classFilter);
      if (topicTab === "pinned") params.set("pinnedOnly", "true");
      if (topicTab === "mine") params.set("mineOnly", "true");
      const trimmedSearch = topicSearch.trim();
      if (trimmedSearch) params.set("query", trimmedSearch);

      const topicResult = await apiRequest<PaginatedResponse<ForumTopic> | ForumTopic[]>(
        `/forum/topics/page?${params.toString()}`,
        { roleCode: session.roleCode },
      );
      if (requestId !== forumRequestId.current) return;
      const topicItems = Array.isArray(topicResult)
        ? topicResult
        : Array.isArray(topicResult.items)
          ? topicResult.items
          : [];
      setTopics(topicItems);
      syncTopicPage(
        Array.isArray(topicResult)
          ? { total: topicItems.length, page: 1, totalPages: 1 }
          : topicResult,
      );

      const requestedTopicId = searchParams.get("topicId");
      if (requestedTopicId && autoOpenedTopicIdRef.current !== requestedTopicId) {
        const found = topicItems.find((t) => t.id === requestedTopicId);
        if (found) {
          autoOpenedTopicIdRef.current = requestedTopicId;
          void choose(found);
        }
      }
    } catch (error) {
      if (requestId === forumRequestId.current) {
        notify(error instanceof Error ? error.message : "Không tải được diễn đàn.", "error");
      }
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
    } finally {
      if (requestId === forumRequestId.current) setLoading(false);
    }
<<<<<<< HEAD
  }, [allowed, canParticipate, manager, notify, session.roleCode]);
=======
  }, [
    allowed,
    choose,
    classFilter,
    notify,
    searchParams,
    session.roleCode,
    syncTopicPage,
    topicPage,
    topicPageSize,
    topicSearch,
    topicTab,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadClasses(), 0);
    return () => window.clearTimeout(timer);
  }, [loadClasses]);
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

<<<<<<< HEAD
  /** Mở chủ đề: nạp toàn bộ bài viết và danh sách thành viên lớp để nhắc tên. */
  const choose = useCallback(async (topic: ForumTopic) => {
    setSelected(topic);
    setReplyTo(null);
    setAttachments([]);
    setMentions([]);
    setComposerTool("");
    try {
      const [postData, memberData] = await Promise.all([
        apiRequest<ForumPost[]>(`/forum/topics/${topic.id}/posts`, { roleCode: session.roleCode }),
        apiRequest<ForumMember[]>(`/forum/classes/${topic.classId}/members`, { roleCode: session.roleCode }),
      ]);
      setPosts(postData);
      setMembers(memberData);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không tải được thảo luận.", "error");
    }
  }, [notify, session.roleCode]);

  // Tự mở chủ đề đầu tiên của bộ lọc khi chưa chọn chủ đề nào (trừ khi đang mở từ liên kết).
  useEffect(() => {
    const first = filteredTopics[0];
    if (selected || !first || linkedTopicId || linkedPostId) return;
    const timer = window.setTimeout(() => void choose(first), 0);
    return () => window.clearTimeout(timer);
  }, [choose, filteredTopics, linkedPostId, linkedTopicId, selected]);

  /** Mở chủ đề theo mã nếu người dùng còn xem được. */
  const openTopicById = useCallback(async (topicId: string) => {
    const topic = topics.find((item) => item.id === topicId);
    if (!topic) {
      notify("Chủ đề không còn khả dụng hoặc bạn không có quyền xem.", "error");
      return;
    }
    setClassFilter("");
    await choose(topic);
  }, [choose, notify, topics]);

  // Thông báo trỏ tới chủ đề hoặc bài viết: mở đúng chủ đề chứa nó.
  useEffect(() => {
    const key = linkedTopicId || linkedPostId;
    if (loading || !key || handledLink.current === key) return;
    const timer = window.setTimeout(() => {
      handledLink.current = key;
      void (async () => {
        try {
          const topicId = linkedTopicId || (await apiRequest<{ topicId: string }>(`/forum/posts/${encodeURIComponent(linkedPostId)}/location`, { roleCode: session.roleCode })).topicId;
          await openTopicById(topicId);
        } catch (error) {
          notify(error instanceof Error ? error.message : "Không mở được bài viết.", "error");
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [linkedPostId, linkedTopicId, loading, notify, openTopicById, session.roleCode]);

  // Bài được liên kết có thể nằm ở trang sau của luồng: chuyển tới trang chứa bài gốc của nó.
  useEffect(() => {
    if (!linkedRootId || pagedLink.current === linkedPostId) return;
    const index = rootPosts.findIndex((item) => item.id === linkedRootId);
    if (index < 0) return;
    const timer = window.setTimeout(() => {
      pagedLink.current = linkedPostId;
      setPostPage(Math.floor(index / postPageSize) + 1);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [linkedPostId, linkedRootId, postPageSize, rootPosts, setPostPage]);

  useScrollToLinked(linkedPostId ? `post-${linkedPostId}` : undefined, Boolean(linkedRootId && postPageItems.some((item) => item.id === linkedRootId)));
  useScrollToLinked(linkedReportId ? `report-${linkedReportId}` : undefined, reports.some((item) => item.id === linkedReportId));

  /** Nạp lại bài viết của chủ đề đang mở và số trả lời ở danh sách. */
  const refreshThread = async () => {
    if (!selected) return;
    await choose(selected);
    await load();
  };

  /** Tạo chủ đề mới trong lớp đã chọn rồi mở ngay chủ đề đó. */
  const createTopic = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
=======
  useEffect(() => () => {
    postsRequestId.current += 1;
    forumRequestId.current += 1;
    classesRequestId.current += 1;
  }, []);

  // Quay lại màn hình Feed tổng quan.
  const backToFeed = () => {
    postsRequestId.current += 1;
    setSelected(null);
    setPosts([]);
    setReplyTo(null);
    setPost("");
  };

  // Tạo và xuất bản bài viết mới.
  const createTopic = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.classId) {
      notify("Vui lòng chọn lớp học để đăng bài.", "error");
      return;
    }
    if (!form.title.trim() || !form.body.trim()) {
      notify("Vui lòng nhập đầy đủ tiêu đề và nội dung.", "error");
      return;
    }
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
    try {
      const created = await apiRequest<ForumTopic>(`/${learner ? "learner" : "instructor"}/classes/${form.classId}/forum/topics`, {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({ ...form, classId: undefined, tags: form.tags.split(",").map((value) => value.trim()).filter(Boolean) }),
      });
<<<<<<< HEAD
      notify("Đã mở chủ đề thảo luận.");
      setOpen(false);
      setForm({ classId: form.classId, title: "", body: "", tags: "", isPinned: false });
=======
      notify("Đã đăng bài viết thành công.");
      setComposerOpen(false);
      setForm({ classId: "", title: "", body: "", tags: "", isPinned: false });
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
      await load();
      await choose(created);
    } catch (error) {
<<<<<<< HEAD
      notify(error instanceof Error ? error.message : "Không tạo được chủ đề.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  /** Đăng bài hoặc trả lời vào chủ đề đang mở. */
  const createPost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSubmitting(true);
=======
      notify(error instanceof Error ? error.message : "Không tạo được bài viết.", "error");
    }
  };

  // Gửi bình luận hoặc phản hồi vào bài viết chi tiết.
  const createPost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !post.trim()) return;
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
    try {
      await apiRequest(`/learner/forum/topics/${selected.id}/posts`, {
        method: "POST",
        roleCode: session.roleCode,
<<<<<<< HEAD
        body: JSON.stringify({ body: post, parentId: replyTo?.id, attachmentIds: attachments.map((file) => file.id), mentionedUserIds: mentions.map((member) => member.id) }),
      });
      setPost("");
      notify(replyTo ? "Đã gửi trả lời." : "Đã đăng bài.");
      await refreshThread();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không đăng được bài.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  /** Lưu nội dung đã sửa của chủ đề hoặc bài viết thuộc về mình. */
  const saveEdit = async (event: React.FormEvent) => {
=======
        body: JSON.stringify({
          body: post.trim(),
          parentId: replyTo?.id,
          attachmentIds,
          mentionedUserIds,
        }),
      });
      setPost("");
      setAttachmentIds([]);
      setMentionedUserIds([]);
      setReplyTo(null);
      setShowAttachDrawer(false);
      setShowMentionDrawer(false);
      notify(replyTo ? "Đã gửi phản hồi." : "Đã gửi bình luận.");
      await loadPostsPage(selected.id, postDisplayPage, postPageSize);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không gửi được bình luận.", "error");
    }
  };

  // Cập nhật nội dung bình luận đang chỉnh sửa.
  const updatePost = async (event: React.FormEvent) => {
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
    event.preventDefault();
    if (!editing) return;
    setSubmitting(true);
    try {
<<<<<<< HEAD
      if (editing.kind === "TOPIC")
        await apiRequest(`/forum/topics/${editing.id}`, { method: "PATCH", roleCode: session.roleCode, body: JSON.stringify({ title: editing.title, body: editing.body }) });
      else
        await apiRequest(`/learner/forum/posts/${editing.id}`, { method: "PATCH", roleCode: session.roleCode, body: JSON.stringify({ body: editing.body }) });
      setEditing(null);
      notify("Đã lưu chỉnh sửa.");
      await refreshThread();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không lưu được chỉnh sửa.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  /** Xóa bài viết của mình sau khi xác nhận; vị trí trong luồng vẫn được giữ. */
=======
      await apiRequest(`/learner/forum/posts/${editingPost.id}`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({ body: editBody }),
      });
      setEditingPost(null);
      setEditBody("");
      notify("Đã cập nhật bình luận.");
      await loadPostsPage(selected.id, postDisplayPage, postPageSize);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không sửa được bình luận.", "error");
    }
  };

  // Xóa bình luận khỏi bài viết.
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  const deletePost = async (item: ForumPost) => {
    if (!window.confirm("Xóa bài viết này?")) return;
    try {
<<<<<<< HEAD
      await apiRequest(`/learner/forum/posts/${item.id}/delete`, { method: "POST", roleCode: session.roleCode });
      notify("Đã xóa bài viết.");
      await refreshThread();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không xóa được bài viết.", "error");
    }
  };

  /** Xóa chủ đề của mình sau khi xác nhận. */
  const deleteTopic = async (topic: ForumTopic) => {
    if (!window.confirm(`Xóa chủ đề "${topic.title}"? Mọi bài viết trong chủ đề sẽ không còn hiển thị.`)) return;
    try {
      await apiRequest(`/forum/topics/${topic.id}/delete`, { method: "POST", roleCode: session.roleCode });
      notify("Đã xóa chủ đề.");
      setSelected(null);
      setPosts([]);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không xóa được chủ đề.", "error");
    }
  };

  /** Ghim, khóa hoặc ẩn chủ đề kèm lý do bắt buộc. */
=======
      await apiRequest(`/learner/forum/posts/${item.id}/delete`, {
        method: "POST",
        roleCode: session.roleCode,
      });
      notify("Đã xóa bình luận.");
      await loadPostsPage(selected.id, postDisplayPage, postPageSize);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không xóa được bình luận.", "error");
    }
  };

  // Ghim hoặc khóa chủ đề có ghi nhận audit log.
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  const moderateTopic = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !topicAction) return;
    try {
<<<<<<< HEAD
      const updated = await apiRequest<ForumTopic>(`/instructor/forum/topics/${selected.id}`, { method: "PATCH", roleCode: session.roleCode, body: JSON.stringify({ ...topicAction, label: undefined, reason: topicReason }) });
      setSelected((current) => (current ? { ...current, ...updated } : current));
      setTopics((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
      setTopicAction(null);
      setTopicReason("");
      notify("Đã cập nhật trạng thái chủ đề.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không điều phối được chủ đề.", "error");
    }
  };

  /** Ẩn bài vi phạm hoặc khôi phục bài đã ẩn, kèm lý do gửi cho tác giả. */
  const changePostVisibility = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!visibilityTarget) return;
    const { post: target, hidden } = visibilityTarget;
    try {
      await apiRequest(`/instructor/forum/posts/${target.id}/${hidden ? "hide" : "restore"}`, { method: "POST", roleCode: session.roleCode, body: JSON.stringify({ reason: visibilityReason }) });
      setVisibilityTarget(null);
      setVisibilityReason("");
      notify(hidden ? "Đã ẩn bài viết." : "Đã khôi phục bài viết.");
      await refreshThread();
    } catch (error) {
      notify(error instanceof Error ? error.message : hidden ? "Không ẩn được bài viết." : "Không khôi phục được bài viết.", "error");
    }
  };

  /** Hồ sơ người dùng hiện tại có thể nhận ("claim"), đang giữ ("open") hay không được xử lý. */
  const reportAction = (item: ContentReport): "claim" | "open" | null => {
    if (item.escalationLevel > 0 && !admin) return null;
    if (item.status === "IN_REVIEW") return !item.assignedToId ? "claim" : item.assignedToId === session.user.id ? "open" : null;
    return ["OPEN", "ESCALATED"].includes(item.status) ? "claim" : null;
  };

  /** Gửi báo cáo chủ đề hoặc bài viết vào hàng đợi kiểm duyệt. */
  const report = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reportTarget) return;
    try {
      await apiRequest("/learner/content-reports", {
        method: "POST",
        roleCode: session.roleCode,
        body: JSON.stringify({ targetType: reportTarget.type, targetId: reportTarget.id, reason: reportForm.reason, details: reportForm.details }),
      });
      notify("Đã gửi báo cáo tới quản lý.");
      setReportTarget(null);
      setReportForm({ reason: "Nội dung không phù hợp", details: "" });
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không gửi được báo cáo.", "error");
    }
  };

  /** Nhận xử lý báo cáo và nạp ngữ cảnh nội dung bị báo cáo. */
  const openModeration = async (item: ContentReport) => {
    try {
      setSubmitting(true);
      const needsClaim = reportAction(item) === "claim";
      const claimed = needsClaim
        ? await apiRequest<ContentReport>(`/manager/forum/reports/${item.id}/claim`, { method: "POST", roleCode: session.roleCode })
        : item;
      const context = await apiRequest<ModerationContext>(`/manager/forum/reports/${item.id}/context`, { roleCode: session.roleCode });
      setModerationTarget(claimed);
      setModerationContext(context);
      setModerationForm({ action: "HIDE_CONTENT", resolution: "" });
      if (needsClaim) await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không mở được hồ sơ kiểm duyệt.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  /** Kết luận báo cáo bằng biện pháp xử lý được chọn. */
  const resolve = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!moderationTarget) return;
    try {
      setSubmitting(true);
      await apiRequest(`/manager/forum/reports/${moderationTarget.id}/resolve`, { method: "POST", roleCode: session.roleCode, body: JSON.stringify(moderationForm) });
      notify(moderationForm.action === "ESCALATE_ADMIN" ? "Đã chuyển hồ sơ tới quản trị hệ thống." : "Đã lưu kết quả kiểm duyệt và gửi thông báo.");
      setModerationTarget(null);
      setModerationContext(null);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không xử lý được báo cáo.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  /** Gửi kháng nghị đối với kết quả xử lý báo cáo. */
  const appeal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!appealTarget) return;
    try {
      setSubmitting(true);
      await apiRequest(`/learner/content-reports/${appealTarget.id}/appeal`, { method: "POST", roleCode: session.roleCode, body: JSON.stringify({ reason: appealReason }) });
      notify("Đã gửi kháng nghị để quản lý rà soát lại.");
      setAppealTarget(null);
      setAppealReason("");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không gửi được kháng nghị.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  /** Vẽ một bài cùng các trả lời của nó, thụt vào theo cấp. */
  const renderPost = (item: ForumPost, depth: number): React.ReactNode => {
    const removed = Boolean(item.deletedAt) || item.status === "HIDDEN";
    const mine = item.authorId === session.user.id;
    const canAct = !removed && !selected?.isLocked && selected?.status === "VISIBLE";
    return (
      <div className={depth ? "ml-4 border-l-2 border-[var(--rule)] pl-4 sm:ml-6" : "border-b border-[var(--rule)] last:border-b-0"} key={item.id}>
        <article className="rounded-lg py-3" id={`post-${item.id}`}>
          <AuthorLine edited={Boolean(item.editedAt)} isInstructor={item.authorIsInstructor} name={item.authorName ?? item.authorId} time={item.createdAt} />
          {removed ? (
            <>
              <p className="mt-1 text-sm italic text-[var(--ink-muted)]">{item.deletedAt ? "Bài viết đã bị xóa." : "Bài viết đã bị ẩn."}</p>
              {item.hiddenBody !== undefined ? (
                <>
                  <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-[var(--surface-muted)] p-2 text-sm text-[var(--ink-soft)]">{item.hiddenBody}</p>
                  <button className="action-link mt-1" onClick={() => setVisibilityTarget({ post: item, hidden: false })} type="button"><Eye size={12} />Khôi phục</button>
                </>
              ) : null}
            </>
          ) : (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{item.body}</p>
          )}
          {!removed && item.mentionedUsers?.length ? (
            <p className="mt-1 text-xs font-bold text-violet-700">{item.mentionedUsers.map((user) => `@${user.displayName}`).join(" ")}</p>
          ) : null}
          {!removed && item.attachments?.length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {item.attachments.map((file) => (
                <Link className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-bold text-sky-700" href={`/materials?materialId=${encodeURIComponent(file.id)}`} key={file.id}>
                  <Paperclip size={12} />{file.name}
                </Link>
              ))}
            </div>
          ) : null}
          {!removed ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {canParticipate && canAct && depth < MAX_REPLY_DEPTH ? <button className="action-link" onClick={() => setReplyTo(item)} type="button"><Reply size={12} />Trả lời</button> : null}
              {mine && canParticipate && canAct ? (
                <>
                  <button className="action-link" onClick={() => setEditing({ kind: "POST", id: item.id, title: "", body: item.body })} type="button"><Pencil size={12} />Sửa</button>
                  <button className="action-link text-rose-700" onClick={() => void deletePost(item)} type="button"><Trash2 size={12} />Xóa</button>
                </>
              ) : null}
              {canModerate ? <button className="action-link text-rose-700" onClick={() => setVisibilityTarget({ post: item, hidden: true })} type="button"><EyeOff size={12} />Ẩn</button> : null}
              {learner && !mine ? <button className="action-link" onClick={() => setReportTarget({ type: "POST", id: item.id, label: item.body.slice(0, 80) })} type="button"><Flag size={12} />Báo cáo</button> : null}
            </div>
          ) : null}
        </article>
        {(repliesByParent.get(item.id) ?? []).map((child) => renderPost(child, depth + 1))}
      </div>
    );
  };

  if (!allowed) return <AccessDenied />;
  const selectedMine = selected?.authorId === session.user.id;
  const composerOpen = Boolean(selected && canParticipate && !selected.isLocked && selected.status === "VISIBLE");
=======
      const updated = await apiRequest<ForumTopic>(`/instructor/forum/topics/${selected.id}`, {
        method: "PATCH",
        roleCode: session.roleCode,
        body: JSON.stringify({ ...topicAction, label: undefined, reason: topicReason }),
      });
      setSelected(updated);
      setTopics((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setTopicAction(null);
      setTopicReason("");
      notify("Đã cập nhật trạng thái bài viết.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không điều phối được bài viết.", "error");
    }
  };

  // Phân chia bình luận gốc và các phản hồi lồng nhau.
  const { rootPosts, repliesByParent } = useMemo(() => {
    const roots: ForumPost[] = [];
    const replies = new Map<string, ForumPost[]>();
    for (const p of posts) {
      if (p.parentId) {
        const list = replies.get(p.parentId) ?? [];
        list.push(p);
        replies.set(p.parentId, list);
      } else {
        roots.push(p);
      }
    }
    return { rootPosts: roots, repliesByParent: replies };
  }, [posts]);

  const selectedClass = classes.find((c) => c.id === selected?.classId);
  const classMembers = useMemo(() => {
    if (!selectedClass) return [];
    const members = [...(selectedClass.learnerIds ?? []), ...(selectedClass.instructorIds ?? [])];
    return Array.from(new Set(members)).filter((id) => id !== session.user.id);
  }, [selectedClass, session.user.id]);

  if (!allowed) return <AccessDenied />;

>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
  return (
    <div className="mx-auto max-w-4xl px-4 py-4 sm:px-6 md:py-5 space-y-4">
      {/* Tiêu đề trang chính */}
      <PageHeader
        title="Diễn đàn trao đổi"
<<<<<<< HEAD
        description="Thảo luận theo lớp, trả lời theo luồng và điều phối nội dung."
        actions={canParticipate ? (
          <Button onClick={() => { setForm((current) => ({ ...current, classId: current.classId || classFilter })); setOpen(true); }} type="button">
            <Plus size={17} />Mở chủ đề
          </Button>
        ) : undefined}
      />
      {manager && reports.length ? (
        <section className="mb-7">
          <h2 className="mb-3 text-lg font-extrabold tracking-tight text-rose-700">Báo cáo cần xử lý</h2>
          <div className="divide-y divide-rose-200 border-y border-rose-200 bg-rose-50">
            {reports.map((item) => {
              const action = reportAction(item);
              return (
                <div className="flex items-center justify-between gap-4 p-4" id={`report-${item.id}`} key={item.id}>
                  <div>
                    <p className="text-sm font-bold">{item.targetType === "TOPIC" ? "Chủ đề" : "Bài viết"} · {item.reason}{item.appealedAt && item.status === "IN_REVIEW" ? " · có kháng nghị" : ""}</p>
                    <p className="text-xs text-slate-500">{item.details}</p>
                  </div>
                  {action ? (
                    <Button disabled={submitting} onClick={() => void openModeration(item)} type="button" variant="secondary">
                      <Eye size={15} /> {action === "claim" ? "Nhận xử lý" : "Mở hồ sơ"}
                    </Button>
                  ) : (
                    <StatusBadge status={item.status} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
      {canParticipate && reports.length ? (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-extrabold">Báo cáo và kiểm duyệt liên quan tới bạn</h2>
          <div className="divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
            {reports.map((item) => {
              const asAuthor = item.viewerRole === "AUTHOR";
              // Nội dung bị ẩn: tác giả kháng nghị; báo cáo bị bác: người báo cáo kháng nghị.
              const canAppeal = !item.appealedAt && (asAuthor ? item.status === "RESOLVED" : item.status === "REJECTED");
              return (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg py-3 text-sm" id={`report-${item.id}`} key={item.id}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      <Flag size={13} className="text-rose-600" />
                      {asAuthor ? "Nội dung của bạn bị báo cáo" : "Báo cáo của bạn"}
                      <StatusBadge status={item.status} />
                    </p>
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">{item.targetType === "TOPIC" ? "Chủ đề" : "Bài viết trong chủ đề"}: {item.targetTitle ?? "—"} · Lý do báo cáo: {item.reason}</p>
                    {item.resolution && ["RESOLVED", "REJECTED"].includes(item.status) ? <p className="mt-1 text-xs text-[var(--ink-soft)]">Kết luận: {item.resolution}</p> : null}
                    {item.appealedAt ? <p className="mt-1 text-xs text-amber-700">Đã kháng nghị: {item.appealReason}</p> : null}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {item.topicId ? <Button className="px-3 text-xs" onClick={() => void openTopicById(item.topicId ?? "")} type="button" variant="ghost">Xem</Button> : null}
                    {canAppeal ? <Button className="px-3 text-xs" onClick={() => setAppealTarget(item)} type="button" variant="ghost">Kháng nghị</Button> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
      <SectionState loading={loading} empty={topics.length === 0}>
        <div className="grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
          <div className="min-w-0">
            <div className="mb-3 grid gap-2 sm:grid-cols-2">
              <select aria-label="Lọc theo lớp" className={inputClass} value={classFilter} onChange={(event) => { setClassFilter(event.target.value); topicPagination.setPage(1); }}>
                <option value="">Tất cả lớp</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}
              </select>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" size={16} />
                <input aria-label="Tìm chủ đề" className={`${inputClass} pl-9`} placeholder="Tìm chủ đề…" value={topicQuery} onChange={(event) => { setTopicQuery(event.target.value); topicPagination.setPage(1); }} />
              </div>
            </div>
            <div className="overflow-hidden border-y border-[var(--rule-strong)] bg-[var(--surface)]/65">
              {topicPagination.pageItems.length ? topicPagination.pageItems.map((topic) => (
                <button
                  aria-pressed={selected?.id === topic.id}
                  className={`block w-full border-b border-[var(--rule)] p-4 text-left last:border-b-0 ${selected?.id === topic.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-muted)]"}`}
                  key={topic.id}
                  onClick={() => void choose(topic)}
                  type="button"
                >
                  <span className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-700">
                    {topic.isPinned ? <Pin size={13} /> : <MessageCircle size={13} />}
                    {classes.find((item) => item.id === topic.classId)?.code ?? "Lớp học"}
                    {topic.isLocked ? <Lock className="text-[var(--ink-muted)]" size={13} /> : null}
                    {topic.status === "HIDDEN" ? <StatusBadge status="HIDDEN" /> : null}
                  </span>
                  <span className="mt-1.5 block font-heading text-base font-extrabold leading-snug">{topic.title}</span>
                  <span className="mt-1 block text-xs text-[var(--ink-muted)]">
                    {topic.authorName ?? topic.authorId} · {topic.replyCount ?? 0} trả lời · {formatTime(topic.lastActivityAt ?? topic.createdAt)}
                  </span>
                </button>
              )) : <p className="p-6 text-center text-sm text-[var(--ink-muted)]">Không có chủ đề phù hợp.</p>}
              <Pagination className="mx-4 mb-4" itemLabel="chủ đề" onPageChange={topicPagination.setPage} onPageSizeChange={topicPagination.setPageSize} page={topicPagination.page} pageSize={topicPagination.pageSize} totalItems={topicPagination.totalItems} />
            </div>
          </div>
          <section className="min-h-80 min-w-0 border-y border-[var(--rule-strong)] bg-[var(--surface)]/65 p-5">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-700">
                  {selectedClass ? <span>{selectedClass.code} — {selectedClass.name}</span> : null}
                  {selected.isPinned ? <span className="inline-flex items-center gap-1"><Pin size={13} />Đã ghim</span> : null}
                  {selected.isLocked ? <StatusBadge status="LOCKED" /> : null}
                  {selected.status === "HIDDEN" ? <StatusBadge status="HIDDEN" /> : null}
                </div>
                <h2 className="mt-2 font-heading text-xl font-extrabold">{selected.title}</h2>
                <div className="mt-2">
                  <AuthorLine edited={Boolean(selected.editedAt)} isInstructor={selected.authorIsInstructor} name={selected.authorName ?? selected.authorId} time={selected.createdAt} />
                </div>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--ink)]">{selected.body}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {selectedMine && canParticipate && !selected.isLocked ? (
                    <>
                      <Button className="px-3 text-xs" onClick={() => setEditing({ kind: "TOPIC", id: selected.id, title: selected.title, body: selected.body })} type="button" variant="ghost"><Pencil size={14} />Sửa</Button>
                      <Button className="px-3 text-xs" onClick={() => void deleteTopic(selected)} type="button" variant="ghost"><Trash2 size={14} />Xóa</Button>
                    </>
                  ) : null}
                  {canModerate ? (
                    <>
                      <Button className="px-3 text-xs" onClick={() => setTopicAction({ isPinned: !selected.isPinned, label: selected.isPinned ? "Bỏ ghim chủ đề" : "Ghim chủ đề" })} type="button" variant="ghost"><Pin size={14} />{selected.isPinned ? "Bỏ ghim" : "Ghim"}</Button>
                      <Button className="px-3 text-xs" onClick={() => setTopicAction({ isLocked: !selected.isLocked, label: selected.isLocked ? "Mở khóa chủ đề" : "Khóa chủ đề" })} type="button" variant="ghost">{selected.isLocked ? <Unlock size={14} /> : <Lock size={14} />}{selected.isLocked ? "Mở khóa" : "Khóa"}</Button>
                      <Button className="px-3 text-xs" onClick={() => setTopicAction({ isHidden: selected.status === "VISIBLE", label: selected.status === "VISIBLE" ? "Ẩn chủ đề" : "Hiện lại chủ đề" })} type="button" variant="ghost">{selected.status === "VISIBLE" ? <EyeOff size={14} /> : <Eye size={14} />}{selected.status === "VISIBLE" ? "Ẩn" : "Hiện lại"}</Button>
                    </>
                  ) : null}
                  {learner && !selectedMine ? <Button className="px-3 text-xs" onClick={() => setReportTarget({ type: "TOPIC", id: selected.id, label: selected.title })} type="button" variant="ghost"><Flag size={14} />Báo cáo</Button> : null}
                </div>
                <h3 className="mt-6 border-b border-[var(--rule-strong)] pb-2 text-sm font-extrabold">{posts.filter((item) => !item.deletedAt && item.status === "VISIBLE").length} trả lời</h3>
                {rootPosts.length ? (
                  <div>{postPagination.pageItems.map((item) => renderPost(item, 0))}</div>
                ) : (
                  <p className="py-6 text-sm text-[var(--ink-muted)]">Chưa có bài viết nào. Hãy mở đầu cuộc thảo luận.</p>
                )}
                <Pagination itemLabel="bài viết" onPageChange={postPagination.setPage} onPageSizeChange={postPagination.setPageSize} page={postPagination.page} pageSize={postPagination.pageSize} totalItems={postPagination.totalItems} />
                {composerOpen ? (
                  <form className="mt-5 border-t border-[var(--rule)] pt-4" onSubmit={(event) => void createPost(event)}>
                    {replyTo ? (
                      <div className="mb-2 flex items-center justify-between gap-3 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">
                        <span className="truncate">Đang trả lời {replyTo.authorName ?? replyTo.authorId}: {replyTo.body.slice(0, 60)}</span>
                        <button className="action-link" onClick={() => setReplyTo(null)} type="button">Hủy</button>
                      </div>
                    ) : null}
                    <textarea aria-label="Nội dung bài viết" className={inputClass} maxLength={5000} minLength={2} placeholder={replyTo ? "Viết câu trả lời…" : "Viết bài trong chủ đề…"} required rows={3} value={post} onChange={(event) => setPost(event.target.value)} />
                    {mentions.length || attachments.length ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {mentions.map((member) => (
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700" key={member.id}>
                            @{member.displayName}
                            <button aria-label={`Bỏ nhắc ${member.displayName}`} onClick={() => setMentions((current) => current.filter((item) => item.id !== member.id))} type="button"><X size={12} /></button>
                          </span>
                        ))}
                        {attachments.map((file) => (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700" key={file.id}>
                            <Paperclip size={12} />{file.name}
                            <button aria-label={`Bỏ đính kèm ${file.name}`} onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))} type="button"><X size={12} /></button>
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {composerTool === "mention" ? (
                      <div className="mt-2">
                        <SearchableSelect
                          aria-label="Chọn người để nhắc tên"
                          onChange={(value) => {
                            const member = members.find((item) => item.id === value);
                            if (member) setMentions((current) => [...current, member].slice(0, 10));
                          }}
                          options={members.filter((member) => member.id !== session.user.id && !mentions.some((item) => item.id === member.id)).map((member) => ({ value: member.id, label: member.displayName, description: member.isInstructor ? "Giảng viên" : "Học viên" }))}
                          placeholder="Gõ tên thành viên lớp…"
                          value=""
                        />
                      </div>
                    ) : null}
                    {composerTool === "attach" ? (
                      <div className="mt-2">
                        <input aria-label="Tìm học liệu để đính kèm" className={inputClass} placeholder="Gõ tên học liệu…" value={materialSearch.query} onChange={(event) => materialSearch.setQuery(event.target.value)} />
                        <div className="mt-2 flex flex-wrap gap-2">
                          {attachableMaterials.slice(0, 8).map((material) => (
                            <button className="inline-flex items-center gap-1 rounded-full border border-[var(--rule)] px-2.5 py-1 text-xs font-bold hover:bg-[var(--surface-muted)]" key={material.id} onClick={() => setAttachments((current) => [...current, { id: material.id, name: material.name }].slice(0, 5))} type="button">
                              <Plus size={12} />{material.name}
                            </button>
                          ))}
                          {!attachableMaterials.length ? <p className="text-xs text-[var(--ink-muted)]">Không tìm thấy học liệu phù hợp.</p> : null}
                        </div>
                      </div>
                    ) : null}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        <Button onClick={() => setComposerTool((current) => (current === "mention" ? "" : "mention"))} type="button" variant="ghost"><AtSign size={14} />Nhắc tên</Button>
                        <Button onClick={() => setComposerTool((current) => (current === "attach" ? "" : "attach"))} type="button" variant="ghost"><Paperclip size={14} />Đính kèm học liệu</Button>
                      </div>
                      <Button disabled={submitting || post.trim().length < 2} loading={submitting} type="submit"><Send size={15} />{replyTo ? "Gửi trả lời" : "Đăng bài"}</Button>
                    </div>
                  </form>
                ) : canParticipate ? (
                  <p className="mt-5 border-t border-[var(--rule)] pt-4 text-sm text-[var(--ink-muted)]">
                    {selected.isLocked ? "Chủ đề đã khóa, không thể đăng bài mới." : "Chủ đề đang bị ẩn nên không thể đăng bài."}
                  </p>
=======
        description="Thảo luận theo lớp, trao đổi bài học theo luồng."
        actions={
          <div className="flex flex-wrap items-center gap-2">

            {!selected && (instructor || learner) ? (
              <Button onClick={() => setComposerOpen(true)} className="h-9.5 text-xs sm:text-sm">
                <Plus size={16} />
                {t("Đăng bài")}
              </Button>
            ) : null}
          </div>
        }
      />

      {/* CHẾ ĐỘ 1: XEM CHI TIẾT BÀI VIẾT & CÁC BÌNH LUẬN (THREAD VIEW GIỐNG X / FACEBOOK) */}
      {selected ? (
        <div className="space-y-6">
          {/* Nút quay lại dòng tin tổng quan */}
          <button
            onClick={backToFeed}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-sky-600 hover:text-sky-700 dark:text-sky-400 transition-colors cursor-pointer group"
            type="button"
          >
            <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
            <span>{t("Quay lại danh sách bài viết")}</span>
          </button>

          {/* Thẻ bài viết chính (Focus Card) */}
          <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs space-y-4">
            {/* Header bài viết */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`grid size-11 place-items-center rounded-full text-sm font-bold shadow-2xs ${getAvatarPalette(
                    selected.authorId,
                  )}`}
                >
                  {getInitials(formatAuthorName(selected.authorId, session.user.id, session.user.name))}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100">
                      {formatAuthorName(selected.authorId, session.user.id, session.user.name)}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/60 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      {selectedClass ? `${selectedClass.code} · ${selectedClass.name}` : "Lớp học"}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {formatRelativeTime(selected.createdAt, isEn)}
                  </span>
                </div>
              </div>

              {/* Badges & Actions */}
              <div className="flex items-center gap-1.5">
                {selected.isPinned ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                    <Pin size={11} /> {t("Bài ghim")}
                  </span>
                ) : null}
                {selected.isLocked ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-400">
                    <Lock size={11} /> {t("Chủ đề đã bị khóa bình luận")}
                  </span>
                ) : null}

                {/* Quản lý chủ đề */}
                {instructor || manager ? (
                  <div className="flex items-center gap-1 ml-1">
                    <button
                      className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      onClick={() =>
                        setTopicAction({
                          isPinned: !selected.isPinned,
                          label: selected.isPinned ? "Bỏ ghim" : "Ghim bài",
                        })
                      }
                      title={selected.isPinned ? "Bỏ ghim bài" : "Ghim lên đầu diễn đàn"}
                      type="button"
                    >
                      <Pin size={15} className={selected.isPinned ? "text-amber-500 fill-amber-500" : ""} />
                    </button>
                    <button
                      className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      onClick={() =>
                        setTopicAction({
                          isLocked: !selected.isLocked,
                          label: selected.isLocked ? "Mở khóa bình luận" : "Khóa bình luận",
                        })
                      }
                      title={selected.isLocked ? "Mở khóa thảo luận" : "Khóa thảo luận"}
                      type="button"
                    >
                      {selected.isLocked ? <Unlock size={15} /> : <Lock size={15} />}
                    </button>
                  </div>
                ) : null}

              </div>
            </div>

            {/* Tiêu đề & Nội dung đầy đủ */}
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {selected.title}
              </h2>
              <div className="mt-3 text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
                {selected.body}
              </div>
            </div>

            {/* Tags bài viết */}
            {selected.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {selected.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center rounded-lg bg-sky-50 dark:bg-sky-950/50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Thanh tương tác dưới bài viết chi tiết */}
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
              <div className="flex items-center gap-4">

                <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-sky-600 dark:text-sky-400">
                  <MessageCircle size={16} />
                  <span>
                    {posts.length} {t("bình luận")}
                  </span>
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => copyShareLink(selected.id, e)}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-500 hover:text-sky-600 dark:text-slate-400 transition-colors cursor-pointer"
              >
                <Share2 size={15} />
                <span>{t("Chia sẻ")}</span>
              </button>
            </div>
          </article>

          {/* KHUNG SOẠN BÌNH LUẬN (COMMENT COMPOSER) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 shadow-xs space-y-3">
            {replyTo ? (
              <div className="flex items-center justify-between rounded-lg bg-sky-50 dark:bg-sky-950/50 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 border border-sky-100 dark:border-sky-900/40">
                <span className="flex items-center gap-1.5">
                  <CornerDownRight size={13} />
                  {t("Đang trả lời")} @{formatAuthorName(replyTo.authorId, session.user.id, session.user.name)}
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X size={14} />
                </button>
              </div>
            ) : null}

            {selected.isLocked ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs sm:text-sm font-semibold text-slate-500">
                <Lock size={15} />
                <span>{t("Chủ đề đã bị khóa bình luận")}</span>
              </div>
            ) : (
              <form onSubmit={createPost} className="space-y-3">
                <div className="flex gap-3">
                  <div
                    className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ${getAvatarPalette(
                      session.user.id,
                    )}`}
                  >
                    {getInitials(session.user.name)}
                  </div>
                  <div className="flex-1">
                    <textarea
                      rows={replyTo ? 2 : 3}
                      className={`${inputClass} resize-y text-xs sm:text-sm`}
                      placeholder={
                        replyTo
                          ? `Viết phản hồi cho @${formatAuthorName(replyTo.authorId, session.user.id, session.user.name)}…`
                          : t("Viết bình luận của bạn...")
                      }
                      value={post}
                      onChange={(e) => setPost(e.target.value)}
                    />
                  </div>
                </div>

                {/* Toolbar đính kèm & submit */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    {materials.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowAttachDrawer(!showAttachDrawer)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          attachmentIds.length
                            ? "bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300"
                            : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <Paperclip size={13} />
                        <span>Học liệu ({attachmentIds.length})</span>
                      </button>
                    ) : null}

                    {classMembers.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowMentionDrawer(!showMentionDrawer)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          mentionedUserIds.length
                            ? "bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300"
                            : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <AtSign size={13} />
                        <span>Nhắc tên ({mentionedUserIds.length})</span>
                      </button>
                    ) : null}
                  </div>

                  <Button type="submit" disabled={!post.trim()} className="h-8.5 text-xs font-semibold">
                    <Send size={13} />
                    {replyTo ? "Trả lời" : t("Gửi bình luận")}
                  </Button>
                </div>

                {/* Chọn thành viên lớp được nhắc tên; máy chủ chỉ nhận thành viên đang thuộc lớp và gửi thông báo cho họ. */}
                {showMentionDrawer && classMembers.length > 0 ? (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 max-h-40 overflow-y-auto space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-500 uppercase">Chọn thành viên được nhắc:</p>
                    {classMembers.map((memberId) => (
                      <label key={memberId} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={mentionedUserIds.includes(memberId)}
                          onChange={() => {
                            setMentionedUserIds((prev) =>
                              prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId].slice(0, 10),
                            );
                          }}
                          className="rounded text-sky-600"
                        />
                        <span className="truncate">{formatAuthorName(memberId, session.user.id, session.user.name)}</span>
                      </label>
                    ))}
                  </div>
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
                ) : null}

                {/* Danh sách đính kèm học liệu nhanh */}
                {showAttachDrawer && materials.length > 0 ? (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 max-h-40 overflow-y-auto space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-500 uppercase">Chọn tài liệu đính kèm:</p>
                    {materials.map((mat) => (
                      <label key={mat.id} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={attachmentIds.includes(mat.id)}
                          onChange={() => {
                            setAttachmentIds((prev) =>
                              prev.includes(mat.id) ? prev.filter((id) => id !== mat.id) : [...prev, mat.id],
                            );
                          }}
                          className="rounded text-sky-600"
                        />
                        <span className="truncate">{mat.name}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </form>
            )}
          </div>

          {/* DÒNG THẢO LUẬN / BÌNH LUẬN (THREAD TIMELINE) */}
          <section aria-label="Bình luận thảo luận" className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t("Bình luận")} ({totalPostsCount})
              </h2>
            </div>

            {rootPosts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-8 text-center space-y-2">
                <MessageSquare className="mx-auto text-slate-300 dark:text-slate-700" size={32} />
                <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
                  {t("Chưa có bình luận nào. Hãy là người đầu tiên tham gia thảo luận!")}
                </p>
              </div>
            ) : (
<<<<<<< HEAD
              <div className="grid h-full min-h-64 place-items-center text-center text-sm text-slate-400">Chọn một chủ đề để đọc thảo luận.</div>
=======
              <div className="space-y-4">
                {rootPosts.map((root) => {
                  const replies = repliesByParent.get(root.id) ?? [];
                  const isAuthor = root.authorId === session.user.id;
                  const isEditing = editingPost?.id === root.id;

                  return (
                    <div
                      key={root.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 shadow-2xs space-y-3"
                    >
                      {/* Comment Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`grid size-8 place-items-center rounded-full text-xs font-bold ${getAvatarPalette(
                              root.authorId,
                            )}`}
                          >
                            {getInitials(formatAuthorName(root.authorId, session.user.id, session.user.name))}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                                {formatAuthorName(root.authorId, session.user.id, session.user.name)}
                              </span>
                              {root.authorId === selected.authorId ? (
                                <span className="inline-flex rounded bg-sky-50 dark:bg-sky-950 px-1.5 py-0.2 text-[9px] font-bold text-sky-700 dark:text-sky-300">
                                  Tác giả bài viết
                                </span>
                              ) : null}
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {formatRelativeTime(root.createdAt, isEn)}
                            </span>
                          </div>
                        </div>

                        {/* Mod/Author Actions */}
                        <div className="flex items-center gap-1">
                          {!selected.isLocked ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTo(root);
                                window.scrollTo({ top: 400, behavior: "smooth" });
                              }}
                              className="px-2 py-1 text-xs font-semibold text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                            >
                              Trả lời
                            </button>
                          ) : null}

                          {isAuthor ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPost(root);
                                  setEditBody(root.body);
                                }}
                                className="p-1 text-slate-400 hover:text-sky-600 rounded"
                                title="Sửa bình luận"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deletePost(root)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                title="Xóa bình luận"
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          ) : null}

                        </div>
                      </div>

                      {/* Comment Body or Edit form */}
                      {isEditing ? (
                        <form onSubmit={updatePost} className="space-y-2 pt-1">
                          <textarea
                            rows={3}
                            className={`${inputClass} text-xs sm:text-sm`}
                            value={editBody}
                            onChange={(e) => setEditBody(e.target.value)}
                          />
                          <div className="flex gap-2 justify-end">
                            <Button
                              variant="ghost"
                              onClick={() => setEditingPost(null)}
                              className="h-8 text-xs"
                            >
                              Hủy
                            </Button>
                            <Button type="submit" className="h-8 text-xs font-semibold">
                              Lưu thay đổi
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line pl-10">
                          {root.body}
                        </p>
                      )}

                      {/* Phản hồi lồng nhau (Replies thread) */}
                      {replies.length > 0 ? (
                        <div className="ml-6 pl-4 border-l-2 border-sky-100 dark:border-slate-800 space-y-3 pt-2">
                          {replies.map((reply) => {
                            const isReplyAuthor = reply.authorId === session.user.id;
                            return (
                              <div key={reply.id} className="space-y-1.5 bg-slate-50/50 dark:bg-slate-800/30 p-2.5 rounded-xl">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <div
                                      className={`grid size-6 place-items-center rounded-full text-[10px] font-bold ${getAvatarPalette(
                                        reply.authorId,
                                      )}`}
                                    >
                                      {getInitials(formatAuthorName(reply.authorId, session.user.id, session.user.name))}
                                    </div>
                                    <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
                                      {formatAuthorName(reply.authorId, session.user.id, session.user.name)}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {formatRelativeTime(reply.createdAt, isEn)}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    {isReplyAuthor ? (
                                      <button
                                        type="button"
                                        onClick={() => void deletePost(reply)}
                                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                        title="Xóa phản hồi"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    ) : null}

                                  </div>
                                </div>
                                <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line pl-8">
                                  {reply.body}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
            )}

            <Pagination
              className="mt-4"
              itemLabel="bình luận gốc"
              onPageChange={handlePostPageChange}
              onPageSizeChange={handlePostPageSizeChange}
              page={postDisplayPage}
              pageSize={postPageSize}
              totalItems={postRootTotal}
            />
          </section>
        </div>
<<<<<<< HEAD
      </SectionState>
      <Modal open={open} onClose={() => setOpen(false)} title="Mở chủ đề">
        <form className="space-y-4" onSubmit={(event) => void createTopic(event)}>
          <Field label="Lớp học">
            <SearchableSelect aria-label="Tìm và chọn lớp mở chủ đề" onChange={(value) => setForm({ ...form, classId: value })} options={classes.map((item) => ({ value: item.id, label: `${item.code} — ${item.name}`, description: item.term, keywords: item.id }))} placeholder="Gõ mã hoặc tên lớp để lọc…" value={form.classId} />
          </Field>
          <Field label="Tiêu đề"><input className={inputClass} maxLength={255} minLength={3} required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field>
          <Field label="Nội dung"><textarea className={inputClass} minLength={5} required rows={5} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} /></Field>
          <Field label="Thẻ — ngăn cách bằng dấu phẩy"><input className={inputClass} value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} /></Field>
          {instructor ? (
            <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
              <input checked={form.isPinned} className="size-5 accent-sky-600" onChange={(event) => setForm({ ...form, isPinned: event.target.checked })} type="checkbox" />
              Ghim chủ đề
            </label>
          ) : null}
          <Button disabled={!form.classId || submitting} loading={submitting} type="submit">Tạo chủ đề</Button>
        </form>
      </Modal>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.kind === "TOPIC" ? "Sửa chủ đề" : "Sửa bài viết"}>
        {editing ? (
          <form className="space-y-4" onSubmit={(event) => void saveEdit(event)}>
            {editing.kind === "TOPIC" ? <Field label="Tiêu đề"><input className={inputClass} maxLength={255} minLength={3} required value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} /></Field> : null}
            <Field label="Nội dung"><textarea className={inputClass} minLength={editing.kind === "TOPIC" ? 5 : 2} required rows={5} value={editing.body} onChange={(event) => setEditing({ ...editing, body: event.target.value })} /></Field>
            <Button loading={submitting} type="submit"><Pencil size={14} />Lưu chỉnh sửa</Button>
          </form>
        ) : null}
      </Modal>
      <Modal open={Boolean(reportTarget)} onClose={() => setReportTarget(null)} title={reportTarget?.type === "POST" ? "Báo cáo bài viết" : "Báo cáo chủ đề"} description={reportTarget?.label}>
        <form className="space-y-4" onSubmit={(event) => void report(event)}>
          <Field label="Lý do"><select className={inputClass} value={reportForm.reason} onChange={(event) => setReportForm({ ...reportForm, reason: event.target.value })}><option>Nội dung không phù hợp</option><option>Spam</option><option>Quấy rối</option><option>Thông tin sai lệch</option></select></Field>
          <Field label="Mô tả / bằng chứng"><textarea className={inputClass} minLength={3} required rows={4} value={reportForm.details} onChange={(event) => setReportForm({ ...reportForm, details: event.target.value })} /></Field>
          <Button type="submit"><Flag size={15} />Gửi báo cáo</Button>
        </form>
      </Modal>
      <Modal open={Boolean(moderationTarget)} onClose={() => { setModerationTarget(null); setModerationContext(null); }} title="Hồ sơ kiểm duyệt" description="Đọc nội dung trong ngữ cảnh trước khi quyết định; mọi hành động đều được lưu lịch sử.">
        {moderationContext ? (
          <form className="space-y-5" onSubmit={(event) => void resolve(event)}>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6">
              <div className="flex flex-wrap items-center justify-between gap-2"><strong>{moderationContext.topicTitle}</strong><StatusBadge status={moderationTarget?.status ?? "IN_REVIEW"} /></div>
              <p className="mt-2 whitespace-pre-wrap text-slate-700">{moderationContext.targetBody}</p>
              <p className="mt-3 text-xs text-slate-500">Người đăng: {moderationContext.targetAuthorName ?? moderationContext.targetAuthorId} · Lớp: {moderationContext.className ?? moderationContext.classId} · {moderationContext.surroundingPosts.length} bài trong chủ đề</p>
            </div>
            {moderationTarget?.appealReason ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><strong>Kháng nghị:</strong> {moderationTarget.appealReason}</div> : null}
            <Field label="Hành động"><select className={inputClass} value={moderationForm.action} onChange={(event) => setModerationForm({ ...moderationForm, action: event.target.value })}><option value="HIDE_CONTENT">Ẩn nội dung vi phạm</option><option value="KEEP_CONTENT">Giữ nội dung / bác báo cáo</option><option value="ESCALATE_ADMIN">Chuyển cấp quản trị hệ thống</option></select></Field>
            <Field label="Kết luận và căn cứ"><textarea className={inputClass} minLength={3} required rows={4} value={moderationForm.resolution} onChange={(event) => setModerationForm({ ...moderationForm, resolution: event.target.value })} /></Field>
            <Button loading={submitting} type="submit"><ShieldCheck size={16} />Lưu kết quả</Button>
            {moderationTarget?.actions.length ? (
              <div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-slate-500">Lịch sử hồ sơ</p>
                <div className="mt-2 space-y-2">
                  {moderationTarget.actions.map((action) => <p className="text-xs text-slate-600" key={action.id}>{MODERATION_ACTION_LABELS[action.action] ?? action.action} · {action.reason}</p>)}
                </div>
              </div>
            ) : null}
          </form>
        ) : <p className="text-sm text-slate-500">Đang tải ngữ cảnh báo cáo…</p>}
      </Modal>
      <Modal open={Boolean(appealTarget)} onClose={() => setAppealTarget(null)} title="Kháng nghị kết quả" description="Mỗi báo cáo chỉ được kháng nghị một lần; quản lý sẽ xem lại toàn bộ ngữ cảnh và lịch sử.">
        <form className="space-y-4" onSubmit={(event) => void appeal(event)}><Field label="Lý do kháng nghị"><textarea className={inputClass} minLength={10} required rows={4} value={appealReason} onChange={(event) => setAppealReason(event.target.value)} /></Field><Button loading={submitting} type="submit">Gửi kháng nghị</Button></form>
      </Modal>
      <Modal open={Boolean(topicAction)} onClose={() => setTopicAction(null)} title={topicAction?.label ?? "Điều phối chủ đề"} description="Khóa chỉ ngăn đăng bài mới; ẩn làm chủ đề biến khỏi danh sách của học viên.">
        <form className="space-y-4" onSubmit={(event) => void moderateTopic(event)}><Field label="Lý do điều phối"><textarea className={inputClass} minLength={5} required rows={3} value={topicReason} onChange={(event) => setTopicReason(event.target.value)} /></Field><Button type="submit"><ShieldCheck size={14} />Xác nhận</Button></form>
      </Modal>
      <Modal open={Boolean(visibilityTarget)} onClose={() => setVisibilityTarget(null)} title={visibilityTarget?.hidden === false ? "Khôi phục bài viết" : "Ẩn bài viết"} description={visibilityTarget?.hidden === false ? "Bài viết hiển thị lại cho cả lớp; tác giả được báo kèm lý do." : "Nội dung được ẩn nhưng vị trí trong luồng thảo luận vẫn được giữ; tác giả được báo kèm lý do."}>
        <form className="space-y-4" onSubmit={(event) => void changePostVisibility(event)}><Field label={visibilityTarget?.hidden === false ? "Lý do khôi phục" : "Lý do kiểm duyệt"}><textarea className={inputClass} minLength={5} required rows={3} value={visibilityReason} onChange={(event) => setVisibilityReason(event.target.value)} /></Field>{visibilityTarget?.hidden === false ? <Button type="submit"><Eye size={14} />Khôi phục bài viết</Button> : <Button variant="danger" type="submit"><EyeOff size={14} />Ẩn bài viết</Button>}</form>
      </Modal>
=======
      ) : (
        /* CHẾ ĐỘ 2: BẢNG TIN TỔNG QUAN DẠNG FEED (X / FACEBOOK TIMELINE) */
        <div className="space-y-5">
          {/* HỘP SOẠN BÀI NHANH (QUICK POST COMPOSER) */}
          {instructor || learner ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-5 shadow-xs transition-all">
              {!composerOpen ? (
                <div
                  onClick={() => setComposerOpen(true)}
                  className="flex items-center gap-3 cursor-pointer group"
                >
                  <div
                    className={`grid size-10 place-items-center rounded-full text-xs font-bold shrink-0 ${getAvatarPalette(
                      session.user.id,
                    )}`}
                  >
                    {getInitials(session.user.name)}
                  </div>
                  <div className="flex-1 rounded-full border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 text-xs sm:text-sm text-slate-400 group-hover:border-sky-300 dark:group-hover:border-slate-700 transition-colors">
                    {t("Bạn muốn chia sẻ điều gì?")}
                  </div>
                  <Button className="h-9.5 text-xs sm:text-sm font-semibold rounded-full px-4">
                    <Plus size={15} />
                    {t("Đăng bài")}
                  </Button>
                </div>
              ) : (
                <form onSubmit={createTopic} className="space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <MessageSquareText size={16} className="text-sky-600" />
                      Tạo bài viết thảo luận mới
                    </span>
                    <button
                      type="button"
                      onClick={() => setComposerOpen(false)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Chọn lớp học *
                      </label>
                      <select
                        className={`${inputClass} text-xs`}
                        value={form.classId}
                        onChange={(e) => setForm({ ...form, classId: e.target.value })}
                        required
                      >
                        <option value="">-- Chọn lớp thảo luận --</option>
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.code} — {cls.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Hashtag (cách nhau bởi dấu phẩy)
                      </label>
                      <input
                        className={`${inputClass} text-xs`}
                        placeholder="baitap, thacmac, thi..."
                        value={form.tags}
                        onChange={(e) => setForm({ ...form, tags: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tiêu đề bài viết *
                    </label>
                    <input
                      className={`${inputClass} text-xs sm:text-sm font-semibold`}
                      placeholder="Tiêu đề thảo luận ngắn gọn, trọng tâm..."
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nội dung chi tiết *
                    </label>
                    <textarea
                      rows={4}
                      className={`${inputClass} text-xs sm:text-sm resize-y`}
                      placeholder={t("Viết nội dung bài viết...")}
                      value={form.body}
                      onChange={(e) => setForm({ ...form, body: e.target.value })}
                      required
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    {instructor || manager ? (
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.isPinned}
                          onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                          className="rounded text-sky-600"
                        />
                        <span>Ghim bài lên đầu diễn đàn</span>
                      </label>
                    ) : (
                      <span />
                    )}

                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={() => setComposerOpen(false)} className="h-9 text-xs">
                        Hủy
                      </Button>
                      <Button type="submit" className="h-9 text-xs font-semibold">
                        <Send size={14} />
                        {t("Đăng bài")}
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          ) : null}

          {/* THANH ĐIỀU HƯỚNG VÀ LỌC BẢNG TIN */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Tabs lọc nhanh */}
            <div className="flex gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-fit">
              <button
                type="button"
                onClick={() => {
                  setTopicTab("all");
                  topicPagination.resetPage();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  topicTab === "all"
                    ? "bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                {t("Tất cả bài viết")}{topicTab === "all" ? ` (${topicTotalItems})` : ""}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopicTab("pinned");
                  resetTopicPage();
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  topicTab === "pinned"
                    ? "bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                <Pin size={12} />
                {t("Bài ghim")}{topicTab === "pinned" ? ` (${topicTotalItems})` : ""}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopicTab("mine");
                  resetTopicPage();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  topicTab === "mine"
                    ? "bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                {t("Bài của tôi")}{topicTab === "mine" ? ` (${topicTotalItems})` : ""}
              </button>
            </div>

            {/* Bộ lọc theo lớp & Ô tìm kiếm */}
            <div className="flex items-center gap-2">
              <select
                className={`${inputClass} text-xs py-1.5 min-h-8.5 w-auto max-w-[180px] sm:max-w-[220px]`}
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  resetTopicPage();
                }}
              >
                <option value="">{t("Tất cả các lớp")}</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.code} — {cls.name}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  className={`${inputClass} pl-8 pr-7 text-xs py-1.5 min-h-8.5`}
                  placeholder="Tìm kiếm bài viết..."
                  value={topicSearch}
                  onChange={(e) => {
                    setTopicSearch(e.target.value);
                    resetTopicPage();
                  }}
                />
                {topicSearch ? (
                  <button
                    onClick={() => {
                      setTopicSearch("");
                      resetTopicPage();
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    type="button"
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* DANH SÁCH BÀI VIẾT (TIMELINE FEED) */}
          <SectionState
            loading={loading}
            empty={topics.length === 0}
            emptyTitle="Chưa có bài viết nào phù hợp"
            emptyDescription="Hãy đăng bài viết đầu tiên hoặc thay đổi bộ lọc tìm kiếm."
          >
            <div className="space-y-4">
              {topics.map((topic) => {
                const topicClass = classes.find((c) => c.id === topic.classId);
                const isExpanded = expandedPostIds.has(topic.id);
                const isLong = topic.body.length > 220 || topic.body.split("\n").length > 3;

                return (
                  <article
                    key={topic.id}
                    onClick={() => void choose(topic)}
                    className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs transition-all duration-150 hover:border-sky-300 dark:hover:border-slate-700 hover:shadow-sm cursor-pointer"
                  >
                    {/* Header bài viết */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`grid size-10 place-items-center rounded-full text-xs font-bold shrink-0 shadow-2xs ${getAvatarPalette(
                            topic.authorId,
                          )}`}
                        >
                          {getInitials(formatAuthorName(topic.authorId, session.user.id, session.user.name))}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                              {formatAuthorName(topic.authorId, session.user.id, session.user.name)}
                            </span>
                            <span className="inline-flex shrink-0 items-center rounded-md bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/60 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                              {topicClass?.code ?? "Lớp"}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            {formatRelativeTime(topic.createdAt, isEn)}
                          </span>
                        </div>
                      </div>

                      {/* Badges & Options */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {topic.isPinned ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">
                            <Pin size={10} /> {t("Bài ghim")}
                          </span>
                        ) : null}
                        {topic.isLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            <Lock size={10} />
                          </span>
                        ) : null}

                        {/* Nút hành động */}

                      </div>
                    </div>

                    {/* Tiêu đề & Nội dung bài viết */}
                    <div className="mt-3.5 space-y-1.5">
                      <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {topic.title}
                      </h2>
                      <div className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                        {isLong && !isExpanded ? (
                          <>
                            {topic.body.slice(0, 220)}…{" "}
                            <button
                              type="button"
                              onClick={(e) => toggleExpand(topic.id, e)}
                              className="font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer inline-block ml-1"
                            >
                              {t("Xem thêm")}
                            </button>
                          </>
                        ) : (
                          <>
                            {topic.body}
                            {isLong ? (
                              <button
                                type="button"
                                onClick={(e) => toggleExpand(topic.id, e)}
                                className="font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer block mt-1"
                              >
                                {t("Thu gọn")}
                              </button>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Hashtags */}
                    {topic.tags.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {topic.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {/* Social Action Footer (Like, Comment, Share) */}
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div className="flex items-center gap-5">

                        {/* Nút Comment -> Xem cmt */}
                        <button
                          type="button"
                          onClick={() => void choose(topic)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-600 dark:text-slate-400 transition-colors cursor-pointer"
                        >
                          <MessageCircle size={15} />
                          <span>{t("Bình luận")}</span>
                        </button>
                      </div>

                      {/* Nút Share */}
                      <button
                        type="button"
                        onClick={(e) => copyShareLink(topic.id, e)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-600 dark:text-slate-400 transition-colors cursor-pointer"
                        title="Chia sẻ liên kết bài viết"
                      >
                        <Share2 size={14} />
                        <span className="hidden sm:inline">{t("Chia sẻ")}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Phân trang danh sách bài viết */}
            <Pagination
              className="mt-6"
              itemLabel="bài viết"
              onPageChange={setTopicPage}
              onPageSizeChange={setTopicPageSize}
              page={topicDisplayPage}
              pageSize={topicPageSize}
              totalItems={topicTotalItems}
            />
          </SectionState>
        </div>
      )}

      {/* MODAL 1: BÁO CÁO VI PHẠM NỘI DUNG */}

      {/* MODAL 2: ĐIỀU PHỐI CHỦ ĐỀ (GHIM / KHÓA) */}
      {topicAction ? (
        <Modal
          open={Boolean(topicAction)}
          onClose={() => setTopicAction(null)}
          title={`Xác nhận ${topicAction.label.toLowerCase()}`}
          description="Hành động này sẽ được ghi nhận vào nhật ký hoạt động."
        >
          <form onSubmit={moderateTopic} className="space-y-4">
            <Field label="Lý do giải trình *">
              <input
                className={inputClass}
                placeholder="Nhập lý do cập nhật chủ đề..."
                value={topicReason}
                onChange={(e) => setTopicReason(e.target.value)}
                required
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button variant="ghost" onClick={() => setTopicAction(null)}>
                Hủy
              </Button>
              <Button type="submit" variant="primary">
                Xác nhận
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* MODAL 3: ẨN PHẢN HỒI VI PHẠM */}

      {/* MODAL 4: HỒ SƠ KIỂM DUYỆT BÁO CÁO (MANAGER) */}

      {/* MODAL 5: KHÁNG NGHỊ KIỂM DUYỆT (LEARNER) */}

>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5
    </div>
  );
}
