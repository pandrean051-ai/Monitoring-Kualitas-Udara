/* ===================================================================
 *  SATU-SATUNYA FILE YANG PERLU ANDA SESUAIKAN DENGAN REPO LAMA
 * =================================================================== */

// 1) Salin persis objek firebaseConfig dari kode lama Anda.
export const firebaseConfig = {
  apiKey: "ISI_API_KEY",
  authDomain: "ISI_PROJECT_ID.firebaseapp.com",
  databaseURL: "ISI_DATABASE_URL",
  projectId: "ISI_PROJECT_ID",
  storageBucket: "ISI_STORAGE_BUCKET",
  messagingSenderId: "ISI_SENDER_ID",
  appId: "ISI_APP_ID"
};

export const PATHS = { history: "history", status: "device_status" };

/* 2) MAPPING FIREBASE
 * Kiri  = nama internal dashboard (jangan diubah).
 * Kanan = kemungkinan nama field di database. Ini TEBAKAN: taruh nama
 * field asli Anda di urutan PERTAMA. Pencocokan mengabaikan huruf
 * besar/kecil dan garis bawah. Data di database tidak pernah diubah.  */
export const FIELDS = {
  // /history
  time:   ["timestamp", "waktu", "time", "datetime", "created_at", "ts"],
  temp:   ["suhu", "temperature", "temp"],
  hum:    ["kelembapan", "kelembaban", "humidity", "hum"],
  wind:   ["kecepatan_angin", "angin", "wind_speed", "windspeed", "wind"],
  lux:    ["intensitas_cahaya", "cahaya", "lux", "light_intensity", "light"],
  rain:   ["curah_hujan", "hujan", "rainfall", "rain"],
  // /device_status
  event:    ["tipe_event", "event_type", "event", "tipe", "type"],
  status:   ["status", "state"],
  uptime:   ["uptime", "uptime_seconds", "uptime_s", "durasi_aktif"],
  boot:     ["boot_reason", "reset_reason", "alasan_boot"],
  rssi:     ["rssi", "wifi_rssi", "sinyal_wifi"],
  heap:     ["free_heap", "heap", "sisa_ram", "ram"],
  bootCount:["boot_count", "rtc_boot_count", "boot_ke"],
  interval: ["interval", "send_interval", "interval_pengiriman"],
  activity: ["aktivitas", "activity"]
};

export const SETTINGS = {
  logoPath: "./logo.png",          // samakan dengan path logo di repo
  /* 3) PENTING: arti nilai curah hujan di /history
   *  "interval"   = hujan sejak pembacaan sebelumnya (dijumlahkan)
   *  "cumulative" = penghitung yang terus naik (dihitung selisihnya)  */
  rainMode: "interval",
  uptimeUnit: "s",                 // "s" atau "ms"
  onlineSeconds: 180,              // <= ini: Online
  staleSeconds: 900,               // <= ini: Stale, di atasnya: Offline
  heapTotalKB: 320                 // RAM total ESP32 untuk progress bar
};
