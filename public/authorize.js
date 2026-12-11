'use strict';
const form = document.getElementById('authorize');
const message = document.getElementById('message');
const button = form.querySelector('button');
const challenge = new URLSearchParams(location.hash.slice(1)).get('challenge');
if (/^[a-f0-9]{64}$/.test(challenge || '')) {
  button.disabled = false;
} else {
  message.textContent = 'Open your classroom link to begin sign-in.';
}
form.onsubmit = async event => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  try {
    const response = await fetch('/api/pages/authorize', {
      method: 'POST', credentials: 'omit', cache: 'no-store',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...Object.fromEntries(new FormData(form)), challenge})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Sign-in failed.');
    form.reset();
    location.replace(data.returnTo);
  } catch (error) {
    message.textContent = error.message || 'Could not reach the class service.';
    button.disabled = false;
  }
};
