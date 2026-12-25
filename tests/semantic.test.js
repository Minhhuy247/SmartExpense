import test from "node:test";
import assert from "node:assert/strict";
import { extract, simpleTransactions } from "../server/ai.js";
import { languageFacts } from "../server/transaction-language.js";
import { DEFAULT_CATEGORIES, TODAY, shiftDay } from "../shared/finance.js";
const today = "2026-12-26";
const reply = items => Response.json({ done: true, done_reason: "stop", message: { content: JSON.stringify({items}) } });
const modelRow = (amount_id, title, type, category_id, date_id = 1) => ({amount_id, kind:"record", title, type, category_id, date_id, note:"", reason:""});

test("Tái hiện lỗi trong ảnh: tiền điện trả hết 60.000đ", async t => {
  const f = t.mock.method(globalThis,"fetch",async()=>{throw new Error("Câu rõ nghĩa không cần Ollama");});
  const r = await extract("Hôm nay ăn trưa hết 45.000 tiền điện trả hết 60.000đ", DEFAULT_CATEGORIES);
  assert.deepEqual(r.items.map(x=>[x.title,x.category,x.amount,x.transaction_date]), [
    ["ăn trưa","Ăn uống",45000,TODAY()],["tiền điện","Hóa đơn",60000,TODAY()],
  ]);
  assert.equal(r.items.reduce((s,x)=>s+x.amount,0),105000);
  assert.deepEqual(r.warnings,[]);
  assert.equal(f.mock.callCount(),0);
});

test("Nhiều cách nói khác nhau và tiền viết bằng chữ", () => {
  for (const [sentence, amount, category, type] of [
    ["tôi vừa thanh toán hóa đơn điện 60 nghìn",60000,"Hóa đơn","expense"],
    ["đã đóng tiền mạng internet một trăm hai mươi nghìn",120000,"Hóa đơn","expense"],
    ["mua xăng xe hết năm chục nghìn",50000,"Đi lại","expense"],
    ["hôm nay đi ăn bún bò mất bốn mươi lăm nghìn",45000,"Ăn uống","expense"],
    ["nhận lương một triệu rưỡi",1500000,"Lương","income"],
    ["tiền phòng trọ đóng hai triệu ba trăm nghìn",2300000,"Nhà ở","expense"],
    ["mua áo thun 200k.",200000,"Mua sắm","expense"],
    ["đóng học phí 2 triệu",2000000,"Giáo dục","expense"],
    ["xem phim hết 80.000đ",80000,"Giải trí","expense"],
    ["đi khám răng 150 nghìn",150000,"Sức khỏe","expense"],
  ]) {
    const r = simpleTransactions(sentence,DEFAULT_CATEGORIES,today);
    assert.ok(r,sentence);
    assert.deepEqual(r.items.map(x=>[x.amount,x.category,x.type]),[[amount,category,type]],sentence);
  }
});

test("Ngày không được AI tự bịa, ngày tiếng Việt được chuẩn hóa, không coi ngày là tiền", () => {
  const r = simpleTransactions("Ngày 25 tháng 12 năm 2026 đóng tiền điện 60 nghìn",DEFAULT_CATEGORIES,today);
  assert.equal(r.items[0].transaction_date,"2026-12-25");
  assert.equal(languageFacts("25/12/2026 đã chi 50000đ",today).amounts.length,1);
  assert.equal(languageFacts("Ngày 31/02/2026 ăn trưa 45k",today).warnings.length,1);
  assert.equal(simpleTransactions("ăn trưa 45k hôm qua tiền điện 60k",DEFAULT_CATEGORIES,today),null);
});

test("Ngữ nghĩa ngoài quy tắc: đảo trật tự từ và danh mục tùy chỉnh", async t => {
  const custom = [...DEFAULT_CATEGORIES,{name:"Thú cưng",type:"expense"}];
  const id = custom.findIndex(x=>x.name==="Thú cưng")+1;
  const f = t.mock.method(globalThis,"fetch",async (_,req)=>{
    const body = JSON.parse(req.body);
    assert.ok(body.messages[1].content.includes("Thú cưng"));
    assert.ok(body.messages[1].content.includes("amount_id"));
    return reply([{...modelRow(1,"Đồ ăn cho mèo","expense",id,0),amount:999,transaction_date:"invalid"}]);
  });
  const r = await extract("Hôm qua 80 nghìn để mua hạt cho mèo",custom);
  assert.deepEqual(r.items.map(x=>[x.amount,x.category,x.transaction_date]),[[80000,"Thú cưng",shiftDay(TODAY(),-1)]]);
  assert.equal(f.mock.callCount(),1);
  assert.deepEqual(r.warnings,[]);
});

