import { getMasterPasswordFromDB, saveMasterPasswordToDB } from '../services/store';

export const DEFAULT_ADMIN_PASSWORD = 'admin123';

const MASTER_PASSWORD_KEY = 'wedding_admin_master_password';
const SESSION_AUTH_KEY = 'wedding_admin_session_auth';

/**
 * Mendapatkan password master admin dari localStorage, env variable, atau default
 */
export const getMasterPassword = () => {
  try {
    const saved = localStorage.getItem(MASTER_PASSWORD_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    /* ignore */
  }
  return import.meta.env.VITE_ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
};

/**
 * Menyinkronkan master password dari Supabase ke localStorage (untuk lintas perangkat/browser)
 */
export const syncMasterPassword = async () => {
  try {
    const dbPass = await getMasterPasswordFromDB();
    if (dbPass && dbPass.trim()) {
      localStorage.setItem(MASTER_PASSWORD_KEY, dbPass.trim());
      return dbPass.trim();
    }
  } catch {
    /* ignore */
  }
  return getMasterPassword();
};

/**
 * Menyimpan password master admin baru ke localStorage dan Supabase
 */
export const setMasterPassword = async (newPassword) => {
  try {
    const clean = newPassword ? newPassword.trim() : '';
    if (!clean) {
      localStorage.removeItem(MASTER_PASSWORD_KEY);
    } else {
      localStorage.setItem(MASTER_PASSWORD_KEY, clean);
    }
    const dbSaved = await saveMasterPasswordToDB(clean);
    return { localSaved: true, dbSaved };
  } catch {
    return { localSaved: false, dbSaved: false };
  }
};

/**
 * Memverifikasi kecocokan password admin
 * Mendukung password master (jika sudah diubah) dan password spesifik acara (event-specific password)
 */
export const verifyAdminPassword = ({ password, eventSettings, isClientMode = false }) => {
  if (!password) return false;
  const input = password.trim();
  const master = getMasterPassword();
  const eventPass = eventSettings?.admin_password?.trim() || '';

  // 1. Jika dalam Mode Client (?client=true) dan acara memiliki password khusus:
  //    Password default 'admin123' tidak lagi berlaku kecuali memang master belum diubah DAN eventPass kosong.
  if (isClientMode && eventPass) {
    if (input === eventPass) return true;
    if (master !== DEFAULT_ADMIN_PASSWORD && input === master) return true;
    return false;
  }

  // 2. Password Master (jika belum pernah diubah, master === DEFAULT_ADMIN_PASSWORD)
  if (input === master) return true;

  // 3. Jika acara memiliki password khusus
  if (eventPass && input === eventPass) return true;

  return false;
};

/**
 * Memeriksa status login admin dalam sesi browser saat ini
 */
export const isAdminSessionAuthenticated = () => {
  try {
    return sessionStorage.getItem(SESSION_AUTH_KEY) === 'true';
  } catch {
    return false;
  }
};

/**
 * Menyimpan status login admin ke sessionStorage (aktif selama tab/jendela terbuka)
 */
export const setAdminSessionAuthenticated = (isValid) => {
  try {
    if (isValid) {
      sessionStorage.setItem(SESSION_AUTH_KEY, 'true');
    } else {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
    }
  } catch {
    /* ignore */
  }
};

/**
 * Logout admin dan menghapus sesi
 */
export const logoutAdminSession = () => {
  setAdminSessionAuthenticated(false);
};
