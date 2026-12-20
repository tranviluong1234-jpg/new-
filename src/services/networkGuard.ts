import { Capacitor, registerPlugin } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { anyProbeSucceeded, createOfflineConfirmationGate } from './networkGuardState';

export type NetworkGuardStatus = 'online' | 'offline';
export type NetworkGuardListener = (next: NetworkGuardStatus, previous: NetworkGuardStatus) => void;

const PROBE_TIMEOUT_MS = 2400;
const PERIODIC_CHECK_MS = 30000;

interface NativeNetworkConnectivitySnapshot {
  hasActiveNetwork: boolean;
  hasInternetCapability: boolean;
  validated: boolean;
  captivePortal: boolean;
  wifi: boolean;
  cellular: boolean;
  error?: string;
}

interface NativeNetworkGuardBridge {
  getNetworkConnectivity?: () => Promise<NativeNetworkConnectivitySnapshot>;
}

// Register only the lightweight method needed here. Importing capacitorBridge
// would create a cycle through audioTaskManager -> assistantEngine -> API services.
const nativeNetworkBridge = registerPlugin<NativeNetworkGuardBridge>('ViLuongBridge');
const isNativeAndroid = () => Capacitor.getPlatform() === 'android';

// Use independent domains. A failed Google generate_204 request alone is never
// sufficient evidence that the device has lost Internet access.
const REACHABILITY_PROBES = [
  'https://connectivitycheck.gstatic.com/generate_204',
  'https://www.cloudflare.com/cdn-cgi/trace',
  'https://www.google.com/generate_204',
] as const;

let currentStatus: NetworkGuardStatus = 'online';
const listeners = new Set<NetworkGuardListener>();

function publishStatus(next: NetworkGuardStatus): void {
  if (next === currentStatus) return;
  const previous = currentStatus;
  currentStatus = next;
  listeners.forEach((listener) => {
    try {
      listener(next, previous);
    } catch {
      // A view subscriber must not interrupt connectivity monitoring.
    }
  });
}

export function getNetworkGuardStatus(): NetworkGuardStatus {
  return currentStatus;
}

export function subscribeNetworkGuardStatus(listener: NetworkGuardListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function probeEndpoint(url: string): Promise<boolean> {
  if (typeof fetch !== 'function' || typeof AbortController === 'undefined') return false;
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'follow',
      signal: controller.signal,
    });
    // no-cors returns an opaque response on success; normal responses must be 2xx/3xx.
    return response.type === 'opaque' || response.ok || (response.status >= 200 && response.status < 400);
  } catch {
    return false;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

async function runFallbackReachabilityProbe(): Promise<boolean> {
  const results = await Promise.all(REACHABILITY_PROBES.map((url) => probeEndpoint(url)));
  return anyProbeSucceeded(results);
}

/**
 * Verifies Internet reachability without relying on the browser's online hint or one Google ping
 * as the source of truth. On Android, ConnectivityManager's active Network and
 * NET_CAPABILITY_INTERNET/VALIDATED are checked first. Unvalidated networks use
 * multiple HTTPS probes, which also covers Private DNS and captive-portal failures.
 */
export async function checkInternetReachability(): Promise<boolean> {
  if (isNativeAndroid()) {
    if (nativeNetworkBridge.getNetworkConnectivity) {
      try {
        const nativeState = await nativeNetworkBridge.getNetworkConnectivity();
        // A bridge exception means "unknown", not "offline"; try independent probes.
        if (nativeState.error) return runFallbackReachabilityProbe();
        if (!nativeState.hasActiveNetwork || !nativeState.hasInternetCapability) return false;
        if (nativeState.validated && !nativeState.captivePortal) return true;
        return runFallbackReachabilityProbe();
      } catch {
        // Fall through to independent HTTPS probes if the native bridge is unavailable.
      }
    }
  }
  return runFallbackReachabilityProbe();
}

/**
 * App-wide NetworkGuard. Offline state is published only after a 6s quiet window,
 * a verification, then one more verification 1.5s later. Brief handoffs (e.g. a
 * 5s Wi-Fi interruption while 4G reconnects) therefore do not show an offline banner.
 */
export function startNetworkGuard(onStatusChange?: NetworkGuardListener): () => void {
  if (onStatusChange) listeners.add(onStatusChange);

  let active = true;
  let periodicTimer: ReturnType<typeof setInterval> | null = null;
  let networkHandle: { remove: () => Promise<void> } | null = null;
  const gate = createOfflineConfirmationGate({
    verify: checkInternetReachability,
    publish: publishStatus,
    debounceMs: 6000,
    retryDelayMs: 1500,
  });
  const refresh = () => {
    if (active) gate.refresh();
  };
  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') refresh();
  };

  // Capacitor's Android Network plugin observes ConnectivityManager network changes;
  // its events only trigger a fresh probe and never directly assert Offline.
  refresh();
  void Network.getStatus().then(refresh).catch(refresh);
  void Network.addListener('networkStatusChange', refresh).then((handle) => {
    if (!active) void handle.remove().catch(() => {});
    else networkHandle = handle;
  }).catch(() => {});
  if (typeof window !== 'undefined') {
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    window.addEventListener('focus', refresh);
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', handleVisibility);
  periodicTimer = setInterval(refresh, PERIODIC_CHECK_MS);

  return () => {
    active = false;
    gate.stop();
    if (periodicTimer !== null) clearInterval(periodicTimer);
    periodicTimer = null;
    void networkHandle?.remove().catch(() => {});
    networkHandle = null;
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      window.removeEventListener('focus', refresh);
    }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
    if (onStatusChange) listeners.delete(onStatusChange);
  };
}
