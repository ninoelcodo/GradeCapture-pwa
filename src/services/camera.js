// Camera Service for GradeCapture PWA

export function getVideoConstraints() {
  return {
    video: {
      facingMode: 'environment', // Back camera
      width: { ideal: 1920, max: 3840 },
      height: { ideal: 1080, max: 2160 },
      frameRate: { ideal: 30, max: 60 },
      focusMode: 'continuous',
      exposureMode: 'continuous',
      whiteBalanceMode: 'continuous'
    },
    audio: false
  };
}

export async function initCamera(videoElement, constraints = getVideoConstraints()) {
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    videoElement.srcObject = stream;

    // Wait for video to be ready
    await new Promise((resolve, reject) => {
      videoElement.onloadedmetadata = () => {
        videoElement.play().then(resolve).catch(reject);
      };
      videoElement.onerror = reject;
      // Timeout after 10 seconds
      setTimeout(() => reject(new Error('Camera initialization timeout')), 10000);
    });

    return stream;
  } catch (error) {
    // Fallback: try without advanced constraints
    if (error.name === 'OverconstrainedError') {
      console.warn('[Camera] Constraints not satisfied, trying fallback');
      const fallbackConstraints = {
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      };
      return initCamera(videoElement, fallbackConstraints);
    }
    throw error;
  }
}

export function stopCamera(stream) {
  if (stream) {
    stream.getTracks().forEach(track => {
      track.stop();
    });
  }
}

export async function capturePhoto(videoElement) {
  const canvas = document.createElement('canvas');
  canvas.width = videoElement.videoWidth;
  canvas.height = videoElement.videoHeight;

  const ctx = canvas.getContext('2d');
  // Mirror for front camera, but we use back camera so no mirror needed
  ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);

  // Convert to blob
  const blob = await new Promise(resolve => {
    canvas.toBlob(resolve, 'image/jpeg', 0.9);
  });

  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    dataUrl: canvas.toDataURL('image/jpeg', 0.9)
  };
}

export async function switchCamera(currentStream, videoElement, facingMode) {
  stopCamera(currentStream);
  const constraints = getVideoConstraints();
  constraints.video.facingMode = facingMode;
  return initCamera(videoElement, constraints);
}

// Get available cameras
export async function getAvailableCameras() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter(d => d.kind === 'videoinput');
}