# Wind EDU

Wind EDU là nền tảng vận hành trung tâm giảng dạy song ngữ Việt–Anh. Hệ thống kết nối quản lý khóa học và lớp, học liệu, bài tập, đề thi, chấm điểm, giao tiếp, hỗ trợ người dùng, báo cáo vận hành và các công cụ AI trong một workspace thống nhất.

Backend áp dụng quyền theo vai trò, quan hệ với lớp và trạng thái nghiệp vụ. Các thao tác quan trọng dùng transaction, khóa phiên bản, audit và idempotency; việc ẩn nút trên giao diện không thay thế kiểm tra quyền ở API.

## Tổ chức mã nguồn

- Backend giữ controller và lớp service làm điểm vào ổn định. Với học tập, học vụ và hệ thống, phần xử lý nằm trong `operations/`, chia theo nghiệp vụ như ghi danh, phân công giảng viên, quản lý học liệu và chấm điểm. Sửa quy tắc tại file nghiệp vụ tương ứng thay vì thêm tiếp vào service lớn.
- Các file `*.context.ts` mô tả phụ thuộc và trạng thái nội bộ bằng kiểu tĩnh; service sở hữu trạng thái và cung cấp truy cập tới cùng một phiên bản. Các file `*.shared.ts` chứa kiểu, hằng số và hàm thuần dùng chung trong miền. Các lời gọi nội bộ vẫn đi qua service để giữ hành vi và điểm chặn kiểm thử hiện có.
- API đối soát AI có DTO, service và controller riêng; `ai-grading-operations.ts` chỉ giữ đường import tương thích.
- Bảy màn hình lớn nằm tại `apps/web/src/features/`: `exams`, `academic`, `operations`, `settings`, `teaching`, `messages`, `class-detail`. `page.tsx` chỉ trỏ tới màn hình; `*-screen.tsx` lắp ghép giao diện, `use-*-model.tsx` quản lý trạng thái/tải dữ liệu/hành động, `*-dialog.tsx` xử lý giao diện hộp thoại theo nghiệp vụ và `*.shared.tsx` chứa phần dùng chung trong tính năng.
- Component riêng của tính năng không đưa vào thư viện UI chung. `apps/web/src/components/` tiếp tục chứa các thành phần dùng lại ở nhiều nơi.
- Chú thích tiếng Việt giải thích trách nhiệm của hàm và các ràng buộc quan trọng, không diễn giải từng dòng. `pnpm comments:check` kiểm tra hàm có tên, phương thức có thân và callback có tên qua `useCallback` trong mã nguồn, script và kiểm thử. Đây là kiểm tra sự hiện diện, không thay thế việc đọc và đánh giá chất lượng chú thích; callback nội tuyến đơn giản, getter/setter chuyển tiếp và mã sinh tự động không thuộc phép đếm.
- `docs/` là tài liệu hỏi đáp riêng tại máy, giữ nguyên nội dung và quy tắc bỏ qua hiện tại; không dùng thư mục này làm nơi chứa mã thực thi hoặc tài liệu bắt buộc cho build. `.gitignore` không tự bỏ theo dõi file đã được Git quản lý từ trước.

## Tính năng

### Cập nhật bảo mật và kiểm thử

- Trước khi khởi động bản cập nhật này trên database ứng dụng, chạy `pnpm db:deploy`.
- `GET /admin/users` trả `{ items, total, active, locked, page, pageSize }`, không còn trả mảng trực tiếp. Query `page` từ 1–10000, `pageSize` từ 1–50, `query` tối đa 200 ký tự; tìm kiếm không phân biệt hoa thường.
- Tải học liệu từ lưu trữ cục bộ được stream trực tiếp: checksum SHA-256 tính trên luồng đọc (lưu đệm 5 phút), không tạo tệp tạm, hỗ trợ HTTP Range 206/416. Với Cloudinary, yêu cầu Range đọc thẳng từ kho; tải toàn bộ tệp vẫn kiểm checksum trên tệp tạm (tối đa 500 MiB) nên máy chạy API cần đủ dung lượng tạm. Tối đa 128 lượt tải đồng thời mỗi tiến trình (`DOWNLOAD_CONCURRENCY`).
- Test API và Playwright dùng `WIND_TEST_DB_NAME` (mặc định `trung_tam_giang_day_test`), bắt buộc hậu tố `_test`. Chuẩn bị riêng bằng `pnpm --filter @wind-of-fall/api db:test:prepare`; không dùng dữ liệu thật trong database test.
- Test API luôn dùng lưu trữ cục bộ tại `apps/api/test/results/storage` và tắt antivirus, bất kể `STORAGE_PROVIDER`/`ANTIVIRUS_PROVIDER` trong `.env`; không gọi Cloudinary/ClamAV và không ghi vào thư mục dữ liệu phát triển.
- Playwright khởi động server riêng ở cổng 3300/4400; chỉ tái sử dụng server có sẵn khi đặt `PLAYWRIGHT_REUSE_SERVER=1`.

