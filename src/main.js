// GradeCapture PWA - Main Entry Point
import { initDB, getAllCaptures, saveCapture, deleteCapture, updateCapture, getPendingCount } from './services/db.js';
import { registerSW, requestSync } from './services/sw-registration.js';
import { initCamera, stopCamera, capturePhoto, getVideoConstraints } from './services/camera.js';
import { drawGuidanceOverlay, updateQualityRing, calculateQuality } from './utils/guidance.js';
import { showToast, showModal, closeModal } from './utils/ui.js';
import { generateMachineId, getMachineId } from './utils/device.js';

// State
let currentStream = null;
let currentCaptureId = null;
let capturesCache = [];
let isOnline = navigator.onLine;
let deferredPrompt = null;

// DOM Elements
const screens = {
  capture: document.getElementById('captureScreen'),
  review: document.getElementById('reviewScreen')
};
const captureBtn = document.getElementById('captureBtn');
const switchToReview = document.getElementById('switchToReview');
const switchToCapture = document.getElementById('switchToCapture');
const syncBtn = document.getElementById('syncBtn');
const installBtn = document.getElementById('installBtn');
const onlineStatus = document.getElementById('onlineStatus');
const statusText = document.getElementById('statusText');
const pendingCount = document.getElementById('pendingCount');
const cameraVideo = document.getElementById('cameraVideo');
const guidanceOverlay = document.getElementById('guidanceOverlay');
const qualityProgress = document.getElementById('qualityProgress');
const qualityLabel = document.getElementById('qualityLabel');
const capturesList = document.getElementById('capturesList');
const emptyState = document.getElementById('emptyState');
const detailModal = document.getElementById('detailModal');
const modalTitle = document.getElementById('modalTitle');
const modalImage = document.getElementById('modalImage');
const modalTableBody = document.getElementById('modalTableBody');
const modalSave = document.getElementById('modalSave');
const modalDelete = document.getElementById('modalDelete');
const modalRescan = document.getElementById('modalRescan');

// Initialize App
async function init() {
  console.log('[GradeCapture] Initializing...');

  // Initialize IndexedDB (non-blocking - don't let DB errors stop the app)
  try {
    await initDB();
    console.log('[GradeCapture] IndexedDB ready');
  } catch (dbError) {
    console.error('[GradeCapture] IndexedDB failed, continuing without local storage:', dbError);
    showToast('تحذير: التخزين المحلي غير متاح', 'warning');
  }

  // Register Service Worker
  try {
    await registerSW();
  } catch (swError) {
    console.warn('[GradeCapture] Service Worker registration failed:', swError);
  }

  // Get/set machine ID
  const machineId = getMachineId();
  console.log('[GradeCapture] Machine ID:', machineId);

  // Load captures (non-blocking)
  try {
    await loadCaptures();
  } catch (loadError) {
    console.warn('[GradeCapture] Could not load captures:', loadError);
  }

  // Setup event listeners
  setupEventListeners();

  // Setup online/offline detection
  setupNetworkDetection();

  // Setup PWA install prompt
  setupInstallPrompt();

  // Start camera on capture screen - ALWAYS try to start camera
  if (screens.capture.classList.contains('active')) {
    await startCamera();
  }

  console.log('[GradeCapture] Ready');
}

// Event Listeners
function setupEventListeners() {
  // Screen switching
  switchToReview.addEventListener('click', () => switchScreen('review'));
  switchToCapture.addEventListener('click', () => switchScreen('capture'));

  // Capture button
  captureBtn.addEventListener('click', handleCapture);

  // Sync button
  syncBtn.addEventListener('click', handleSync);

  // Install button
  installBtn.addEventListener('click', handleInstall);

  // Modal events
  modalSave.addEventListener('click', handleModalSave);
  modalDelete.addEventListener('click', handleModalDelete);
  modalRescan.addEventListener('click', handleModalRescan);
  detailModal.addEventListener('close', () => { currentCaptureId = null; });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal(detailModal);
    if (e.key === ' ' && screens.capture.classList.contains('active') && !captureBtn.disabled) {
      e.preventDefault();
      handleCapture();
    }
  });

  // Visibility change - pause camera when hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopCamera(currentStream);
      currentStream = null;
    } else if (screens.capture.classList.contains('active')) {
      startCamera();
    }
  });
}

