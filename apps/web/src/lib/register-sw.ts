export function registerServiceWorker() {
  // Discard even malformed entries. The legacy queue has no owner field.
  localStorage.removeItem('offline-queue');
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      // The app can still make network requests without a service worker.
    });
  }
}