### Khóa học, lớp và học liệu

- Quản lý khóa học theo phiên bản; lớp ghim đúng snapshot chương trình đang sử dụng.
- Phân công giảng viên chính/đồng giảng viên, bàn giao trách nhiệm và kiểm tra trùng lịch thực tế.
- Ghi danh thủ công hoặc hàng loạt, giới hạn sĩ số, ghi danh muộn và gỡ/ghi danh lại an toàn.
- Không gian lớp tập trung: tổng quan, học tập, đánh giá, thành viên và trao đổi.
- Kho tài liệu tổ chức theo khóa học, môn học và lớp; giảng viên công bố trực tiếp hoặc ẩn học liệu, tệp nghi nhiễm bị cách ly tự động và thay tệp sẽ xóa tệp cũ.
- Tệp được kiểm tra MIME, kích thước, checksum và quyền trước khi tải; liên kết tải có thời hạn.

### Bài tập, đề thi và kết quả

- Bài tập hỗ trợ công bố, gia hạn, đóng bài, rubric và nhiều lần nộp. Hệ thống lưu bài nộp hiện hành.
- Bài nộp hỗ trợ nội dung trực tiếp và tối đa 5 tệp; điểm và nhận xét mới nhất được lưu trên bài nộp.
- Ngân hàng câu hỏi hỗ trợ một đáp án, nhiều đáp án, đúng/sai, điền ngắn và tự luận.
- Câu hỏi và ảnh được phiên bản hóa; đề nháp có thể sửa trực tiếp nội dung, lựa chọn, đáp án và điểm từng câu.
- Giảng viên phát hành đề sau khi hệ thống kiểm tra cấu trúc và xác nhận các câu chưa duyệt; quản lý trung tâm chỉ xem trước đề (có ghi audit). Sổ điểm lấy lượt đã chấm có điểm cao nhất của mỗi học viên.
- Học viên được tự động lưu đáp án, tự động nộp theo đồng hồ server và không tạo lượt nộp trùng.
- Kết quả, gradebook, báo cáo tiến độ và phúc khảo sử dụng cùng quy tắc nghiệp vụ.

### Chat, diễn đàn và thông báo

- Danh bạ theo lớp, tìm người dùng có hoặc không dấu và mở đúng hội thoại trong tối đa hai thao tác.
- Một hội thoại riêng duy nhất cho mỗi cặp người dùng; chat lớp tự đồng bộ membership và chuyển chỉ đọc khi lớp đóng.
- Tin nhắn realtime qua SSE, cursor pagination, unread, read receipt, reply, mention, tìm kiếm, mute.
- Gửi văn bản, ảnh và tệp có idempotency; composer dùng Enter để gửi và Shift+Enter để xuống dòng.
- Preview ảnh trực tiếp, nhóm tin theo mốc 30 phút và chỉ hiện thao tác trả lời khi hover/focus.
- Thẻ ngữ cảnh bài học/bài nộp luôn kiểm tra lại quyền của người nhận trước khi trả dữ liệu.
- Diễn đàn hỗ trợ ghim, khóa, chỉnh sửa, ẩn nội dung.
- Thông báo có deep link đúng đối tượng, click-outside để đóng và đồng bộ trạng thái đã đọc.

### Lớp trực tuyến và hỗ trợ

