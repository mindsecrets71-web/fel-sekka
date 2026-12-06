"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  getGeolocationPermissionStatus,
  type PersistedPermissionStatus,
  saveLocationPermissionStatus,
} from "@/lib/browser-permission";

type SettingsData = {
  notificationsEnabled: boolean;
  notificationsConsentAt: string | null;
  notificationsPreferenceUpdatedAt: string | null;
  lastNotificationPermissionStatus: PersistedPermissionStatus;
  notificationPermissionCheckedAt: string | null;
  locationConsentAt: string | null;
  lastLocationPermissionStatus: PersistedPermissionStatus;
  locationPermissionCheckedAt: string | null;
  activeSubscriptionCount: number;
  pushConfigured: boolean;
};

type NotificationPermissionState = NotificationPermission | "unsupported";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readSettings(value: unknown): SettingsData {
  if (
    !isRecord(value) ||
    typeof value.notificationsEnabled !== "boolean" ||
    typeof value.activeSubscriptionCount !== "number" ||
    typeof value.pushConfigured !== "boolean" ||
    typeof value.lastNotificationPermissionStatus !== "string" ||
    typeof value.lastLocationPermissionStatus !== "string"
  ) {
    throw new Error("استجابة إعدادات الحساب غير صالحة.");
  }

  const nullableString = (item: unknown) => (typeof item === "string" ? item : null);
  const permissionStatus = (item: string): PersistedPermissionStatus =>
    ["UNKNOWN", "PROMPT", "GRANTED", "DENIED", "UNSUPPORTED"].includes(item)
      ? (item as PersistedPermissionStatus)
      : "UNKNOWN";

  return {
    notificationsEnabled: value.notificationsEnabled,
    notificationsConsentAt: nullableString(value.notificationsConsentAt),
    notificationsPreferenceUpdatedAt: nullableString(value.notificationsPreferenceUpdatedAt),
    lastNotificationPermissionStatus: permissionStatus(value.lastNotificationPermissionStatus),
    notificationPermissionCheckedAt: nullableString(value.notificationPermissionCheckedAt),
    locationConsentAt: nullableString(value.locationConsentAt),
    lastLocationPermissionStatus: permissionStatus(value.lastLocationPermissionStatus),
    locationPermissionCheckedAt: nullableString(value.locationPermissionCheckedAt),
    activeSubscriptionCount: value.activeSubscriptionCount,
    pushConfigured: value.pushConfigured,
  };
}

function readErrorMessage(value: unknown, fallback: string) {
  return isRecord(value) && typeof value.error === "string" ? value.error : fallback;
}

