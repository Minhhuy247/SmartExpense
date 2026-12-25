// Tách dữ kiện từ văn bản tiếng Việt. Số tiền và ngày do Node.js kiểm tra,
// mô hình ngôn ngữ chỉ quyết định nghĩa của câu và danh mục khi cần.
import { TODAY, dateOK, shiftDay } from "../shared/finance.js";
import { transaction } from "./validation.js";

const fold = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d");
// Giữ vị trí ký tự đồng nhất với văn bản NFC để lấy đúng đoạn gốc.
const scanText = s => Array.from(s, ch => {
  const f = fold(ch);
  return f.length === ch.length ? f : " ".repeat(ch.length);
}).join("");

const digits = { khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };
function wordNumber(raw) {
  let words = raw.trim().split(/\s+/), amount = 0;
  if (words[1] === "tram" && digits[words[0]] > 0) {
    amount = digits[words[0]] * 100;
    words = words.slice(2);
    if (words[0] === "linh" || words[0] === "le") {
      words = words.slice(1);
      return words.length === 1 && Object.hasOwn(digits, words[0]) ? amount + digits[words[0]] : null;
    }
  }
  if (!words.length) return amount;
  if (words[0] === "muoi") {
    amount += 10;
    words = words.slice(1);
  } else if (["muoi", "chuc"].includes(words[1]) && digits[words[0]] >= 2) {
    amount += digits[words[0]] * 10;
    words = words.slice(2);
  }
  if (!words.length) return amount;
  const digit = words[0] === "mot" ? 1 : digits[words[0]];
  return words.length === 1 && Number.isInteger(digit) ? amount + digit : null;
}

const unitScale = { ty: 1e9, ti: 1e9, trieu: 1e6, tr: 1e6, nghin: 1000, ngan: 1000, k: 1000 };
const WORD = "(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|linh|le)";
const NUM = "(?:\\d+(?:[.,]\\d+)*|" + WORD + "(?:\\s+" + WORD + "){0,6})";
const UNIT = "(?:ty|ti|trieu|tr|nghin|ngan|k)";
const CURRENCY = "(?:dong|vnd|vnđ|₫|d)";
const MILLION = NUM + "\\s*(?:trieu|tr)";
const THOUSAND = NUM + "\\s*(?:nghin|ngan|k)";
const SCALED = "(?:" + NUM + "\\s*(?:ty|ti)(?:\\s+" + MILLION + ")?(?:\\s+" + THOUSAND + ")?|" + MILLION + "(?:\\s+" + THOUSAND + ")?|" + THOUSAND + ")";
// Dấu chấm/phẩy bên trong số không được xem là dấu tách giao dịch.
const MONEY = new RegExp("(?<![a-z0-9./-])(?:" + SCALED + "(?:\\s+ruoi)?(?:\\s*" + CURRENCY + ")?|" + NUM + "\\s*" + CURRENCY + "|\\d+(?:[.,]\\d+)*)(?![a-z0-9/]|[.,]\\d)", "g");

function numberValue(raw, scale = 1) {
  const value = raw.trim();
  if (/^\d+$/.test(value)) return Number(value) * scale;
  if (scale > 1 && /^\d+[.,]\d{1,2}$/.test(value)) {
    const [whole, fraction] = value.split(/[.,]/);
    return Number(whole) * scale + Number(fraction) * scale / 10 ** fraction.length;
  }
  if (scale === 1 && /^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(value))
    return Number(value.replace(/[.,]/g, ""));
  const word = wordNumber(value);
  return word === null ? null : word * scale;
}
function moneyValue(value) {
  let text = value.trim().replace(new RegExp("\\s*" + CURRENCY + "$"), "").trim();
  const half = /\s+ruoi$/.test(text);
  if (half) text = text.replace(/\s+ruoi$/, "");
  const parts = [...text.matchAll(new RegExp("(" + NUM + ")\\s*(" + UNIT + ")(?=\\s|$)", "g"))];
  let amount = 0;
  if (parts.length) {
    if (parts.map(p => p[0]).join(" ").replace(/\s+/g, " ") !== text.replace(/\s+/g, " ")) return null;
    let last = Infinity;
    for (const p of parts) {
      const scale = unitScale[p[2]], item = numberValue(p[1], scale);
      if (item === null || scale >= last) return null;
      amount += item;
      last = scale;
    }
    if (half) amount += last / 2;
  } else {
    if (half) return null;
    amount = numberValue(text);
  }
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 999999999999 ? amount : null;
}

