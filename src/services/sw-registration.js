// Service Worker Registration & Background Sync
let swRegistration = null;
let syncInterval = null;

export async function registerSW() {
  if (!('serviceWorker' in navigator)) {
    console.log('[SW] Service Worker not supported');
    return null;
  }

  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js', { type: 'module' });
    console.log('[SW] Registered:', swRegistration.scope);

    // Handle updates
    swRegistration.addEventListener('updatefound', () => {
      const newWorker = swRegistration.installing;
      newWorker.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          console.log('[SW] New version available');
          // Could show update prompt here
        }
      });
    });

    // Listen for messages from SW
    navigator.serviceWorker.addEventListener('message', handleSWMessage);

    // Setup periodic sync if supported
    if ('periodicSync' in swRegistration) {
      try {
        await swRegistration.periodicSync.register('grade-sync', {
          minInterval: 24 * 60 * 60 * 1000 // 24 hours
        });
        console.log('[SW] Periodic sync registered');
      } catch (e) {
        console.log('[SW] Periodic sync not available:', e.message);
      }
    }

    return swRegistration;
  } catch (error) {
    console.error('[SW] Registration failed:', error);
    return null;
  }
}

function handleSWMessage(event) {
  if (event.data.type === 'SYNC_COMPLETE') {
    console.log('[SW] Sync complete:', event.data);
    // Dispatch custom event for UI update
    window.dispatchEvent(new CustomEvent('sync-complete', { detail: event.data }));
  }
}

export async function requestSync() {
  if (!swRegistration) {
    console.log('[SW] No registration, attempting direct sync');
    return directSync();
  }

  try {
    // Register background sync
    await swRegistration.sync.register('grade-sync');
    console.log('[SW] Background sync registered');

    // Also trigger immediate sync for better UX
    return directSync();
  } catch (error) {
    console.error('[SW] Sync registration failed:', error);
    return directSync();
  }
}

async function directSync() {
  const { getAllCaptures, updateCapture, getSyncQueue, addToSyncQueue, removeFromSyncQueue } = await import('./db.js');
  const { syncCaptureToServer } = await import('./api.js');

  const captures = await getAllCaptures();
  const pending = captures.filter(c => c.status !== 'synced');

  for (const capture of pending) {
    try {
      capture.status = 'syncing';
      await updateCapture(capture);

      const result = await syncCaptureToServer(capture);

      capture.status = 'synced';
      capture.syncedAt = Date.now();
      capture.serverId = result.id;
      await updateCapture(capture);

      // Clean up sync queue
      const queue = await getSyncQueue();
      for (const item of queue.filter(q => q.captureId === capture.id)) {
        await removeFromSyncQueue(item.id);
      }
    } catch (error) {
      console.error('[Sync] Failed for capture:', capture.id, error);
      capture.status = 'pending';
      capture.lastSyncError = error.message;
      capture.syncRetries = (capture.syncRetries || 0) + 1;
      await updateCapture(capture);

      // Add to sync queue for retry
      await addToSyncQueue(capture.id, 'upload');
    }
  }

  return { synced: pending.filter(c => c.status === 'synced').length, failed: pending.filter(c => c.status === 'pending').length };
}

// Listen for sync complete from SW
window.addEventListener('sync-complete', async (event) => {
  console.log('[App] Sync complete event:', event.detail);
  // Refresh captures list
  const { loadCaptures } = await import('../main.js');
  await loadCaptures();
});