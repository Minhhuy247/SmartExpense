# SmartExpense AI V3
Ứng dụng quản lý thu chi cá nhân và tự động hóa tài chính. Giao diện tiếng Việt, React/Vite, Node.js/Express, Supabase (PostgreSQL + Auth), n8n, Ollama + Qwen3 4B, Web Speech API.

## 1. Cấu trúc

```
SmartExpense-AI-V3/
├── src/
│   ├── components/       # Thành phần giao diện, biểu mẫu, biểu đồ
│   ├── pages/            # Các màn hình nghiệp vụ
│   ├── api.js            # Giao tiếp API, phiên Supabase
│   ├── export.js         # CSV, XLSX
│   ├── App.jsx           # Điều hướng, phiên, thông báo
│   └── styles.css        # Giao diện responsive
├── server/
│   ├── index.js          # Express API, xác thực, CRUD, automation
│   ├── db.js             # Supabase client, phân trang
│   ├── validation.js     # Kiểm tra dữ liệu nghiệp vụ
│   └── ai.js             # Ollama, đầu ra JSON, quyền đồng ý
├── shared/finance.js     # Hàm tính toán và ngày giờ dùng chung
├── supabase/00_CAI_DAT_V3.sql
├── n8n/                  # 3 workflow, mỗi workflow 12 node
├── tests/                # Kiểm thử độc lập, không nạp dữ liệu vào app
└── .env.example
```

## 2. Cài từ đầu (Ubuntu)

Yêu cầu Node.js 22 trở lên (máy bạn đã có Node 24), npm, Supabase SmartExpense-V2 đang hoạt động, n8n cài trực tiếp trên Ubuntu.

### Bước 1 — Giải nén, mở VS Code

```bash
cd ~/Downloads
unzip SmartExpense-AI-V3.zip
cd SmartExpense-AI-V3
code -n .
npm ci
cp .env.example .env
```

Nếu thư mục đã có, không ghi đè bản đang dùng. Sao lưu dữ liệu và lưu V2 ở nhánh Git riêng.

### Bước 2 — Supabase

1. Mở project **SmartExpense-V2**. Kiểm tra project không bị pause.
2. Tắt WF01, WF02, WF03 V2 trước khi nâng cấp, tránh hai bản cùng chạy.
3. Sao lưu các bảng quan trọng bằng công cụ xuất dữ liệu/dump của bạn. V3 không xóa dữ liệu cũ, nhưng thay chính sách RLS của các bảng SmartExpense.
4. SQL Editor → New query → dán toàn bộ **supabase/00_CAI_DAT_V3.sql** → Run. Nếu Supabase báo bật RLS, chọn bật. SQL tự bật RLS trên các bảng.
5. Authentication → Providers / Sign In / Email → tắt **Confirm email** theo yêu cầu demo. Giữ Email provider bật. Việc tắt xác minh email có nghĩa người khác có thể đăng ký bằng email chưa được xác nhận; không nên coi email đã xác thực. Mật khẩu vẫn do Supabase Auth xử lý.
6. Project URL trong mục Connect hoặc Project Settings / API. Lấy public **publishable** (hoặc legacy anon) key và secret **service_role** (hoặc secret key) từ API Keys.
7. Mở `.env` ở gốc, điền:
   - SUPABASE_URL: URL project thật, không có /rest/v1
   - SUPABASE_ANON_KEY: publishable/anon key
   - SUPABASE_SERVICE_ROLE_KEY: secret/service_role key (chỉ Node.js)
   - AUTOMATION_TOKEN: chuỗi ngẫu nhiên dài (tạo ở dưới)
   - OLLAMA_MODEL=qwen3:4b: mô hình AI cục bộ
   - PORT=3001

Tạo token tự động hóa trong terminal:
```bash
openssl rand -hex 32
```
Copy kết quả vào AUTOMATION_TOKEN. Không gửi token hoặc service_role lên GitHub. File .env được đưa vào .gitignore.

### Bước 3 — Chạy frontend + backend

```bash
npm run dev
```
Mở http://127.0.0.1:5173. Vite chuyển /api về Node.js 3001. Đăng nhập tài khoản cũ hoặc đăng ký tài khoản mới; không cần xác minh email nếu đã tắt Confirm email.

### Bước 4 — Bật AI (tuỳ chọn)

Cài Ollama, chạy `ollama pull qwen3:4b`, kiểm tra dịch vụ tại 127.0.0.1:11434 và khởi động lại Node.js. Vào Cài đặt, bật "Bật phân tích AI cục bộ (Ollama)", lưu. Node.js chỉ gửi nội dung nhập và số liệu tổng hợp cần thiết đến mô hình trên máy chủ cục bộ; gợi ý AI phải được duyệt trước khi ghi giao dịch. Nếu dùng domain công khai, nội dung người dùng nhập vẫn được gửi tới máy chủ SmartExpense của bạn qua mạng.
- Chọn Giao dịch → Nhập AI → gõ một hoặc nhiều khoản thu chi → Phân tích → kiểm tra/sửa → Xác nhận lưu.
- Microphone dùng Web Speech API, cần Chrome/Edge có hỗ trợ và quyền microphone. Nhận dạng giọng nói có thể sử dụng dịch vụ của trình duyệt. Localhost hoặc HTTPS được yêu cầu; nếu không hoạt động, nhập văn bản.
- Ollama không dùng để tính toán tiền. Node.js tính tổng; dự kiến chi là ngoại suy đơn giản, có nhãn ước tính và chỉ hiện nếu đủ dữ liệu. Không có chatbot.

