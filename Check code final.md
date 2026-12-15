# Check code final — Wind EDU (TrungTamHoTro)

> Ngày kiểm tra: 20/11/2026 · Nhánh `dev`, commit `197eb5e` · Đối chiếu với `kế hoạch cải thiện .md`

## 1. Tóm tắt

- **Cách kiểm tra:** chạy các bước kiểm tra tự động của dự án, sau đó đối chiếu từng mục trong kế hoạch với code mới nhất bằng cách đọc và tìm kiếm có chủ đích. Không đọc từng dòng của toàn bộ ~530 tệp; mục nào chưa kiểm chứng được đánh dấu ❔.
- **Code hiện tại build và test sạch:** API không có lỗi typecheck hay lint, 850 test pass. Kết quả phía web xem ở mục 2.
- **Phần 1 (các điểm nghẽn trong benchmark 1.1) đã xử lý** qua 5 commit từ `92bb517` đến `197eb5e` (mục 3). Benchmark chưa được chạy lại nên chưa có số đo mới.
- **Phần lớn lỗi bảo mật P0/P1 trong kế hoạch vẫn còn** (mục 5). Mục 4.3.1 không còn đúng, mục điểm âm nhẹ hơn mô tả.
- **Có 3 lỗi cài đặt mới** khiến người vừa clone không chạy được dự án; kế hoạch chưa nhắc tới (mục 4).

## 2. Kết quả kiểm tra tự động

| Bước | Kết quả |
| --- | --- |
| API `tsc --noEmit` | 0 lỗi (sau khi chạy lại `prisma generate`) |
| API `eslint --max-warnings=0` | 0 lỗi |
| API `vitest run` | 68 tệp, 850 test pass, 4 skip; thêm 1 test tích hợp mới pass |
| `comments:check` | 2080/2080 hàm có chú thích tiếng Việt |
| Web `tsc`, lint, `i18n:check` | 0 lỗi typecheck, 0 lỗi lint, 0 chuỗi thiếu bản dịch |
| Web `vitest run` | 382/384 test pass; 2 test lỗi trong `test/unit/roles/instructor/class/instructor-class-exams.test.tsx` (chưa xem nguyên nhân; đợt sửa này không động vào web) |
| Chưa chạy | `pnpm build`, Playwright E2E, `pnpm audit`, benchmark và load test |

## 3. Phần 1 — đã xử lý

| Điểm nghẽn (bảng 1.1) | Đã sửa | Commit |
| --- | --- | --- |
| `pg.Pool` cố định `max: 10`, không có timeout | `DB_POOL_MAX` (mặc định 30), `DB_POOL_CONNECTION_TIMEOUT_MS` (5 giây), `DB_STATEMENT_TIMEOUT_MS` (15 giây, `0` để tắt) | `92bb517` |
| Guard truy vấn lặp trên mỗi request | `CsrfGuard` dùng lại phiên `PermissionGuard` đã nạp, bớt 1 truy vấn `auth_sessions` mỗi lần ghi dữ liệu. `MaintenanceGuard` cache cờ bảo trì 5 giây, xóa cache ngay khi cập nhật cài đặt | `89f3fa2` |
| `scrypt` chiếm hết threadpool libuv | Số lượt băm đồng thời tối đa bằng một nửa threadpool, xếp hàng FIFO | `848a7ee` |
| SSE chat gọi `syncClassMembers` mỗi 2 giây cho từng kết nối | Đường đọc lặp (poll SSE, danh sách hội thoại) chỉ đồng bộ tối đa 15 giây một lần và gộp các lượt gọi đồng thời; thao tác ghi vẫn đồng bộ trực tiếp | `3d91bb3` |
| Nộp bài chạy N lệnh `UPDATE` tuần tự trong transaction | Gộp thành một lệnh `UPDATE ... FROM unnest(...)`, có test tích hợp trên PostgreSQL thật | `197eb5e` |

**Lưu ý khi vận hành:**