test("AI trả danh mục không tồn tại, ngày sai: Node dùng danh mục gợi ý và ngày đã biết", async t => {
  t.mock.method(globalThis,"fetch",async ()=>reply([{...modelRow(1,"trả tiền điện","expense",999,999),transaction_date:"không hợp lệ",amount:1}]));
  const r = await extract("Hôm nay 60.000đ được dùng để thanh toán tiền điện",DEFAULT_CATEGORIES);
  assert.deepEqual(r.items.map(x=>[x.amount,x.category,x.transaction_date]),[[60000,"Hóa đơn",TODAY()]]);
  assert.deepEqual(r.warnings,[]);
});

test("AI không được bỏ im lặng hoặc tạo khoản ngoài nguồn; số tiền bằng nhau vẫn là hai ID", async t => {
  t.mock.method(globalThis,"fetch",async ()=>reply([modelRow(1,"Mua quà","expense",3),modelRow(99,"Giao dịch bịa","expense",3)]));
  const r = await extract("60k cho một món quà và 60k cho khoản chưa rõ",DEFAULT_CATEGORIES);
  assert.equal(r.items.length,1);
  assert.equal(r.items[0].amount,60000);
  assert.ok(r.warnings.some(w=>w.includes("Chưa xác định được khoản")));
  assert.ok(r.warnings.some(w=>w.includes("ngoài nội dung")));
});

test("Không tự tạo khoản tổng, phủ định, dự kiến hoặc số tiền không rõ", async t => {
  t.mock.method(globalThis,"fetch",async ()=>reply([{amount_id:1,kind:"ignore",reason:"Chỉ dự kiến"}]));
  const r = await extract("Tôi định thanh toán tiền điện 60k",DEFAULT_CATEGORIES);
  assert.equal(r.items.length,0);
  assert.ok(r.warnings.length);
  for (const s of ["không trả tiền điện 60k", "tổng tiền điện và tiền nước 100k", "tôi trả lương 5 triệu", "chi phí khoảng 60k", "ăn trưa 30 đô", "ăn sáng 30k rồi tổng 30k"]) assert.equal(simpleTransactions(s,DEFAULT_CATEGORIES,today),null,s);
});

test("Mốc ngày khác nhau phải chọn ID hợp lệ, không mặc định ngày sai", async t => {
  t.mock.method(globalThis,"fetch",async ()=>reply([modelRow(1,"Ăn trưa","expense",1,99), modelRow(2,"Đổ xăng","expense",2,2)]));
  const r = await extract("Hôm nay ăn trưa 45k, hôm qua đổ xăng 60k",DEFAULT_CATEGORIES);
  assert.equal(r.items.length,1);
  assert.equal(r.items[0].transaction_date,shiftDay(TODAY(),-1));
  assert.ok(r.warnings.some(w=>w.includes("Chưa rõ ngày")));
});

test("Số không có đơn vị không được suy đoán thành nghìn; số lượng không thành giao dịch", async t => {
  t.mock.method(globalThis,"fetch",async ()=>reply([modelRow(1,"Ăn trưa","expense",1),modelRow(2,"Tiền điện","expense",4)]));
  const r = await extract("Ăn trưa 45k, tiền điện 60",DEFAULT_CATEGORIES);
  assert.equal(r.items.length,1);
  assert.equal(r.items[0].amount,45000);
  assert.ok(r.warnings.some(w=>w.includes("chưa có đơn vị")));
  const facts = languageFacts("mua 2 ly cà phê 50k",today);
  assert.deepEqual(facts.amounts.map(a=>a.amount),[null,50000]);
  assert.equal(simpleTransactions("nhận lương 2tr",DEFAULT_CATEGORIES,today).items[0].amount,2000000);
});