### Bước 5 — n8n

Mở terminal thứ hai:
```bash
n8n start
```
Mở http://127.0.0.1:5678.

1. Credentials → New → Header Auth.
   - Name (tên credential): SmartExpense V3 Automation
   - Header Name: Authorization
   - Value: Bearer <AUTOMATION_TOKEN thật trong .env>
2. Tạo ba workflow bằng Import from File. Mỗi file JSON trong thư mục n8n là một workflow riêng. Không cần nhập URL Supabase vào n8n vì Node.js xử lý kết nối.
3. Mở từng HTTP Request node (03, 05, 07, 09, 11), chọn Generic Credential Type → Header Auth → credential vừa tạo. Workflow không chứa secret và không tự chọn credential của bạn.
4. Node 02 mặc định http://127.0.0.1:3001. Nếu Node.js/n8n cùng máy, giữ nguyên. Nếu đổi port Node.js, sửa node 02 cả ba WF và proxy Vite nếu dev.
5. Nhấn Execute workflow thử từng cái. Node 03 xác nhận service role và database. Kết quả count=0 là hợp lệ khi không có việc đến hạn. Mỗi workflow có 12 node với 5 HTTP requests; node Code xác minh kết quả và tổng hợp.
6. Save/Publish hoặc bật Active tùy phiên bản n8n. Kiểm tra Executions. Không bật lại các workflow V2.
7. Workflow chỉ chạy khi Node.js, n8n, Supabase hoạt động. n8n không cần đưa ra Internet; không công khai editor n8n hoặc service key.

| Workflow | Lịch mặc định | Tác vụ |
|---|---|---|
| WF01 | Mỗi 2 phút | Sinh khoản định kỳ đến hạn, xử lý hàng đợi, thông báo chi bất thường (ít nhất 5 khoản cùng danh mục trước đó, chi ≥ 3 lần trung bình), kiểm tra hàng đợi |
| WF02 | Mỗi 5 phút | Cảnh báo gần/vượt hạn mức tháng hiện tại, nhắc đến hạn, không gửi trùng |
| WF03 | Hằng ngày 07:00 Việt Nam | Lưu báo cáo tháng vừa kết thúc cho tài khoản đã bật, nhận xét AI nếu đồng ý, thông báo báo cáo |

Mỗi WF có các node: lịch → cấu hình → kiểm tra kết nối → validate → tác vụ 1 → validate → tác vụ 2 → validate → tác vụ 3 → validate → nhật ký → tổng hợp. WF03 xử lý tối đa 1 nhận xét AI mỗi lần chạy để giới hạn thời gian; kết quả AI lỗi được đếm riêng; chạy lại khi AI hoạt động. Bật lại định kỳ đã tạm dừng sẽ bù các kỳ đến hạn chưa tạo (tối đa 90 kỳ mỗi lượt, không tạo trùng). Báo cáo tự động là snapshot tháng trước tại thời điểm tạo, không tự ghi đè nếu bạn sửa giao dịch lịch sử; báo cáo theo kỳ trong giao diện luôn tính từ dữ liệu mới. 

### Bước 6 — Demo trên domain myprojectvku.id.vn (nếu muốn)

Dừng `npm run dev` bằng Ctrl+C. Sau đó:
```bash
npm run build
npm start
```
Mở http://127.0.0.1:3001. Node.js phục vụ cả frontend lẫn API, không cần chạy Vite nữa. n8n vẫn chạy cổng 5678 độc lập, gọi API cổng 3001.

Nếu bạn đang sử dụng Tunnelto và đã cấu hình domain cũ, xem `tunnelto list` và cập nhật forwarding của **myprojectvku.id.vn** từ cổng cũ 5173 sang 3001 trong dashboard hoặc theo trợ giúp CLI `tunnelto add -h`. Không xóa tunnel nếu chưa biết chắc cần tạo lại. Giữ HTTPS. Kiểm tra domain và API /api/health. Không mở cổng n8n công khai.

## 3. Luồng nghiệp vụ và phân quyền

