// ============================================================
// IschiaBus – Auth (email/password, telefono OTP, profilo)
// ============================================================

import { getSupabase } from './supabase.js';
import { STORAGE_KEYS } from './config.js';

export async function getSession() {
  const sb = getSupabase();
  const { data, error } = await sb.auth.getSession();
  if (error) throw error;
  return data.session || null;
}

export async function getUser() {
  const session = await getSession();
  return session?.user || null;
}

export async function signUp(email, password, extra = {}) {
  const sb = getSupabase();
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        phone: extra.phone || null,
        user_type: extra.userType || null
      }
    }
  });
  if (error) throw error;
  return data;
}

export async function signIn(email, password) {
  const sb = getSupabase();
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password
  });
  if (error) throw error;
  return data;
}

/** Login/registrazione con SMS OTP (richiede Phone Auth abilitato su Supabase) */
export async function signInWithPhone(phone) {
  const sb = getSupabase();
  const normalized = normalizePhone(phone);
  const { data, error } = await sb.auth.signInWithOtp({
    phone: normalized
  });
  if (error) throw error;
  return data;
}

export async function verifyPhoneOtp(phone, token) {
  const sb = getSupabase();
  const normalized = normalizePhone(phone);
  const { data, error } = await sb.auth.verifyOtp({
    phone: normalized,
    token: String(token).trim(),
    type: 'sms'
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const sb = getSupabase();
  const { error } = await sb.auth.signOut();
  if (error) throw error;
}

export function normalizePhone(phone) {
  let p = String(phone || '').replace(/\s+/g, '').replace(/[()-]/g, '');
  if (!p) return '';
  if (p.startsWith('00')) p = '+' + p.slice(2);
  if (p.startsWith('3') && p.length >= 9 && !p.startsWith('+')) p = '+39' + p;
  if (p.startsWith('0') && !p.startsWith('+')) p = '+39' + p.replace(/^0+/, '');
  if (!p.startsWith('+')) p = '+' + p;
  return p;
}

export function authUserLabel(user) {
  if (!user) return '';
  return user.email || user.phone || user.id?.slice(0, 8) || 'Utente';
}

/** residente | turista | null */
export function getUserType(user) {
  const fromMeta = user?.user_metadata?.user_type;
  if (fromMeta === 'residente' || fromMeta === 'turista') return fromMeta;
  const local = localStorage.getItem(STORAGE_KEYS.USER_TYPE);
  if (local === 'residente' || local === 'turista') return local;
  return null;
}

export async function setUserType(userType) {
  if (userType !== 'residente' && userType !== 'turista') {
    throw new Error('Scegli residente o turista');
  }
  localStorage.setItem(STORAGE_KEYS.USER_TYPE, userType);
  const sb = getSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (user) {
    const { data, error } = await sb.auth.updateUser({
      data: { user_type: userType }
    });
    if (error) throw error;
    return data.user;
  }
  return null;
}

export function clearLocalProfile() {
  localStorage.removeItem(STORAGE_KEYS.USER_TYPE);
}
