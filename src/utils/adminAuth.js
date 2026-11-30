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
 * Memverifikasi kecocokan password:
 * - Mode Client (?client=true): menggunakan `client_password` acara (terpisah dari password admin).
 * - Mode Admin (?admin=true): menggunakan Password Admin utama (`getMasterPassword()`).
 */
export const verifyAdminPassword = ({ password, eventSettings, isClientMode = false }) => {
  if (!password) return false;
  const input = password.trim();
  const master = getMasterPassword();
  const clientPass = eventSettings?.client_password?.trim() || '';

  // 1. Mode Client (?client=true) hanya menggunakan password client acara
  if (isClientMode) {
    if (clientPass) {
      return input === clientPass;
    }
    return input === DEFAULT_ADMIN_PASSWORD;
  }

  // 2. Mode Admin (?admin=true) hanya menggunakan Password Admin utama
  return input === master;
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
