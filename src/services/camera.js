// Camera Service for GradeCapture PWA

export function getVideoConstraints() {
  return {
    video: {
      facingMode: { ideal: 'environment' }, // Back camera preferred, not required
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
  // Check for mediaDevices support
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Camera API not supported in this browser');
  }

  // Check permissions first
  try {
    const permission = await navigator.permissions.query({ name: 'camera' });
    console.log('[Camera] Permission state:', permission.state);
    if (permission.state === 'denied') {
      throw new Error('Camera permission denied. Please enable camera access in browser settings.');
    }
  } catch (permError) {
    console.warn('[Camera] Could not check permission:', permError);
  }

  try {
    console.log('[Camera] Requesting camera access with constraints:', JSON.stringify(constraints));
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    console.log('[Camera] Stream obtained, tracks:', stream.getTracks().map(t => t.kind + ':' + t.label));
    
    videoElement.srcObject = stream;

    // Wait for video to be ready
    await new Promise((resolve, reject) => {
      videoElement.onloadedmetadata = () => {
        videoElement.play().then(resolve).catch(reject);
      };
      videoElement.onerror = (e) => reject(new Error('Video element error: ' + e.message));
      // Timeout after 15 seconds
      setTimeout(() => reject(new Error('Camera initialization timeout')), 15000);
    });

    console.log('[Camera] Video playing, dimensions:', videoElement.videoWidth, 'x', videoElement.videoHeight);
    return stream;
  } catch (error) {
    console.error('[Camera] Failed:', error.name, error.message);
    
    // Provide user-friendly error messages
    let userMessage = error.message;
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      userMessage = 'تم رفض إذن الكاميرا. يرجى السماح بالوصول للكاميرا في إعدادات المتصفح.';
    } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      userMessage = 'لم يتم العثور على كاميرا. تأكد من وجود كاميرا وتوصيلها.';
    } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      userMessage = 'الكاميرا مستخدمة من تطبيق آخر. أغلق التطبيقات الأخرى وجرب مرة أخرى.';
    } else if (error.name === 'OverconstrainedError') {
      userMessage = 'إعدادات الكاميرا غير مدعومة. جاري المحاولة بإعدادات أبسط...';
    } else if (error.name === 'AbortError') {
      userMessage = 'تم إلغاء الوصول للكاميرا.';
    }
    
    // Fallback 1: Try without facingMode (some devices don't support it)
    if (error.name === 'OverconstrainedError' || error.name === 'NotAllowedError' || error.name === 'NotFoundError') {
      console.warn('[Camera] Trying fallback without facingMode...');
      const fallbackConstraints = {
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      };
      try {
        return await initCamera(videoElement, fallbackConstraints);
      } catch (fallbackError) {
        console.error('[Camera] Fallback also failed:', fallbackError);
      }
    }
    
    // Fallback 2: Try minimal constraints
    try {
      console.warn('[Camera] Trying minimal constraints...');
      const minimalConstraints = { video: true, audio: false };
      return await initCamera(videoElement, minimalConstraints);
    } catch (minimalError) {
      console.error('[Camera] Minimal constraints failed:', minimalError);
    }
    
    // Throw with user-friendly message
    const friendlyError = new Error(userMessage);
    friendlyError.name = error.name;
    friendlyError.originalError = error;
    throw friendlyError;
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