// Screen Management
function switchScreen(screenName) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[screenName].classList.add('active');

  if (screenName === 'capture') {
    startCamera();
  } else {
    stopCamera(currentStream);
    currentStream = null;
    renderCapturesList();
  }
}

// Camera Handling
async function startCamera() {
  try {
    const constraints = getVideoConstraints();
    currentStream = await initCamera(cameraVideo, constraints);

    // Setup guidance overlay resize
    resizeOverlay();
    window.addEventListener('resize', resizeOverlay);

    // Start quality analysis loop
    startQualityLoop();

    captureBtn.disabled = false;
    showToast('الكاميرا جاهزة - وجه عمود العلامات للإطار', 'info');
  } catch (error) {
    console.error('[Camera] Failed to start:', error);
    
    // Provide specific guidance based on error
    let message = error.message || 'تعذر فتح الكاميرا';
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      message += '\n\nالحل: اذهب إلى إعدادات المتصفح → الأذونات → الكاميرا → اسمح لهذا الموقع';
    } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      message += '\n\nالحل: تأكد من وجود كاميرا تعمل وتوصيلها بالجهاز';
    } else if (error.name === 'NotReadableError') {
      message += '\n\nالحل: أغلق التطبيقات الأخرى التي تستخدم الكاميرا (Zoom, Teams, إلخ)';
    }
    
    showToast(message, 'error', 10000); // Show longer for error messages
    captureBtn.disabled = true;
  }
}

function resizeOverlay() {
  const rect = cameraVideo.getBoundingClientRect();
  guidanceOverlay.width = rect.width;
  guidanceOverlay.height = rect.height;
  drawGuidanceOverlay(guidanceOverlay.getContext('2d'), rect.width, rect.height);
}

let qualityLoopId = null;
function startQualityLoop() {
  if (qualityLoopId) cancelAnimationFrame(qualityLoopId);

  function loop() {
    if (!currentStream || cameraVideo.paused || cameraVideo.ended) return;

    const ctx = guidanceOverlay.getContext('2d');
    const rect = cameraVideo.getBoundingClientRect();

    // Draw guidance overlay
    drawGuidanceOverlay(ctx, rect.width, rect.height);

    // Calculate quality from video frame
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = cameraVideo.videoWidth;
    tempCanvas.height = cameraVideo.videoHeight;
    tempCanvas.getContext('2d').drawImage(cameraVideo, 0, 0);

    const quality = calculateQuality(tempCanvas);
    updateQualityRing(qualityProgress, qualityLabel, quality);

    // Enable capture if quality is good
    captureBtn.disabled = quality.score < 70;

    qualityLoopId = requestAnimationFrame(loop);
  }
  loop();
}

async function handleCapture() {
  if (!currentStream || captureBtn.disabled) return;

  captureBtn.disabled = true;
  captureBtn.textContent = '⏳ جارٍ المعالجة...';

  try {
    // Capture photo
    const { blob, width, height } = await capturePhoto(cameraVideo);

    // Create capture record
    const capture = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      imageBlob: blob,
      width,
      height,
      machineId: getMachineId(),
      status: 'pending',
      ocrResult: null,
      review: null
    };

    // Save to IndexedDB
    await saveCapture(capture);

    // Add to cache and update UI
    capturesCache.unshift(capture);
    renderCapturesList();
    updatePendingCount();

    // Switch to review screen
    switchScreen('review');

    // Open detail modal for immediate review
    setTimeout(() => openDetailModal(capture.id), 100);

    showToast('تم التقاط الصورة بنجاح', 'success');
  } catch (error) {
    console.error('[Capture] Failed:', error);
    showToast('فشل التقاط الصورة: ' + error.message, 'error');
  } finally {
    captureBtn.disabled = false;
    captureBtn.textContent = '📸 التقاط الصورة';
  }
}

// Capture List Rendering
async function loadCaptures() {
  capturesCache = await getAllCaptures();
  renderCapturesList();
  updatePendingCount();
}

