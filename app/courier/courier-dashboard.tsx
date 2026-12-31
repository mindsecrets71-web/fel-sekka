"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import {
  Bell,
  CircleOff,
  LoaderCircle,
  LogOut,
  Navigation,
  Package,
  PackageCheck,
  Phone,
  Power,
  Search,
  Truck,
} from "lucide-react";
import { COURIER_REPORT_DELAY_MS } from "@/lib/order-workflow";

type CourierProfile = {
  fullName: string;
  username: string;
  isAvailable: boolean;
};

type CourierOrder = {
  id: string;
  orderNumber: string;
  createdAt: string;
  customer: { name: string; phone: string | null };
  merchantId: string | null;
  merchantName: string | null;
  customerName: string | null;
  customerPhone: string | null;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  pickupAreaName: string | null;
  governorateName: string;
  dropoffLatitude: number | null;
  dropoffLongitude: number | null;
  dropoffAreaName: string | null;
  dropoffGovernorateName: string;
  pickupAddress: string;
  dropoffAddress: string;
  details: string | null;
};

type ActiveCourierOrder = Omit<CourierOrder, "customer"> & {
  customer: { name: string; phone: string };
  assignedAt: string | null;
  status: { code: string; nameAr: string };
};

type ReportReasonCode =
  | "CUSTOMER_UNREACHABLE"
  | "REFUSED"
  | "WRONG_ADDRESS"
  | "RESCHEDULED"
  | "OTHER";

type FailedCourierOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  merchantName: string | null;
  reasonCode: string | null;
  notes: string | null;
  createdAt: string;
};

