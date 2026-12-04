// UI Utilities for GradeCapture PWA

let toastContainer = null;

export function initUI() {
  toastContainer = document.getElementById('toastContainer');
}

/**
 * Show a toast notification
 * @param {string} message - Message to display
 * @param {'success'|'error'|'warning'|'info'} type - Toast type
 * @param {number} duration - Duration in ms (default 3000)
 */
export function showToast(message, type = 'info', duration = 3000) {
  if (!toastContainer) initUI();

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toast.style.cssText = `
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%) translateY(100px);
    background: #1e293b;
    border: 1px solid ${type === 'success' ? '#22c55e' : type === 'error' ? '#ef4444' : type === 'warning' ? '#f59e0b' : '#334155'};
    color: #f1f5f9;
    padding: 12px 20px;
    border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0,0,0,0.3);
    z-index: 1000;
    opacity: 0;
    transition: all 0.3s ease;
    pointer-events: none;
    max-width: 90vw;
    text-align: center;
  `;

  toastContainer.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateX(-50%) translateY(0)';
  });

  // Auto remove
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(100px)';
    setTimeout(() => toast.remove(), 300);
  }, duration);

  return toast;
}

/**
 * Show a modal dialog
 * @param {HTMLDialogElement} modal - Modal element
 */
export function showModal(modal) {
  if (modal && typeof modal.showModal === 'function') {
    modal.showModal();
    // Focus first focusable element
    const focusable = modal.querySelector('button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (focusable) focusable.focus();
  }
}

/**
 * Close a modal dialog
 * @param {HTMLDialogElement} modal - Modal element
 */
export function closeModal(modal) {
  if (modal && typeof modal.close === 'function') {
    modal.close();
  }
}

/**
 * Create a confirmation dialog
 * @param {string} message - Confirmation message
 * @param {string} title - Dialog title
 * @returns {Promise<boolean>} - True if confirmed
 */
export function confirmDialog(message, title = 'تأكيد') {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.style.cssText = `
      border: none; border-radius: 20px; background: #1e293b; color: #f1f5f9;
      max-width: 90vw; width: 320px; padding: 0; box-shadow: 0 20px 60px rgba(0,0,0,0.4);
    `;
    dialog.innerHTML = `
      <form method="dialog" style="padding: 24px;">
        <h3 style="margin-bottom: 12px; font-size: 1.1rem;">${title}</h3>
        <p style="color: #94a3b8; margin-bottom: 24px; line-height: 1.6;">${message}</p>
        <div style="display: flex; gap: 12px; justify-content: flex-end;">
          <button value="cancel" class="btn ghost" style="padding: 10px 20px;">إلغاء</button>
          <button value="confirm" class="btn danger" style="padding: 10px 20px;">تأكيد</button>
        </div>
      </form>
    `;
    document.body.appendChild(dialog);
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirm');
      dialog.remove();
    });
    showModal(dialog);
  });
}

/**
 * Show loading overlay
 * @param {string} message - Loading message
 * @returns {Function} - Function to hide loading
 */
export function showLoading(message = 'جاري التحميل...') {
  const overlay = document.createElement('div');
  overlay.id = 'loadingOverlay';
  overlay.style.cssText = `
    position: fixed; inset: 0; background: rgba(15,23,42,0.9);
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    z-index: 2000; gap: 16px; color: #f1f5f9;
  `;
  overlay.innerHTML = `
    <svg class="progress-ring" style="width: 56px; height: 56px;">
      <circle class="progress-ring-bg" cx="28" cy="28" r="24" stroke="#334155"></circle>
      <circle class="progress-ring-fg" cx="28" cy="28" r="24" stroke="#2c7a4d" stroke-dasharray="151" stroke-dashoffset="0" style="animation: spin 1s linear infinite;"></circle>
    </svg>
    <span>${message}</span>
    <style>
      @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      .progress-ring { transform: rotate(-90deg); }
      .progress-ring circle { fill: none; stroke-width: 4; stroke-linecap: round; }
    </style>
  `;
  document.body.appendChild(overlay);
  return () => overlay.remove();
}

/**
 * Vibrate device if supported
 * @param {number|number[]} pattern - Vibration pattern
 */
export function vibrate(pattern = 50) {
  if ('vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

/**
 * Play subtle click sound
 */
export function playClick() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 800;
    osc.type = 'square';
    gain.gain.value = 0.05;
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.stop(ctx.currentTime + 0.1);
  } catch (e) {
    // Ignore audio errors
  }
}