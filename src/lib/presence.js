// Status online member, dipakai /online dan /member info.
// Hanya informasi tambahan: main dari HP sering tidak terdeteksi, jadi jangan dijadikan syarat fitur.
const STATUSES = {
  online: '🟢 Online',
  idle: '🌙 Idle',
  dnd: '⛔ Jangan diganggu',
};

// Tidak ada presence berarti offline (termasuk yang pakai mode invisible).
const statusLabel = (presence) => STATUSES[presence?.status] ?? '⚫ Offline';

const playingMobileLegends = (presence) =>
  presence?.activities?.some((activity) => /mobile legends/i.test(activity.name)) ?? false;

module.exports = { STATUSES, statusLabel, playingMobileLegends };
