"use client";

import {
  shouldSendChatMessage,
  shouldStartChatTimeGroup,
} from "@/lib/chat-message";
import { ArrowLeft, ArrowUp, Bell, BellOff, Download, LoaderCircle, Mic, Paperclip, Reply, Search, Smile, Square, SquarePen, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { InlineChatImage, roleLabels } from "./messages.shared";
import { useMessagesModel } from "./use-messages-model";
import { UserAvatar } from "@/shared/ui/user-avatar";
import { Sticker } from "@/shared/ui/sticker";
import { safeInternalPath } from "@/lib/safe-content";

const CHAT_EMOJI_GROUPS = [
  { label: "Cảm xúc", icons: ["😀", "😄", "😆", "🥰", "😍", "😘", "🥹", "😂", "🤣", "😊", "😎", "🤩", "😭", "🥲", "😮", "😡"] },
  { label: "Cử chỉ", icons: ["👍", "👎", "👏", "🙌", "🤝", "🙏", "💪", "👌", "✌️", "🫶", "❤️", "💖"] },
  { label: "Vui nhộn", icons: ["🎉", "🎊", "✨", "🔥", "💯", "🌟", "🌈", "🎁", "🐱", "🐼", "🌻", "☕"] },
] as const;

/** Hiển thị avatar tròn tinh gọn chuẩn phong cách Messenger */
function UserAvatarBadge({
  name,
  avatarUrl,
  size = "md",
}: {
  name: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const sizeClass = {
    xs: "size-6 text-[10px]",
    sm: "size-8 text-xs",
    md: "size-10 text-xs font-semibold",
    lg: "size-12 text-sm font-bold",
  }[size];

  return (
    <div className="relative shrink-0 select-none">
      <UserAvatar avatarUrl={avatarUrl} name={name} className={sizeClass} />
    </div>
  );
}

/** Màn hình tin nhắn 1-1 chuyên nghiệp chuẩn phong cách Messenger phẳng, hạn chế bo góc và không màu mè. */
export default function MessagesScreen() {
  const model = useMessagesModel();
  const [emojiOpen, setEmojiOpen] = useState(false);
  const draftInputRef = useRef<HTMLInputElement>(null);
  const {
    session,
    locale,
    conversations,
    selectedId,
    setSelectedId,
    messages,
    directory,
    query,
    setQuery,
    loading,
    sending,
    recording,
    replyTo,
    setReplyTo,
    messageFiles,
    setMessageFiles,
    messageQuery,
    setMessageQuery,
    searchResults,
    setSearchResults,
    bottomRef,
    messagePaneRef,
    selected,
    draft,
    queueMessageFiles,
    toggleRecording,
    updateDraft,
    searchDirectory,
    openDirect,
    sendMessage,
    failedMessage,
    retryFailedMessage,
    searchConversation,
    toggleMute,
    openAttachment,
  } = model;

  // Chèn emoji tại con trỏ đang soạn và khôi phục vị trí nhập liệu.
  const insertEmoji = (emoji: string) => {
    const input = draftInputRef.current;
    const start = input?.selectionStart ?? draft.length;
    const end = input?.selectionEnd ?? draft.length;
    updateDraft(draft.slice(0, start) + emoji + draft.slice(end));
    setEmojiOpen(false);
    window.requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  // Lấy thông tin người đối thoại 1-1 từ members của cuộc trò chuyện
  const partnerMember = selected?.members.find(
    (m) => m.userId !== session.user.id,
  );

  return (
    <div className="w-full h-[calc(100dvh-4rem)] min-h-[500px]">
      <div className="grid h-full min-h-0 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 md:grid-cols-[18.5rem_1fr]">
        {/* ===================== CỘT 1: DANH SÁCH ĐOẠN CHAT 1-1 ===================== */}
        <aside
          className={`${
            selectedId ? "hidden md:flex" : "flex"
          } min-h-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900`}
        >
          {/* Header + Ô tìm kiếm gộp gọn trong một khối duy nhất */}
          <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 dark:border-slate-800/70 space-y-2 select-none">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Đoạn chat
              </h1>
              <button
                type="button"
                className="grid size-7.5 place-items-center rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                title="Tìm liên hệ mới"
                onClick={() => {
                  const input = document.getElementById("direct-chat-search-input");
                  input?.focus();
                }}
              >
                <SquarePen size={14} />
              </button>
            </div>
            <form
              className="relative flex items-center"
              onSubmit={(event) => void searchDirectory(event)}
            >
              <Search
                size={14}
                className="absolute left-2.5 text-slate-400 pointer-events-none"
              />
              <input
                id="direct-chat-search-input"
                aria-label="Tìm kiếm người liên hệ"
                className="w-full h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-transparent pl-8 pr-7 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-700 transition-colors"
                placeholder="Tìm người liên hệ…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X size={13} />
                </button>
              )}
            </form>
          </div>

          {/* Kết quả tìm kiếm người dùng từ danh bạ CSDL */}
          {directory.length > 0 && (
            <div className="max-h-60 overflow-y-auto border-b border-slate-200 dark:border-slate-800 p-1.5 bg-slate-50 dark:bg-slate-950">
              <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Kết quả ({directory.length})
              </p>
              {directory.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => void openDirect(entry.id)}
                  type="button"
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <UserAvatarBadge name={entry.displayName} avatarUrl={entry.avatarUrl} size="sm" />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-xs sm:text-sm text-slate-800 dark:text-white font-medium">
                      {entry.displayName}
                    </strong>
                    <small className="text-slate-500 dark:text-slate-400 text-[11px]">
                      {roleLabels[entry.roleCode] || "Người dùng"}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Danh sách các cuộc hội thoại 1-1 phẳng kiểu Messenger */}
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5 space-y-0.5 scrollbar-thin">
            {loading ? (
              <div className="flex flex-col items-center justify-center p-8 text-center text-slate-400">
                <LoaderCircle className="animate-spin mb-2" size={20} />
                <p className="text-xs">Đang tải đoạn chat…</p>
              </div>
            ) : conversations.length ? (
              conversations.map((item) => {
                const isSelected = item.id === selectedId;
                const partner = item.members.find((m) => m.userId !== session.user.id);
                const title = partner?.displayName || item.title || "Cuộc trò chuyện";
                return (
                  <button
                    aria-current={isSelected ? "true" : undefined}
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    type="button"
                    className={`w-full flex items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors cursor-pointer border-0 ${
                      isSelected
                        ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <UserAvatarBadge name={title} avatarUrl={partner?.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <strong
                          className={`truncate text-[13px] ${
                            isSelected || (item.unreadCount ?? 0) > 0
                              ? "font-semibold text-slate-900 dark:text-white"
                              : "font-medium text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {title}
                        </strong>
                        {(item.unreadCount ?? 0) > 0 && (
                          <span className="grid size-4 shrink-0 place-items-center rounded-full bg-sky-600 text-[10px] font-bold text-white">
                            {item.unreadCount}
                          </span>
                        )}
                      </div>
                      <p
                        className={`truncate text-xs mt-0.5 ${
                          (item.unreadCount ?? 0) > 0
                            ? "font-semibold text-slate-900 dark:text-slate-100"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {item.lastMessage?.content || "Bắt đầu cuộc trò chuyện"}
                      </p>
                    </div>
                  </button>
                );
              })
            ) : (
              <p className="p-6 text-center text-xs leading-5 text-slate-400">
                Chưa có hội thoại nào trong CSDL. Dùng ô tìm kiếm để liên hệ giảng viên hoặc quản trị viên.
              </p>
            )}
          </div>
        </aside>

        {/* ===================== CỘT 2: KHUNG CHAT 1-1 CHÍNH (FLEX-1) ===================== */}
        <section
          className={`${
            selectedId ? "flex" : "hidden md:flex"
          } min-h-0 min-w-0 flex-col bg-white dark:bg-slate-900`}
        >
          {selected ? (
            <>
              {/* Header khung chat gọn nhẹ */}
              <header className="h-12 px-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between select-none shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    aria-label="Quay lại danh sách"
                    className="grid size-8 place-items-center md:hidden rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                    onClick={() => setSelectedId("")}
                    type="button"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <UserAvatarBadge
                    name={partnerMember?.displayName || selected.title}
                    avatarUrl={partnerMember?.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <h2 className="truncate text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white leading-tight">
                      {partnerMember?.displayName || selected.title}
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {partnerMember?.roleCode
                        ? roleLabels[partnerMember.roleCode as keyof typeof roleLabels] || partnerMember.roleCode
                        : "Trò chuyện trực tiếp 1-1"}
                      {selected.readOnly ? " · Chỉ đọc" : ""}
                    </p>
                  </div>
                </div>

                {/* Các công cụ thực tế: Tìm kiếm tin nhắn, Mute */}
                <div className="flex items-center gap-1">
                  <form
                    className="hidden sm:flex items-center relative"
                    onSubmit={(event) => void searchConversation(event)}
                  >
                    <input
                      aria-label="Tìm trong hội thoại"
                      className="h-8 w-36 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 pl-7 pr-2.5 text-xs outline-none focus:border-slate-400"
                      minLength={2}
                      onChange={(event) => setMessageQuery(event.target.value)}
                      placeholder="Tìm tin nhắn…"
                      value={messageQuery}
                    />
                    <Search
                      size={13}
                      className="absolute left-2 text-slate-400 pointer-events-none"
                    />
                  </form>

                  <button
                    aria-label={
                      selected.mutedUntil
                        ? "Bật thông báo"
                        : "Tắt thông báo 24 giờ"
                    }
                    className="grid size-8 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    onClick={() => void toggleMute()}
                    title={selected.mutedUntil ? "Bật thông báo" : "Tắt thông báo"}
                    type="button"
                  >
                    {selected.mutedUntil ? (
                      <BellOff size={16} className="text-blue-500" />
                    ) : (
                      <Bell size={16} />
                    )}
                  </button>
                </div>
              </header>

              {/* Danh sách kết quả tìm kiếm tin nhắn nếu có */}
              {searchResults.length > 0 && (
                <div className="max-h-36 overflow-y-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>
                      {searchResults.length} kết quả cho “{messageQuery}”
                    </span>
                    <button
                      onClick={() => {
                        setSearchResults([]);
                        setMessageQuery("");
                      }}
                      type="button"
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  {searchResults.map((item) => (
                    <button
                      className="block w-full border-t border-slate-200 dark:border-slate-700/60 py-1.5 text-left text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600"
                      key={item.id}
                      onClick={() => setSearchResults([])}
                      type="button"
                    >
                      <strong>{item.senderName}</strong>: {item.content.slice(0, 100)}
                    </button>
                  ))}
                </div>
              )}

              {/* Vùng hiển thị toàn bộ tin nhắn cuộn — neo đáy tự nhiên để không còn khoảng trống thừa */}
              <div
                className="flex-1 flex flex-col overflow-y-auto px-3.5 py-2.5 bg-slate-50/40 dark:bg-slate-900 scrollbar-thin"
                onScroll={(event) => {
                  try {
                    window.sessionStorage.setItem(
                      `wind-chat-scroll:${session.user.id}:${selected.id}`,
                      String(event.currentTarget.scrollTop),
                    );
                  } catch {
                    // Không để quyền truy cập storage làm gián đoạn thao tác cuộn.
                  }
                }}
                ref={messagePaneRef}
              >
                {messages.length === 0 ? (
                  <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
                    <UserAvatarBadge
                      name={partnerMember?.displayName || selected.title}
                      avatarUrl={partnerMember?.avatarUrl}
                      size="md"
                    />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-2">
                      {partnerMember?.displayName || selected.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Bắt đầu cuộc trò chuyện trực tiếp 1-1.
                    </p>
                  </div>
                ) : (
                  <div className="mt-auto space-y-1">
                    {messages.map((message, index) => {
                      const mine = message.senderId === session.user.id;
                      const prevMessage = messages[index - 1];
                      const nextMessage = messages[index + 1];
                      const startsTimeGroup = shouldStartChatTimeGroup(
                        message.createdAt,
                        prevMessage?.createdAt,
                      );
                      const sameAsPrev = !startsTimeGroup && prevMessage?.senderId === message.senderId;
                      const sameAsNext =
                        Boolean(nextMessage) &&
                        nextMessage?.senderId === message.senderId &&
                        !shouldStartChatTimeGroup(nextMessage.createdAt, message.createdAt);

                      return (
                        <div key={message.id} className={sameAsPrev ? "mt-0.5" : "mt-2 first:mt-0"}>
                          {startsTimeGroup ? (
                            <div className="my-2 text-center">
                              <span className="rounded-full bg-slate-100 dark:bg-slate-800/80 px-2.5 py-0.5 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                                {new Date(message.createdAt).toLocaleDateString(locale, {
                                  weekday: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                          ) : null}

                          <div
                            className={`group flex items-end gap-1.5 ${
                              mine ? "justify-end" : "justify-start"
                            }`}
                          >
                            {!mine && (
                              <div className="mb-0.5 w-6 shrink-0">
                                {!sameAsNext && (
                                  <UserAvatarBadge
                                    name={message.senderName || selected.title}
                                    avatarUrl={message.senderAvatarUrl}
                                    size="xs"
                                  />
                                )}
                              </div>
                            )}

                        <div
                          className={`flex flex-col ${
                            mine ? "items-end" : "items-start"
                          } max-w-[80%] sm:max-w-[70%]`}
                        >
                          {/* Trích dẫn tin nhắn đang reply nếu có */}
                          {message.replyTo ? (
                            <span
                              className={`mb-1 block rounded-md px-2.5 py-1 text-[11px] border leading-snug ${
                                mine
                                  ? "bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-200"
                                  : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                              }`}
                            >
                              <strong className="block text-[10px] text-slate-500">
                                Trả lời {message.replyTo.senderName}:
                              </strong>
                              {message.replyTo.content}
                            </span>
                          ) : null}

                          {/* Bong bóng tin nhắn chuẩn phong cách Messenger phẳng */}
                          <div
                            className={`relative px-3.5 py-2 text-xs sm:text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                              mine
                                ? "bg-sky-600 text-white rounded-lg rounded-br-xs"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg rounded-bl-xs"
                            }`}
                          >
                            <span>{message.content}</span>

                            {/* Liên kết ngữ cảnh bài tập / đề thi / học liệu */}
                            {message.context ? (
                              <Link
                                className={`mt-2 block rounded-md border p-2 text-xs font-medium ${
                                  mine
                                    ? "border-white/30 bg-white/10 text-white"
                                    : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400"
                                }`}
                                href={safeInternalPath(message.context.href) ?? "/messages"}
                              >
                                {message.context.type === "ASSIGNMENT"
                                  ? "Bài tập"
                                  : message.context.type === "EXAM"
                                    ? "Đề thi"
                                    : "Học liệu"}
                                : {message.context.title}
                              </Link>
                            ) : null}

                            {/* Tệp đính kèm */}
                            {message.attachments?.length ? (
                              <div className="mt-2 space-y-1">
                                {message.attachments.map((file) => {
                                  const attachmentPath = `/chat/messages/${message.id}/attachments/${file.id}`;
                                  if (file.mimeType.startsWith("image/"))
                                    return (
                                      <InlineChatImage
                                        alt={file.originalName}
                                        key={file.id}
                                        mine={mine}
                                        onOpen={() =>
                                          void openAttachment(
                                            message,
                                            file.id,
                                            true,
                                          )
                                        }
                                        path={`${attachmentPath}?action=preview`}
                                        roleCode={session.roleCode}
                                      />
                                    );
                                  return (
                                    <div
                                      className={`flex items-center gap-2 rounded-md px-2 py-1 text-xs ${
                                        mine ? "bg-white/20" : "bg-slate-200 dark:bg-slate-700"
                                      }`}
                                      key={file.id}
                                    >
                                      <Paperclip size={13} />
                                      <span className="truncate flex-1 font-medium">
                                        {file.originalName}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void openAttachment(
                                            message,
                                            file.id,
                                            false,
                                          )
                                        }
                                      >
                                        <Download size={13} />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        </div>

                        {/* Nút thao tác nhanh khi hover: Trả lời hoặc Báo cáo */}
                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                          <button
                            type="button"
                            onClick={() => setReplyTo(message)}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Trả lời"
                          >
                            <Reply size={13} />
                          </button>
                          {!mine && (null
                          )}
                        </div>
                      </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {/* Form nhập và gửi tin nhắn phẳng chuẩn Messenger */}
              {selected.readOnly ? (
                <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-center text-xs text-slate-500 dark:text-slate-400">
                  Hội thoại này ở trạng thái chỉ đọc.
                </div>
              ) : (
                <form
                  className="px-3 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 select-none shrink-0"
                  onSubmit={(event) => void sendMessage(event)}
                >
                  {failedMessage && (
                    <div role="alert" className="mb-2 flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                      <span>Tin nhắn trước chưa gửi được.</span>
                      <button type="button" onClick={retryFailedMessage} disabled={sending} className="font-bold underline disabled:opacity-50">
                        Gửi lại
                      </button>
                    </div>
                  )}
                  {/* Trạng thái trả lời tin nhắn */}
                  {replyTo && (
                    <div className="mb-2 flex items-center justify-between rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200">
                      <span className="truncate">
                        <Reply
                          className="mr-1.5 inline text-blue-600"
                          size={13}
                        />
                        Trả lời <strong>{replyTo.senderName}</strong>: {replyTo.content}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white ml-2"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {/* Danh sách tệp đính kèm */}
                  {messageFiles.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {messageFiles.map((file, index) => (
                        <span
                          key={`${file.name}-${index}`}
                          className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
                        >
                          <Paperclip size={12} className="text-blue-500" />
                          <span className="truncate max-w-[120px]">{file.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setMessageFiles((prev) =>
                                prev.filter((_, i) => i !== index),
                              )
                            }
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Thanh công cụ nhập tin nhắn */}
                  <div className="relative flex items-center gap-1.5">
                    {/* Nút ghi âm micro */}
                    <button
                      type="button"
                      onClick={() => void toggleRecording()}
                      className={`grid size-8.5 shrink-0 place-items-center rounded-lg transition-colors cursor-pointer ${
                        recording
                          ? "bg-rose-600 text-white animate-pulse"
                          : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                      title={recording ? "Dừng ghi âm" : "Ghi âm tin nhắn thoại"}
                    >
                      {recording ? <Square size={13} /> : <Mic size={17} />}
                    </button>

                    {/* Nút đính kèm tệp */}
                    <label
                      className="grid size-8.5 shrink-0 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      title="Đính kèm tệp"
                    >
                      <Paperclip size={17} />
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files ?? []);
                          queueMessageFiles(files);
                          e.target.value = "";
                        }}
                      />
                    </label>

                    {/* Bảng emoji theo chủ đề, chèn ngay tại vị trí con trỏ. */}
                    <button
                      type="button"
                      onClick={() => setEmojiOpen((current) => !current)}
                      className="grid size-8.5 shrink-0 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-700"
                      aria-label="Mở bảng emoji"
                      aria-expanded={emojiOpen}
                      title="Chèn biểu tượng cảm xúc"
                    >
                      <Smile size={18} />
                    </button>
                    {emojiOpen && (
                      <div
                        role="dialog"
                        aria-label="Chọn biểu tượng cảm xúc"
                        onKeyDown={(event) => { if (event.key === "Escape") setEmojiOpen(false); }}
                        className="absolute bottom-full left-0 z-30 mb-3 max-h-72 w-[min(21rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-800"
                      >
                        {CHAT_EMOJI_GROUPS.map((group) => (
                          <section key={group.label} className="mb-3 last:mb-0">
                            <h3 className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-300">{group.label}</h3>
                            <div className="grid grid-cols-8 gap-1">
                              {group.icons.map((emoji) => (
                                <button
                                  type="button"
                                  key={emoji}
                                  onClick={() => insertEmoji(emoji)}
                                  aria-label={`Chèn ${emoji}`}
                                  className="grid size-8 place-items-center rounded-md text-xl transition-transform hover:scale-125 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-500 dark:hover:bg-slate-700"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    )}

                    {/* Ô input Aa viên thuốc phẳng chuẩn Messenger */}
                    <div className="flex-1 flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 transition-colors">
                      <input
                        ref={draftInputRef}
                        type="text"
                        value={draft}
                        onChange={(e) => updateDraft(e.target.value)}
                        onKeyDown={(event) => {
                          if (
                            !shouldSendChatMessage(
                              event.key,
                              event.shiftKey,
                              event.nativeEvent.isComposing,
                            ) ||
                            sending
                          )
                            return;
                          event.preventDefault();
                          void sendMessage();
                        }}
                        placeholder="Aa"
                        className="w-full bg-transparent text-xs sm:text-[13.5px] text-slate-900 dark:text-white placeholder:text-slate-500 outline-none"
                      />
                    </div>

                    {/* Nút gửi tin nhắn */}
                    <button
                      type="submit"
                      disabled={sending || (!draft.trim() && !messageFiles.length)}
                      className="grid size-8.5 shrink-0 place-items-center rounded-full bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Gửi tin nhắn"
                    >
                      {sending ? (
                        <LoaderCircle className="animate-spin" size={15} />
                      ) : (
                        <ArrowUp size={16} strokeWidth={2.5} />
                      )}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center text-slate-400">
              <div>
                {/* Minh họa máy bay giấy thay cho icon trống */}
                <div aria-hidden="true" className="relative mx-auto mb-4 size-28">
                  <span className="absolute inset-3 rounded-full bg-sky-50 dark:bg-slate-800/60" />
                  <span className="absolute left-5 top-5 size-[4.5rem] -rotate-6">
                    <Sticker className="wind-float size-full" name="plane" />
                  </span>
                  <span className="absolute right-1 top-1 size-6 rotate-12">
                    <Sticker className="wind-float size-full [animation-delay:-2s]" name="sparkle" />
                  </span>
                  <span className="absolute bottom-2 left-1 size-5 -rotate-12">
                    <Sticker className="wind-float size-full [animation-delay:-3.5s]" name="star" />
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Chọn một cuộc trò chuyện
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Chọn người liên hệ ở danh sách bên trái hoặc tìm kiếm để bắt đầu nhắn tin 1-1.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

    </div>
  );
}
