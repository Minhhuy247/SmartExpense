// Kiểm tra trực tiếp Ollama trên máy người dùng; không ghi database.
import { extract, aiReady } from "../server/ai.js";
import { DEFAULT_CATEGORIES, TODAY, shiftDay } from "../shared/finance.js";
if (!await aiReady()) {
  console.error("Ollama/qwen3:4b chưa sẵn sàng.");
  process.exit(1);
}
const categories = [...DEFAULT_CATEGORIES, {name:"Thú cưng", type:"expense"}];
const tests = [
  {text:"Hôm nay ăn trưa hết 45.000 tiền điện trả hết 60.000đ", expected:[[45000,"Ăn uống",TODAY()],[60000,"Hóa đơn",TODAY()]]},
  {text:"Hôm nay tôi bỏ ra 60 nghìn để thanh toán điện sinh hoạt", expected:[[60000,"Hóa đơn",TODAY()]]},
  {text:"Hôm qua 80 nghìn để mua hạt cho mèo", expected:[[80000,"Thú cưng",shiftDay(TODAY(),-1)]]},
];
let failed = 0;
for (const t of tests) {
  const t0 = Date.now();
  try {
    const r = await extract(t.text, categories);
    const actual = r.items.map(x=>[x.amount,x.category,x.transaction_date]);
    const ok = JSON.stringify(actual) === JSON.stringify(t.expected);
    console.log(ok ? "ĐẠT" : "CẦN KIỂM TRA", t.text, "|", (Date.now()-t0)+" ms");
    console.log(JSON.stringify(r,null,2));
    if (!ok) failed++;
  } catch(e) { console.error("LỖI:",e.message); failed++; }
}
if (failed) process.exitCode = 1;
