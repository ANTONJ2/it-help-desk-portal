// Shows progress and prevents a second click while a form is being sent.
document.addEventListener('submit', (event) => {
  const button = event.target.querySelector('button[data-busy-text]');
  if (!button) return;
  button.disabled = true;
  button.textContent = button.dataset.busyText;
});

// The Back button can restore an old page. Reload it to get a fresh form.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) window.location.reload();
});
