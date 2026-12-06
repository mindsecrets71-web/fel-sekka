export type PersistedPermissionStatus =
  | "UNKNOWN"
  | "PROMPT"
  | "GRANTED"
  | "DENIED"
  | "UNSUPPORTED";

export function toPersistedPermissionStatus(
  status: PermissionState | "unsupported" | "unknown",
): PersistedPermissionStatus {
  switch (status) {
    case "granted":
      return "GRANTED";
    case "denied":
      return "DENIED";
    case "prompt":
      return "PROMPT";
    case "unsupported":
      return "UNSUPPORTED";
    default:
      return "UNKNOWN";
  }
}

export async function getGeolocationPermissionStatus(): Promise<PersistedPermissionStatus> {
  if (!navigator.geolocation) return "UNSUPPORTED";
  if (!navigator.permissions) return "UNKNOWN";

  try {
    const permission = await navigator.permissions.query({ name: "geolocation" });
    return toPersistedPermissionStatus(permission.state);
  } catch {
    return "UNKNOWN";
  }
}

export async function saveLocationPermissionStatus(
  status: PersistedPermissionStatus,
): Promise<void> {
  const response = await fetch("/api/customer/preferences", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "location-permission", status }),
  });

  if (!response.ok) {
    throw new Error("تعذر حفظ حالة إذن الموقع.");
  }
}
