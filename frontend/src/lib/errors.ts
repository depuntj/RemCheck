import type { ErrorCode } from '@remcheck/contracts';

const FALLBACK = 'Terjadi kesalahan. Coba lagi sebentar lagi.';

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION: 'Ada isian yang belum sesuai. Periksa kembali.',
  UNAUTHORIZED: 'Sesi kamu sudah berakhir. Silakan masuk lagi.',
  FORBIDDEN: 'Kamu tidak punya akses untuk tindakan ini.',
  NOT_FOUND: 'Data tidak ditemukan.',
  IN_USE: 'Data ini masih dipakai, jadi belum bisa dihapus.',
  CONFLICT: 'Data ini bentrok dengan data yang sudah ada.',
  RATE_LIMITED: 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
  SERVICE_UNAVAILABLE: 'Layanan sedang tidak bisa dihubungi. Coba lagi sebentar lagi.',
  INTERNAL: FALLBACK,
  ALREADY_CHECKED_IN: 'Kamu sudah absen masuk hari ini.',
  NO_OPEN_ATTENDANCE: 'Belum ada absen masuk hari ini, atau kamu sudah absen pulang.',
  LOCATION_REQUIRED: 'Lokasi wajib untuk akunmu. Izinkan akses lokasi lalu coba lagi.',
  INVALID_PHOTO: 'Foto tidak terbaca. Gunakan foto JPEG, PNG, atau WebP.',
  PHOTO_TOO_LARGE: 'Ukuran foto melebihi 2 MB.',
  ACCOUNT_LOCKED: 'Akunmu dikunci. Hubungi admin IT.',
  INVALID_CREDENTIALS: 'Email atau kata sandi salah.',
  CORRECTION_NOT_ALLOWED: 'Absensi ini tidak bisa dikoreksi lagi (lebih dari 30 hari).',
  CORRECTION_OPEN: 'Masih ada pengajuan koreksi yang menunggu untuk absensi ini.',
  NOT_PENDING: 'Pengajuan ini sudah diputuskan.',
  SELF_APPROVAL: 'Pengajuanmu sendiri diputuskan admin lain.',
  WRONG_SIDE: 'Peranmu tidak sesuai untuk persetujuan ini.',
  SIDE_ALREADY_APPROVED: 'Sisi ini sudah disetujui.',
  SAME_PERSON_BOTH_SIDES: 'Persetujuan HR dan IT harus dari orang yang berbeda.',
  ON_LEAVE: 'Kamu sedang cuti hari ini, jadi absen ditutup.',
  LEAVE_OVERLAP: 'Sudah ada pengajuan cuti di sebagian tanggal ini.',
  LEAVE_QUOTA_EXCEEDED: 'Sisa cuti tahunan tidak cukup untuk tanggal ini.',
  PASSWORD_CHANGE_REQUIRED: 'Ganti kata sandi sementaramu dulu sebelum melanjutkan.',
};

export function messageFor(code: string): string {
  return code in ERROR_MESSAGES ? ERROR_MESSAGES[code as ErrorCode] : FALLBACK;
}