- `DB_POOL_MAX` tính cho từng tiến trình API. Tổng của mọi tiến trình phải nhỏ hơn `max_connections` của PostgreSQL (mặc định 100), hoặc đặt PgBouncer phía trước.
- `DB_STATEMENT_TIMEOUT_MS=15000` hủy mọi câu lệnh chạy quá 15 giây. Nếu tác vụ nền lớn (xuất dữ liệu, retention) bị lỗi timeout, tăng giá trị này hoặc đặt `0`.
- Với threadpool mặc định 4 luồng, chỉ 2 lượt băm mật khẩu chạy cùng lúc. Khi tải đăng nhập cao, đặt biến môi trường hệ điều hành `UV_THREADPOOL_SIZE=16` trước khi khởi động API. Ghi chú này hiện chỉ có trong `README.md` (chưa commit).
- Cache cờ bảo trì nằm trong từng tiến trình. Khi chạy nhiều tiến trình, tiến trình khác thấy thay đổi chậm tối đa 5 giây.
- Người bị gỡ khỏi lớp vẫn nhận tin mới qua SSE tối đa 15 giây; gửi tin thì bị chặn ngay.

**Phần còn lại của bảng 1.1 chưa làm:**

- SSE chat vẫn truy vấn DB mỗi 2 giây cho từng kết nối (`chat.service.ts:687`); mới bỏ phần đồng bộ thành viên. Chuyển sang `LISTEN/NOTIFY` thuộc UPG-1.4.
- `AuthService.resolve` vẫn chạy `UPDATE auth_sessions` khi đổi vai trò hoặc sau 60 giây, kể cả với request GET (`auth.service.ts:594-596`).
- Chưa chạy lại `benchmark-workload.mjs` để đo `pool.queued` và p95.

## 4. Lỗi cài đặt và môi trường (kế hoạch chưa nhắc)

| # | Vấn đề | Hậu quả | Cách sửa |
| --- | --- | --- | --- |
| 1 | `.env.example` đặt `STORAGE_PROVIDER=cloudinary` nhưng để trống `CLOUDINARY_FOLDER=` và `STORAGE_ROOT=` (dòng 31–36) | Copy `.env.example` theo README xong, API dừng ngay khi khởi động: `Cấu hình môi trường không hợp lệ: STORAGE_ROOT ..., CLOUDINARY_FOLDER ...` | Đặt `STORAGE_PROVIDER=local`, điền `CLOUDINARY_FOLDER=wind-edu` và `STORAGE_ROOT=../wind-edu-data`, hoặc xóa hẳn hai dòng trống để dùng giá trị mặc định |
| 2 | Mục "Cài đặt nhanh" trong README thiếu `db:generate` (`README.md:193-194` chỉ có `db:deploy`, `db:seed`) | `db:seed` lỗi `ERR_MODULE_NOT_FOUND ... src/generated/prisma/client.js`. Sau mỗi lần `git pull` có đổi schema, API báo hàng chục lỗi TypeScript (đã gặp 2 lần) | Thêm `corepack pnpm db:generate` sau `db:deploy`, hoặc thêm script `postinstall` chạy `prisma generate` |
| 3 | `STORAGE_ROOT` mặc định `../TestDoAn-data` (`environment.ts:26`) là đường dẫn tương đối tính từ `apps/api`, nên thư mục `apps/TestDoAn-data/` được tạo ngay trong repo, và `.gitignore` chưa loại trừ nó | Dễ commit nhầm tệp người dùng tải lên (thư mục này đang ở trạng thái untracked) | Thêm `apps/TestDoAn-data/` vào `.gitignore`, hoặc đổi giá trị mặc định ra ngoài repo |
| 4 | Migration trùng `20261031145700_course_grade_subject` (tạo thủ công lúc migration gốc `20261029120000` chưa được push) | `db:test:prepare` hỏng với lỗi `column "grade" ... already exists` | Đã xóa thư mục; bản sao lưu ở `C:\Users\THC\AppData\Local\Temp\claude\80a95456d8870bde\5740c08a-720e-476b-b28d-beee205f8c16\scratchpad\backup-20261031145700_course_grade_subject`. Còn phải chạy trên DB chính: `DELETE FROM _prisma_migrations WHERE migration_name = '20261031145700_course_grade_subject';` |
| 5 | `apps/web/next-env.d.ts` được Git theo dõi nhưng Next.js tự ghi lại khi chạy dev hoặc build | File luôn ở trạng thái "modified" | Thêm vào `.gitignore` và chạy `git rm --cached apps/web/next-env.d.ts` |
| 6 | `migration_lock.toml` chỉ khác ký tự xuống dòng (CRLF) | Gây nhiễu `git status` | Thêm `.gitattributes` với `* text=auto eol=lf`, hoặc `git checkout` lại file |