const reportReasonOptions: { code: ReportReasonCode; label: string }[] = [
  { code: "CUSTOMER_UNREACHABLE", label: "العميل لا يرد" },
  { code: "REFUSED", label: "رفض الاستلام" },
  { code: "WRONG_ADDRESS", label: "عنوان خاطئ" },
  { code: "RESCHEDULED", label: "تأجيل" },
  { code: "OTHER", label: "سبب آخر" },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function parseCourierOrder(value: unknown): CourierOrder | null {
  if (!isRecord(value) || !isRecord(value.customer)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.orderNumber !== "string" ||
    typeof value.createdAt !== "string" ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    typeof value.customer.name !== "string" ||
    !(value.customer.phone === undefined ||
      typeof value.customer.phone === "string" ||
      value.customer.phone === null) ||
    !(typeof value.merchantId === "string" || value.merchantId === null) ||
    !(typeof value.customerName === "string" || value.customerName === null) ||
    !(value.customerPhone === undefined ||
      typeof value.customerPhone === "string" ||
      value.customerPhone === null) ||
    !(typeof value.pickupLatitude === "number" || value.pickupLatitude === null) ||
    !(typeof value.pickupLongitude === "number" || value.pickupLongitude === null) ||
    !(typeof value.pickupAreaName === "string" || value.pickupAreaName === null) ||
    typeof value.governorateName !== "string" ||
    !(typeof value.dropoffLatitude === "number" || value.dropoffLatitude === null) ||
    !(typeof value.dropoffLongitude === "number" || value.dropoffLongitude === null) ||
    !(typeof value.dropoffAreaName === "string" || value.dropoffAreaName === null) ||
    typeof value.dropoffGovernorateName !== "string" ||
    typeof value.pickupAddress !== "string" ||
    typeof value.dropoffAddress !== "string" ||
    !(typeof value.details === "string" || value.details === null) ||
    !(typeof value.merchantName === "string" || value.merchantName === null)
  ) {
    return null;
  }

  return {
    id: value.id,
    orderNumber: value.orderNumber,
    createdAt: value.createdAt,
    customer: {
      name: value.customer.name,
      phone:
        typeof value.customer.phone === "string" ? value.customer.phone : null,
    },
    merchantId: value.merchantId,
    merchantName: value.merchantName,
    customerName: value.customerName,
    customerPhone:
      typeof value.customerPhone === "string"
        ? value.customerPhone
        : typeof value.customer.phone === "string"
          ? value.customer.phone
          : null,
    pickupLatitude: value.pickupLatitude,
    pickupLongitude: value.pickupLongitude,
    pickupAreaName: value.pickupAreaName,
    governorateName: value.governorateName,
    dropoffLatitude: value.dropoffLatitude,
    dropoffLongitude: value.dropoffLongitude,
    dropoffAreaName: value.dropoffAreaName,
    dropoffGovernorateName: value.dropoffGovernorateName,
    pickupAddress: value.pickupAddress,
    dropoffAddress: value.dropoffAddress,
    details: value.details,
  };
}

function parseActiveCourierOrder(value: unknown): ActiveCourierOrder | null {
  const order = parseCourierOrder(value);
  if (
    !order ||
    !isRecord(value) ||
    !isRecord(value.customer) ||
    typeof value.customer.phone !== "string" ||
    !(typeof value.assignedAt === "string" || value.assignedAt === null) ||
    !isRecord(value.status) ||
    typeof value.status.code !== "string" ||
    typeof value.status.nameAr !== "string"
  ) {
    return null;
  }

  return {
    ...order,
    customer: { ...order.customer, phone: value.customer.phone },
    assignedAt: value.assignedAt,
    status: { code: value.status.code, nameAr: value.status.nameAr },
  };
}

function hasPickupCoordinates(
  order: CourierOrder,
): order is CourierOrder & {
  pickupLatitude: number;
  pickupLongitude: number;
} {
  return (
    order.pickupLatitude !== null &&
    order.pickupLongitude !== null &&
    Number.isFinite(order.pickupLatitude) &&
    Number.isFinite(order.pickupLongitude) &&
    order.pickupLatitude >= -90 &&
    order.pickupLatitude <= 90 &&
    order.pickupLongitude >= -180 &&
    order.pickupLongitude <= 180
  );
}

function hasDropoffCoordinates(order: CourierOrder) {
  return (
    order.dropoffLatitude !== null &&
    order.dropoffLongitude !== null &&
    Number.isFinite(order.dropoffLatitude) &&
    Number.isFinite(order.dropoffLongitude) &&
    order.dropoffLatitude >= -90 &&
    order.dropoffLatitude <= 90 &&
    order.dropoffLongitude >= -180 &&
    order.dropoffLongitude <= 180
  );
}

function getRegionName(areaName: string | null, governorateName: string) {
  return [areaName, governorateName].filter(Boolean).join("، ") || "غير محددة";
}

function getPickupLocationDisplay(order: CourierOrder) {
  if (hasPickupCoordinates(order)) {
    return "📍 العميل حدد موقعه";
  }
  return getRegionName(order.pickupAreaName, order.governorateName);
}

function getDropoffLocationDisplay(order: CourierOrder) {
  if (hasDropoffCoordinates(order)) {
    return "📍 العميل حدد موقعه";
  }
  return getRegionName(order.dropoffAreaName, order.dropoffGovernorateName);
}

function formatShortOrderNumber(orderNumber: string) {
  return orderNumber.replace(/^ORD-\d+-/i, "");
}

function getLocationCopyText(
  kind: "pickup" | "dropoff",
  order: CourierOrder,
) {
  if (kind === "pickup" && hasPickupCoordinates(order)) {
    const pickupUrl = `https://www.google.com/maps?q=${order.pickupLatitude},${order.pickupLongitude}`;
    return `الاستلام: العميل حدد موقعه (${order.pickupLatitude}, ${order.pickupLongitude}) — ${pickupUrl}`;
  }
  if (kind === "dropoff" && hasDropoffCoordinates(order)) {
    const dropoffUrl = `https://www.google.com/maps?q=${order.dropoffLatitude},${order.dropoffLongitude}`;
    return `التسليم: العميل حدد موقعه (${order.dropoffLatitude}, ${order.dropoffLongitude}) — ${dropoffUrl}`;
  }
  return kind === "pickup"
    ? `الاستلام: ${getRegionName(order.pickupAreaName, order.governorateName)}`
    : `التسليم: ${getRegionName(order.dropoffAreaName, order.dropoffGovernorateName)}`;
}

function getAddressDetail(
  address: string,
  areaName: string | null,
  governorateName: string,
) {
  const detail = address.trim();
  const region = [areaName, governorateName].filter(Boolean).join("، ");
  return detail && detail !== region && detail !== areaName && detail !== governorateName
    ? detail
    : null;
}

function getCustomerDirectionsUrl(order: CourierOrder) {
  const pickupCoordinates = hasPickupCoordinates(order);
  const dropoffCoordinates = hasDropoffCoordinates(order);
  const destination = order.merchantId
    ? pickupCoordinates
      ? `${order.pickupLatitude},${order.pickupLongitude}`
      : [order.pickupAreaName, order.governorateName].filter(Boolean).join("، ")
    : dropoffCoordinates
      ? `${order.dropoffLatitude},${order.dropoffLongitude}`
      : pickupCoordinates
        ? `${order.pickupLatitude},${order.pickupLongitude}`
        : [order.pickupAreaName, order.governorateName].filter(Boolean).join("، ");
  if (!destination) return null;

  const destinationParameter =
    (order.merchantId && pickupCoordinates) ||
    (!order.merchantId && (dropoffCoordinates || pickupCoordinates))
      ? destination
      : encodeURIComponent(destination);
  return `https://www.google.com/maps/dir/?api=1&destination=${destinationParameter}&travelmode=driving`;
}

function getTimeSinceCreated(createdAt: string, now: number) {
  const elapsedMinutes = Math.max(
    0,
    Math.floor((now - Date.parse(createdAt)) / 60_000),
  );
  return elapsedMinutes === 0 ? "منذ أقل من دقيقة" : `منذ ${elapsedMinutes} دقيقة`;
}

function getFailedReasonLabel(reasonCode: string | null, notes: string | null) {
  if (reasonCode === "CUSTOMER_UNREACHABLE") return "العميل لا يرد";
  if (reasonCode === "REFUSED") return "رفض الاستلام";
  if (reasonCode === "WRONG_ADDRESS") return "عنوان خاطئ";
  if (reasonCode === "RESCHEDULED") return "تأجيل";
  if (reasonCode === "OTHER") return notes?.trim() || "سبب آخر";
  return "لم يتم التوصيل";
}

function getErrorMessage(value: unknown, fallback: string) {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return fallback;
}

export default function CourierDashboard({ courier }: { courier: CourierProfile }) {
  const [isAvailable, setIsAvailable] = useState(courier.isAvailable);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState("");
  const [presenceError, setPresenceError] = useState("");
  const [openOrders, setOpenOrders] = useState<CourierOrder[]>([]);
  const [openOrdersSearch, setOpenOrdersSearch] = useState("");
  const [activeOrder, setActiveOrder] = useState<ActiveCourierOrder | null>(null);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null);
  const [isPickingUp, setIsPickingUp] = useState(false);
  const [phoneCopyMessage, setPhoneCopyMessage] = useState("");
  const [addressCopyMessage, setAddressCopyMessage] = useState<{
    orderId: string;
    message: string;
  } | null>(null);
  const [orderNumberCopyMessage, setOrderNumberCopyMessage] = useState<{
    orderId: string;
    message: string;
  } | null>(null);
  const [isReporting, setIsReporting] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportReasonCode, setReportReasonCode] =
    useState<ReportReasonCode>("CUSTOMER_UNREACHABLE");
  const [reportNotes, setReportNotes] = useState("");
  const [reportError, setReportError] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [deliveredToday, setDeliveredToday] = useState<number | null>(null);
  const [failedToday, setFailedToday] = useState<number | null>(null);
  const [failedOrders, setFailedOrders] = useState<FailedCourierOrder[]>([]);
  const [isFailedOrdersModalOpen, setIsFailedOrdersModalOpen] = useState(false);
  const [statsError, setStatsError] = useState("");
  const [now, setNow] = useState(0);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermission | "unsupported">("default");
  const [pushSubscriptionStatus, setPushSubscriptionStatus] = useState<
    "unknown" | "enabling" | "enabled" | "disabled"
  >("unknown");
  const [showNotificationBanner, setShowNotificationBanner] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState("");
  const [isEnablingNotifications, setIsEnablingNotifications] = useState(false);
  const [needsNotificationReassignment, setNeedsNotificationReassignment] =
    useState(false);
  const [newOrderToast, setNewOrderToast] = useState("");
  const audioContextRef = useRef<AudioContext | null>(null);
  const reportEligibleAt =
    activeOrder?.assignedAt === null || activeOrder?.assignedAt === undefined
      ? null
      : Date.parse(activeOrder.assignedAt) + COURIER_REPORT_DELAY_MS;
  const canReportDelivery =
    reportEligibleAt !== null &&
    Number.isFinite(reportEligibleAt) &&
    now >= reportEligibleAt;
  const reportWaitMinutes =
    reportEligibleAt !== null && Number.isFinite(reportEligibleAt)
      ? Math.max(1, Math.ceil(Math.max(0, reportEligibleAt - now) / 60_000))
      : null;
  const hasActiveOrder = activeOrder !== null;

  const playNewOrderTone = useCallback(async () => {
    try {
      const context =
        audioContextRef.current ??
        (audioContextRef.current = new window.AudioContext());
      await context.resume();
      const now = context.currentTime;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      gain.connect(context.destination);

      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, now);
      oscillator.frequency.setValueAtTime(1180, now + 0.16);
      oscillator.connect(gain);
      oscillator.start(now);
      oscillator.stop(now + 0.34);
    } catch (error) {
      console.error("Failed to play new-order tone:", error);
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    try {
      const [activeResponse, openResponse] = await Promise.all([
        fetch("/api/courier/orders/active", { cache: "no-store" }),
        fetch("/api/courier/orders/open", { cache: "no-store" }),
      ]);
      const [activeData, openData]: [unknown, unknown] = await Promise.all([
        activeResponse.json().catch(() => null),
        openResponse.json().catch(() => null),
      ]);

      if (!activeResponse.ok) {
        throw new Error(getErrorMessage(activeData, "تعذر تحميل الطلب النشط."));
      }
      if (!openResponse.ok) {
        throw new Error(getErrorMessage(openData, "تعذر تحميل الطلبات المتاحة."));
      }
      if (
        !isRecord(activeData) ||
        !("order" in activeData) ||
        !isRecord(openData) ||
        !Array.isArray(openData.orders)
      ) {
        throw new Error("استجابة الطلبات غير صالحة.");
      }

      const nextActiveOrder =
        activeData.order === null ? null : parseActiveCourierOrder(activeData.order);
      const nextOpenOrders = openData.orders.map(parseCourierOrder);
      if (
        (activeData.order !== null && !nextActiveOrder) ||
        nextOpenOrders.some((order) => order === null)
      ) {
        throw new Error("استجابة الطلبات غير صالحة.");
      }

      setActiveOrder(nextActiveOrder);
      const validOpenOrders = nextOpenOrders.filter(
        (order): order is CourierOrder => order !== null,
      );
      setOpenOrders(nextActiveOrder ? [] : validOpenOrders);
      setOrdersError("");
    } catch (loadError) {
      setOrdersError(
        loadError instanceof Error ? loadError.message : "تعذر تحميل الطلبات.",
      );
    } finally {
      setIsLoadingOrders(false);
    }
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const response = await fetch("/api/courier/stats", { cache: "no-store" });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getErrorMessage(data, "تعذر تحميل إحصائيات المندوب."));
      }
      if (
        !isRecord(data) ||
        typeof data.deliveredToday !== "number" ||
        !Number.isInteger(data.deliveredToday) ||
        typeof data.failedToday !== "number" ||
        !Number.isInteger(data.failedToday) ||
        !Array.isArray(data.failedOrders)
      ) {
        throw new Error("استجابة الإحصائيات غير صالحة.");
      }
      const nextFailedOrders: FailedCourierOrder[] = [];
      for (const value of data.failedOrders) {
        if (
          !isRecord(value) ||
          typeof value.id !== "string" ||
          typeof value.orderNumber !== "string" ||
          typeof value.customerName !== "string" ||
          !(typeof value.merchantName === "string" || value.merchantName === null) ||
          !(typeof value.reasonCode === "string" || value.reasonCode === null) ||
          !(typeof value.notes === "string" || value.notes === null) ||
          typeof value.createdAt !== "string" ||
          !Number.isFinite(Date.parse(value.createdAt))
        ) {
          throw new Error("قائمة الطلبات غير صالحة.");
        }
        nextFailedOrders.push({
          id: value.id,
          orderNumber: value.orderNumber,
          customerName: value.customerName,
          merchantName: value.merchantName,
          reasonCode: value.reasonCode,
          notes: value.notes,
          createdAt: value.createdAt,
        });
      }
      setDeliveredToday(data.deliveredToday);
      setFailedToday(data.failedToday);
      setFailedOrders(nextFailedOrders);
      setStatsError("");
    } catch (loadError) {
      setStatsError(
        loadError instanceof Error ? loadError.message : "تعذر تحميل الإحصائيات.",
      );
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setNow(Date.now());
      setNotificationPermission(
        "Notification" in window
          ? Notification.permission
          : "unsupported",
      );
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    let active = true;

    async function setAvailableOnLoad() {
      try {
        const response = await fetch("/api/courier/availability", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ isAvailable: true }),
        });
        const data: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(getErrorMessage(data, "تعذر تفعيل حالة التوفر."));
        }
        if (
          !isRecord(data) ||
          typeof data.isAvailable !== "boolean"
        ) {
          throw new Error("استجابة حالة التوفر غير صالحة.");
        }
        if (active) {
          setIsAvailable(data.isAvailable);
          setError("");
          void refreshOrders();
        }
      } catch (availabilityError) {
        if (active) {
          setError(
            availabilityError instanceof Error
              ? availabilityError.message
              : "تعذر تفعيل حالة التوفر.",
          );
        }
      }
    }

    void setAvailableOnLoad();
    return () => {
      active = false;
    };
  }, [refreshOrders]);

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;

    async function refreshPresence() {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;

      try {
        const response = await fetch("/api/courier/me", {
          cache: "no-store",
          signal: requestController.signal,
        });
        const data: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(getErrorMessage(data, "تعذر تحديث وقت آخر ظهور."));
        }
        if (active) setPresenceError("");
      } catch (presenceUpdateError) {
        if (active && !requestController.signal.aborted) {
          setPresenceError(
            presenceUpdateError instanceof Error
              ? presenceUpdateError.message
              : "تعذر تحديث وقت آخر ظهور.",
          );
        }
      }
    }

    void refreshPresence();
    const intervalId = window.setInterval(() => void refreshPresence(), 5 * 60 * 1000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const setUnavailableOnPageHide = () => {
      void fetch("/api/courier/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        keepalive: true,
        body: JSON.stringify({ isAvailable: false }),
      }).catch(() => undefined);
    };

    window.addEventListener("pagehide", setUnavailableOnPageHide);
    return () => window.removeEventListener("pagehide", setUnavailableOnPageHide);
  }, []);

  useEffect(() => {
    const initialTimeoutId = window.setTimeout(() => void refreshOrders(), 0);
    const intervalId = window.setInterval(() => void refreshOrders(), 20_000);
    return () => {
      window.clearTimeout(initialTimeoutId);
      window.clearInterval(intervalId);
    };
  }, [refreshOrders]);

  useEffect(() => {
    const initialTimeoutId = window.setTimeout(() => void refreshStats(), 0);
    const intervalId = window.setInterval(() => void refreshStats(), 60_000);
    return () => {
      window.clearTimeout(initialTimeoutId);
      window.clearInterval(intervalId);
    };
  }, [refreshStats]);

  useEffect(() => {
    if (!hasActiveOrder && openOrders.length === 0) return;
    const intervalId = window.setInterval(
      () => setNow(Date.now()),
      hasActiveOrder ? 1_000 : 30_000,
    );
    return () => window.clearInterval(intervalId);
  }, [hasActiveOrder, openOrders.length]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const handleServiceWorkerMessage = (event: MessageEvent<unknown>) => {
      if (!isRecord(event.data) || event.data.type !== "NEW_ORDER") return;
      setNewOrderToast("طلب جديد وصل!");
      void playNewOrderTone();
    };

    navigator.serviceWorker.addEventListener(
      "message",
      handleServiceWorkerMessage,
    );
    return () =>
      navigator.serviceWorker.removeEventListener(
        "message",
        handleServiceWorkerMessage,
      );
  }, [playNewOrderTone]);

  useEffect(() => {
    if (!newOrderToast) return;
    const timeoutId = window.setTimeout(() => setNewOrderToast(""), 5_000);
    return () => window.clearTimeout(timeoutId);
  }, [newOrderToast]);

  const enableNotifications = useCallback(async (forceRenew = false) => {
    setIsEnablingNotifications(true);
    setPushSubscriptionStatus("enabling");
    setNotificationMessage("");
    try {
      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        setNotificationPermission("unsupported");
        setPushSubscriptionStatus("disabled");
        throw new Error("الإشعارات غير مدعومة في هذا المتصفح.");
      }
      if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
        setPushSubscriptionStatus("disabled");
        throw new Error("خدمة الإشعارات غير مهيأة بعد.");
      }

      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission !== "granted") {
        setPushSubscriptionStatus("disabled");
        throw new Error("تم رفض إذن الإشعارات. يمكنك تفعيله من إعدادات المتصفح.");
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      if (forceRenew) {
        const existingSubscription =
          await registration.pushManager.getSubscription();
        if (existingSubscription) {
          await existingSubscription.unsubscribe();
        }
      }
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(
            process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
          ),
        }));

      const response = await fetch(
        "/api/courier/notifications/subscription",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(subscription.toJSON()),
        },
      );
      const responseBody: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          isRecord(responseBody) && typeof responseBody.error === "string"
            ? responseBody.error
            : "تعذر حفظ اشتراك الإشعارات.";
        if (response.status === 409) {
          setNeedsNotificationReassignment(true);
          setNotificationMessage(
            "تفعيل الاشتراك لهذا الحساب يتطلب إنشاء اشتراك جديد.",
          );
        }
        throw new Error(message);
      }

      const context =
        audioContextRef.current ??
        (audioContextRef.current = new window.AudioContext());
      await context.resume();
      setPushSubscriptionStatus("enabled");
      setShowNotificationBanner(false);
      setNeedsNotificationReassignment(false);
      setNotificationMessage("تم تفعيل إشعارات الطلبات على هذا الجهاز.");
    } catch (error) {
      setPushSubscriptionStatus("disabled");
      setNotificationMessage(
        error instanceof Error ? error.message : "تعذر تفعيل الإشعارات.",
      );
    } finally {
      setIsEnablingNotifications(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const timeoutId = window.setTimeout(() => {
      if (!("Notification" in window)) {
        setNotificationPermission("unsupported");
        setNotificationMessage("الإشعارات غير مدعومة في هذا المتصفح.");
        setPushSubscriptionStatus("disabled");
        return;
      }

      const permission = Notification.permission;
      setNotificationPermission(permission);

      if (permission === "granted") {
        setShowNotificationBanner(false);
        void enableNotifications();
      } else if (permission === "default") {
        setShowNotificationBanner(true);
        setNotificationMessage("");
      } else {
        setShowNotificationBanner(false);
        setPushSubscriptionStatus("disabled");
        setNotificationMessage(
          "لتفعيل الإشعارات، فعّلها من إعدادات المتصفح.",
        );
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [enableNotifications]);

  async function toggleAvailability() {
    setIsUpdating(true);
    setError("");

    try {
      const response = await fetch("/api/courier/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !isAvailable }),
      });
      const data: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "تعذر تحديث حالة التوفر."));
      }
      if (
        typeof data !== "object" ||
        data === null ||
        !("isAvailable" in data) ||
        typeof data.isAvailable !== "boolean"
      ) {
        throw new Error("استجابة حالة التوفر غير صالحة.");
      }

      setIsAvailable(data.isAvailable);
      void refreshOrders();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "تعذر تحديث حالة التوفر.");
    } finally {
      setIsUpdating(false);
    }
  }

  async function copyCustomerPhone() {
    try {
      if (!activeOrder) return;
      await navigator.clipboard.writeText(activeOrder.customer.phone);
      setPhoneCopyMessage("تم نسخ الرقم.");
    } catch {
      setPhoneCopyMessage("تعذر نسخ الرقم من هذا المتصفح.");
    }
  }

  async function copyCourierOrder(order: CourierOrder) {
    try {
      const customerName =
        order.merchantId
          ? order.customerName ?? order.customer.name
          : order.customer.name;
      const customerPhone =
        order.merchantId
          ? order.customerPhone ?? order.customer.phone ?? ""
          : order.customer.phone ?? order.customerPhone ?? "";
      const lines = [
        `رقم الطلب: ${order.orderNumber}`,
        `العميل: ${customerName}`,
        `رقم الهاتف: ${customerPhone}`,
        getLocationCopyText("pickup", order),
        getLocationCopyText("dropoff", order),
      ];
      if (order.details?.trim()) {
        lines.push(`تفاصيل الطلب: ${order.details.trim()}`);
      }
      await navigator.clipboard.writeText(lines.join("\n"));
      setAddressCopyMessage({ orderId: order.id, message: "تم نسخ بيانات الطلب" });
    } catch {
      setAddressCopyMessage({
        orderId: order.id,
        message: "تعذر نسخ بيانات الطلب من هذا المتصفح.",
      });
    }
  }

  async function copyOrderNumber(order: CourierOrder) {
    try {
      await navigator.clipboard.writeText(order.orderNumber);
      setOrderNumberCopyMessage({
        orderId: order.id,
        message: "تم نسخ رقم الطلب",
      });
    } catch {
      setOrderNumberCopyMessage({
        orderId: order.id,
        message: "تعذر نسخ رقم الطلب",
      });
    }
  }

  async function submitDeliveryReport(
    result: "DELIVERED" | "NOT_DELIVERED",
    reasonCode?: ReportReasonCode,
    notes?: string,
  ) {
    if (!activeOrder) return;
    setIsReporting(true);
    setReportError("");

    try {
      const response = await fetch(
        `/api/courier/orders/${encodeURIComponent(activeOrder.id)}/report`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ result, reasonCode, notes }),
        },
      );
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getErrorMessage(data, "تعذر تسجيل نتيجة التوصيل."));
      }

      setActiveOrder(null);
      setOpenOrders([]);
      setIsReportModalOpen(false);
      setReportNotes("");
      setReportMessage(
        result === "DELIVERED" ? "تم تسجيل التوصيل" : "تم تسجيل عدم التوصيل",
      );
      void refreshOrders();
      void refreshStats();
    } catch (submitError) {
      setReportError(
        submitError instanceof Error
          ? submitError.message
          : "تعذر تسجيل نتيجة التوصيل.",
      );
    } finally {
      setIsReporting(false);
    }
  }

  async function confirmMerchantPickup() {
    if (!activeOrder?.merchantId || activeOrder.status.code !== "assigned") return;
    const orderId = activeOrder.id;
    setIsPickingUp(true);
    setReportError("");

    try {
      const response = await fetch(
        `/api/courier/orders/${encodeURIComponent(orderId)}/pickup`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getErrorMessage(data, "تعذر تأكيد استلام الطلب."));
      }
      if (!isRecord(data) || !isRecord(data.status)) {
        throw new Error("استجابة تأكيد الاستلام غير صالحة.");
      }
      const { code, nameAr } = data.status;
      if (code !== "picked_up" || typeof nameAr !== "string") {
        throw new Error("استجابة تأكيد الاستلام غير صالحة.");
      }

      setActiveOrder((current) =>
        current?.id === orderId
          ? { ...current, status: { code, nameAr } }
          : current,
      );
      void refreshOrders();
    } catch (pickupError) {
      setReportError(
        pickupError instanceof Error
          ? pickupError.message
          : "تعذر تأكيد استلام الطلب.",
      );
    } finally {
      setIsPickingUp(false);
    }
  }

  const filteredOpenOrders = openOrders.filter((order) => {
    const query = openOrdersSearch.trim().toLocaleLowerCase("ar");
    if (!query) return true;
    return [
      order.orderNumber,
      order.customer.name,
      order.pickupAreaName ?? "",
      order.governorateName,
    ].some((value) => value.toLocaleLowerCase("ar").includes(query));
  });

  return (
    <main
      className="min-h-screen bg-slate-50 px-3 py-3 sm:px-6 sm:py-5"
      dir="rtl"
    >
      <section className="mx-auto w-full max-w-6xl">
        <header className="sticky top-2 z-40 flex items-center justify-between gap-3 rounded-2xl bg-teal-950 px-4 py-3 text-white shadow-lg sm:px-5">
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <Package aria-hidden="true" className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-black sm:text-lg">{courier.fullName}</h1>
              <p className="truncate text-xs text-teal-100" dir="ltr">@{courier.username}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-xs font-extrabold ${
              isAvailable ? "bg-emerald-300 text-emerald-950" : "bg-slate-600 text-slate-100"
            }`}>
              <span className={`h-2 w-2 rounded-full ${isAvailable ? "bg-emerald-700" : "bg-slate-300"}`} />
              {isAvailable ? "متاح" : "غير متاح"}
            </span>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/courier/login" })}
              aria-label="تسجيل الخروج"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-white/20 px-3 text-xs font-bold text-white transition hover:bg-white/10"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
              <span className="hidden sm:inline">تسجيل الخروج</span>
            </button>
          </div>
        </header>

        {showNotificationBanner && notificationPermission === "default" ? (
          <section className="mt-3 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
                <Bell aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="font-extrabold text-emerald-950">فعّل الإشعارات لتوصلك الطلبات الجديدة فوراً</p>
                <p className="mt-1 text-xs text-emerald-800">لن تحتاج إلى تحديث الصفحة لمعرفة الطلبات الجديدة.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void enableNotifications()}
              disabled={isEnablingNotifications}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-extrabold text-white disabled:opacity-60"
            >
              {isEnablingNotifications ? (
                <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : null}
              {isEnablingNotifications ? "جارٍ التفعيل..." : "تفعيل الآن"}
            </button>
          </section>
        ) : null}

        {needsNotificationReassignment ? (
          <section className="mt-3 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-extrabold text-amber-950">
                الاشتراك الحالي مرتبط بجهاز أو حساب غير المندوب النشط.
              </p>
              <p className="mt-1 text-xs text-amber-800">
                أنشئ اشتراكاً جديداً لهذا الحساب على هذا الجهاز.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void enableNotifications(true)}
              disabled={isEnablingNotifications}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-extrabold text-white disabled:opacity-60"
            >
              {isEnablingNotifications ? (
                <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : null}
              تفعيل الإشعارات لهذا الحساب
            </button>
          </section>
        ) : null}

        {notificationPermission === "denied" ? (
          <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
            لتفعيل الإشعارات، فعّلها من إعدادات المتصفح.
          </p>
        ) : null}

        {presenceError ? (
          <p role="status" className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            {presenceError}
          </p>
        ) : null}

        {newOrderToast ? (
          <p
            role="status"
            className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-sm font-extrabold text-emerald-800"
          >
            {newOrderToast}
          </p>
        ) : null}

        <section className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(260px,0.7fr)]">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-teal-700">حالة التوفر</p>
                <p className="mt-1 text-sm font-extrabold text-slate-900">
                  {isAvailable ? "متاح لاستلام الطلبات" : "غير متاح"}
                </p>
              </div>
              {pushSubscriptionStatus === "enabled" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800">
                  🔔 الإشعارات مفعلة ✅
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
                  <CircleOff aria-hidden="true" className="h-3.5 w-3.5" />
                  الإشعارات غير مفعلة
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={toggleAvailability}
              disabled={isUpdating}
              aria-pressed={isAvailable}
              className={`mt-4 inline-flex min-h-13 w-full items-center justify-center gap-3 rounded-xl px-5 text-base font-extrabold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${
                isAvailable ? "bg-slate-700 hover:bg-slate-800" : "bg-emerald-700 hover:bg-emerald-800"
              }`}
            >
              {isUpdating ? (
                <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
              ) : (
                <Power aria-hidden="true" className="h-5 w-5" />
              )}
              {isUpdating ? "جارٍ التحديث..." : isAvailable ? "غير متاح" : "متاح"}
            </button>
            {error ? <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
            {notificationMessage ? (
              <p role="status" className="mt-3 text-xs font-semibold text-slate-600">
                {notificationMessage}
              </p>
            ) : null}
          </div>

          <div className="min-h-32 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 shadow-sm sm:p-5">
            <p className="text-sm font-bold text-emerald-800">إنجاز اليوم</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-white/80 px-3 py-3 text-center">
                <p className="text-xs font-bold text-emerald-800">✅ تم التوصيل</p>
                <p className="mt-1 text-2xl font-black text-emerald-800">
                  {deliveredToday ?? "—"} <span className="text-xs font-bold text-slate-600">طلب</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFailedOrdersModalOpen(true)}
                className="rounded-xl border border-red-100 bg-white px-3 py-3 text-center transition hover:bg-red-50"
              >
                <p className="text-xs font-bold text-red-700">❌ لم يتم التوصيل</p>
                <p className="mt-1 text-2xl font-black text-red-700">
                  {failedToday ?? "—"} <span className="text-xs font-bold text-slate-600">طلب</span>
                </p>
                {failedOrders.length > 0 ? (
                  <span className="mt-1 block text-xs font-bold text-red-600">عرض الطلبات</span>
                ) : null}
              </button>
            </div>
            {statsError ? (
              <p role="status" className="mt-3 text-xs font-semibold text-amber-700">{statsError}</p>
            ) : null}
          </div>
        </section>

        {reportMessage ? (
          <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center font-bold text-emerald-800">
            {reportMessage}
          </p>
        ) : null}

        {isFailedOrdersModalOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="failed-orders-title"
          >
            <section className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-red-700">إحصائيات اليوم</p>
                  <h2 id="failed-orders-title" className="mt-1 text-xl font-black text-slate-900">
                    الطلبات التي لم يتم توصيلها
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFailedOrdersModalOpen(false)}
                  className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-bold text-slate-700"
                >
                  إغلاق
                </button>
              </div>

              {failedOrders.length === 0 ? (
                <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm font-bold text-slate-500">
                  لا توجد طلبات لم يتم توصيلها اليوم.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {failedOrders.map((order) => (
                    <article key={order.id} className="rounded-xl border border-red-100 bg-red-50/40 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-extrabold text-slate-900">طلب رقم {formatShortOrderNumber(order.orderNumber)}</p>
                          <p className="mt-1 text-sm font-bold text-slate-700">
                            {order.merchantName ?? order.customerName}
                          </p>
                        </div>
                        <time className="shrink-0 text-xs font-bold text-slate-500" dateTime={order.createdAt}>
                          {new Intl.DateTimeFormat("ar-EG", {
                            timeZone: "Africa/Cairo",
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(order.createdAt))}
                        </time>
                      </div>
                      <p className="mt-3 text-sm font-semibold text-red-800">
                        السبب: {getFailedReasonLabel(order.reasonCode, order.notes)}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : null}

        {activeOrder ? (
          <div className="mt-8">
            <div className="flex items-center gap-2">
              <PackageCheck aria-hidden="true" className="h-6 w-6 text-teal-700" />
              <h2 className="text-xl font-black text-slate-900">طلبك النشط</h2>
            </div>
            <article className="mt-3 rounded-2xl border border-teal-100 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-extrabold text-slate-900">
                    طلب رقم{" "}
                    {activeOrder.merchantId
                      ? activeOrder.orderNumber
                      : formatShortOrderNumber(activeOrder.orderNumber)}
                  </h3>
                  {!activeOrder.merchantId && (
                    <button
                      type="button"
                      onClick={() => void copyOrderNumber(activeOrder)}
                      className="min-h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700"
                    >
                      نسخ الرقم
                    </button>
                  )}
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-teal-800">
                  {activeOrder.status.nameAr}
                </span>
              </div>
              {orderNumberCopyMessage?.orderId === activeOrder.id ? (
                !activeOrder.merchantId ? (
                  <p role="status" className="mt-2 text-xs font-semibold text-slate-600">
                    {orderNumberCopyMessage.message}
                  </p>
                ) : null
              ) : null}
              {activeOrder.merchantId ? (
                <div className="mt-4">
                  <p className="rounded-xl bg-amber-50 px-4 py-3 text-lg font-black text-amber-900">
                    🏪 طلب من محل: {activeOrder.merchantName ?? "محل"}
                  </p>
                  <dl className="mt-4 space-y-3 text-sm text-slate-700">
                    <div>
                      <dt className="font-bold">بيانات التسليم</dt>
                      {activeOrder.customerName ? (
                        <dd className="mt-1 font-extrabold text-slate-900">
                          {activeOrder.customerName}
                        </dd>
                      ) : null}
                      <dd dir="ltr" className="mt-1 text-right text-xl font-extrabold text-slate-900">
                        {activeOrder.customerPhone}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-bold">منطقة التسليم</dt>
                      <dd>
                        {[activeOrder.dropoffAreaName, activeOrder.dropoffGovernorateName]
                          .filter(Boolean)
                          .join("، ") || "منطقة غير محددة"}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-bold">عنوان العميل</dt>
                      <dd>
                        {activeOrder.details?.trim() || "لم يضف المحل تفاصيل إضافية."}
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <dl className="mt-4 space-y-3 text-sm text-slate-700">
                  <div><dt className="font-bold">اسم العميل</dt><dd>{activeOrder.customer.name}</dd></div>
                  <div>
                    <dt className="font-bold">رقم الهاتف</dt>
                    <dd dir="ltr" className="mt-1 text-right text-xl font-extrabold text-slate-900">
                      {activeOrder.customer.phone}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold">منطقة الاستلام</dt>
                    <dd>{getPickupLocationDisplay(activeOrder)}</dd>
                  </div>
                  <div>
                    <dt className="font-bold">منطقة التسليم</dt>
                    <dd>{getDropoffLocationDisplay(activeOrder)}</dd>
                  </div>
                  <div><dt className="font-bold">تفاصيل الطلب</dt><dd>{activeOrder.details || "لا توجد تفاصيل إضافية."}</dd></div>
                </dl>
              )}
              {!activeOrder.merchantId && (
                <>
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => void copyCourierOrder(activeOrder)}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
                    >
                      نسخ بيانات الطلب
                    </button>
                  </div>
                  {addressCopyMessage?.orderId === activeOrder.id ? (
                    <p role="status" className="mt-2 text-sm text-slate-600">
                      {addressCopyMessage.message}
                    </p>
                  ) : null}
                </>
              )}
              <a
                href={`tel:${(activeOrder.merchantId
                  ? activeOrder.customerPhone ?? activeOrder.customer.phone
                  : activeOrder.customer.phone).replace(/[^\d+]/g, "")}`}
                className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-base font-extrabold text-white shadow-sm transition hover:bg-teal-800"
              >
                <Phone aria-hidden="true" className="h-5 w-5" />
                {activeOrder.merchantId ? "اتصال" : "اتصل بالعميل"}
              </a>
              {getCustomerDirectionsUrl(activeOrder) ? (
                <a
                  href={getCustomerDirectionsUrl(activeOrder) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-base font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <Navigation aria-hidden="true" className="h-5 w-5" />
                  {activeOrder.merchantId ? "اتجاهات" : "فتح موقع العميل / الاتجاهات"}
                </a>
              ) : null}
              {activeOrder.merchantId && activeOrder.status.code === "assigned" && (
                <button
                  type="button"
                  onClick={() => void confirmMerchantPickup()}
                  disabled={isPickingUp}
                  className="mt-3 min-h-12 w-full rounded-xl bg-orange-500 px-4 text-sm font-extrabold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPickingUp ? "جارٍ تأكيد الاستلام..." : "تم استلام الطلب"}
                </button>
              )}
              {(!activeOrder.merchantId ||
                ["picked_up", "awaiting_customer"].includes(activeOrder.status.code)) && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                {canReportDelivery ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          activeOrder.merchantId ||
                          window.confirm("هل تم توصيل الطلب؟")
                        ) {
                          void submitDeliveryReport("DELIVERED");
                        }
                      }}
                      disabled={isReporting}
                      className="min-h-12 rounded-xl bg-emerald-600 px-3 text-sm font-extrabold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isReporting ? "جارٍ التسجيل..." : "تم التوصيل"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeOrder.merchantId) {
                          void submitDeliveryReport("NOT_DELIVERED");
                          return;
                        }
                        setReportError("");
                        setReportNotes("");
                        setReportReasonCode("CUSTOMER_UNREACHABLE");
                        setIsReportModalOpen(true);
                      }}
                      disabled={isReporting}
                      className="min-h-12 rounded-xl bg-red-600 px-3 text-sm font-extrabold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      لم يتم التوصيل
                    </button>
                  </>
                ) : (
                  <p
                    role="status"
                    className="col-span-2 rounded-xl bg-white/70 px-3 py-2 text-center text-xs font-semibold text-slate-600"
                  >
                    {reportWaitMinutes !== null
                      ? `يمكنك تسجيل التوصيل بعد ${reportWaitMinutes} دقيقة.`
                      : "جارٍ التحقق من وقت قبول الطلب..."}
                  </p>
                )}
                </div>
              )}
              {reportError && !isReportModalOpen ? (
                <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
                  {reportError}
                </p>
              ) : null}
              {!activeOrder.merchantId && (
                <>
                  <button
                    type="button"
                    onClick={copyCustomerPhone}
                    className="mt-2 min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-bold text-slate-700 transition hover:bg-white"
                  >
                    نسخ الرقم
                  </button>
                  {phoneCopyMessage ? (
                    <p role="status" className="mt-2 text-sm text-slate-600">{phoneCopyMessage}</p>
                  ) : null}
                </>
              )}
            </article>
            {isReportModalOpen ? (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="delivery-report-title"
              >
                <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                  <h2 id="delivery-report-title" className="text-xl font-extrabold text-slate-900">
                    تسجيل عدم التوصيل
                  </h2>
                  <label htmlFor="delivery-report-reason" className="mt-5 block text-sm font-bold text-slate-700">
                    سبب عدم التوصيل
                  </label>
                  <select
                    id="delivery-report-reason"
                    value={reportReasonCode}
                    onChange={(event) => {
                      const selectedReason = reportReasonOptions.find(
                        (option) => option.code === event.target.value,
                      );
                      if (selectedReason) setReportReasonCode(selectedReason.code);
                    }}
                    className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  >
                    {reportReasonOptions.map((option) => (
                      <option key={option.code} value={option.code}>{option.label}</option>
                    ))}
                  </select>
                  {reportReasonCode === "OTHER" ? (
                    <label className="mt-4 block text-sm font-bold text-slate-700">
                      اكتب السبب
                      <textarea
                        value={reportNotes}
                        onChange={(event) => setReportNotes(event.target.value)}
                        maxLength={1000}
                        required
                        rows={3}
                        className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                      />
                    </label>
                  ) : null}
                  {reportError ? (
                    <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
                      {reportError}
                    </p>
                  ) : null}
                  <div className="mt-5 flex gap-3">
                    <button
                      type="button"
                      onClick={() => setIsReportModalOpen(false)}
                      disabled={isReporting}
                      className="min-h-11 flex-1 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void submitDeliveryReport(
                          "NOT_DELIVERED",
                          reportReasonCode,
                          reportReasonCode === "OTHER" ? reportNotes : undefined,
                        )
                      }
                      disabled={
                        isReporting ||
                        (reportReasonCode === "OTHER" && reportNotes.trim().length === 0)
                      }
                      className="min-h-11 flex-1 rounded-xl bg-red-600 px-4 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isReporting ? "جارٍ التسجيل..." : "تأكيد"}
                    </button>
                  </div>
                </section>
              </div>
            ) : null}
          </div>
        ) : !isAvailable ? (
          <section className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
            <CircleOff aria-hidden="true" className="mx-auto h-10 w-10 text-slate-400" />
            <p className="mt-3 font-extrabold text-slate-800">
              لا توجد طلبات متاحة حالياً — فعّل التوفر لاستلام الطلبات
            </p>
          </section>
        ) : (
          <section className="mt-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-bold text-teal-700">جاهزة للاستلام</p>
                <h2 className="mt-1 text-2xl font-black text-slate-900">الطلبات المتاحة</h2>
              </div>
              <span className="w-fit rounded-full bg-white px-3 py-1.5 text-sm font-bold text-slate-600 shadow-sm ring-1 ring-slate-200">
                {filteredOpenOrders.length} طلب
              </span>
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
              <label htmlFor="open-orders-search" className="relative block text-sm font-semibold text-slate-700">
                <span className="sr-only">البحث برقم الطلب أو اسم العميل أو المنطقة</span>
                <Search aria-hidden="true" className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="open-orders-search"
                  type="search"
                  value={openOrdersSearch}
                  onChange={(event) => setOpenOrdersSearch(event.target.value)}
                  placeholder="ابحث برقم الطلب أو اسم العميل أو المنطقة"
                  className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-11 ps-4 text-sm outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-50"
                />
              </label>
            </div>
            {ordersError ? (
              <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800">{ordersError}</p>
            ) : null}
            {isLoadingOrders && openOrders.length === 0 ? (
              <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
                <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin text-teal-700" />
                جارٍ تحميل الطلبات...
              </div>
            ) : filteredOpenOrders.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
                <Truck aria-hidden="true" className="mx-auto h-10 w-10 text-emerald-600" />
                <p className="mt-3 font-extrabold text-slate-800">
                {openOrders.length > 0
                  ? "لا توجد طلبات تطابق البحث."
                  : "لا توجد طلبات متاحة حالياً — أنت متاح لاستلام الطلبات"}
                </p>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredOpenOrders.map((order) => (
                  <article key={order.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-200 hover:shadow-md">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-extrabold text-slate-900">
                          طلب رقم {formatShortOrderNumber(order.orderNumber)}
                        </h3>
                        <button
                          type="button"
                          onClick={() => void copyOrderNumber(order)}
                          className="min-h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700"
                        >
                          نسخ الرقم
                        </button>
                      </div>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                        {getTimeSinceCreated(order.createdAt, now)}
                      </span>
                    </div>
                    {orderNumberCopyMessage?.orderId === order.id ? (
                      <p role="status" className="mt-2 text-xs font-semibold text-slate-600">
                        {orderNumberCopyMessage.message}
                      </p>
                    ) : null}
                    <dl className="mt-4 flex-1 space-y-3 text-sm text-slate-700">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="text-xs font-bold text-slate-500">اسم العميل</dt>
                        <dd className="mt-1 font-bold text-slate-900">
                          {order.customerName?.trim() ||
                            order.merchantName ||
                            order.customer.name ||
                            "عميل"}
                        </dd>
                      </div>
                      {order.merchantName ? (
                        <div>
                          <dt className="font-bold text-slate-500">اسم المحل</dt>
                          <dd className="mt-1 font-semibold text-slate-900">{order.merchantName}</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt className="font-bold text-slate-500">منطقة الاستلام</dt>
                        <dd className="mt-1 font-semibold text-slate-900">{getPickupLocationDisplay(order)}</dd>
                      </div>
                      {!hasPickupCoordinates(order) && getAddressDetail(
                        order.pickupAddress,
                        order.pickupAreaName,
                        order.governorateName,
                      ) ? (
                        <div>
                          <dt className="font-bold text-slate-500">تفاصيل عنوان الاستلام</dt>
                          <dd className="mt-1">{getAddressDetail(order.pickupAddress, order.pickupAreaName, order.governorateName)}</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt className="font-bold text-slate-500">منطقة التسليم</dt>
                        <dd className="mt-1 font-semibold text-slate-900">{getDropoffLocationDisplay(order)}</dd>
                      </div>
                      {!hasDropoffCoordinates(order) && getAddressDetail(
                        order.dropoffAddress,
                        order.dropoffAreaName,
                        order.dropoffGovernorateName,
                      ) ? (
                        <div>
                          <dt className="font-bold text-slate-500">تفاصيل عنوان التسليم</dt>
                          <dd className="mt-1">{getAddressDetail(order.dropoffAddress, order.dropoffAreaName, order.dropoffGovernorateName)}</dd>
                        </div>
                      ) : null}
                      {order.details?.trim() ? (
                        <div>
                          <dt className="font-bold text-slate-500">تفاصيل الطلب</dt>
                          <dd className="mt-1">{order.details.trim()}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <button
                      type="button"
                      onClick={async () => {
                        setAcceptingOrderId(order.id);
                        setOrdersError("");
                        setReportMessage("");
                        try {
                          const response = await fetch(
                            `/api/courier/orders/${encodeURIComponent(order.id)}/accept`,
                            { method: "POST" },
                          );
                          const data: unknown = await response.json().catch(() => null);
                          if (!response.ok) {
                            throw new Error(getErrorMessage(data, "تعذر قبول الطلب."));
                          }
                          if (
                            !isRecord(data) ||
                            typeof data.assignedAt !== "string" ||
                            !Number.isFinite(Date.parse(data.assignedAt))
                          ) {
                            throw new Error("استجابة وقت قبول الطلب غير صالحة.");
                          }
                          setOpenOrders((currentOrders) =>
                            currentOrders.filter((currentOrder) => currentOrder.id !== order.id),
                          );
                          await refreshOrders();
                        } catch (acceptError) {
                          const message =
                            acceptError instanceof Error
                              ? acceptError.message
                              : "تعذر قبول الطلب.";
                          await refreshOrders();
                          setOrdersError(
                            message,
                          );
                        } finally {
                          setAcceptingOrderId(null);
                        }
                      }}
                      disabled={acceptingOrderId !== null}
                      className="mt-3 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 font-extrabold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {acceptingOrderId === order.id ? (
                        <>
                          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                          جارٍ قبول الطلب...
                        </>
                      ) : "قبول الطلب"}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
