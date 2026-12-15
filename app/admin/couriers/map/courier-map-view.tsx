"use client";

import { useEffect } from "react";
import { divIcon, latLngBounds } from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import type { CourierLocation } from "./courier-map-client";

type CourierMapViewProps = {
  locations: CourierLocation[];
  formatAge: (updatedAt: string) => string;
};

const courierIcon = divIcon({
  className: "",
  html: '<div style="width:30px;height:30px;border-radius:50%;background:#0f766e;border:3px solid white;box-shadow:0 2px 8px rgba(15,23,42,.35)"></div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

function MapAutoFit({ locations }: { locations: CourierLocation[] }) {
  const map = useMap();
  useEffect(() => {
    if (locations.length === 0) return;
    const bounds = latLngBounds(
      locations.map((location) => [location.lat, location.lng]),
    );
    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
  }, [locations, map]);
  return null;
}

export default function CourierMapView({
  locations,
  formatAge,
}: CourierMapViewProps) {
  return (
    <MapContainer
      center={[29.9668, 32.5498]}
      zoom={12}
      scrollWheelZoom
      className="min-h-[70vh] rounded-3xl"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapAutoFit locations={locations} />
      {locations.map((location) => (
        <Marker
          key={location.courierId}
          position={[location.lat, location.lng]}
          icon={courierIcon}
        >
          <Tooltip direction="top" offset={[0, -16]}>
            <div dir="rtl" className="min-w-48 text-right text-slate-900">
              <p className="font-extrabold">{location.username}</p>
              <p className="mt-1 text-xs">طلب رقم {location.orderNumber}</p>
              <p className="mt-1 text-xs text-slate-600">
                آخر تحديث: {formatAge(location.updatedAt)}
              </p>
              <a
                href={`https://www.google.com/maps?q=${location.lat},${location.lng}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-xs font-bold text-teal-700"
              >
                فتح في Google Maps
              </a>
            </div>
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