```
React ─ HTTPS /api ─ Node.js Express ─ Supabase (JWT + RLS)
  └─ Supabase Auth (email + password)
Node.js ─ Ollama (127.0.0.1:11434, qwen3:4b)
n8n ─ Bearer automation token ─ Node.js ─ RPC Supabase (service role)
```
- Frontend lấy public key qua /api/config; không nhận service key. Người dùng xác thực bằng Supabase Auth. Node.js xác minh JWT bằng getUser, lấy user_id từ phiên, không nhận user_id từ biểu mẫu. RLS giới hạn dữ liệu theo auth.uid().
- RPC workflow được thực thi với service_role và token riêng. Giao dịch định kỳ có khóa duy nhất user_id + occurrence_key; ngân sách có khóa duy nhất user/category/month; cảnh báo và báo cáo có khóa chống lặp.
- Hệ thống không có admin, OCR, chatbot, xác thực email, đổi hoặc quên mật khẩu. Không có dữ liệu mẫu trong database hoặc luồng ứng dụng. Danh mục mặc định là cấu hình, không phải giao dịch mẫu.

## 4. Kịch bản demo thực tế

1. Đăng ký tài khoản A, xem tổng quan trống. Tạo thu nhập, khoản chi. Sửa/xóa giao dịch; thử lọc loại, danh mục, ngày, tìm kiếm, sắp xếp; xuất CSV, nhập lại và bỏ trùng.
2. Tạo ngân sách tháng hiện tại. Tạo khoản chi đủ gần ngưỡng, chạy WF02. Refresh thông báo. Tạo khoản chi tiếp theo vượt 100%, chạy WF02 lại hai lần để kiểm tra không gửi trùng.
3. Thêm lịch định kỳ bắt đầu hôm nay, chạy WF01 hai lần; chỉ có một giao dịch mới. Tạo nhắc nhở hôm nay, chạy WF02 và kiểm tra thông báo. Đánh dấu đã đọc/hoàn thành.
4. Tạo giao dịch ngày tháng trước, bật báo cáo tháng, chạy WF03. Xem báo cáo đã lưu; chọn tháng/năm/quý và xuất Excel hoặc In / PDF (chọn Save as PDF trong hộp thoại trình duyệt).
5. Bật AI, nhập "Hôm nay mua đồ ăn 45 nghìn và nhận lương 2 triệu", kiểm tra kết quả trước khi lưu. Nếu Ollama chưa sẵn sàng, vẫn sử dụng nhập tay và import tệp.
6. Đăng xuất, đăng nhập tài khoản B, xác nhận không thấy dữ liệu tài khoản A. Mở mobile, xem điều hướng và biểu mẫu.

## 5. Kiểm thử và giới hạn

```bash
npm test
npm run build
```
SQL test sử dụng PGlite PostgreSQL nhúng và bảng auth giả lập riêng trong bộ kiểm thử. Không kết nối project thật. Test UI (nếu máy có Chromium, chạy Node.js ở 3001) dùng `node tests/ui.mjs`; nếu cần đặt `CHROMIUM_PATH`. Test UI mô phỏng API tại trình duyệt; không phải kiểm tra Ollama/Supabase/n8n thật.
- Tối đa 500 dòng mỗi import, 5 MB/tệp, 50.000 dòng mỗi bảng khi tải. Excel được lazy-load. Giao dịch VND được tạo với số nguyên dương. PDF sử dụng tính năng In/Save as PDF của trình duyệt.
- Nếu V2 từng tạo ngân sách trùng theo tháng/danh mục, index unique sẽ báo lỗi và rollback migration. Kiểm tra/điều chỉnh bản ghi trùng có ý thức trước khi chạy lại.
- Tài khoản chưa bật AI không gửi dữ liệu tới mô hình. AI phụ thuộc tài nguyên, mô hình và trạng thái Ollama. Web Speech tùy thiết bị/trình duyệt.
- Với dữ liệu lớn nhiều người dùng cần phân trang server-side theo từng màn hình, tác vụ báo cáo theo lô, kiểm thử hiệu năng và giám sát. V3 hướng tới demo thực tế quy mô cá nhân.
- Chưa dùng thông tin đăng nhập, project Supabase thật của bạn trong môi trường tạo mã. Bắt buộc chạy kịch bản ở mục 4 trên máy bạn để xác nhận kết nối live.

## 6. Lỗi thường gặp

- "Chưa thiết lập kết nối Supabase": kiểm tra .env, đúng public key (không điền service_role ở SUPABASE_ANON_KEY), khởi động lại.
- "Không thể thao tác dữ liệu": kiểm tra log backend và SQL migration, project không pause.
- "Tác vụ không được xác thực": kiểm tra token dài ít nhất 32 ký tự, credential Authorization: Bearer ..., 5 HTTP node đã chọn credential.
- "Invalid URL": giữ nguyên expression dạng `={{ ... }}` trong JSON, không đổi thành một cặp ngoặc.
- Nếu đăng ký không có session: kiểm tra Confirm email ở Supabase; ứng dụng không có màn hình xác nhận. 
- Nếu bấm AI có lỗi: kiểm tra Ollama bằng ollama list và curl http://127.0.0.1:11434/api/tags; các chức năng khác vẫn hoạt động.

Tài liệu: https://supabase.com/docs/guides/auth · https://docs.n8n.io/ · https://docs.ollama.com/capabilities/structured-outputs
