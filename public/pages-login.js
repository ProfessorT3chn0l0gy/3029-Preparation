'use strict';
window.classroomPagesLogin = async function () {
  const button = document.getElementById('open-signin');
  const message = document.getElementById('loginMsg');
  const storageKey = '3029-signin:' + ArenaNet.url('');
  const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  button.onclick = async () => {
    button.disabled = true;
    try {
      const verifier = hex(crypto.getRandomValues(new Uint8Array(32)));
      sessionStorage.setItem(storageKey, verifier);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      const target = new URL('/authorize.html', window.ARENA_API_ORIGIN);
      target.hash = new URLSearchParams({challenge: hex(new Uint8Array(digest))}).toString();
      location.assign(target.href);
    } catch {
      message.textContent = 'Allow temporary browser storage and try signing in again.';
      button.disabled = false;
    }
  };
  const code = new URLSearchParams(location.hash.slice(1)).get('code');
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  const verifier = sessionStorage.getItem(storageKey);
  sessionStorage.removeItem(storageKey);
  if (!verifier) throw new Error('Start sign-in again in this tab.');
  button.disabled = true;
  try {
    const result = await ArenaNet.api('/pages/redeem', {body: {code, verifier}});
    ArenaNet.token('student', result.token);
  } finally {
    button.disabled = false;
  }
};
