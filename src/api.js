import { createClient } from "@supabase/supabase-js";
let supabase;
export async function init() {
  const config = await (await fetch("/api/config")).json();
  if (!config.configured) throw new Error("Chưa thiết lập kết nối Supabase.");
  supabase = createClient(config.url, config.key);
  return { supabase, aiAvailable: config.aiAvailable };
}
export async function api(path, method = "GET", body) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (data.session?.access_token || ""),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await res
    .json()
    .catch(() => ({ error: "Máy chủ không phản hồi đúng định dạng." }));
  if (!res.ok) throw new Error(result.error || "Không thể thực hiện yêu cầu.");
  return result;
}
export const saveRow = (table, row) =>
  api(
    "/rows/" + table + (row.id ? "/" + row.id : ""),
    row.id ? "PUT" : "POST",
    row,
  );
export const removeRow = (table, id) =>
  api("/rows/" + table + "/" + id, "DELETE");