## 5. Đối chiếu kế hoạch với code mới nhất

Ký hiệu: ✅ còn nguyên · ⚠️ còn một phần hoặc nhẹ hơn mô tả · ❌ không còn đúng · ❔ chưa kiểm chứng

### 5.1 Bảo mật P0

| Mã | | Bằng chứng trong code hiện tại |
| --- | --- | --- |
| SEC-P0-01 | ✅ | `confirmEmailChange` chỉ cần OTP gửi tới email **mới**: không hỏi mật khẩu hay TOTP, không thu hồi phiên khác, không báo cho email cũ (`auth.service.ts:409-451`). Sau đó `changePassword` chỉ cần OTP email (`497-512`), và `sendMfaLoginOtp` cho dùng OTP email thay cho TOTP (`96-119`). Điều kiện khai thác: kẻ tấn công đã có một phiên đăng nhập |
| SEC-P0-02 | ✅ | `configure()` giữ nguyên `encryptedApiKey` cũ khi đổi provider hoặc `baseUrl` (`ai-provider.service.ts:299-312`); `uploadOpenAiFile` gán cứng `https://api.openai.com/v1/files` (`731`). Phần audit log ❔ |
| SEC-P0-03 | ⚠️ | Vẫn chỉ chặn khi `actorRole === "INSTRUCTOR"` (`learning-live-sessions.ts:453, 531, 596, 632`); `buildSessionRoleWhere` trả `undefined` cho vai trò khác (`119-131`). Route đã giới hạn bằng permission nên khó khai thác trực tiếp, nhưng logic vẫn là fail-open. Còn **167** tham số mặc định kiểu `actorId = "usr-..."` trên 27 tệp |
| SEC-P0-04 | ⚠️ | `listQuestions` và `listQuestionsPage` không nhận `actorId` nên không thể lọc theo người gọi (`learning-questions.ts:134, 176`). Các ý về ảnh câu hỏi, preview đề và `randomSeed` ❔ |
| SEC-P0-05 | ⚠️ | Biên lai nộp bài là SHA-256 không có khóa bí mật, ai cũng tự tính được (`learning-result-mapping.ts:86`). Điểm âm hoặc NaN đã bị DTO chặn (`learning.dto.ts:351`: `@IsNumber() @Min(0)`); service chỉ kiểm `> max` (`learning-grading.ts:148, 167`), nên mục này nhẹ hơn mô tả. Công bố điểm sớm và kiểm `ACTIVE` khi nộp ❔ |
| SEC-P0-06 | ⚠️ | TOTP chấp nhận lệch ±1 bước và không lưu bước đã dùng (`mfa.ts:25`); `login` bỏ qua `scrypt` khi không tìm thấy user (`auth.service.ts:74`); `requestPasswordReset` không có cooldown (`182-197`). OTP đăng nhập MFA **đã** có `failedAttempts: { lt: 5 }` (`116`), còn đổi email (`415`) và đổi mật khẩu (`505`) thì chưa |
| SEC-P0-07 | ✅ | Salt cố định `wind-edu-seed-v1` (`seed.mjs:15`), không chặn khi `NODE_ENV=production`; migration `20261116100000` xóa `audit_logs` loại identity (`migration.sql:6`) |

