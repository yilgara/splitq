"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type HangoutPin = {
  name: string;
  lat: number;
  lng: number;
  tag: string;
  color: string;
  people: { name: string; color: string }[];
};

export default function HangoutMap({ pins }: { pins: HangoutPin[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | null = null;
    let cancelled = false;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !ref.current) return;

      map = L.map(ref.current, {
        zoomControl: false,
        attributionControl: false,
      }).setView([52.365, 4.895], 13);

      // dark monochrome tiles — no key needed
      L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        { maxZoom: 19, subdomains: "abcd" },
      ).addTo(map);

      for (const p of pins) {
        const peopleHtml = p.people
          .map(
            (pp) =>
              `<span style="display:inline-block;width:18px;height:18px;border-radius:999px;background:${pp.color};color:#0a0a0f;font-size:9px;font-weight:700;text-align:center;line-height:18px;margin-left:-4px;border:1.5px solid #0c0c0c" title="${pp.name}">${pp.name[0]}</span>`,
          )
          .join("");
        const html = `
          <div style="
            background:rgba(12,12,12,0.92);
            border:1px solid ${p.color}66;
            border-radius:999px;
            padding:4px 10px 4px 6px;
            font-size:10px;
            color:#f4f4f6;
            font-family:inherit;
            white-space:nowrap;
            display:flex;align-items:center;gap:6px;
            box-shadow:0 4px 12px ${p.color}33;
          ">
            <span style="display:flex">${peopleHtml}</span>
            <span style="font-weight:600">${p.name}</span>
            <span style="color:rgba(244,244,246,0.55)">${p.tag}</span>
          </div>
          <div style="
            width:10px;height:10px;border-radius:999px;
            background:${p.color};
            box-shadow:0 0 12px ${p.color},0 0 2px #fff;
            margin:2px auto 0;
          "></div>
        `;
        const icon = L.divIcon({
          html,
          className: "hangout-pin",
          iconAnchor: [0, 0],
        });
        L.marker([p.lat, p.lng], { icon }).addTo(map);
      }
    })();

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [pins]);

  return (
    <div
      ref={ref}
      style={{
        height: 340,
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid rgba(255,255,255,0.04)",
      }}
    />
  );
}
