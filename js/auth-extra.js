// ============================================================
// Auth extra: canale telefono + profilo residente/turista
// Caricato dopo app.js – non richiede rewrite completo di app.js
// ============================================================

import {
  getSession,
  signIn,
  signUp,
  signInWithPhone,
  verifyPhoneOtp,
  getUserType,
  setUserType,
  clearLocalProfile,
  authUserLabel,
  signOut
} from './auth.js';
import { applyUserMode, showProfilePicker, hideProfilePicker } from './profile.js';
import { getSupabase } from './supabase.js';

let authChannel = 'email';
let pendingPhone = '';

function wireChannels() {
  document.querySelectorAll('.auth-channel').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.auth-channel').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      authChannel = btn.dataset.channel || 'email';
      document.getElementById('auth-email-block')?.classList.toggle('hidden', authChannel !== 'email');
      document.getElementById('auth-phone-block')?.classList.toggle('hidden', authChannel !== 'phone');
      const submit = document.getElementById('auth-submit');
      if (submit) {
        submit.textContent = authChannel === 'phone' ? 'Invia codice SMS' : 'Accedi';
      }
      document.getElementById('auth-otp-row')?.classList.add('hidden');
    });
  });
}

async function onAuthOk(user) {
  const type = getUserType(user);
  applyUserMode(type);
  const emailEl = document.getElementById('settings-email');
  if (emailEl && user) emailEl.textContent = authUserLabel(user);
  const typeLabel = document.getElementById('account-user-type');
  if (typeLabel) {
    typeLabel.textContent = type === 'residente' ? 'Residente' : type === 'turista' ? 'Turista' : 'Profilo non impostato';
  }
  if (user && !type) showProfilePicker(true);
}

function wireForm() {
  const form = document.getElementById('auth-form');
  if (!form || form.dataset.extraBound === '1') return;
  form.dataset.extraBound = '1';

  // capture phase so we run even if app.js also listens
  form.addEventListener('submit', async (e) => {
    if (authChannel !== 'phone' && !document.getElementById('auth-phone-block')?.classList.contains('hidden')) {
      return; // email handled by app + afterAuth below via onAuthStateChange
    }
    if (authChannel !== 'phone') return;

    e.preventDefault();
    e.stopImmediatePropagation();
    const errEl = document.getElementById('auth-error');
    const okEl = document.getElementById('auth-ok');
    errEl?.classList.add('hidden');
    okEl?.classList.add('hidden');

    try {
      const phone = document.getElementById('auth-phone')?.value || '';
      const otpRow = document.getElementById('auth-otp-row');
      const otpVal = document.getElementById('auth-otp')?.value || '';
      if (otpRow && !otpRow.classList.contains('hidden') && otpVal) {
        await verifyPhoneOtp(pendingPhone || phone, otpVal);
        if (okEl) {
          okEl.textContent = 'Telefono verificato';
          okEl.classList.remove('hidden');
        }
        const session = await getSession();
        await onAuthOk(session?.user || null);
        return;
      }
      pendingPhone = phone;
      await signInWithPhone(phone);
      otpRow?.classList.remove('hidden');
      if (okEl) {
        okEl.textContent = 'Codice inviato. Inseriscilo e premi di nuovo.';
        okEl.classList.remove('hidden');
      }
      const submit = document.getElementById('auth-submit');
      if (submit) submit.textContent = 'Verifica codice';
    } catch (err) {
      if (errEl) {
        let msg = err.message || 'Errore telefono';
        if (/phone|sms|provider|unsupported/i.test(msg)) {
          msg += ' — Abilita Phone Auth su Supabase (Twilio) oppure usa email.';
        }
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      }
    }
  }, true);
}

function wireProfile() {
  document.querySelectorAll('[data-profile-choice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const choice = btn.getAttribute('data-profile-choice');
      const errEl = document.getElementById('profile-error');
      try {
        await setUserType(choice);
        applyUserMode(choice);
        hideProfilePicker();
        const typeLabel = document.getElementById('account-user-type');
        if (typeLabel) typeLabel.textContent = choice === 'residente' ? 'Residente' : 'Turista';
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message || 'Errore';
          errEl.classList.remove('hidden');
        }
      }
    });
  });
  document.getElementById('profile-skip')?.addEventListener('click', () => hideProfilePicker());
  document.getElementById('btn-change-profile')?.addEventListener('click', () => {
    const modal = document.getElementById('profile-modal');
    if (modal) modal.dataset.done = '';
    showProfilePicker(true);
  });
}

async function bootExtra() {
  wireChannels();
  wireForm();
  wireProfile();

  try {
    const session = await getSession();
    const user = session?.user || null;
    const type = getUserType(user);
    applyUserMode(type);
    if (user && !type) setTimeout(() => showProfilePicker(true), 800);
  } catch (_) {}

  try {
    const sb = getSupabase();
    sb.auth.onAuthStateChange(async (_event, session) => {
      const user = session?.user || null;
      await onAuthOk(user);
    });
  } catch (_) {}

  // logout: ripristina UI generica
  document.getElementById('btn-logout')?.addEventListener('click', () => {
    clearLocalProfile();
    applyUserMode(null);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(bootExtra, 400));
} else {
  setTimeout(bootExtra, 400);
}
