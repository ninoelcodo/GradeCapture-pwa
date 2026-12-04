// API Service for GradeCapture PWA - Flask Backend Communication

const API_BASE = '/api'; // Relative to Flask app
const MACHINE_ID_HEADER = 'X-Machine-ID';

/**
 * Get auth headers
 */
function getHeaders(contentType = 'application/json') {
  const headers = {
    [MACHINE_ID_HEADER]: getMachineId(),
    'Accept': 'application/json'
  };
  if (contentType) headers['Content-Type'] = contentType;
  return headers;
}

/**
 * Get machine ID (imported dynamically to avoid circular deps)
 */
function getMachineId() {
  let id = localStorage.getItem('gradecapture_machine_id');
  if (!id) {
    id = 'GradeCapture-' + crypto.randomUUID();
    localStorage.setItem('gradecapture_machine_id', id);
  }
  return id;
}

/**
 * Generic fetch with error handling
 */
async function fetchApi(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const config = {
    headers: getHeaders(options.body instanceof FormData ? null : 'application/json'),
    ...options
  };

  try {
    const response = await fetch(url, config);

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    const contentType = response.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      return response.json();
    }
    return response.text();
  } catch (error) {
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('تعذر الاتصال بالخادم - تحقق من اتصالك بالإنترنت');
    }
    throw error;
  }
}

/**
 * Sync capture to server
 * @param {Object} capture - Capture object from IndexedDB
 * @returns {Promise<Object>} Server response
 */
export async function syncCaptureToServer(capture) {
  const formData = new FormData();
  formData.append('image', capture.imageBlob, `capture_${capture.id}.jpg`);
  formData.append('capture_id', capture.id);
  formData.append('timestamp', capture.timestamp.toString());
  formData.append('width', capture.width.toString());
  formData.append('height', capture.height.toString());

  if (capture.ocrResult) {
    formData.append('ocr_result', JSON.stringify(capture.ocrResult));
  }
  if (capture.review) {
    formData.append('review', JSON.stringify(capture.review));
  }

  return fetchApi('/captures', {
    method: 'POST',
    body: formData,
    headers: getHeaders(null) // No content-type for FormData
  });
}

/**
 * Get capture details from server
 * @param {string} captureId - Server capture ID
 * @returns {Promise<Object>} Capture details
 */
export async function getCaptureFromServer(captureId) {
  return fetchApi(`/captures/${captureId}`);
}

/**
 * Get pending captures count from server
 * @returns {Promise<number>} Count
 */
export async function getServerPendingCount() {
  const result = await fetchApi('/captures/pending/count');
  return result.count || 0;
}

/**
 * Verify server OCR result
 * @param {string} captureId - Server capture ID
 * @param {Object} verification - Verification data
 * @returns {Promise<Object>} Result
 */
export async function verifyCapture(captureId, verification) {
  return fetchApi(`/captures/${captureId}/verify`, {
    method: 'POST',
    body: JSON.stringify(verification)
  });
}

/**
 * Get Excel template structure
 * @param {string} appName - App name (e.g., 'GradeValidator')
 * @param {string} sheet - Sheet name
 * @returns {Promise<Object>} Template structure
 */
export async function getTemplate(appName, sheet) {
  return fetchApi(`/template?app=${encodeURIComponent(appName)}&sheet=${encodeURIComponent(sheet)}`);
}

/**
 * Check license status
 * @returns {Promise<Object>} License info
 */
export async function checkLicense() {
  return fetchApi(`/trial_status?id=${encodeURIComponent(getMachineId())}&version=1.0.0`);
}

/**
 * Get minimum version info
 * @param {string} appName - App name
 * @returns {Promise<Object>} Version info
 */
export async function getMinVersion(appName = 'GradeCapture') {
  return fetchApi(`/min_version?app=${encodeURIComponent(appName)}`);
}

/**
 * Submit feedback
 * @param {Object} feedback - Feedback data
 * @returns {Promise<Object>} Result
 */
export async function submitFeedback(feedback) {
  return fetchApi('/feedback', {
    method: 'POST',
    body: JSON.stringify({
      id: getMachineId(),
      ...feedback
    })
  });
}

// Batch sync multiple captures
export async function batchSync(captures) {
  const results = [];
  for (const capture of captures) {
    try {
      const result = await syncCaptureToServer(capture);
      results.push({ id: capture.id, success: true, serverId: result.id });
    } catch (error) {
      results.push({ id: capture.id, success: false, error: error.message });
    }
  }
  return results;
}

// Health check
export async function healthCheck() {
  try {
    await fetchApi('/health', { method: 'GET' });
    return true;
  } catch {
    return false;
  }
}