### 5.2 Bảo mật P1–P2

| Mã | | Bằng chứng |
| --- | --- | --- |
| SEC-P1-08 | ✅ | `main.ts` không cấu hình `trust proxy` |
| SEC-P1-09 | ⚠️ | `identity.service.ts:835` vẫn chỉ đọc `roles[0]`. Các ý còn lại ❔ |
| SEC-P1-12 | ✅ | `<iframe>` xem trước blob không có `sandbox` (`features/academic/document-rich-viewer.tsx:452`, `features/academic/inline-file-preview.tsx:45`; đường dẫn đã khác so với kế hoạch) |
| SEC-P1-13 | ⚠️ | Regex còn nguyên (`question-document-parser.ts:147`), mức độ ReDoS chưa đo. Prompt injection và giới hạn ảnh mammoth ❔ |
| SEC-P1-14 | ⚠️ | Link bài giảng đã phải khớp độ dài URL (`learning-materials.ts:329`), nhưng quota vẫn cộng theo `input.sizeBytes` do client gửi (`374`). Các đường tạo học liệu khác ❔ |
| SEC-P1-16 | ✅ | `redactSensitive` dừng ở khoảng trắng, nên với `Authorization: Bearer <token>` thì token vẫn lộ (`system-audit.ts:49-51`) |
| SEC-P2-18 | ✅ | `createDecipheriv` thiếu `authTagLength` (`secret-vault.ts:25`) |
| SEC-P2-20 | ✅ | Swagger luôn bật (`main.ts:49`); `clearCookie` thiếu `secure` (`session.controller.ts:123`) |
| P1-10, P1-11, P1-15, P1-17, P2-19, P2-21, P2-22 | ❔ | Chưa kiểm chứng |

### 5.3 Hiệu năng

| Mã | | Bằng chứng |
| --- | --- | --- |
| PERF-01 | ⚠️ | Phần lớn đã xử lý trong Phần 1 (mục 3); còn lệnh `UPDATE auth_sessions` trong `resolve` |
| PERF-02 | ❔ | Chưa đối chiếu danh mục index |
| PERF-03 | ⚠️ | Đã bỏ đồng bộ thành viên ở mỗi nhịp; vẫn poll 2 giây (`chat.service.ts:687`), và `compression()` áp cho mọi response, kể cả SSE (`main.ts:38`) |
| PERF-04 | ✅ | Trần 4 lượt tải cho toàn tiến trình (`verified-download.ts:14`); trigger outbox `FOR EACH ROW` (`20260915110000_notification_outbox_trigger/migration.sql:62`) |
| PERF-05 | ⚠️ | Vòng lặp `UPDATE` khi nộp bài đã được gộp (Phần 1); các hàm khác ❔ |
| PERF-06 | ✅ | Từ điển tiếng Anh import tĩnh (`i18n/catalog.ts:1`); `MutationObserver` chạy cả khi `vi-VN` (`i18n-provider.tsx:93-100`); KaTeX import chung trong `shared/ui/ui.tsx:5-8`; `proxy.ts:30` đặt `no-store`; `revokeObjectURL` ngay sau khi bấm tải (`api-client.ts:89`); `instructor-class-workspace.tsx` dài 6.684 dòng |

### 5.4 Nghiệp vụ và UX

