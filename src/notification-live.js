// Dùng tập ID đã thấy để không phát âm báo lại khi mở app, refresh hoặc nhận sự kiện trùng.
export function collectNewNotifications(seen, notifications) {
  const fresh = [];
  for (const row of notifications) {
    if (!seen.has(row.id)) {
      seen.add(row.id);
      if (!row.is_read) fresh.push(row);
    }
  }
  return fresh;
}

// Tín hiệu âm thanh ngắn tự tổng hợp, không cần tải file/audio bên ngoài.
export function createNotificationSound() {
  let context;
  return {
    async unlock() {
      try {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) return;
        context ??= new Audio();
        if (context.state === "suspended") await context.resume();
      } catch { /* Trình duyệt có thể chưa cho phép phát âm thanh. */ }
    },
    play() {
      if (!context || context.state !== "running") return false;
      try {
        const now = context.currentTime;
        for (const [frequency, delay] of [[700, 0], [950, 0.13]]) {
          const osc = context.createOscillator(), gain = context.createGain();
          const start = now + delay;
          osc.type = "sine";
          osc.frequency.setValueAtTime(frequency, start);
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(0.12, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
          osc.connect(gain).connect(context.destination);
          osc.start(start);
          osc.stop(start + 0.16);
        }
        return true;
      } catch { return false; }
    },
    close() {
      if (context && context.state !== "closed") context.close().catch(() => {});
      context = undefined;
    },
  };
}
