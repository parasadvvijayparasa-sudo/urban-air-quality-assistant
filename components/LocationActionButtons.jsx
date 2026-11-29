'use client';

import { Loader2, LocateFixed, RefreshCw } from 'lucide-react';

function ActionButton({ onClick, disabled, ariaLabel, loading, loadingLabel, icon: Icon, label, variantClass }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-slate-200/80 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap transition ${variantClass}`}
    >
      {loading ? (
        <span role="status" aria-live="polite" className="inline-flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          {loadingLabel}
        </span>
      ) : (
        <>
          <Icon className="w-4 h-4" aria-hidden="true" />
          {label}
        </>
      )}
    </button>
  );
}

/** GPS and live AQI lookup action buttons for the location input row. */
export default function LocationActionButtons({
  gpsLoading,
  liveAqiLoading,
  onUseMyLocation,
  onFetchLiveAqi,
}) {
  const busy = gpsLoading || liveAqiLoading;
  return (
    <>
      <ActionButton
        onClick={onUseMyLocation}
        disabled={busy}
        ariaLabel="Use my current GPS location"
        loading={gpsLoading}
        loadingLabel="Locating…"
        icon={LocateFixed}
        label="Use My Location"
        variantClass="bg-white hover:bg-emerald-50"
      />
      <ActionButton
        onClick={onFetchLiveAqi}
        disabled={busy}
        ariaLabel="Check live air quality for selected location"
        loading={liveAqiLoading}
        loadingLabel="Fetching…"
        icon={RefreshCw}
        label="Check Live Air"
        variantClass="bg-emerald-50 hover:bg-emerald-100"
      />
    </>
  );
}
