/**
 * Notification service for review draft alerts.
 * Handles browser push notifications and macOS native notifications.
 */

/** Request browser notification permission if not already granted */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  const result = await Notification.requestPermission();
  return result === 'granted';
}

/** Send a browser notification */
export function sendBrowserNotification(title: string, body: string, onClick?: () => void): void {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const notification = new Notification(title, {
    body,
    icon: '/favicon.ico',
    tag: 'review-draft',
  });

  if (onClick) {
    notification.onclick = () => {
      window.focus();
      onClick();
      notification.close();
    };
  }
}

/**
 * Build osascript command for macOS native notification.
 * Only used by the agent script (Node.js context), not browser.
 */
export function buildOsascriptCommand(title: string, body: string, appUrl: string): string {
  const escapedTitle = title.replace(/"/g, '\\"');
  const escapedBody = body.replace(/"/g, '\\"');
  return `osascript -e 'display notification "${escapedBody}" with title "${escapedTitle}"' && osascript -e 'tell application "System Events" to open location "${appUrl}"' &`;
}

/** Register service worker for background notifications */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    return registration;
  } catch {
    return null;
  }
}
