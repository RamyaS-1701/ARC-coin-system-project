export default function showToast(message, type = 'info', timeout = 4000) {
  try {
    const existing = document.getElementById('app-toaster');
    let container = existing;
    if (!container) {
      container = document.createElement('div');
      container.id = 'app-toaster';
      container.style.position = 'fixed';
      container.style.top = '16px';
      container.style.right = '16px';
      container.style.zIndex = 99999;
      document.body.appendChild(container);
    }

    const el = document.createElement('div');
    el.textContent = message;
    el.style.marginTop = '8px';
    el.style.padding = '10px 14px';
    el.style.borderRadius = '8px';
    el.style.minWidth = '220px';
    el.style.boxShadow = '0 6px 18px rgba(2,6,23,0.12)';
    el.style.color = '#fff';
    el.style.fontWeight = 600;
    if (type === 'success') el.style.background = '#10b981';
    else if (type === 'error') el.style.background = '#ef4444';
    else el.style.background = '#2563eb';

    container.appendChild(el);
    setTimeout(() => {
      try { el.style.opacity = '0'; el.style.transition = 'opacity 300ms'; } catch (e) {}
      setTimeout(() => { try { container.removeChild(el); } catch (e) {} }, 350);
    }, timeout);
  } catch (e) { console.warn('Toast error', e); }
}
