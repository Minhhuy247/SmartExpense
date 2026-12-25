# Biên bản kiểm thử SmartExpense V3

| Phạm vi | Kiểm tra | Kết quả |
|---|---|---|
| JavaScript tài chính | ngày nhuận, quý, tiền nguyên dương, tổng thu/chi, chênh lệch, kỳ trước, ngân sách | PASS |
| PostgreSQL nhúng (PGlite) | cài SQL hai lần, tạo tài khoản, tách dữ liệu A/B, chặn đọc/ghi tài khoản khác và RPC của user thường | PASS |
| WF01 SQL | đến hạn định kỳ, xử lý giao dịch, chạy lặp không sinh trùng, lịch tháng ngày 31 | PASS |
| WF02 SQL | gần hạn mức, vượt hạn mức, nhắc nhở đến hạn, chống gửi trùng | PASS |
| WF03 SQL | tổng hợp báo cáo tháng trước, không tạo bản trùng | PASS |
| n8n JSON | 3 workflow, đúng 12 node, 11 kết nối, expression và kiểu credential | PASS (kiểm tra cấu trúc) |
| CSV/XLSX | đọc CSV có dấu phẩy và ngoặc kép, Unicode, đọc Excel ngày và số tiền | PASS |
| HTTP API | health, không tiết lộ secret key, chặn JWT/token thiếu/sai | PASS |
| UI Chromium | đăng nhập mô phỏng, điều hướng 9 trang, thêm giao dịch, duyệt AI, viewport 390px không tràn ngang | PASS (API mô phỏng) |
| Vite production build | bundling React, CSS, Supabase, ExcelJS lazy-load | PASS |
| Project Supabase SmartExpense-V2 thật, chạy n8n thật, Ollama thật | Cần cấu hình và chạy kịch bản README | CHƯA XÁC NHẬN |
| Microphone thiết bị người dùng, xuất PDF qua hộp thoại in | Cần thao tác trên máy người dùng | CHƯA XÁC NHẬN |

Dữ liệu kiểm thử nằm riêng trong tests, không đưa vào CSDL ứng dụng. Không có tài khoản dùng thử hoặc số liệu giả trong ứng dụng chạy thật.

Bản Ollama: kiểm thử tích hợp HTTP bằng máy chủ mô phỏng, không thay thế kiểm thử model thật trên máy Ubuntu.