- Lập lịch và thay đổi buổi học có kiểm tra cửa sổ thời gian và múi giờ.
- Jitsi hoạt động trực tiếp; Google Meet và Zoom chỉ được bật sau khi có OAuth/webhook production hợp lệ.
- Bản ghi chỉ cấp URL sau cổng kiểm tra trạng thái, thời hạn và quyền hiện tại.
- Phiếu hỗ trợ có SLA, người xử lý, trao đổi, tệp bằng chứng, kết quả và xác nhận đóng của người gửi.
- Can thiệp học tập hỗ trợ giao việc, nhận việc, bàn giao, hoàn tất hoặc hủy kèm kết quả/lý do.

### AI có kiểm soát

- Hỗ trợ Gemini, OpenAI, NVIDIA NIM và provider Custom tương thích OpenAI.
- Admin quản lý API key, provider/model riêng cho bảy tác vụ: quét ảnh đề, sinh đề, OCR tài liệu, hỏi đáp tài liệu và bộ ôn tập, hỏi đáp bài giảng, gợi ý chấm bài và gia sư AI; đặt hạn mức hỏi đáp AI theo học liệu và theo ngày.
- Có thể tải danh sách model theo chính API key hiện tại hoặc nhập model thủ công; danh sách được chuẩn hóa và giới hạn kích thước.
- Tạo đề theo số lượng, ma trận loại câu, độ khó, ngôn ngữ và ngữ cảnh tài liệu của khóa học.
- Khi không có tài liệu phù hợp, luồng sinh đề có thể dùng tìm kiếm Internet nếu provider/tác vụ được cấu hình hỗ trợ.
- Kết quả sinh đề được sửa trực tiếp trước khi phát hành; hệ thống kiểm tra ma trận, cấu trúc đáp án và câu hỏi trùng.
- Hỏi đáp tài liệu trả nguồn trích dẫn, ghim đúng phiên bản và lưu lịch sử riêng theo người dùng.
- Hỏi đáp bài giảng/học liệu đọc văn bản, DOCX, PPTX (nội dung slide và ghi chú), PDF và ảnh; PDF dài trên 15 trang, video, âm thanh và liên kết YouTube được gửi trực tiếp tới Gemini (tệp tối đa 12 MB). Cây câu hỏi gợi ý (tối đa 20 tầng) được lưu đệm dùng chung giữa người học.
- Gia sư AI theo phương pháp gợi mở: giảng viên bật cho từng đề, học viên hỏi trong lúc đang làm bài và nhận gợi ý thay vì đáp án; có hạn mức theo câu và theo đề.
- Bộ ôn tập tạo tóm tắt và flashcard, cho phép sửa, phát hành và thu hồi mà không đổi snapshot đã phát hành.
- Chấm AI theo rubric từ văn bản, TXT, DOCX, PDF, PNG, JPEG và WebP; DOCX được đọc cục bộ, PDF/ảnh dùng OCR.
- Gợi ý AI không tự lưu điểm: giảng viên phải xem nguồn, xác nhận và chủ động áp dụng.

### Chống gọi AI trùng

Các tác vụ sinh đề, OCR, hỏi đáp, bộ ôn tập và chấm bài dùng claim bền vững trong PostgreSQL:

- Khóa được tạo trước khi gọi provider và gắn với người dùng, nguồn, phiên bản cùng fingerprint yêu cầu.
- Kết quả `READY` được phát lại sau khi process restart mà không cần gọi provider.
- Trạng thái `GENERATING` hoặc `UNCERTAIN` không được tự động retry để tránh tính phí hai lần.
- Admin chỉ có thể mở lại sau khi ghi bằng chứng provider chưa tiếp nhận, xử lý hoặc tính phí.
- Việc mở lại dùng CAS và audit nguyên tử, chuyển sang `RETRY_AUTHORIZED`; nhiều worker cạnh tranh chỉ một worker được gọi provider.
- Không có fallback RAM cho tác vụ AI cần chống trùng; thiếu database bền vững trả lỗi rõ ràng trước khi gọi AI.

### Quản trị và vận hành

- Tài khoản nhiều vai trò, ma trận quyền, impact preview và bàn giao công việc trước khi đổi quyền.
- Tài khoản do quản trị hệ thống hoặc quản lý trung tâm cấp (quản lý không cấp được vai trò quản trị); xác minh email, phiên server-side, CSRF, TOTP MFA và mã khôi phục.
- Báo cáo, export tệp thật, backup, restore drill/operational và background worker có lease/retry.
- Legal hold có vòng đời tạo, xem và giải tỏa; danh mục `AI_RESULTS` quản lý kết quả AI đã hoàn tất.
- Audit log, health overview, metrics, outbox, cảnh báo và hàng đợi đối soát AI metadata-only.