const relativeDates = {
  "hom nay": 0, "sang nay": 0, "trua nay": 0, "chieu nay": 0, "toi nay": 0,
  "hom qua": -1, "sang qua": -1, "trua qua": -1, "chieu qua": -1, "toi qua": -1,
  "hom kia": -2, "ngay mai": 1,
};
const DATE = /\b(?:hom nay|sang nay|trua nay|chieu nay|toi nay|hom qua|sang qua|trua qua|chieu qua|toi qua|hom kia|ngay mai)\b|\bngay\s+\d{1,2}\s+thang\s+\d{1,2}(?:\s+nam\s+\d{4})?\b|(?<![\d/-])(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{4})?|\d{1,2}-\d{1,2}-\d{4})(?![\d/-])/g;
function normalizedDate(raw, today) {
  if (Object.hasOwn(relativeDates, raw)) return shiftDay(today, relativeDates[raw]);
  if (/^\d{4}-/.test(raw)) return dateOK(raw) ? raw : null;
  const natural = raw.match(/^ngay\s+(\d+)\s+thang\s+(\d+)(?:\s+nam\s+(\d+))?$/);
  const [d, m, y = today.slice(0, 4)] = natural ? natural.slice(1) : raw.split(/[/-]/);
  const date = y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0");
  return dateOK(date) ? date : null;
}

export function languageFacts(text, today = TODAY()) {
  const source = text.normalize("NFC").trim(), scan = scanText(source);
  const dateSpans = [...scan.matchAll(DATE)].map(m => ({
    start: m.index, end: m.index + m[0].length, raw: source.slice(m.index, m.index + m[0].length),
    date: normalizedDate(m[0], today),
  }));
  const warnings = [];
  const uncoveredDates = scan.replace(DATE, " ");
  if (dateSpans.some(d => !d.date) || /\b(?:hom truoc|tuan truoc|thang truoc|nam truoc|chu nhat)\b/.test(uncoveredDates) || /\bngay\s+\d{1,2}(?!\d)\b/.test(uncoveredDates) || /thứ\s+(?:hai|ba|tư|năm|sáu|bảy)/iu.test(source))
    warnings.push("Có ngày chưa xác định chính xác. Hãy kiểm tra hoặc ghi rõ ngày giao dịch.");
  const distinct = [...new Set(dateSpans.map(d => d.date).filter(Boolean))];
  const amounts = [];
  for (const m of scan.matchAll(MONEY)) {
    const start = m.index, end = start + m[0].length;
    if (dateSpans.some(d => start < d.end && end > d.start)) continue;
    const raw = source.slice(start, end);
    const before = scan.slice(0, start), after = scan.slice(end);
    // Số âm, định dạng tiền tệ khác VND hoặc số tiền không rõ không được tự suy đoán.
    if (/[-−$€£]\s*$/.test(before) || /^\s*(?:usd|eur|dollar|do la|euro|yen)\b/.test(after)) {
      warnings.push("Chưa hỗ trợ số tiền “" + raw + "” ở định dạng này.");
      continue;
    }
    const amount = moneyValue(m[0]);
    if (/^\d+$/.test(m[0]) && Number(m[0]) < 1000) {
      // Có thể là số lượng, hoặc cách nói rút gọn số tiền. Không tự nhân 1000.
      amounts.push({ id: amounts.length + 1, amount: null, raw, start, end });
      continue;
    }
    if (amount === null) {
      warnings.push("Chưa xác định được số tiền “" + raw + "”.");
      continue;
    }
    amounts.push({ id: amounts.length + 1, amount, raw, start, end });
  }
  // Ngày xuất hiện sau một khoản có thể chỉ áp dụng cho khoản kế tiếp.
  // Đưa cả ngày mặc định vào ngữ cảnh để mô hình phân biệt, không gán bừa.
  if (distinct.length && amounts.length > 1 && dateSpans[0].start > amounts[0].start && !distinct.includes(today))
    distinct.unshift(today);
  const dates = (distinct.length ? distinct : [today]).map((date, i) => ({ id: i + 1, date }));
  return { source, dates, dateSpans, amounts, warnings };
}

