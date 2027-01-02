// ============================================================
// Auth extra: telefono + profilo residente/turista (+ inject UI)
// ============================================================

import {
  getSession,
  signInWithPhone,
  verifyPhoneOtp,
  getUserType,
  setUserType,
  clearLocalProfile,
  authUserLabel
} from './auth.js';
import { applyUserMode, showProfilePicker, hideProfilePicker } from './profile.js';
import { getSupabase } from './supabase.js';

let authChannel = 'email';
let pendingPhone = '';

function ensureAuthUI() {
  const guest = document.getElementById('account-guest');
  if (!guest) return;

  if (!document.querySelector('.auth-channel')) {
    const form = document.getElementById('auth-form');
    if (!form) return;

    const channels = document.createElement('div');
    channels.className = 'auth-channels';
    channels.innerHTML =
      '<button type="button" class="auth-channel active" data-channel="email">Email</button>' +
      '<button type="button" class="auth-channel" data-channel="phone">Telefono</button>';
    form.parentNode.insertBefore(channels, form);

    const emailBlock = document.createElement('div');
    emailBlock.id = 'auth-email-block';
    const emailLabel = document.getElementById('auth-email')?.closest('label');
    const passLabel = document.getElementById('auth-password')?.closest('label');
    if (emailLabel) emailBlock.appendChild(emailLabel);
    if (passLabel) emailBlock.appendChild(passLabel);
    const phoneOpt = document.createElement('label');
    phoneOpt.className = 'field';
    phoneOpt.innerHTML =
      '<span>Telefono (opzionale)</span>' +
      '<input id="auth-phone-opt" type="tel" inputmode="tel" placeholder="+39 333…" autocomplete="tel" />';
    emailBlock.appendChild(phoneOpt);
    form.insertBefore(emailBlock, form.firstChild);

    const phoneBlock = document.createElement('div');
    phoneBlock.id = 'auth-phone-block';
    phoneBlock.className = 'hidden';
    phoneBlock.innerHTML =
      '<label class="field"><span>Numero di telefono</span>' +
      '<input id="auth-phone" type="tel" inputmode="tel" placeholder="+39 333 1234567" autocomplete="tel" /></label>' +
      '<div id="auth-otp-row" class="hidden">' +
      '<label class="field"><span>Codice SMS</span>' +
      '<input id="auth-otp" type="text" inputmode="numeric" autocomplete="one-time-code" placeholder="6 cifre" /></label></div>' +
      '<p class="desc">Serve Phone Auth su Supabase (SMS). Altrimenti usa email.</p>';
    form.insertBefore(phoneBlock, emailBlock.nextSibling);
  }

  if (!document.getElementById('account-user-type')) {
    const logged = document.getElementById('account-logged');
    if (logged) {
      const p = document.createElement('p');
      p.className = 'desc';
      p.innerHTML = 'Profilo: <strong id="account-user-type">—</strong>';
      const logout = logged.querySelector('#btn-logout');
      logged.insertBefore(p, logout || null);
      if (!document.getElementById('btn-change-profile')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'btn-change-profile';
        btn.className = 'btn btn-ghost';
        btn.textContent = 'Cambia residente / turista';
        logged.insertBefore(btn, logout || null);
      }
    }
  }

  if (!document.getElementById('profile-modal')) {
    const modal = document.createElement('div');
    modal.id = 'profile-modal';
    modal.className = 'profile-modal';
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML =
      '<div class="profile-card">' +
      '<p class="eyebrow">Quasi fatto</p>' +
      '<h2>Sei residente o turista?</h2>' +
      '<p class="desc">L’app si adatta in base a come usi i bus sull’isola.</p>' +
      '<div class="profile-choices">' +
      '<button type="button" class="profile-choice" data-profile-choice="residente">' +
      '<strong>Residente</strong><span>Spostamenti quotidiani, tracciamento e avvisi bus</span></button>' +
      '<button type="button" class="profile-choice" data-profile-choice="turista">' +
      '<strong>Turista</strong><span>Scopri fermate e come muoverti sull’isola</span></button>' +
      '</div><p id="profile-error" class="auth-error hidden"></p>' +
      '<button type="button" id="profile-skip" class="btn btn-ghost">Salta per ora</button></div>';
    document.body.appendChild(modal);
  }

  if (!document.getElementById('profile-badge')) {
    const ht = document.querySelector('.header-text');
    if (ht) {
      const b = document.createElement('span');
      b.id = 'profile-badge';
      b.className = 'profile-badge';
      b.hidden = true;
      ht.appendChild(b);
    }
  }

  if (!document.getElementById('profile-style')) {
    const s = document.createElement('style');
    s.id = 'profile-style';
    s.textContent =
      '.auth-channels{display:flex;gap:8px;margin-bottom:12px}' +
      '.auth-channel{flex:1;min-height:36px;border-radius:10px;border:1px solid #d7e0d2;background:#fff;font-weight:700;font-size:13px;color:#5a6b60;cursor:pointer}' +
      '.auth-channel.active{background:#e8f2e0;border-color:#3d6b1e;color:#2a4a14}' +
      '.profile-badge{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;background:#e8f2e0;color:#2a4a14}' +
      '.profile-badge[data-type=turista]{background:#e8f0fa;color:#1a3a5c}' +
      '.profile-modal{position:fixed;inset:0;z-index:200;background:rgba(18,48,63,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px}' +
      '.profile-modal[hidden]{display:none!important}' +
      '.profile-card{width:100%;max-width:420px;background:#fff;border-radius:20px 20px 16px 16px;padding:22px 18px 18px;box-shadow:0 -8px 40px rgba(0,0,0,.12)}' +
      '.profile-card h2{margin:4px 0 8px;font-size:1.35rem}' +
      '.profile-choices{display:grid;gap:10px;margin:16px 0}' +
      '.profile-choice{text-align:left;padding:14px;border-radius:14px;border:1.5px solid #d7e0d2;background:#f7faf4;cursor:pointer}' +
      '.profile-choice strong{display:block;font-size:16px;color:#12303f;margin-bottom:4px}' +
      '.profile-choice span{font-size:13px;color:#5a6b60;line-height:1.35}' +
      '.profile-choice:hover{border-color:#3d6b1e;background:#eef6e8}';
    document.head.appendChild(s);
  }
}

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
      // HTML5 required: solo sul canale attivo
      const email = document.getElementById('auth-email');
      const pass = document.getElementById('auth-password');
      if (email) email.required = authChannel === 'email';
      if (pass) pass.required = authChannel === 'email';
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
    typeLabel.textContent =
      type === 'residente' ? 'Residente' : type === 'turista' ? 'Turista' : 'Profilo non impostato';
  }
  if (user && !type) showProfilePicker(true);
}

function wireForm() {
  const form = document.getElementById('auth-form');
  if (!form || form.dataset.extraBound === '1') return;
  form.dataset.extraBound = '1';

  form.addEventListener(
    'submit',
    async (e) => {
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
    },
    true
  );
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
  ensureAuthUI();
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
      await onAuthOk(session?.user || null);
    });
  } catch (_) {}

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
