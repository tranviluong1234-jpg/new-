import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { ServiceApiKeys } from '../types/app';
import {
  createEmptyApiKeySlot,
  loadApiKeyManagerConfig,
  upsertApiKeySlot,
} from './apiKeyManager';

const SERVICE_KEYS_STORAGE_KEY = 'vl_service_api_keys_v1';

interface WidgetKeyBridge {
  syncWeatherWidgetApiKey?: (options: { apiKey: string }) => Promise<{ ok: boolean }>;
}
const WidgetBridge = Capacitor.isNativePlatform()
  ? registerPlugin<WidgetKeyBridge>('ViLuongBridge')
  : null;


const DEFAULT_KEYS: ServiceApiKeys = {
  gemini: '',
  openWeather: '',
  youtube: '',
  googleMaps: '',
};

const listeners = new Set<(keys: ServiceApiKeys) => void>();
let hydrated = false;

function normalizeKeys(raw?: Partial<ServiceApiKeys> | null): ServiceApiKeys {
  return {
    gemini: String(raw?.gemini || '').trim(),
    openWeather: String(raw?.openWeather || '').trim(),
    youtube: String(raw?.youtube || '').trim(),
    googleMaps: String(raw?.googleMaps || '').trim(),
  };
}


function mergeNonEmptyServiceKeys(primary: ServiceApiKeys, fallback: ServiceApiKeys): ServiceApiKeys {
  return {
    gemini: primary.gemini || fallback.gemini,
    openWeather: primary.openWeather || fallback.openWeather,
    youtube: primary.youtube || fallback.youtube,
    googleMaps: primary.googleMaps || fallback.googleMaps,
  };
}

function syncPrimaryGeminiKey(key: string): void {
  const cleanKey = key.trim();
  const manager = loadApiKeyManagerConfig();
  const existingGemini = manager.slots.find((slot) => slot.provider === 'gemini');
  if (!cleanKey) {
    // Explicit user save may clear a key; empty values from hydration never reach this path.
    if (existingGemini && existingGemini.apiKey) {
      upsertApiKeySlot({ ...existingGemini, apiKey: '', status: 'disabled', enabled: false });
    }
    return;
  }
  if (existingGemini) {
    if (existingGemini.apiKey.trim() !== cleanKey || !existingGemini.enabled) {
      upsertApiKeySlot({ ...existingGemini, apiKey: cleanKey, enabled: true, status: 'active' });
    }
    return;
  }
  if (manager.slots.length < 7) {
    const slot = createEmptyApiKeySlot('gemini', manager.slots);
    upsertApiKeySlot({ ...slot, apiKey: cleanKey, priority: 1, enabled: true });
  }
}

export function loadServiceApiKeys(): ServiceApiKeys {
  try {
    const raw = localStorage.getItem(SERVICE_KEYS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYS };
    return normalizeKeys(JSON.parse(raw) as Partial<ServiceApiKeys>);
  } catch {
    return { ...DEFAULT_KEYS };
  }
}

export async function initServiceApiKeys(): Promise<ServiceApiKeys> {
  const local = loadServiceApiKeys();
  if (WidgetBridge?.syncWeatherWidgetApiKey && local.openWeather) {
    try { await WidgetBridge.syncWeatherWidgetApiKey({ apiKey: local.openWeather }); } catch { /* widget uses its last cached weather */ }
  }
  if (hydrated) return local;
  hydrated = true;

  try {
    const res = await Preferences.get({ key: SERVICE_KEYS_STORAGE_KEY });
    if (res?.value) {
      const preferenceKeys = normalizeKeys(JSON.parse(res.value) as Partial<ServiceApiKeys>);
      // localStorage is the current UI cache; use Preferences only for fields that are blank locally.
      const merged = mergeNonEmptyServiceKeys(local, preferenceKeys);
      const serialized = JSON.stringify(merged);
      try { localStorage.setItem(SERVICE_KEYS_STORAGE_KEY, serialized); } catch { /* Preferences remains usable */ }
      // Heal stale/blank Preferences fields after preserving the non-empty value.
      if (merged.gemini || merged.openWeather || merged.youtube || merged.googleMaps) {
        try { await Preferences.set({ key: SERVICE_KEYS_STORAGE_KEY, value: serialized }); } catch { /* local copy remains authoritative */ }
      }
      syncPrimaryGeminiKey(merged.gemini);
      listeners.forEach((cb) => { try { cb(merged); } catch { /* isolate service-key subscribers */ } });
      if (WidgetBridge?.syncWeatherWidgetApiKey && merged.openWeather) {
        try { await WidgetBridge.syncWeatherWidgetApiKey({ apiKey: merged.openWeather }); } catch { /* keep last valid widget key */ }
      }
      return merged;
    }
    syncPrimaryGeminiKey(local.gemini);

    if (local.gemini || local.openWeather || local.youtube || local.googleMaps) {
      await Preferences.set({
        key: SERVICE_KEYS_STORAGE_KEY,
        value: JSON.stringify(local),
      });
    }
  } catch {
    // Ignore preference storage fallback errors
  }
  return local;
}

export async function saveServiceApiKeys(
  patch: Partial<ServiceApiKeys>
): Promise<ServiceApiKeys> {
  // Hydrate first so a one-field edit cannot replace keys still present only in Preferences.
  if (!hydrated) await initServiceApiKeys();
  const current = loadServiceApiKeys();
  const next = normalizeKeys({ ...current, ...patch });
  const serialized = JSON.stringify(next);

  try {
    localStorage.setItem(SERVICE_KEYS_STORAGE_KEY, serialized);
  } catch {
    // Ignore localStorage quota error
  }

  try {
    await Preferences.set({
      key: SERVICE_KEYS_STORAGE_KEY,
      value: serialized,
    });
  } catch {
    // Ignore native preference error on web
  }

  if (typeof patch.openWeather === 'string' && WidgetBridge?.syncWeatherWidgetApiKey) {
    try { await WidgetBridge.syncWeatherWidgetApiKey({ apiKey: next.openWeather }); } catch { /* widget keeps its last valid offline cache */ }
  }

  // An explicit settings edit may update/clear the mirrored Gemini slot.
  if (typeof patch.gemini === 'string') syncPrimaryGeminiKey(patch.gemini);

  listeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // Ignore listener error
    }
  });
  return next;
}

export function subscribeServiceApiKeys(
  cb: (keys: ServiceApiKeys) => void
): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getEffectiveGeminiKey(): string {
  const keys = loadServiceApiKeys();
  if (keys.gemini) return keys.gemini;
  const mgr = loadApiKeyManagerConfig();
  const activeGemini = mgr.slots.find(
    (s) => s.enabled && s.provider === 'gemini' && s.apiKey.trim().length > 5
  );
  return activeGemini?.apiKey.trim() || '';
}
