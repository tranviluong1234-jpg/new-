import { Loader2, Search, Settings } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AppSettings,
  MonitoredApp,
  NotificationItem,
  NotificationLogEntry,
  NotificationReadMode,
  WeatherState,
} from '../types/app';
import { audioTaskManager } from '../services/audioTaskManager';
import {
  loadGpsPermissionPreference,
  saveGpsPermissionPreference,
} from '../services/shopLocationService';
import { registerBackModalHandler } from '../utils/backNavigation';
import {
  getBridge,
  isNativeAndroid,
  nativeGetCurrentGps,
  nativeOpenAppSettings,
  nativeSetNotificationPlaybackPaused,
  nativeSyncNotificationTtsConfig,
  type InstalledAppInfo,
} from '../utils/capacitorBridge';
import { dispatchActionTtsEvent } from '../utils/tts';
import { Icon3D, Icon3DName } from './Icon3D';
import { LiquidCheckbox, LiquidToggle } from './LiquidControls';

type InstalledAppRowProps = {
  app: MonitoredApp;
  failedIcon: boolean;
  iconPending: boolean;
  onToggle: (appKey: string) => void;
  onIconError: (appKey: string) => void;
};

const InstalledAppPickerRow = React.memo(function InstalledAppPickerRow({
  app,
  failedIcon,
  iconPending,
  onToggle,
  onIconError,
}: InstalledAppRowProps) {
  const packageName = String(app.packageName || '');
  const appKey = String(app.appKey || `${app.profileId || 'current'}:${packageName}:${app.componentName || packageName}`);
  const appName = String(app.name || packageName || 'Ứng dụng không tên');
  const iconSource = failedIcon ? undefined : (app.iconBase64 || app.fallbackIconBase64);
  const hasAnyIconPayload = Boolean(app.iconBase64 || app.fallbackIconBase64);
  return (
    <div className="app-card-muted p-3 flex items-center gap-3">
      {iconSource ? (
        <img
          src={iconSource}
          alt={appName}
          onError={(event) => {
            const fallback = app.fallbackIconBase64;
            if (fallback && event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
            else onIconError(appKey);
          }}
          loading="lazy"
          className="w-8 h-8 rounded-xl object-cover shrink-0 border border-white/70 bg-white/80"
        />
      ) : iconPending ? (
        <div aria-label={`Đang tải icon ${appName}`} className="w-8 h-8 rounded-xl shrink-0 border border-white/60 bg-slate-200/50 dark:bg-slate-700/50 animate-pulse" />
      ) : hasAnyIconPayload ? (
        <div aria-label={`Icon ${appName} không tải được`} className="w-8 h-8 rounded-xl shrink-0 border border-white/70 bg-slate-200/80 dark:bg-slate-700/80 flex items-center justify-center text-xs font-black text-slate-600 dark:text-slate-200">{appName.slice(0, 1).toLocaleUpperCase()}</div>
      ) : (
        <div aria-label={`Ứng dụng ${appName} chưa có icon`} className="w-8 h-8 rounded-xl shrink-0 border border-white/70 bg-slate-200/80 dark:bg-slate-700/80 flex items-center justify-center text-[10px] font-black text-slate-600 dark:text-slate-200">APP</div>
      )}
      <div className="flex-1 min-w-0">
        <LiquidCheckbox
          checked={Boolean(app.selected)}
          onChange={() => onToggle(appKey)}
          label={`${appName}${app.isSystem ? ' (Hệ thống)' : ''}`}
          sublabel={`${packageName}${app.profileLabel ? ` · ${app.profileLabel}` : ''}${app.notificationTag ? ` · tag: ${app.notificationTag}` : ''}`}
        />
      </div>
    </div>
  );
});

interface TabNotificationsProps {
  settings: AppSettings;
  apps: MonitoredApp[];
  notifications: NotificationItem[];
  notificationLogs?: NotificationLogEntry[];
  weather: WeatherState | null;
  weatherLoading?: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateApps: (apps: MonitoredApp[]) => void;
  onReadNotification: (item: NotificationItem) => void;
  onAddTestNotification: (item: NotificationItem) => void;
  onReplayLastNotificationTenTimes?: () => void;
  onTriggerRainAlert: () => void;
  onSpeakText: (text: string) => void;
  onReportAppError?: (kind: 'mic_permission' | 'notif_permission', msg?: string) => void;
  onOpenAssistantTab?: () => void;
  onMarkAsRead?: (item: NotificationItem) => void;
  onMarkAllAsRead?: () => void;
  onOpenHistoryTab?: () => void;
}

export const TabNotifications: React.FC<TabNotificationsProps> = ({
  settings,
  apps,
  notifications,
  notificationLogs = [],
  weather,
  weatherLoading = false,
  onUpdateSettings,
  onUpdateApps,
  onReadNotification,
  onAddTestNotification,
  onReplayLastNotificationTenTimes,
  onTriggerRainAlert,
  onSpeakText,
  onReportAppError,
  onOpenAssistantTab,
  onMarkAsRead,
  onMarkAllAsRead,
  onOpenHistoryTab,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [scanningApps, setScanningApps] = useState(false);
  const [profileScanNote, setProfileScanNote] = useState('');
  const [appSearch, setAppSearch] = useState('');
  const [draftApps, setDraftApps] = useState<MonitoredApp[]>(apps);
  const [gpsPermanentlyDenied, setGpsPermanentlyDenied] = useState(
    Boolean(settings.permissions.gpsPermanentlyDenied)
  );
  const [gpsStatusNote, setGpsStatusNote] = useState('');
  const [notifPaused, setNotifPaused] = useState<boolean>(
    () => audioTaskManager.getSnapshot().notificationPaused
  );
  const [failedIconPkgs, setFailedIconPkgs] = useState<Record<string, boolean>>({});
  const [nativeAppsHydrated, setNativeAppsHydrated] = useState(() => !isNativeAndroid());
  const [visibleAppLimit, setVisibleAppLimit] = useState(60);
  const scanRequestRef = useRef(0);
  const requestingPermissionRef = useRef(false);
  const reconciledNativeAppsRef = useRef(false);
  const latestPermissionsRef = useRef(settings.permissions);
  latestPermissionsRef.current = settings.permissions;
  const latestAppsRef = useRef(apps);
  latestAppsRef.current = apps;

  const selectedApps = apps.filter((a) => a.installed && a.selected);
  const selectedPackageSet = new Set(selectedApps.map((a) => a.packageName));
  const selectedProfilePackageSet = new Set(selectedApps.map((a) => a.userHandleKey || `${a.profileId || 'current'}:${a.packageName}`));
  const visibleNotifications = notifications.filter((n) => {
    const isSelected = n.profileId != null
      ? selectedProfilePackageSet.has(`${n.profileId}:${n.packageName}`)
      : selectedPackageSet.has(n.packageName);
    return isSelected && !n.readAloud;
  });

  useEffect(() => {
    setGpsPermanentlyDenied(Boolean(settings.permissions.gpsPermanentlyDenied));
  }, [settings.permissions.gpsPermanentlyDenied]);

  useEffect(() => {
    return audioTaskManager.subscribe((snap) => {
      setNotifPaused(snap.notificationPaused);
    });
  }, []);

  const closeAppPicker = useCallback(() => {
    // Invalidate any in-flight scan result so it cannot update a closed dialog.
    scanRequestRef.current += 1;
    setPickerOpen(false);
    setScanningApps(false);
    setAppSearch('');
    setProfileScanNote('');
    setVisibleAppLimit(60);
    setFailedIconPkgs({});
    setDraftApps(apps.filter((app) => app.installed));
  }, [apps]);

  useEffect(() => {
    if (!pickerOpen) return;
    return registerBackModalHandler('notifications-app-picker', () => {
      closeAppPicker();
      return true;
    });
  }, [pickerOpen, closeAppPicker]);

  // Automatically reconcile monitored apps with real installed PackageManager list on Android
  useEffect(() => {
    if (!isNativeAndroid() || reconciledNativeAppsRef.current) return;
    const bridge = getBridge();
    if (!bridge?.getInstalledApps) {
      setNativeAppsHydrated(true);
      return;
    }
    reconciledNativeAppsRef.current = true;

    void bridge
      .getInstalledApps()
      .then((res) => {
        if (Array.isArray(res?.apps) && res.apps.length > 0) {
          const appIdentity = (a: MonitoredApp) => a.appKey || `${a.profileId || 'current'}:${a.packageName}:${a.componentName || a.packageName}`;
          const prevSelectedMap = new Map<string, boolean>(latestAppsRef.current.map((a) => [appIdentity(a), a.selected] as [string, boolean]));
          const prevIconMap = new Map<string, string | undefined>(latestAppsRef.current.map((a) => [appIdentity(a), a.iconBase64] as [string, string | undefined]));
          const reconciled: MonitoredApp[] = res.apps
            .filter((a) => a.installed !== false)
            .map((a) => ({
              ...a,
              appKey: a.appKey || `${a.profileId || 'current'}:${a.packageName}:${a.componentName || a.packageName}`,
              iconBase64: a.iconBase64 || prevIconMap.get(a.appKey || `${a.profileId || 'current'}:${a.packageName}:${a.componentName || a.packageName}`),
              installed: true,
              selected: prevSelectedMap.has(a.appKey || `${a.profileId || 'current'}:${a.packageName}:${a.componentName || a.packageName}`)
                ? Boolean(prevSelectedMap.get(a.appKey || `${a.profileId || 'current'}:${a.packageName}:${a.componentName || a.packageName}`))
                : Boolean(a.selected),
            }));
          setDraftApps(reconciled);
          onUpdateApps(reconciled);
        }
      })
      .catch(() => {})
      .finally(() => setNativeAppsHydrated(true));
  }, [onUpdateApps]);

  const syncRealPermissionStatuses = useCallback(async () => {
    if (requestingPermissionRef.current) return;
    const bridge = getBridge();
    if (bridge?.getPermissionStatuses) {
      try {
        const real = await bridge.getPermissionStatuses();
        const permDeniedFlag = Boolean(real.gpsPermanentlyDenied && !real.gps);
        setGpsPermanentlyDenied(permDeniedFlag);
        if (real.gps) {
          void saveGpsPermissionPreference(true);
          setGpsStatusNote('');
        }
        onUpdateSettings({
          permissions: {
            ...latestPermissionsRef.current,
            notifications: real.notifications,
            microphone: real.microphone,
            background247: real.background247,
            batteryUnrestricted: real.batteryUnrestricted,
            lockScreen: real.lockScreen,
            overlay: real.overlay,
            gps: real.gps,
            gpsPermanentlyDenied: permDeniedFlag,
            installedApps: real.installedApps,
            contactsAndSms: real.contactsAndSms,
          },
        });
      } catch {
        // Ignore bridge status read failure
      }
      return;
    }

    if (!isNativeAndroid() && typeof navigator !== 'undefined' && 'permissions' in navigator) {
      try {
        const [micPerm, geoPerm, savedGpsPref] = await Promise.all([
          navigator.permissions.query({ name: 'microphone' as PermissionName }).catch(() => null),
          navigator.permissions.query({ name: 'geolocation' as PermissionName }).catch(() => null),
          loadGpsPermissionPreference(),
        ]);
        const notifGranted =
          typeof Notification !== 'undefined'
            ? Notification.permission === 'granted'
            : latestPermissionsRef.current.notifications;
        const patch: Partial<AppSettings['permissions']> = {
          notifications: notifGranted,
        };
        if (micPerm) patch.microphone = micPerm.state === 'granted';
        if (geoPerm) {
          if (geoPerm.state === 'granted') {
            patch.gps = true;
            patch.gpsPermanentlyDenied = false;
            setGpsPermanentlyDenied(false);
          } else if (geoPerm.state === 'denied') {
            patch.gps = false;
            patch.gpsPermanentlyDenied = true;
            setGpsPermanentlyDenied(true);
          } else if (savedGpsPref !== null) {
            patch.gps = savedGpsPref;
          }
        } else if (savedGpsPref !== null) {
          patch.gps = savedGpsPref;
        }
        onUpdateSettings({
          permissions: {
            ...latestPermissionsRef.current,
            ...patch,
          },
        });
      } catch {
        // Ignore Permissions API errors
      }
    }
  }, [onUpdateSettings]);

  useEffect(() => {
    void syncRealPermissionStatuses();
    const onResume = () => {
      if (document.visibilityState === 'visible' && !requestingPermissionRef.current) {
        void syncRealPermissionStatuses();
      }
    };
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [syncRealPermissionStatuses]);

  const handleRequestPermission = async (key: keyof AppSettings['permissions'], label: string) => {
    const bridge = getBridge();
    let grantedResult = !settings.permissions[key];

    if (key === 'notifications') {
      if (bridge) {
        await bridge.requestPostNotificationsPermission?.().catch(() => {});
        const res = await bridge.requestNotificationAccess();
        grantedResult = Boolean(res?.granted);
      } else if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          grantedResult = !settings.permissions.notifications;
        } else {
          const perm = await Notification.requestPermission();
          if (perm === 'denied') {
            onReportAppError?.('notif_permission');
            onUpdateSettings({
              permissions: { ...settings.permissions, notifications: false },
            });
            return;
          }
          grantedResult = perm === 'granted';
        }
      }
    } else if (key === 'microphone') {
      if (bridge?.requestMicrophonePermission) {
        await bridge.requestMicrophonePermission().catch(() => {});
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        grantedResult = true;
      } catch {
        const nativeMic = await bridge?.isMicrophoneGranted?.().catch(() => ({ granted: false }));
        if (!nativeMic?.granted) {
          onReportAppError?.('mic_permission');
          onUpdateSettings({
            permissions: { ...settings.permissions, microphone: false },
          });
          return;
        }
        grantedResult = true;
      }
    } else if (key === 'gps') {
      requestingPermissionRef.current = true;
      try {
        if (bridge?.requestLocationPermission) {
          const locRes = await bridge
            .requestLocationPermission()
            .catch(() => ({ granted: false, permanentlyDenied: false }));
          grantedResult = Boolean(locRes?.granted);
          const permDenied = Boolean(!grantedResult && locRes?.permanentlyDenied);
          setGpsPermanentlyDenied(permDenied);
          await saveGpsPermissionPreference(grantedResult);
          if (permDenied) {
            setGpsStatusNote('Quyền Vị trí GPS đang bị từ chối vĩnh viễn. Bấm "Mở Cài đặt" để cấp lại.');
          } else if (grantedResult) {
            setGpsStatusNote('');
          }
          onUpdateSettings({
            permissions: {
              ...latestPermissionsRef.current,
              gps: grantedResult,
              gpsPermanentlyDenied: permDenied,
            },
          });
          onSpeakText(
            grantedResult
              ? `Đã bật quyền ${label}`
              : permDenied
                ? 'Quyền Vị trí bị chặn, anh bấm Mở Cài đặt để bật cho ứng dụng nhé'
                : `Chưa cấp quyền ${label}`
          );
          return;
        }

        const nativePos = await nativeGetCurrentGps();
        if (nativePos?.ok) {
          grantedResult = true;
          setGpsPermanentlyDenied(false);
          setGpsStatusNote('');
        } else if (nativePos?.permissionDenied) {
          grantedResult = false;
          setGpsPermanentlyDenied(true);
          setGpsStatusNote('Trình duyệt đang chặn quyền Vị trí. Anh bấm biểu tượng ổ khóa hoặc Mở Cài đặt để cấp lại.');
        } else {
          try {
            await new Promise((resolve, reject) =>
              navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 4500 })
            );
            grantedResult = true;
            setGpsPermanentlyDenied(false);
            setGpsStatusNote('');
          } catch (err: unknown) {
            const code = (err as GeolocationPositionError | undefined)?.code;
            grantedResult = code !== 1;
            if (code === 1) {
              setGpsPermanentlyDenied(true);
              setGpsStatusNote('Quyền GPS bị từ chối. Bấm Mở Cài đặt để cấp quyền vị trí.');
            }
          }
        }
        await saveGpsPermissionPreference(grantedResult);
        onUpdateSettings({
          permissions: {
            ...latestPermissionsRef.current,
            gps: grantedResult,
            gpsPermanentlyDenied: !grantedResult && gpsPermanentlyDenied,
          },
        });
        onSpeakText(grantedResult ? `Đã bật quyền ${label}` : `Đã tắt hoặc chưa cấp quyền ${label}`);
        return;
      } finally {
        window.setTimeout(() => {
          requestingPermissionRef.current = false;
        }, 450);
      }
    } else if (key === 'background247' && bridge) {
      await bridge.startWakeWordService?.().catch(() => {});
      await bridge.requestIgnoreBatteryOptimization();
      const status = await bridge.isBatteryOptimizationIgnored?.().catch(() => ({ ignored: true }));
      grantedResult = Boolean(status?.ignored);
    } else if (key === 'lockScreen') {
      if (bridge?.requestOverlayPermission) {
        const res = await bridge.requestOverlayPermission().catch(() => ({ granted: false }));
        grantedResult = Boolean(res?.granted);
      }
      onUpdateSettings({
        lockScreenAssistantEnabled: grantedResult,
        permissions: {
          ...settings.permissions,
          lockScreen: grantedResult,
          overlay: grantedResult,
        },
      });
      onSpeakText(
        grantedResult
          ? `Đã bật quyền ${label}`
          : 'Anh cấp quyền Hiển thị trên ứng dụng khác trong Cài đặt Android nhé.'
      );
      return;
    } else if (key === 'contactsAndSms' && bridge?.requestContactsAndSmsPermissions) {
      const res = await bridge.requestContactsAndSmsPermissions().catch(() => ({ granted: false }));
      grantedResult = Boolean(res?.granted);
    } else if (key === 'installedApps' && bridge) {
      await bridge.getInstalledApps().catch(() => {});
      grantedResult = true;
    }

    onUpdateSettings({
      permissions: {
        ...settings.permissions,
        [key]: grantedResult,
      },
    });
    onSpeakText(grantedResult ? `Đã bật quyền ${label}` : `Đã tắt hoặc chưa cấp quyền ${label}`);
  };

  const handleOpenAppScanner = async () => {
    const requestId = ++scanRequestRef.current;
    setAppSearch('');
    setVisibleAppLimit(60);
    setPickerOpen(true);
    setScanningApps(true);
    setProfileScanNote('Đang mở danh sách ứng dụng; có thể Đóng hoặc Hủy bất cứ lúc nào.');

    try {
      const bridge = getBridge();
      if (!bridge?.getInstalledApps) {
        setProfileScanNote('Không có cầu nối Android để quét ứng dụng thật. Danh sách đã lưu được giữ nguyên.');
        setDraftApps(apps.filter((a) => a.installed));
        return;
      }

      let timeoutId = 0;
      const timeout = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error('Quét ứng dụng quá thời gian chờ (15 giây).')), 15000);
      });
      let res: Awaited<ReturnType<typeof bridge.getInstalledApps>>;
      try {
        res = await Promise.race([bridge.getInstalledApps(), timeout]);
      } finally {
        window.clearTimeout(timeoutId);
      }
      if (requestId !== scanRequestRef.current) return;

      const appIdentity = (a: MonitoredApp) => a.appKey || `${a.profileId || 'current'}:${a.packageName}:${a.componentName || a.packageName}`;
      const prevSelectedMap = new Map(apps.map((a) => [appIdentity(a), a.selected]));
      const prevIconMap = new Map(apps.map((a) => [appIdentity(a), a.iconBase64]));
      const realApps = (Array.isArray(res?.apps) ? res.apps : [])
        .filter((app) => app && app.installed !== false && typeof app.packageName === 'string' && app.packageName.trim())
        .map((app) => {
          const normalized = {
            ...app,
            profileId: String(app.profileId || 'current'),
            packageName: app.packageName.trim(),
            name: String(app.name || app.packageName || 'Ứng dụng không tên'),
          };
          const key = app.appKey || `${normalized.profileId}:${normalized.packageName}:${app.componentName || normalized.packageName}`;
          return {
            ...normalized,
            appKey: key,
            userHandleKey: app.userHandleKey || `${normalized.profileId}:${normalized.packageName}`,
            iconBase64: app.iconBase64 || prevIconMap.get(key),
            installed: true,
            selected: prevSelectedMap.has(key) ? Boolean(prevSelectedMap.get(key)) : Boolean(app.selected),
          };
        });
      if (realApps.length > 0) {
        setProfileScanNote(res.profileScanNote || `Đã quét ${realApps.length} ứng dụng trong các hồ sơ Android được phép truy cập.`);
        setFailedIconPkgs({});
        // Keep scan results local until the user taps Save; Cancel/Close must discard them.
        setDraftApps(realApps);
      } else {
        setProfileScanNote('Android không trả về ứng dụng nào trong lần quét này. Danh sách cũ được giữ nguyên; chưa xác nhận quét thành công.');
        setDraftApps(apps.filter((a) => a.installed));
      }
    } catch (error) {
      if (requestId !== scanRequestRef.current) return;
      setProfileScanNote(error instanceof Error ? `Không quét được ứng dụng: ${error.message}` : 'Không quét được ứng dụng trên thiết bị.');
      setDraftApps(apps.filter((a) => a.installed));
    } finally {
      if (requestId === scanRequestRef.current) setScanningApps(false);
    }
  };

  const handleToggleDraftApp = useCallback((appKey: string) => {
    setDraftApps((prev) => prev.map((app) => {
      const key = app.appKey || `${app.profileId || 'current'}:${app.packageName}:${app.componentName || app.packageName}`;
      return key === appKey ? { ...app, selected: !app.selected } : app;
    }));
  }, []);
  const handleIconError = useCallback((appKey: string) => {
    setFailedIconPkgs((prev) => (prev[appKey] ? prev : { ...prev, [appKey]: true }));
  }, []);
  const filteredDraftApps = useMemo(() => {
    const q = appSearch.trim().toLocaleLowerCase();
    return draftApps.filter((app) => {
      if (!app?.installed || !app.packageName) return false;
      if (!q) return true;
      return String(app.name || '').toLocaleLowerCase().includes(q) || app.packageName.toLocaleLowerCase().includes(q);
    });
  }, [draftApps, appSearch]);
  const visibleDraftApps = filteredDraftApps.slice(0, visibleAppLimit);

  const handleSaveApps = async () => {
    const cleanedList: MonitoredApp[] = draftApps.filter((a) => a.installed);
    onUpdateApps(cleanedList);
    const selectedApps: MonitoredApp[] = cleanedList.filter((a) => a.selected);
    const selectedPackages: string[] = Array.from(new Set<string>(selectedApps.map((a) => a.packageName)));
    const selectedProfilePackages: string[] = Array.from(new Set<string>(selectedApps.map((a) => a.userHandleKey || `${a.profileId || 'current'}:${a.packageName}`)));
    const bridge = getBridge();
    // Close immediately; a slow OEM NotificationListener/bridge response must
    // never leave the picker looking frozen after the user taps Save.
    closeAppPicker();
    if (bridge?.setMonitoredPackages) {
      void bridge.setMonitoredPackages({ packages: selectedPackages, profilePackages: selectedProfilePackages }).catch(() => {});
    }
    dispatchActionTtsEvent('save', {
      entity: 'danh sách ứng dụng',
      message: `Đã lưu ${selectedPackages.length} ứng dụng đọc thông báo`,
    });
  };

  const toggleHour = (hour: number) => {
    const exists = settings.hourlyAnnouncementHours.includes(hour);
    const next = exists
      ? settings.hourlyAnnouncementHours.filter((h) => h !== hour)
      : [...settings.hourlyAnnouncementHours, hour].sort((a, b) => a - b);
    onUpdateSettings({ hourlyAnnouncementHours: next });
  };

  type PermissionKey =
    | 'notifications'
    | 'microphone'
    | 'background247'
    | 'lockScreen'
    | 'gps'
    | 'installedApps'
    | 'contactsAndSms';

  const permissionItems: Array<{
    key: PermissionKey;
    label: string;
    desc: string;
    icon: Icon3DName;
  }> = [
    { key: 'notifications', label: 'Đọc Thông Báo', desc: 'Zalo & Ngân hàng', icon: 'notifications' },
    { key: 'microphone', label: 'Micro', desc: 'Nghe lệnh "Ok trợ lý"', icon: 'mic' },
    { key: 'background247', label: 'Chạy nền 24/7', desc: 'Giữ dịch vụ không tắt', icon: 'battery' },
    { key: 'lockScreen', label: 'Màn hình khóa', desc: 'Đọc khi tắt màn hình', icon: 'shield' },
    { key: 'gps', label: 'Vị trí GPS', desc: 'Thời tiết chính xác', icon: 'address' },
    { key: 'installedApps', label: 'Ứng dụng đã cài', desc: 'Quét app thật trên máy', icon: 'scan' },
    { key: 'contactsAndSms', label: 'Danh bạ & SMS', desc: 'Gọi điện & nhắn tin', icon: 'phone' },
  ];

  const currentReadMode: NotificationReadMode = settings.notificationReadMode || 'selected';
  const readModeOptions: Array<{ id: NotificationReadMode; label: string; desc: string }> = [
    { id: 'all', label: 'Tất cả', desc: 'Đọc mọi thông báo đến' },
    { id: 'selected', label: 'App đã chọn', desc: 'Chỉ đọc app bật bên dưới' },
    { id: 'important', label: 'Chỉ quan trọng', desc: 'Ngân hàng, chuyển khoản, cuộc gọi nhỡ' },
    { id: 'off', label: 'Tắt đọc', desc: 'Chỉ lưu lịch sử, không phát tiếng' },
  ];

  return (
    <div className="space-y-6">
      {/* Notification Read Mode & Immediate Stop Control */}
      <div className="app-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold">Chế độ đọc thông báo</h3>
            <p className="text-[11px] opacity-75">
              Tự xếp hàng và không làm ngắt micro khi trợ lý đang nghe lệnh.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const nextPaused = !notifPaused;
                if (nextPaused) {
                  audioTaskManager.pauseNotificationReading();
                } else {
                  audioTaskManager.resumeNotificationReading();
                }
                void nativeSetNotificationPlaybackPaused(nextPaused);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                notifPaused
                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-400/60'
                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-400/50'
              }`}
            >
              {notifPaused ? 'Đọc tiếp' : 'Tạm dừng đọc'}
            </button>
            <button
              type="button"
              onClick={() => {
                audioTaskManager.cancelNotificationReading(true);
                void nativeSetNotificationPlaybackPaused(false);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-400/40 hover:bg-rose-500/25 transition cursor-pointer"
            >
              Dừng đọc ngay
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {readModeOptions.map((opt) => {
            const active = currentReadMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ notificationReadMode: opt.id })}
                className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-sky-500/20 border-sky-400/70 text-sky-900 dark:text-sky-100 shadow-sm'
                    : 'bg-white/40 dark:bg-slate-900/35 border-white/45 hover:bg-white/65 dark:hover:bg-slate-800/50'
                }`}
              >
                <p className="text-xs font-extrabold">{opt.label}</p>
                <p className="text-[10px] opacity-75 mt-0.5 leading-snug">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Liquid Glass Permissions Panel with 3D Toggles */}
      <div className="app-card p-5 space-y-4">
        <div className="flex items-center gap-3.5">
          <Icon3D name="shield" size={48} />
          <div>
            <h2 className="text-lg font-extrabold">Quyền hệ thống & Đọc thông báo ROM Trung Quốc</h2>
            <p className="text-xs app-text-muted mt-0.5">
              Cấp đủ quyền để đọc tin Zalo, ngân hàng chuyển khoản và giữ trợ lý chạy nền 24/7.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {permissionItems.map((perm) => {
            const active = settings.permissions[perm.key];
            const showOpenSettingsBtn = perm.key === 'gps' && !active && gpsPermanentlyDenied;
            return (
              <div
                key={perm.key}
                className="app-card-muted p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Icon3D name={perm.icon} size={36} className="shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-snug">{perm.label}</p>
                      <p className="text-[11px] app-text-muted leading-snug">{perm.desc}</p>
                    </div>
                  </div>
                  {perm.key === 'microphone' ? (
                    <button
                      type="button"
                      onClick={() => onOpenAssistantTab?.()}
                      className="btn-glass-secondary px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {active ? 'Đã cấp · Tab Trợ lý →' : 'Mở Tab Trợ lý →'}
                    </button>
                  ) : (
                    <LiquidToggle
                      checked={Boolean(active)}
                      onChange={() => handleRequestPermission(perm.key, perm.label)}
                      ariaLabel={perm.label}
                    />
                  )}
                </div>
                {showOpenSettingsBtn && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/40">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300 min-w-0 flex-1">
                      {gpsStatusNote || 'Quyền Vị trí bị từ chối vĩnh viễn.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void nativeOpenAppSettings()}
                      className="btn-glass-3d min-h-[30px] px-2.5 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Mở Cài đặt</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="app-card-muted p-4 rounded-[20px] border border-violet-300/50 dark:border-violet-500/30 flex items-start sm:items-center justify-between gap-3 mt-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs sm:text-sm font-extrabold uppercase tracking-tight">
              ĐỌC THÔNG BÁO KHI BẬT KHÔNG LÀM PHIỀN
            </p>
            <p className="text-[11px] app-text-muted leading-snug">
              Khi tắt: trợ lý tự tôn trọng chế độ Không làm phiền (DND) của Android và không đọc thành tiếng. Khi bật: vẫn đọc các thông báo mà hệ điều hành cho phép ứng dụng nhận (trong giới hạn Android/MagicOS, không tự tắt DND hệ thống).
            </p>
          </div>
          <LiquidToggle
            checked={Boolean(settings.readNotificationsDuringDnd)}
            onChange={() => {
              const checked = !settings.readNotificationsDuringDnd;
              onUpdateSettings({ readNotificationsDuringDnd: checked });
              void nativeSyncNotificationTtsConfig({
                enabled: settings.notificationReadingEnabled !== false && (settings.notificationReadMode || 'selected') !== 'off',
                volume: settings.assistantVolume,
                persona: settings.voicePersona,
                speechRate: settings.speechRate ?? 1.0,
                shareSpeechRateWithNotifications:
                  settings.shareSpeechRateWithNotifications !== false,
                readDuringDnd: checked,
              });
            }}
            ariaLabel="Đọc thông báo khi bật Không làm phiền"
          />
        </div>
      </div>

      {/* Monitored Apps + Live Reader Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="app-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Icon3D name="scan" size={36} />
              <h3 className="text-base font-extrabold">App đang đọc ({selectedApps.length})</h3>
            </div>
            <button
              type="button"
              onClick={handleOpenAppScanner}
              className="btn-glass-3d min-h-[40px] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Icon3D name="add" size={28} />
              <span>Quét app</span>
            </button>
          </div>

          <p className="text-xs app-text-muted">
            Chỉ hiển thị các ứng dụng anh đã tích chọn. App không có trên máy tự ẩn.
          </p>

          <div className="space-y-2.5">
            {selectedApps.map((app) => (
              <div
                key={app.appKey || `${app.profileId || 'current'}:${app.packageName}:${app.componentName || app.packageName}`}
                className="app-card-muted px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {(() => {
                    const appKey = app.appKey || `${app.profileId || 'current'}:${app.packageName}:${app.componentName || app.packageName}`;
                    const hasAnyIconPayload = Boolean(app.iconBase64 || app.fallbackIconBase64);
                    const iconSource = failedIconPkgs[appKey] ? undefined : (app.iconBase64 || app.fallbackIconBase64);
                    if (iconSource) {
                      return <img
                        src={iconSource}
                        alt={app.name}
                        onError={(event) => {
                          const fallback = app.fallbackIconBase64;
                          if (fallback && event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
                          else setFailedIconPkgs((prev) => (prev[appKey] ? prev : { ...prev, [appKey]: true }));
                        }}
                        className="w-7 h-7 rounded-lg object-cover shrink-0 border border-white/60 bg-white/80"
                      />;
                    }
                    if (!nativeAppsHydrated) {
                      return <div aria-label={`Đang tải icon ${app.name}`} className="w-7 h-7 rounded-lg border border-white/60 bg-slate-200/50 dark:bg-slate-700/50 animate-pulse" />;
                    }
                    if (hasAnyIconPayload) {
                      return <div aria-label={`Icon ${app.name} không tải được`} className="w-7 h-7 rounded-lg border border-white/70 bg-slate-200/80 dark:bg-slate-700/80 flex items-center justify-center text-xs font-black text-slate-600 dark:text-slate-200">{String(app.name || app.packageName).slice(0, 1).toLocaleUpperCase()}</div>;
                    }
                    return <div aria-label={`Ứng dụng ${app.name} chưa có icon`} className="w-7 h-7 rounded-lg border border-white/70 bg-slate-200/80 dark:bg-slate-700/80 flex items-center justify-center text-[10px] font-black text-slate-600 dark:text-slate-200">APP</div>;
                  })()}
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{app.name}</p>
                    <p className="text-[11px] font-mono app-text-muted truncate">{app.packageName}{app.profileLabel ? ` · ${app.profileLabel}` : ''}{app.notificationTag ? ` · tag: ${app.notificationTag}` : ''}</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-300 shrink-0">
                  Đang đọc
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Live Notifications Reader */}
        <div className="lg:col-span-2 app-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Icon3D name="speaker" size={36} />
              <div>
                <h3 className="text-base font-extrabold">Thông báo đến & Đọc thành tiếng</h3>
                <p className="text-xs app-text-muted">
                  Tự đọc tin nhắn Zalo (VD: Mẹ nhắn), tin ngân hàng chuyển khoản đến.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {visibleNotifications.length > 0 && onMarkAllAsRead && (
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  className="btn-glass-secondary min-h-[38px] px-3 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  Đánh dấu tất cả đã đọc ({visibleNotifications.length})
                </button>
              )}
              {onReplayLastNotificationTenTimes && (
                <button
                  type="button"
                  onClick={onReplayLastNotificationTenTimes}
                  className="btn-glass-3d min-h-[38px] px-3 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  🔊 Test đọc lại (10x)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const sample: NotificationItem = {
                    id: `notif-${Date.now()}`,
                    packageName: 'com.zing.zalo',
                    appName: 'Zalo',
                    sender: 'Anh Sơn Bình Tân',
                    message: 'Anh ơi em cọc 500k mua máy lăn keo nhé.',
                    timestamp: new Date().toISOString(),
                    readAloud: false,
                  };
                  onAddTestNotification(sample);
                }}
                className="btn-glass-secondary min-h-[38px] px-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Icon3D name="zalo" size={28} />
                <span>Thử Zalo cọc</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const sample: NotificationItem = {
                    id: `notif-${Date.now()}`,
                    packageName: 'com.VCB',
                    appName: 'VCB Digibank (Vietcombank)',
                    sender: 'Biến động số dư',
                    message: 'TK 1028889999 +1.000.000 lúc 10:30 - NGUYEN VAN SON chuyen khoan coc may chat.',
                    timestamp: new Date().toISOString(),
                    readAloud: false,
                  };
                  onAddTestNotification(sample);
                }}
                className="btn-glass-secondary min-h-[38px] px-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Icon3D name="bank" size={28} />
                <span>Thử Ngân hàng CK</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {visibleNotifications.length === 0 ? (
              <p className="text-sm app-text-muted py-6 text-center">
                Không còn thông báo chưa đọc nào từ các ứng dụng đã chọn.
              </p>
            ) : (
              visibleNotifications.map((item) => (
                <div
                  key={item.id}
                  className="app-card-muted p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs app-text-muted flex items-center gap-2">
                      <span className="font-bold">{item.appName}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(item.timestamp).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold mt-0.5">{item.sender}</p>
                    <p className="text-sm mt-0.5">{item.message}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onMarkAsRead && (
                      <button
                        type="button"
                        onClick={() => onMarkAsRead(item)}
                        className="btn-glass-secondary min-h-[42px] px-3 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Đánh dấu đã đọc
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onReadNotification(item)}
                      className="btn-glass-3d min-h-[42px] px-3.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Icon3D name="speaker" size={28} />
                      <span>Đọc thành tiếng</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-white/40 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs app-text-muted">
              Thông báo đã đọc được chuyển toàn bộ sang tab <strong>Lịch sử</strong> ({notificationLogs.length} mục).
            </p>
            {onOpenHistoryTab && (
              <button
                type="button"
                onClick={onOpenHistoryTab}
                className="btn-glass-secondary min-h-[36px] px-3 text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                Mở tab Lịch sử ({notificationLogs.length}) →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 24h Hourly Clock + Weather Alert Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="app-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Icon3D name="clock" size={48} />
              <div>
                <h3 className="text-base font-extrabold">Đọc Giờ 24h tự động</h3>
                <p className="text-xs app-text-muted">Tích giờ nào thì đúng giờ đó trợ lý sẽ đọc thành tiếng.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                onSpeakText(`Bây giờ là ${now.getHours()} giờ ${now.getMinutes()} phút`);
              }}
              className="btn-glass-secondary min-h-[40px] px-3 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Đọc thử giờ
            </button>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
            {Array.from({ length: 24 }, (_, h) => {
              const checked = settings.hourlyAnnouncementHours.includes(h);
              return (
                <div key={h} className="app-card-muted p-2 flex items-center justify-center">
                  <LiquidCheckbox
                    checked={checked}
                    onChange={() => toggleHour(h)}
                    label={`${String(h).padStart(2, '0')}h`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="app-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Icon3D name="weather" size={48} />
              <div>
                <h3 className="text-base font-extrabold">Cảnh báo thời tiết & Mưa to</h3>
                <p className="text-xs app-text-muted">
                  Hiện bong bóng nổi ngoài app + nói cảnh báo trước khi mưa 1 tiếng.
                </p>
              </div>
            </div>
            <LiquidToggle
              checked={settings.weatherAlertEnabled}
              onChange={() => onUpdateSettings({ weatherAlertEnabled: !settings.weatherAlertEnabled })}
              ariaLabel="Cảnh báo thời tiết"
            />
          </div>

          <div className="app-card-muted p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold">Chu kỳ lặp lại cảnh báo mưa:</span>
            <div className="flex items-center gap-4">
              <LiquidCheckbox
                checked={settings.weatherRepeatMinutes === 15}
                onChange={() => onUpdateSettings({ weatherRepeatMinutes: 15 })}
                label="15 phút"
              />
              <LiquidCheckbox
                checked={settings.weatherRepeatMinutes === 30}
                onChange={() => onUpdateSettings({ weatherRepeatMinutes: 30 })}
                label="30 phút"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs app-text-muted font-semibold min-w-0 flex-1 space-y-1">
              {weather?.error ? (
                <p className="text-rose-600 dark:text-rose-300">{weather.error}</p>
              ) : weather ? (
                <>
                  <p>{weather.city}: {weather.tempC}°C · {weather.condition}</p>
                  <p className="text-[10px] font-medium">Cập nhật trực tiếp lúc {new Date(weather.fetchedAt || weather.checkedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · {weather.sourceName || 'Open-Meteo'} · HTTP {weather.requestStatus ?? '—'}</p>
                </>
              ) : 'Sẵn sàng kiểm tra thời tiết GPS.'}
            </div>
            <button
              type="button"
              onClick={onTriggerRainAlert}
              disabled={weatherLoading}
              className="btn-glass-3d min-h-[42px] px-4 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-wait"
            >
              {weatherLoading ? 'Đang lấy dữ liệu...' : weather?.error ? 'Thử lại' : 'Kiểm tra thời tiết'}
            </button>
          </div>
          {weather?.officialAlerts && weather.officialAlerts.length > 0 && (
            <div className="rounded-xl border border-rose-400/60 bg-rose-500/10 p-3 space-y-1">
              <p className="text-xs font-extrabold text-rose-700 dark:text-rose-300">Cảnh báo chính thức · NCHMF</p>
              {weather.officialAlerts.slice(0, 3).map((alert, index) => (
                <p key={`${alert.headline}-${index}`} className="text-xs app-text-muted">
                  {alert.headline}{alert.area ? ` · ${alert.area}` : ''}{alert.expiresAt ? ` · Hết hạn ${new Date(alert.expiresAt).toLocaleString('vi-VN')}` : ''}
                </p>
              ))}
            </div>
          )}
          {weather && !weather.error && !weather.fishing && (
            <p className="text-[10px] app-text-muted">Chưa đủ dữ liệu áp suất theo giờ để tính xu hướng và điểm câu cá; không tự ước lượng điểm.</p>
          )}
          {weather?.fishing && (
            <div className="rounded-xl border border-cyan-400/50 bg-cyan-500/10 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold">Điều kiện câu cá (dự báo tổng hợp)</p>
                <span className="text-xs font-extrabold tabular-nums">{weather.fishing.score}/100 · {weather.fishing.rating}</span>
              </div>
              <p className="text-xs app-text-muted">{weather.fishing.detail}</p>
              <p className="text-[10px] app-text-muted">{weather.fishing.pressureAvailable && typeof weather.fishing.pressureTrendHpa === 'number'
                ? `Xu hướng áp suất 3 giờ: ${weather.fishing.pressureTrendHpa > 0 ? '+' : ''}${weather.fishing.pressureTrendHpa.toFixed(1)} hPa.`
                : 'Chưa có dữ liệu áp suất đủ tin cậy để chấm yếu tố này.'}</p>
              {weather.fishing.alertMessage && (
                <p className="text-xs font-semibold text-cyan-800 dark:text-cyan-200">{weather.fishing.alertMessage}</p>
              )}
              <p className="text-[10px] app-text-muted">Chỉ số tham khảo từ gió, mưa, nhiệt độ và xu hướng áp suất; không phải cảnh báo khí tượng chính thức.</p>
            </div>
          )}
        </div>
      </div>

      {/* App Scanner Modal with 3D Glass Checkboxes */}
      {pickerOpen && typeof document !== 'undefined' && createPortal((
        <div
          data-no-tab-swipe="true"
          className="fixed inset-0 z-[2147483000] bg-slate-900/50 backdrop-blur-md flex items-center justify-center overflow-y-auto overscroll-contain p-4 pointer-events-auto"
          style={{ touchAction: 'pan-y' }}
          onTouchStartCapture={(event) => event.stopPropagation()}
          onTouchMoveCapture={(event) => event.stopPropagation()}
          onTouchEndCapture={(event) => event.stopPropagation()}
          onClick={closeAppPicker}
          role="presentation"
        >
          <div
            className="app-card max-w-lg w-full p-5 space-y-4 shadow-2xl relative isolate max-h-[88dvh] overflow-hidden flex flex-col"
            role="dialog"
            data-no-tab-swipe="true"
            aria-modal="true"
            aria-label="Quét app thật trên máy và app hệ thống"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Icon3D name="scan" size={36} />
                <h3 className="font-extrabold text-base">Quét app thật trên máy + app hệ thống</h3>
              </div>
              <button
                type="button"
                onClick={closeAppPicker}
                className="btn-glass-secondary px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <p className="text-xs app-text-muted">
              Chỉ hiển thị ứng dụng Android thực tế được PackageManager/LauncherApps trả về. Tích chọn ứng dụng muốn đọc rồi bấm Lưu.
            </p>
            {profileScanNote && <p role="status" className="rounded-xl border border-sky-300/50 bg-sky-500/10 px-3 py-2 text-[11px] app-text-muted">{profileScanNote}</p>}

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => {
                  setAppSearch(e.target.value);
                  setVisibleAppLimit(60);
                }}
                placeholder="Tìm tên app hoặc package..."
                className="app-input w-full min-h-[38px] pl-9 pr-3 text-xs"
              />
            </div>

            {scanningApps ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-sm font-bold">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span>Đang quét PackageManager trên thiết bị...</span>
              </div>
            ) : (
              <div
                data-no-tab-swipe="true"
                className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain space-y-2.5 pr-1"
                style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
              >
                {visibleDraftApps.map((app) => (
                  <InstalledAppPickerRow
                    key={app.appKey || `${app.profileId || 'current'}:${app.packageName}:${app.componentName || app.packageName}`}
                    app={app}
                    failedIcon={Boolean(failedIconPkgs[app.appKey || `${app.profileId || 'current'}:${app.packageName}:${app.componentName || app.packageName}`])}
                    iconPending={!nativeAppsHydrated}
                    onToggle={handleToggleDraftApp}
                    onIconError={handleIconError}
                  />
                ))}
                {filteredDraftApps.length === 0 && (
                  <p className="py-6 text-center text-xs app-text-muted">Không tìm thấy ứng dụng phù hợp.</p>
                )}
                {visibleDraftApps.length < filteredDraftApps.length && (
                  <button type="button" onClick={() => setVisibleAppLimit((n) => n + 60)} className="w-full py-2 text-xs font-bold app-text-muted">
                    Tải thêm {Math.min(60, filteredDraftApps.length - visibleDraftApps.length)} ứng dụng ({visibleDraftApps.length}/{filteredDraftApps.length})
                  </button>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeAppPicker}
                className="btn-glass-secondary min-h-[42px] px-4 text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveApps}
                className="btn-glass-3d min-h-[42px] px-5 text-xs font-bold cursor-pointer"
              >
                Lưu danh sách
              </button>
            </div>
          </div>
        </div>
      ), document.body)}
    </div>
  );
};
