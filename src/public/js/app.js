// Small enhancements. Every page still works without this file except Print and the confirm prompts.
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-print]')) window.print();
});

document.addEventListener('submit', (e) => {
  const message = e.target.dataset.confirm;
  if (message && !window.confirm(message)) e.preventDefault();
});