function renderCapturesList() {
  if (capturesCache.length === 0) {
    emptyState.classList.remove('hidden');
    capturesList.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  capturesList.classList.remove('hidden');

  capturesList.innerHTML = capturesCache.map(capture => {
    const date = new Date(capture.timestamp).toLocaleString('ar-SA', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
    const statusClass = capture.status === 'synced' ? 'status-online' :
                        capture.status === 'syncing' ? 'status-syncing' : 'status-offline';
    const statusText = capture.status === 'synced' ? 'تمت المزامنة' :
                       capture.status === 'syncing' ? 'جاري المزامنة' : 'في الانتظار';

    return `
      <div class="card capture-item" data-id="${capture.id}" style="cursor: pointer; transition: background 0.2s;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
          <div>
            <div style="font-weight: 600; font-size: 1rem;">مسح ${capturesCache.indexOf(capture) + 1}</div>
            <div class="hint">${date}</div>
          </div>
          <span class="status-badge ${statusClass}">${statusText}</span>
        </div>
        <div style="display: flex; gap: 12px; align-items: center;">
          <div style="width: 80px; height: 60px; border-radius: 8px; background: #0f172a; overflow: hidden; flex-shrink: 0;">
            <img src="${URL.createObjectURL(capture.imageBlob)}" alt="" style="width: 100%; height: 100%; object-fit: cover;">
          </div>
          <div style="flex: 1; min-width: 0;">
            <div class="hint" style="margin-bottom: 4px;">${capture.width}×${capture.height} • ${formatBytes(capture.imageBlob.size)}</div>
            ${capture.ocrResult ? `
              <div class="hint" style="color: ${capture.ocrResult.numericColumns > 1 ? '#f87171' : '#6ee7b7'};">
                ${capture.ocrResult.marks?.length || 0} علامة ${capture.ocrResult.numericColumns > 1 ? '⚠️ أعمدة متعددة' : ''}
              </div>
            ` : '<div class="hint">في انتظار المسح الضوئي...</div>'}
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Add click handlers
  capturesList.querySelectorAll('.capture-item').forEach(item => {
    item.addEventListener('click', () => openDetailModal(item.dataset.id));
  });
}

// Detail Modal
async function openDetailModal(captureId) {
  const capture = capturesCache.find(c => c.id === captureId);
  if (!capture) return;

  currentCaptureId = captureId;
  modalTitle.textContent = `مسح ${capturesCache.indexOf(capture) + 1}`;

  // Show image
  modalImage.src = URL.createObjectURL(capture.imageBlob);

  // Render table
  if (capture.ocrResult && capture.ocrResult.marks) {
    renderMarksTable(capture.ocrResult.marks, capture.review);
  } else {
    modalTableBody.innerHTML = '<tr><td colspan="6" style="padding: 40px; text-align: center; color: #94a3b8;">لم يتم المسح الضوئي بعد</td></tr>';
  }

  detailModal.showModal();
}

function renderMarksTable(marks, review) {
  modalTableBody.innerHTML = marks.map((mark, index) => {
    const reviewed = review?.marks?.[index];
    const value = reviewed?.edited ? reviewed.value : mark.value;
    const confidence = mark.confidence || 0;
    const needsFix = mark.needsFix || confidence < 0.5;

    let confidenceClass = 'status-online';
    let confidenceLabel = 'عالية';
    if (confidence < 0.5) { confidenceClass = 'status-offline'; confidenceLabel = 'منخفضة'; }
    else if (confidence < 0.8) { confidenceClass = 'status-syncing'; confidenceLabel = 'متوسطة'; }

    return `
      <tr style="border-bottom: 1px solid #334155; ${needsFix ? 'background: #7f1d1d33;' : ''}">
        <td style="padding: 12px 10px; text-align: center; color: #94a3b8;">${index + 1}</td>
        <td style="padding: 12px 10px; text-align: right;">${mark.studentId || '-'}</td>
        <td style="padding: 12px 10px; text-align: right;">${mark.name || '-'}</td>
        <td style="padding: 12px 10px; text-align: center;">
          <input type="number" step="0.25" min="0" max="100"
                 value="${value ?? ''}"
                 data-index="${index}"
                 style="width: 70px; padding: 8px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #f1f5f9; text-align: center; font-size: 1rem;"
                 ${needsFix ? 'style="width: 70px; padding: 8px; border-radius: 8px; border: 2px solid #dc2626; background: #7f1d1d33; color: #f1f5f9; text-align: center; font-size: 1rem;"' : ''}>
        </td>
        <td style="padding: 12px 10px; text-align: center;">
          <span class="status-badge ${confidenceClass}">${Math.round(confidence * 100)}%</span>
        </td>
        <td style="padding: 12px 10px; text-align: center;">
          ${needsFix ? '<span class="status-badge status-offline">⚠️ يحتاج تصحيح</span>' : '<span class="status-badge status-online">✓ جيد</span>'}
        </td>
      </tr>
    `;
  }).join('');

  // Add input listeners
  modalTableBody.querySelectorAll('input').forEach(input => {
    input.addEventListener('change', (e) => {
      const index = parseInt(e.target.dataset.index);
      const capture = capturesCache.find(c => c.id === currentCaptureId);
      if (capture && capture.review) {
        capture.review.marks[index] = { ...capture.review.marks[index], value: parseFloat(e.target.value), edited: true };
      }
    });
  });
}

async function handleModalSave() {
  if (!currentCaptureId) return;

  const capture = capturesCache.find(c => c.id === currentCaptureId);
  if (!capture) return;

  // Update review data from table inputs
  const inputs = modalTableBody.querySelectorAll('input');
  if (capture.ocrResult && capture.ocrResult.marks) {
    capture.review = {
      marks: capture.ocrResult.marks.map((mark, i) => {
        const input = inputs[i];
        const value = input ? parseFloat(input.value) : mark.value;
        return { value, edited: input && input.value !== String(mark.value) };
      }),
      status: 'reviewed',
      reviewedAt: Date.now()
    };
  }

  await updateCapture(capture);
  renderCapturesList();
  closeModal(detailModal);
  showToast('تم حفظ التغييرات', 'success');
}

async function handleModalDelete() {
  if (!currentCaptureId) return;

  if (!confirm('حذف هذا المسح نهائياً؟')) return;

  await deleteCapture(currentCaptureId);
  capturesCache = capturesCache.filter(c => c.id !== currentCaptureId);
  renderCapturesList();
  updatePendingCount();
  closeModal(detailModal);
  showToast('تم الحذف', 'success');
}

function handleModalRescan() {
  closeModal(detailModal);
  switchScreen('capture');
}

// Sync Handling
async function handleSync() {
  if (!isOnline) {
    showToast('غير متصل بالإنترنت', 'warning');
    return;
  }

  syncBtn.disabled = true;
  syncBtn.textContent = '⏳ جارٍ المزامنة...';

  try {
    await requestSync();
    await loadCaptures();
    showToast('تمت المزامنة بنجاح', 'success');
  } catch (error) {
    console.error('[Sync] Failed:', error);
    showToast('فشلت المزامنة: ' + error.message, 'error');
  } finally {
    syncBtn.disabled = false;
    syncBtn.textContent = '☁️ مزامنة';
  }
}

function updatePendingCount() {
  const pending = capturesCache.filter(c => c.status !== 'synced').length;
  if (pending > 0) {
    pendingCount.textContent = `${pending} في الانتظار`;
    pendingCount.classList.remove('hidden');
  } else {
    pendingCount.classList.add('hidden');
  }
}

// Network Detection
function setupNetworkDetection() {
  function updateOnlineStatus() {
    isOnline = navigator.onLine;
    onlineStatus.className = 'status-badge ' + (isOnline ? 'status-online' : 'status-offline');
    statusText.textContent = isOnline ? 'متصل' : 'غير متصل';
    syncBtn.disabled = !isOnline;
  }

  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();
}

// PWA Install Prompt
function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    installBtn.classList.add('hidden');
    deferredPrompt = null;
    showToast('تم تثبيت التطبيق', 'success');
  });
}

async function handleInstall() {
  if (!deferredPrompt) return;

  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;

  if (outcome === 'accepted') {
    showToast('جاري التثبيت...', 'info');
  }

  deferredPrompt = null;
  installBtn.classList.add('hidden');
}

// Utility
function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' ب';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' كب';
  return (bytes / (1024 * 1024)).toFixed(1) + ' مب';
}

// Start
init().catch(console.error);