// ============================================================
// IschiaBus – Auth (email + password via Supabase)
// ============================================================

import { getSupabase } from './supabase.js';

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

export async function signUp(email, password) {
  const sb = getSupabase();
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password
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

export async function signOut() {
  const sb = getSupabase();
  const { error } = await sb.auth.signOut();
  if (error) throw error;
}

export function authUserLabel(user) {
  if (!user) return '';
  return user.email || user.id?.slice(0, 8) || 'Utente';
}