### Song ngữ Việt–Anh

- Toàn bộ workspace hỗ trợ `vi-VN` và `en-US`.
- Locale được lưu ở cookie, local storage và hồ sơ người dùng; `html[lang]`, ngày giờ và số đổi theo locale.
- Web gửi `Accept-Language`; API trả thông báo nghiệp vụ tương ứng.
- Nội dung do người dùng tạo, tên khóa học/lớp và tên tệp không bị tự động dịch.
- Quality gate i18n chặn chuỗi giao diện hoặc lỗi API mới chưa có bản dịch.

## Kiến trúc và công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| API | NestJS 11, REST API versioned, Swagger/OpenAPI |
| Dữ liệu | PostgreSQL 18, Prisma ORM 7, node-postgres adapter |
| Realtime | Server-Sent Events |
| Email | Resend với idempotency key |
| Object storage | Local hoặc Cloudinary authenticated assets |
| Xác thực | Server session, CSRF, TOTP MFA |
| Kiểm thử | Vitest, Testing Library, Playwright, axe-core |
| Workspace | pnpm monorepo |

```text
TrungTamHoTro/
├── apps/
│   ├── api/
│   │   ├── prisma/             # Schema, migration và seed PostgreSQL
│   │   ├── scripts/            # Database thử độc lập, benchmark và explain truy vấn
│   │   ├── src/auth/           # Session, OAuth, xác minh, MFA và RBAC
│   │   ├── src/identity/       # Người dùng, vai trò và quyền
│   │   ├── src/domains/
│   │   │   ├── learning/       # Khóa học, lớp, học liệu, khảo thí, chat, báo cáo
│   │   │   │   └── operations/ # Use case theo nghiệp vụ, giữ transaction/CAS/idempotency
│   │   │   └── system/         # Cấu hình, AI provider và vận hành hệ thống
│   │   │       └── operations/ # Audit, backup, export và worker
│   │   ├── src/infrastructure/ # Email, storage, backup, outbox và antivirus
│   │   └── src/observability/  # Metrics và telemetry
│   └── web/
│       ├── src/app/            # Route adapter Next.js, giữ nguyên public URL
│       ├── src/features/       # Capability dùng chung nhiều role
│       ├── src/roles/          # Composition theo admin, manager, instructor, learner
│       ├── src/shared/         # UI, auth và layout dùng chung
│       ├── src/components/     # Thành phần cũ đang chờ phân loại, không thêm mới
│       ├── src/i18n/            # Runtime và catalog Việt–Anh
│       └── test/               # Vitest (unit) và Playwright (e2e)
├── packages/contracts/         # Hợp đồng dùng chung
├── scripts/                    # Load test và kiểm tra chú thích
└── .env.example                # Mẫu cấu hình không chứa API key thật
```

### Quy tắc phụ thuộc sau refactor

- `src/app` của web chỉ làm route adapter; màn hình và trạng thái nằm trong `src/features` hoặc `src/roles`.
- `src/shared` không import ngược từ `src/roles`; feature dùng chung không phụ thuộc vào một role cụ thể.
- API `src/domains/learning` và `src/domains/system` giữ nghiệp vụ theo bounded context; quyền vẫn kiểm tra ở guard và service, không suy ra từ vị trí thư mục.
- `prisma/`, migration, generated client, `.env` và API route contract không thuộc phạm vi đổi cấu trúc.
- `src/components` chỉ nhận code mới khi thành phần thực sự được dùng bởi nhiều capability; code nghiệp vụ mới phải đặt trong feature/role owner.

Dự án chạy trực tiếp trên máy, không yêu cầu Docker.

## Yêu cầu môi trường

- Node.js `>=24`.
- pnpm `>=11` qua Corepack.
- PostgreSQL 18 đang hoạt động.
- Git.

```powershell
node --version
corepack --version
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' --version
```

## Cài đặt nhanh

```powershell
corepack enable
corepack prepare pnpm@11.19.0 --activate
corepack pnpm install
Copy-Item .env.example .env
```

Sửa `.env`, sau đó tạo database:

