// Device Identification for GradeCapture PWA

const MACHINE_ID_KEY = 'gradecapture_machine_id';
const APP_PREFIX = 'GradeCapture';

/**
 * Get or generate machine ID
 * @returns {string} Machine ID
 */
export function getMachineId() {
  let machineId = localStorage.getItem(MACHINE_ID_KEY);
  if (!machineId) {
    machineId = generateMachineId();
    localStorage.setItem(MACHINE_ID_KEY, machineId);
  }
  return machineId;
}

/**
 * Generate a new machine ID
 * @returns {string} New machine ID
 */
export function generateMachineId() {
  // Format: GradeCapture-<uuid>
  const uuid = crypto.randomUUID();
  return `${APP_PREFIX}-${uuid}`;
}

/**
 * Reset machine ID (for testing)
 * @returns {string} New machine ID
 */
export function resetMachineId() {
  localStorage.removeItem(MACHINE_ID_KEY);
  return getMachineId();
}

/**
 * Get device info for logging/debugging
 * @returns {Object} Device information
 */
export function getDeviceInfo() {
  return {
    machineId: getMachineId(),
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    language: navigator.language,
    languages: navigator.languages,
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory,
    connection: navigator.connection ? {
      effectiveType: navigator.connection.effectiveType,
      downlink: navigator.connection.downlink,
      rtt: navigator.connection.rtt
    } : null,
    screen: {
      width: screen.width,
      height: screen.height,
      pixelRatio: window.devicePixelRatio,
      colorDepth: screen.colorDepth
    },
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    online: navigator.onLine,
    cookieEnabled: navigator.cookieEnabled,
    doNotTrack: navigator.doNotTrack
  };
}

/**
 * Check if running as installed PWA
 * @returns {boolean}
 */
export function isInstalledPWA() {
  return window.matchMedia('(display-mode: standalone)').matches ||
         window.navigator.standalone === true ||
         document.referrer.includes('android-app://');
}

/**
 * Get app version from manifest
 * @returns {Promise<string>}
 */
export async function getAppVersion() {
  try {
    const response = await fetch('/manifest.webmanifest');
    const manifest = await response.json();
    return manifest.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}