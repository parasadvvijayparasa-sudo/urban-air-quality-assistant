'use client';

import { COORD_PRECISION_DISPLAY, MAP_BBOX_DELTA } from '@/lib/constants';

function buildOsmEmbedUrl(coords) {
  if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) return null;
  const delta = MAP_BBOX_DELTA;
  const bbox = [
    (coords.lon - delta).toFixed(5),
    (coords.lat - delta).toFixed(5),
    (coords.lon + delta).toFixed(5),
    (coords.lat + delta).toFixed(5),
  ].join('%2C');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coords.lat}%2C${coords.lon}`;
}

/** Compact OpenStreetMap preview card centered on the selected coordinates. */
export default function LocationMapPreview({ coords, city }) {
  const mapEmbedUrl = buildOsmEmbedUrl(coords);
  if (!mapEmbedUrl) return null;

  const displayName = coords.label || city;
  return (
    <div className="mt-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200/80 bg-white/90 text-xs">
        <span className="font-semibold text-slate-900 truncate">
          📍 {displayName} ({coords.lat.toFixed(COORD_PRECISION_DISPLAY)},{' '}
          {coords.lon.toFixed(COORD_PRECISION_DISPLAY)})
        </span>
        <a
          href={`https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lon}#map=13/${coords.lat}/${coords.lon}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open map for ${displayName} in a new tab`}
          className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline shrink-0"
        >
          Open Map <span aria-hidden="true">↗</span>
        </a>
      </div>
      <iframe
        title={`Interactive map preview for ${displayName}`}
        src={mapEmbedUrl}
        className="w-full h-44 border-0 block"
        loading="lazy"
      />
    </div>
  );
}
