import { getBridge, type InstalledAppInfo } from '../utils/capacitorBridge';

export interface InstalledAppsScanResult {
  apps: InstalledAppInfo[];
  profileCount?: number;
  profileScanNote?: string;
}

let inFlightScan: Promise<InstalledAppsScanResult> | null = null;
let lastResult: InstalledAppsScanResult | null = null;
let lastResultAt = 0;
let scanGeneration = 0;
const CACHE_TTL_MS = 20_000;

/** Coalesces startup reconciliation and the visible scanner so PackageManager is not queried twice. */
export function scanInstalledApps(forceRefresh = false): Promise<InstalledAppsScanResult> {
  if (inFlightScan) return inFlightScan;
  if (!forceRefresh && lastResult && Date.now() - lastResultAt < CACHE_TTL_MS) {
    return Promise.resolve(lastResult);
  }
  const bridge = getBridge();
  if (!bridge?.getInstalledApps) return Promise.reject(new Error('Không có cầu nối quét ứng dụng Android.'));

  const generation = scanGeneration;
  const scan = bridge.getInstalledApps()
    .then((result) => {
      const normalized: InstalledAppsScanResult = {
        apps: Array.isArray(result?.apps) ? result.apps : [],
        profileCount: result?.profileCount,
        profileScanNote: result?.profileScanNote,
      };
      // A timed-out/closed scan may still resolve natively; never let that stale
      // result overwrite a newer scan or repopulate an invalidated cache.
      if (generation === scanGeneration) {
        lastResult = normalized;
        lastResultAt = Date.now();
      }
      return normalized;
    })
    .finally(() => {
      if (inFlightScan === scan) inFlightScan = null;
    });
  inFlightScan = scan;
  return scan;
}

export function clearInstalledAppsScanCache(): void {
  // Invalidate the JS in-flight handle as well as the cache. Native PackageManager
  // work may finish later, but its result is ignored by the generation check above.
  scanGeneration += 1;
  inFlightScan = null;
  lastResult = null;
  lastResultAt = 0;
}
