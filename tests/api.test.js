import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
test("API smoke: health, không công khai key, chặn yêu cầu thiếu JWT/token", async () => {
  const port = 31337,
    base = "http://127.0.0.1:" + port;
  const proc = spawn(process.execPath, ["server/index.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      SUPABASE_URL: "https://test.supabase.co",
      SUPABASE_ANON_KEY: "sb_secret_not_public",
      AUTOMATION_TOKEN: "a".repeat(64),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Server không khởi động")),
        10000,
      );
      proc.stdout.on("data", (s) => {
        if (String(s).includes("SmartExpense API")) {
          clearTimeout(timeout);
          resolve();
        }
      });
      proc.on("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error("Server exit " + code));
      });
    });
    const health = await fetch(base + "/api/health");
    assert.equal(health.status, 200);
    assert.equal((await health.json()).configured, false);
    const config = await (await fetch(base + "/api/config")).json();
    assert.equal(config.key, null);
    assert.equal((await fetch(base + "/api/data")).status, 401);
    assert.equal(
      (await fetch(base + "/api/automation/check", { method: "POST" })).status,
      401,
    );
    assert.equal(
      (
        await fetch(base + "/api/automation/check", {
          method: "POST",
          headers: { Authorization: "Bearer " + "b".repeat(64) },
        })
      ).status,
      401,
    );
  } finally {
    proc.kill();
  }
});