function urlBase64ToUint8Array(base64: string) {
  const padded = `${base64}${"=".repeat((4 - (base64.length % 4)) % 4)}`;
  const normalized = padded.replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function notificationPermissionText(permission: NotificationPermissionState) {
  switch (permission) {
    case "granted":
      return "إذن المتصفح متاح";
    case "denied":
      return "الإذن مرفوض من المتصفح؛ غيّره من إعدادات الموقع في المتصفح";
    case "default":
      return "يحتاج إلى إذن المتصفح";
    default:
      return "الإشعارات غير مدعومة في هذا المتصفح";
  }
}

function locationPermissionText(permission: PersistedPermissionStatus) {
  switch (permission) {
    case "GRANTED":
      return "إذن الموقع متاح؛ لا يُستخدم إلا عند طلبك";
    case "DENIED":
      return "الإذن مرفوض؛ يمكنك اختيار المنطقة يدويًا";
    case "PROMPT":
      return "يحتاج إلى إذن المتصفح عند طلب الموقع";
    case "UNSUPPORTED":
      return "تحديد الموقع غير مدعوم؛ يمكنك اختيار المنطقة يدويًا";
    default:
      return "لم يُفحص إذن الموقع على هذا الجهاز بعد";
  }
}

export default function CustomerSettings() {
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>("default");
  const [locationPermission, setLocationPermission] =
    useState<PersistedPermissionStatus>("UNKNOWN");
  const [localSubscription, setLocalSubscription] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState<"notifications" | "location" | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const refreshSettings = useCallback(async () => {
    const response = await fetch("/api/customer/preferences", { cache: "no-store" });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(readErrorMessage(body, "تعذر تحميل إعدادات الحساب."));
    }
    setSettings(readSettings(body));
  }, []);

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      try {
        await refreshSettings();
        if (!active) return;

        if (!("Notification" in window)) {
          setNotificationPermission("unsupported");
        } else {
          setNotificationPermission(Notification.permission);
        }

        const geolocationStatus = await getGeolocationPermissionStatus();
        if (active) setLocationPermission(geolocationStatus);

        if ("serviceWorker" in navigator && "PushManager" in window) {
          const registration = await navigator.serviceWorker.getRegistration("/");
          const subscription = await registration?.pushManager.getSubscription();
          if (active) setLocalSubscription(subscription ?? null);
        }
      } catch (error) {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : "تعذر تحميل الإعدادات.");
        }
      }
    }

    void loadSettings();
    return () => {
      active = false;
    };
  }, [refreshSettings]);

  async function saveNotificationPermission(status: PersistedPermissionStatus) {
    const response = await fetch("/api/customer/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "notification-permission", status }),
    });
    if (!response.ok) {
      throw new Error("تعذر حفظ حالة إذن الإشعارات.");
    }
  }

  async function enableNotifications() {
    setBusy("notifications");
    setErrorMessage("");
    setSuccessMessage("");
    try {
      if (!settings?.pushConfigured || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
        throw new Error("خدمة الإشعارات غير مهيأة بعد.");
      }
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        setNotificationPermission("unsupported");
        throw new Error("الإشعارات غير مدعومة في هذا المتصفح.");
      }

      const permissionPromise =
        Notification.permission === "granted"
          ? Promise.resolve<NotificationPermission>("granted")
          : Notification.requestPermission();
      const permission = await permissionPromise;
      setNotificationPermission(permission);
      await saveNotificationPermission(
        permission === "granted"
          ? "GRANTED"
          : permission === "denied"
            ? "DENIED"
            : "PROMPT",
      );
      if (permission !== "granted") {
        throw new Error(notificationPermissionText(permission));
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
        }));

      const response = await fetch("/api/notifications/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      const responseBody: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(readErrorMessage(responseBody, "تعذر حفظ اشتراك الإشعارات."));
      }

      setLocalSubscription(subscription);
      await refreshSettings();
      setSuccessMessage("تم حفظ اشتراك هذا الجهاز. لم يُختبر وصول إشعار فعلي من هذه البيئة.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر تفعيل الإشعارات.");
    } finally {
      setBusy(null);
    }
  }

  async function disableNotifications() {
    setBusy("notifications");
    setErrorMessage("");
    setSuccessMessage("");
    try {
      if (localSubscription) {
        const response = await fetch("/api/notifications/subscription", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: localSubscription.endpoint }),
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(readErrorMessage(body, "تعذر إلغاء اشتراك هذا الجهاز."));
        }
        await localSubscription.unsubscribe();
        setLocalSubscription(null);
      } else {
        const response = await fetch("/api/customer/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "notifications-off" }),
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(readErrorMessage(body, "تعذر إيقاف الإشعارات."));
        }
      }

      await refreshSettings();
      setSuccessMessage("تم إيقاف الإشعارات لهذا الجهاز.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر إيقاف الإشعارات.");
    } finally {
      setBusy(null);
    }
  }

  async function checkLocationPermission() {
    setBusy("location");
    setErrorMessage("");
    setSuccessMessage("");

    if (!navigator.geolocation) {
      setLocationPermission("UNSUPPORTED");
      try {
        await saveLocationPermissionStatus("UNSUPPORTED");
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "تعذر حفظ حالة الموقع.");
      }
      setBusy(null);
      return;
    }

    const status = await new Promise<PersistedPermissionStatus>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => resolve("GRANTED"),
        (geolocationError) => {
          if (geolocationError.code === geolocationError.PERMISSION_DENIED) {
            resolve("DENIED");
            return;
          }
          void getGeolocationPermissionStatus().then(resolve);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 },
      );
    });

    setLocationPermission(status);
    try {
      await saveLocationPermissionStatus(status);
      setSuccessMessage(
        status === "GRANTED"
          ? "إذن الموقع متاح. لم يتم حفظ إحداثيات من هذا الفحص."
          : locationPermissionText(status),
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "تعذر حفظ حالة الموقع.");
    } finally {
      setBusy(null);
      await refreshSettings().catch((error) => {
        console.error("Failed to refresh customer preferences:", error);
      });
    }
  }

  const notificationsAreActive = Boolean(
    settings?.notificationsEnabled &&
      settings.activeSubscriptionCount > 0 &&
      localSubscription &&
      notificationPermission === "granted",
  );

  return (
    <main className="min-h-screen bg-gradient-to-b from-teal-50 to-white px-4 py-8 sm:px-6" dir="rtl">
      <div className="mx-auto w-full max-w-2xl">
        <Link href="/" className="text-sm font-bold text-teal-800 underline">
          العودة للرئيسية
        </Link>
        <h1 className="mt-5 text-3xl font-bold text-teal-800">الإشعارات والموقع</h1>
        <p className="mt-2 leading-7 text-slate-600">
          الإشعارات والموقع اختياريان. لا يُستخدم GPS إلا عند ضغطك على زر تحديد الموقع، ويمكنك دائمًا اختيار المنطقة يدويًا.
        </p>

        {errorMessage && (
          <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <p role="status" className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-green-800">
            {successMessage}
          </p>
        )}

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-bold text-slate-900">إشعارات تحديثات الطلب</h2>
          <p className="mt-2 leading-7 text-slate-600">
            سنرسل تحديثات عند استلام الطلب، وبدء معالجته، وخروجه للتوصيل، واكتمال توصيله. لن نطلب الإذن قبل ضغطك على التفعيل.
          </p>
          <p className="mt-3 text-sm text-slate-700">
            حالة الإذن في هذا المتصفح: {notificationPermissionText(notificationPermission)}
          </p>
          <p className="mt-1 text-sm text-slate-700">
            حالة الخدمة: {!settings ? "جارٍ التحميل..." : !settings.pushConfigured ? "الإعداد أو اختبار الإرسال غير مكتمل" : notificationsAreActive ? "الاشتراك محفوظ لهذا الجهاز؛ لا يُعدّ ذلك تأكيدًا لوصول إشعار" : "غير مفعّلة"}
          </p>

          {!settings?.notificationsEnabled || !localSubscription ? (
            <button
              type="button"
              onClick={() => void enableNotifications()}
              disabled={busy !== null || !settings?.pushConfigured}
              className="mt-5 min-h-12 w-full rounded-xl bg-teal-700 px-5 font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {busy === "notifications" ? "جارٍ التفعيل..." : "تفعيل الإشعارات"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void disableNotifications()}
              disabled={busy !== null}
              className="mt-5 min-h-12 w-full rounded-xl border border-slate-300 px-5 font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 sm:w-auto"
            >
              {busy === "notifications" ? "جارٍ الإيقاف..." : "إيقاف الإشعارات"}
            </button>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-bold text-slate-900">إذن الموقع</h2>
          <p className="mt-2 leading-7 text-slate-600">
            عند ضغطك على الزر سيطلب المتصفح إذن تحديد الموقع لمرة واحدة. صفحة الإعدادات لا تحفظ الإحداثيات، ورفض الإذن لا يمنع اختيار المنطقة يدويًا.
          </p>
          <p className="mt-3 text-sm text-slate-700">
            الحالة على هذا الجهاز: {locationPermissionText(locationPermission)}
          </p>
          <button
            type="button"
            onClick={() => void checkLocationPermission()}
            disabled={busy !== null}
            className="mt-5 min-h-12 w-full rounded-xl border border-teal-700 px-5 font-bold text-teal-800 transition hover:bg-teal-50 disabled:opacity-50 sm:w-auto"
          >
            {busy === "location" ? "جارٍ فحص الإذن..." : "فحص إذن الموقع"}
          </button>
        </section>
      </div>
    </main>
  );
}