```sql
CREATE DATABASE trung_tam_giang_day
  WITH OWNER = postgres
       ENCODING = 'UTF8';
```

Kiểm tra cấu hình, áp migration và seed:

```powershell
corepack pnpm db:doctor
corepack pnpm db:deploy
corepack pnpm db:seed
```

Khởi chạy web và API:

```powershell
corepack pnpm dev
```

Hoặc dùng hai terminal:

```powershell
# Terminal 1
corepack pnpm dev:api

# Terminal 2
corepack pnpm dev:web
```

| Dịch vụ | Địa chỉ |
| --- | --- |
| Web | [http://localhost:3000](http://localhost:3000) |
| API | [http://localhost:4000/api/v1](http://localhost:4000/api/v1) |
| Health | [http://localhost:4000/api/v1/health](http://localhost:4000/api/v1/health) |
| Swagger | [http://localhost:4000/api/docs](http://localhost:4000/api/docs) |
| Metrics | [http://localhost:4000/api/v1/observability/metrics](http://localhost:4000/api/v1/observability/metrics) |

## Cấu hình môi trường

Không commit `.env`, API key, secret, credential provider hoặc dữ liệu người dùng thật.

### Ứng dụng và PostgreSQL

```dotenv
NODE_ENV=development
API_PORT=4000
API_PREFIX=api
API_VERSION=1
WEB_ORIGIN=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1

DB_HOST=localhost
DB_USER=postgres
DB_PASSWORD=CHANGE_ME
DB_NAME=trung_tam_giang_day
DB_PORT=5432
DATABASE_CONNECT_ON_START=true
DB_BACKUP_TIMEOUT_MS=30000
PG_DUMP_PATH=pg_dump
PG_RESTORE_PATH=pg_restore
```

Production và mọi tác vụ AI chống trùng phải dùng `DATABASE_CONNECT_ON_START=true`. Một số fixture phát triển cũ có thể đọc dữ liệu trong bộ nhớ khi database tắt, nhưng không được xem đây là chế độ vận hành thật.

### Lưu trữ

Lưu cục bộ:

```dotenv
STORAGE_PROVIDER=local
STORAGE_ROOT=C:/path/to/wind-edu-data
STORAGE_SIGNING_SECRET=CHANGE_ME_WITH_AT_LEAST_32_CHARACTERS
```

Hoặc Cloudinary:

```dotenv
STORAGE_PROVIDER=cloudinary
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_FOLDER=wind-edu
STORAGE_SIGNING_SECRET=CHANGE_ME_WITH_AT_LEAST_32_CHARACTERS
```

### Email và xác thực

```dotenv
RESEND_API_KEY=
RESEND_FROM=Wind EDU <noreply@your-verified-domain.example>

AUTH_ENCRYPTION_SECRET=CHANGE_ME_WITH_AT_LEAST_32_CHARACTERS
MFA_ISSUER=Wind EDU
```

`RESEND_FROM` trên production phải dùng domain đã xác minh, không dùng `resend.dev`.

### Antivirus, rate limit và lớp trực tuyến

```dotenv
ANTIVIRUS_PROVIDER=disabled
CLAMAV_HOST=127.0.0.1
CLAMAV_PORT=3310
CLAMAV_TIMEOUT_MS=15000

RATE_LIMIT_TTL_MS=60000
RATE_LIMIT_MAX=100
LOG_LEVEL=info

LIVE_PROVIDER_RETRY_LIMIT=2
LIVE_PROVIDER_FALLBACK_ORDER=GOOGLE_MEET,ZOOM,JITSI
LIVE_PROVIDER_SIMULATED_FAILURES=
```

Production yêu cầu `ANTIVIRUS_PROVIDER=clamav`. Các giá trị mô phỏng lỗi provider chỉ phục vụ phát triển/kiểm thử.

## Cấu hình AI

API key AI không được đặt trong source hoặc gửi từ màn hình giảng viên. Sau khi đăng nhập bằng quản trị hệ thống:

1. Mở **Cấu hình hệ thống → AI và quét đề**.
2. Thêm Gemini, OpenAI, NVIDIA NIM hoặc Custom provider.
3. Nhập API key, endpoint nếu cần và chọn model.
4. Dùng **Tải model** để lấy danh sách model tài khoản hiện được phép sử dụng.
5. Chạy kiểm tra kết nối rồi bật provider.
6. Gán provider/model cho từng tác vụ AI.

API key được mã hóa trước khi lưu bằng `AUTH_ENCRYPTION_SECRET`. Model gửi từ client không được dùng để vượt cấu hình tác vụ của admin.

UAT chất lượng, billing và tình huống mất phản hồi vẫn cần API key cùng ngân sách provider thật; test tự động chỉ mô phỏng biên provider để không phát sinh chi phí.

## Dữ liệu seed

`db:seed` có thể chạy lặp lại và dùng mật khẩu trong `SEED_DEFAULT_PASSWORD`.

| Vai trò | Tài khoản mặc định |
| --- | --- |
| Quản trị hệ thống | `admin@wind.edu.vn` |
| Quản lý trung tâm | `manager@wind.edu.vn` |
| Giảng viên | `instructor@wind.edu.vn` |
| Học viên | `learner@wind.edu.vn` |

Trường đăng nhập là `Tài khoản`; với dữ liệu seed, username trùng email. Không dùng mật khẩu seed trong production.

## Database thử độc lập

Các integration test ghi dữ liệu chỉ được chạy trên database có hậu tố `_test`:

```powershell
corepack pnpm --filter @wind-of-fall/api db:test:prepare
```

Reset database thử (xóa và tạo lại, áp migration và seed; script đã kèm cờ `--confirm`):

```powershell
corepack pnpm --filter @wind-of-fall/api db:test:reset
```

Không chạy lệnh reset hoặc migration của dự án trên database chứa dữ liệu ngoài Wind EDU.

## Kiểm tra chất lượng

Chạy toàn bộ quality gate:

```powershell
corepack pnpm check
```

Các lệnh riêng:

```powershell
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm test:e2e
corepack pnpm test:load
corepack pnpm --filter @wind-of-fall/web i18n:check
```

Khi kiểm tra một thay đổi có ghi database, phải dùng `trung_tam_giang_day_test`, không dùng database local đang chứa dữ liệu kiểm thử thủ công.

Lưu ý khi chạy E2E:

- Cài trình duyệt một lần: `corepack pnpm --filter @wind-of-fall/web exec playwright install chromium firefox`.
- Dừng `corepack pnpm dev` trước khi chạy `test:e2e`. Next.js 16 chỉ cho một `next dev` trong cùng thư mục, nên server web của Playwright (cổng 3300) sẽ không khởi động được nếu dev server đang chạy.
- Ba cấu hình trình duyệt: Chromium desktop, Chromium di động (Pixel 7) và Firefox desktop.

Đo tải nộp bài (cần build API trước, tự khởi động API riêng ở cổng 4406):

```powershell
corepack pnpm build
cd apps/api
node scripts/benchmark-exam-500.mjs --database trung_tam_giang_day_test
```

Kịch bản mô phỏng 500 học viên làm đề 50 câu nhiều loại, nộp với 100 yêu cầu đồng thời, gửi lại một số yêu cầu nộp để kiểm tra idempotency rồi đối soát số lượt làm và câu trả lời trong database.

Bộ test sao lưu/khôi phục PostgreSQL chỉ chạy khi `PG_DUMP_PATH` và `PG_RESTORE_PATH` là đường dẫn tuyệt đối tồn tại trên máy (ví dụ `/usr/lib/postgresql/18/bin/pg_dump`); nếu chỉ ghi tên lệnh, bộ test này được bỏ qua.

### Kết quả kiểm chứng gần nhất

Chạy ngày 09/12/2026 trên nhánh `dev`, Node.js 24.23.0, pnpm 11.19.0, PostgreSQL 18, máy Intel Core i7-3770 (8 luồng), database `trung_tam_giang_day_test` được reset trước mỗi nhóm kiểm thử.

| Bước | Kết quả |
| --- | --- |
| `comments:check` | 2837/2837 hàm và phương thức có chú thích trong 536 tệp |
| `lint`, `typecheck` | Đạt |
| Test API (Vitest + PostgreSQL thật) | 145/145 tệp; 1081 ca đạt, 3 ca bỏ qua theo thiết kế (ca chỉ áp dụng cho một trong hai miền chấm bài/bộ ôn tập), 0 lỗi |
| Test web (Vitest + Testing Library) | 90/90 tệp; 498/498 ca đạt |
| `build` | Đạt |
| `i18n:check` | Giao diện 3897/3897 chuỗi, thông báo API 765/765 chuỗi đã có bản dịch |
| E2E (Playwright) | 51/51 ca đạt trên Chromium desktop, Chromium di động và Firefox (khoảng 21 phút) |
| Đo tải nộp bài | 500/500 lượt nộp thành công trong 6,88 giây (72,7 lượt/giây); p50 1331 ms, p95 1518 ms, p99 2034 ms, tối đa 2141 ms; 10/10 lượt gửi lại trả đúng kết quả cũ; đối soát 500 lượt làm, 25.000 câu trả lời, 0 sai lệch |

Đăng nhập và bắt đầu bài cho 500 học viên mất 6,77 giây trước khi đo pha nộp bài. Kết quả đo tải phản ánh một máy cá nhân với PostgreSQL cục bộ, không thay thế đo tải trên cấu hình production.

## Tài liệu dự án

- [Định hướng sản phẩm web](apps/web/PRODUCT.md)
- [Quy chuẩn giao diện web](apps/web/DESIGN.md)

## Trạng thái tích hợp ngoài

- Jitsi: đã có adapter hoạt động.
- Google Meet/Zoom: cần OAuth app, redirect URI, webhook secret và subscription production; hệ thống không tạo URL giả để báo thành công.
- AI provider live: chức năng đã hoàn thiện ở tầng ứng dụng, nhưng UAT chất lượng/billing/log cần credential thật.
- Chat ngoài lớp và nhóm tự tạo: đang deferred đến khi có quyết định sản phẩm.

## Quy ước đóng góp

### Vận hành sau hardening

- Web dùng CSP nonce riêng cho mỗi request và không cache HTML dùng chung. Reverse proxy phải giữ CSP/header gốc; inline CSS vẫn được cho phép cho React/KaTeX, inline JavaScript không được cho phép trong production.
- Upload học liệu giữ trần 500 MB nhưng ghi xuống thư mục tạm, tối đa 8 upload đồng thời **mỗi process** (`UPLOAD_CONCURRENCY`); request vượt năng lực nhận HTTP 429. Cần cấp đủ dung lượng đĩa tạm và cấu hình body/request timeout ở reverse proxy.
- Backup/restore dùng tệp custom-format `.dump`, checksum tăng dần và kiểm tra kích thước trước restore. Tệp tạm được dọn khi tác vụ kết thúc; khi máy/process bị kill cứng, vận hành cần đối soát thư mục `wind-private-*` trong temp của tài khoản dịch vụ trước khi dọn tệp còn sót.
- Outbox dùng lease 5 phút. Job quá 8 lần thử hoặc retry không chắc chắn ngoài cửa sổ 23 giờ từ lúc tạo event chuyển `DEAD_LETTER`; phải đối soát provider trước khi gửi lại, không tự đổi hàng loạt về `PENDING`.
- `GET /materials` trả tối đa 50 bản ghi/trang (tham số `page`). Client cần tổng số và bộ lọc dùng `GET /materials/search`; giao diện đã chuyển sang phân trang server, không tải toàn bộ kho.
- Chạy `corepack pnpm audit --prod` định kỳ. Kết quả không có advisory chỉ nói về lỗ hổng dependency đã biết, không thay thế pentest hoặc đo tải trên cấu hình production.
- Chưa có benchmark production hoặc UAT Cloudinary/ClamAV/Resend với dịch vụ thật. Kiểm thử hiện dùng PostgreSQL local, HTTP multipart thật và adapter/provider mô phỏng; cần xác minh quota, latency, TLS/proxy và giới hạn tài nguyên khi triển khai.

### Quy tắc thay đổi

- Không commit `.env`, secret, API key hoặc dữ liệu người dùng thật.
- Biến môi trường mới phải được thêm vào `.env.example` và schema kiểm tra backend.
- Thay đổi database phải có Prisma migration và kiểm thử PostgreSQL tương ứng.
- Luồng nghiệp vụ mới phải kiểm tra quyền ở backend, xử lý cạnh tranh và có regression test.
- Chuỗi giao diện/lỗi API mới phải qua quality gate i18n.
- Chạy `corepack pnpm check` trước khi merge.
- Chia commit theo một thay đổi logic để có thể review và rollback độc lập.