| Mục | | Bằng chứng |
| --- | --- | --- |
| 4.1.1 Bảng tin lớp | ✅ | Lưu bằng `localStorage` và tự chèn bài mẫu (`class-feed-storage.ts:97-128`) |
| 4.1.2 Cài đặt lớp | ✅ | Nút "Lưu cài đặt" chỉ chạy `setTimeout` 500 ms rồi báo thành công (`instructor-class-workspace.tsx:4085-4093`). Các nút đồng giảng viên ❔ |
| 4.1.3 MiniChat | ⚠️ | Nút ghi âm gọi `alert()` (`mini-chat-widget.tsx:415`). Gửi ảnh giả và kẹt `failedMessage` ❔ |
| 4.1.4 Diễn đàn | ✅ | Số lượt thích được tính bằng `tags.length * 3 + title.length % 7` (`forum/page.tsx:622, 1186`) |
| 4.1.5 Phòng học trực tuyến | ✅ | URL Meet/Zoom được ghép từ UUID ngẫu nhiên (`learning-providers.ts:19-21, 173`); mọi provider khác Jitsi bị bỏ qua (`167`) |
| 4.1.6 Model AI mặc định | ❔ | Vẫn là `gemini-3.8-flash`, `gpt-5.6-terra`, `meta/muse-glimmer-30b` (`ai-provider.service.ts:125-127`). Cần gọi thử bằng API key thật để xác nhận các model này có tồn tại không |
| 4.2.1 Mở modal thi | ✅ | Lời gọi `POST /learner/exams/:id/attempts` nằm trong `useEffect` chạy khi mở modal (`exam-taking-modal.tsx:146-165`). Phần mất bài tự luận khi hết giờ ❔ |
| 4.2.3 Kết quả nhiều lượt | ✅ | `distinct: ["examId"]` chỉ lấy lượt mới nhất (`learning-attempts.ts:391`) |
| 4.3.1 Lưu ma trận quyền | ❌ | `UpdateRolePermissionsDto` đã khai báo `roleCode` (`identity.dto.ts:117-118`), nên request từ `roles/page.tsx:58` hợp lệ |
| 4.3.4 Phiếu hỗ trợ | ✅ | Vẫn còn `input.resolution!.trim()` (`learning-support.ts:551`) |
| 4.3.5 Múi giờ và health | ✅ | Còn 7 chỗ `toISOString().slice(0, 16)` trong 6 tệp web; `HealthService` luôn trả `status: "ok"` (`health.service.ts:5, 19`) |
| Các mục còn lại của Phần 4 | ❔ | Chưa kiểm chứng |

## 6. Vấn đề mới phát hiện (ngoài kế hoạch)

1. **Chat nạp thừa toàn bộ bản ghi người dùng.** `listConversations` và `loadConversation` dùng `members: { include: { user: true } }` (`chat.service.ts:336, 976`). Mở danh sách hội thoại của một lớp 500 học viên nghĩa là tải 500 bản ghi `users` đầy đủ, gồm cả `passwordHash` và `mfaSecretEncrypted`, trong khi `mapConversation` chỉ dùng tên và ảnh đại diện (`1046-1051`). Dữ liệu này không lộ ra API nhưng tốn RAM và IO, nên `select` đúng các trường cần dùng.
2. **Token đặt lại mật khẩu và token tắt MFA có thể được dùng hai lần nếu gửi đồng thời.** `resetPassword` (`auth.service.ts:207`) và `disableMfa` (`557`) tiêu thụ token bằng `accountToken.update({ where: { id } })` mà không kèm điều kiện `consumedAt: null`. Mức độ thấp vì người gửi vẫn phải có token, nhưng nên dùng `updateMany` có điều kiện như `consumeAccountToken` (`820-823`).
3. **Chú thích lệch với code.** JSDoc của `readCookie` ghi "giải mã giá trị percent-encoded" nhưng hàm không gọi `decodeURIComponent` (`auth.service.ts:639`). Hiện chưa gây lỗi vì cookie do server tạo.
4. Các lỗi cài đặt ở mục 4.

## 7. Thứ tự đề xuất tiếp theo

1. Sửa các lỗi ở mục 4: làm nhanh và giúp người vừa clone chạy được ngay.
2. Làm Giai đoạn 0 của kế hoạch, ưu tiên SEC-P0-01, SEC-P0-02 và SEC-P0-07 (đã xác nhận vẫn còn nguyên).
3. Chạy lại benchmark `class-501-*` để đo hiệu quả của Phần 1 trước khi làm UPG-1.x.
