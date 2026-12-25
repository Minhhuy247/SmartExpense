import { createClient } from "@supabase/supabase-js";
import { HttpError } from "./validation.js";
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_ANON_KEY;
// Không bao giờ gửi service_role hoặc secret key xuống trình duyệt.
function isPublicKey(value) {
  if (!value) return false;
  if (value.startsWith("sb_publishable_")) return true;
  try {
    return (
      JSON.parse(Buffer.from(value.split(".")[1], "base64url").toString())
        .role === "anon"
    );
  } catch {
    return false;
  }
}
export const configured = () =>
  Boolean(
    url?.startsWith("https://") && !url.includes("YOUR_") && isPublicKey(key),
  );
const opts = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};
export function client(token) {
  if (!configured()) throw new HttpError(503, "Chưa cấu hình Supabase.");
  return createClient(url, key, {
    ...opts,
    global: { headers: token ? { Authorization: "Bearer " + token } : {} },
  });
}
export function service() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!configured() || !secret || secret.includes("YOUR_"))
    throw new HttpError(503, "Chưa cấu hình khóa tác vụ tự động.");
  return createClient(url, secret, opts);
}
export function result({ data, error }) {
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Dữ liệu đã tồn tại.");
    if (error.code === "PGRST116")
      throw new HttpError(404, "Không tìm thấy dữ liệu.");
    console.error("DB:", error.code, error.message);
    throw new HttpError(
      500,
      "Không thể thao tác dữ liệu. Kiểm tra kết nối và SQL V3.",
    );
  }
  return data;
}
export async function all(db, table, filter = null) {
  const rows = [];
  for (let from = 0; from < 50000; from += 1000) {
    let q = db
      .from(table)
      .select("*")
      .order(table === "user_preferences" ? "user_id" : "id")
      .range(from, from + 999);
    if (filter) q = filter(q);
    const batch = result(await q) || [];
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
  throw new HttpError(
    413,
    "Dữ liệu vượt giới hạn tải của phiên bản này (50.000 bản ghi/bảng).",
  );
}