// Nhóm nghĩa, không phải danh sách các câu hoàn chỉnh. Chỉ dùng khi một nhóm
// có tín hiệu rõ ràng; đa nghĩa, phủ định hoặc câu lạ chuyển cho Ollama.
const rules = [
  ["Ăn uống", "expense", /\b(?:an sang|an trua|an toi|bua sang|bua trua|bua toi|an com|an pho|an bun|bun bo|banh mi|an uong|do an|do uong|ca phe|tra sua|quan an|an vat|an tiec|an nha hang|tra chanh|com hop)\b/],
  ["Đi lại", "expense", /\b(?:do xang|tien xang|mua xang|xang xe|nhien lieu|gui xe|phi gui xe|taxi|grab|xe buyt|ve tau|ve xe|phi cau duong|xe om|tien di lai)\b/],
  ["Hóa đơn", "expense", /\b(?:hoa don|tien dien|tien nuoc|tien mang|internet|wifi|cuoc mang|dien sinh hoat|nuoc sinh hoat|cuoc dien thoai|thanh toan dien|dong tien dien|dong tien nuoc|phi dich vu)\b/],
  ["Nhà ở", "expense", /\b(?:tien tro|tien nha|thue nha|thue phong|phong tro|tien phong|tien thue can ho)\b/],
  ["Mua sắm", "expense", /\b(?:mua sam|quan ao|giay dep|ao khoac|ao thun|tui xach|my pham|do gia dung|do dung ca nhan|sieu thi|mua qua)\b/],
  ["Giáo dục", "expense", /\b(?:hoc phi|tien hoc|khoa hoc|sach giao khoa|giao trinh|tai lieu hoc|le phi thi|dung cu hoc tap|vo viet)\b/],
  ["Giải trí", "expense", /\b(?:xem phim|ve phim|ve rap|karaoke|giai tri|tham quan|ve tham quan|ve cong vien)\b/],
  ["Sức khỏe", "expense", /\b(?:kham benh|tien kham|kham rang|vien phi|xet nghiem|chi phi y te)\b/],
  ["Lương", "income", /\b(?:nhan luong|tien luong|luong|tra luong|luong thang|luong chuyen khoan)\b/],
  ["Thưởng", "income", /\b(?:nhan thuong|tien thuong|thuong tet|thuong doanh so|thuong hieu suat)\b/],
];

const ambiguous = /\b(?:khong|chua|du dinh|dinh|sap|se|muon|neu|gia su|khoang|uoc tinh|tam tinh|tong|con lai|moi|moi cai|tra lai|hoan tien|no|vay|cho vay|ung truoc|chuyen giua|chi ho|tra ho|thu ho|don vi|chia deu|co phai|hay la)\b/;
const incomeCue = /\b(?:nhan|duoc tang|duoc tra|thu nhap|ban duoc|hoan lai)\b/;
const expenseCue = /\b(?:chi|mua|dong|thanh toan|chi tra|tieu|tra tien)\b/;

function cleanTitle(raw) {
  return raw.trim()
    .replace(/^[\s,:;.!]+|[\s,:;.!]+$/gu, "")
    .replace(/^(?:(?:và|rồi|sau đó|tiếp theo|còn|tôi|mình|em|đã|vừa)\s+)+/iu, "")
    .replace(/(?:\s+(?:hết|mất|tốn|là|giá|trả|đóng|thanh toán|chi trả|tiêu|chi phí))+$/iu, "")
    .trim();
}

export function categoryHint(title, categories) {
  const key = fold(title).replace(/\s+/g, " ").trim();
  if (!key || ambiguous.test(key)) return null;
  // Tránh chọn bừa nếu một câu khớp nhiều nhóm, hoặc dấu hiệu thu/chi mâu thuẫn.
  const matched = rules.filter(([, , re]) => re.test(key));
  if (matched.length !== 1) return null;
  const [name, type] = matched[0];
  if ((type === "expense" && incomeCue.test(key)) ||
      (type === "income" && (expenseCue.test(key) || (/\btra luong\b/.test(key) && !incomeCue.test(key))))) return null;
  return categories.find(c => c.type === type && fold(c.name) === fold(name)) || null;
}

export function simpleTransactions(text, categories, today = TODAY()) {
  const f = languageFacts(text, today);
  if (!f.amounts.length || f.amounts.length > 20 || f.dates.length !== 1 || f.warnings.length || f.amounts.some(a => a.amount === null)) return null;
  let cursor = 0;
  const items = [];
  for (const a of f.amounts) {
    let phrase = f.source.slice(cursor, a.start);
    // Một mốc ngày dùng chung đặt ở đầu đoạn.
    for (const d of f.dateSpans.filter(d => d.start >= cursor && d.end <= a.start))
      phrase = phrase.replace(d.raw, " ");
    const title = cleanTitle(phrase);
    const category = categoryHint(title, categories);
    if (!category || !title || /\d|[?]/u.test(title)) return null;
    // Nếu câu có một số lượng chưa rõ (ví dụ "ăn 3 món"), không tự tính.
    const t = transaction({ title: title.slice(0, 160), type: category.type, category: category.name,
      amount: a.amount, transaction_date: f.dates[0].date, note: "" });
    delete t.automation_processed_at;
    items.push(t);
    cursor = a.end;
  }
  if (!/^[\s.!;,]*$/u.test(f.source.slice(cursor))) return null;
  return { items, warnings: [] };
}
