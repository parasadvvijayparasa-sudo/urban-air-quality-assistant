'use client';

import { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  Users,
  Car,
  Wind,
  Sparkles,
  RefreshCw,
  Loader2,
  LocateFixed,
  ExternalLink,
} from 'lucide-react';
import { getAqiMeta } from '@/lib/aqi';

const HOUSEHOLD_PROFILES = [
  { value: 'Children at Home', subtitle: 'School kids or toddlers' },
  { value: 'Older Parents / Grandparents', subtitle: 'Age 60+' },
  { value: 'Breathing Issues / Asthma', subtitle: 'Allergy, cough, or asthma' },
  { value: 'Healthy Adults Only', subtitle: 'No kids or seniors' },
];
const COMMUTE_OPTIONS = ['Car', 'Bike / Scooter', 'Bus / Metro', 'Stay at Home'];

export default function SetupSection({
  city,
  onCityChange,
  coords,
  onSelectPlace,
  onUseMyLocation,
  gpsLoading,
  profile,
  onProfileChange,
  commute,
  onCommuteChange,
  aqi,
  onFetchLiveAqi,
  liveAqiLoading,
  liveAqiInfo,
  liveAqiError,
  onGeneratePlan,
  isGenerating,
}) {
  const aqiMeta = getAqiMeta(aqi);
  const [suggestions, setSuggestions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const skipNextFetchRef = useRef(false);
  const containerRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced (300ms) autocomplete search via /api/geocode with AbortController
  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const query = (city || '').trim();
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingPlaces(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        setSuggestions(Array.isArray(data?.results) ? data.results : []);
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingPlaces(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [city]);

  const handleChooseSuggestion = (place) => {
    skipNextFetchRef.current = true;
    setShowDropdown(false);
    setSuggestions([]);
    onSelectPlace(place);
  };

  // Build OpenStreetMap embed URL centered on selected coordinates
  const mapEmbedUrl =
    coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)
      ? (() => {
          const delta = 0.04;
          const bbox = [
            (coords.lon - delta).toFixed(5),
            (coords.lat - delta).toFixed(5),
            (coords.lon + delta).toFixed(5),
            (coords.lat + delta).toFixed(5),
          ].join('%2C');
          return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coords.lat}%2C${coords.lon}`;
        })()
      : null;

  return (
    <section
      className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm mb-6"
      aria-labelledby="setup-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700 mb-1">
            <Wind className="w-3.5 h-3.5" />
            <span>Step 1 · Your Home &amp; Location</span>
          </div>
          <h2 id="setup-heading" className="font-display text-xl font-bold text-sky-950">
            Tell us where you live and how you travel
          </h2>
        </div>

        {/* Color-Coded AQI Status Badge */}
        <div
          className={`inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl border-[1.5px] font-bold transition-colors ${aqiMeta.bgClass}`}
          role="status"
          aria-live="polite"
        >
          <span className={`w-3 h-3 rounded-full shrink-0 ${aqiMeta.dotClass}`} />
          <div>
            <div className="font-display text-lg leading-tight">AQI {aqi}</div>
            <div className="text-xs font-semibold opacity-90">{aqiMeta.label}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* City / Village / Area + Autocomplete + GPS + Live AQI */}
        <div className="md:col-span-2 flex flex-col gap-2" ref={containerRef}>
          <label
            htmlFor="city-input"
            className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-800" />
              Your Village, Town, or City
            </span>
            <span id="city-helper" className="text-xs font-medium text-slate-600">
              {liveAqiInfo
                ? `Live: ${liveAqiInfo.resolvedName}${
                    liveAqiInfo.pm25 != null ? ` · Fine Dust: ${liveAqiInfo.pm25}` : ''
                  }`
                : 'Type any village, town, or city to check live air'}
            </span>
          </label>

          <div className="relative flex flex-col sm:flex-row gap-2.5">
            <div className="relative w-full">
              <input
                id="city-input"
                type="text"
                role="combobox"
                aria-controls="location-suggestions-list"
                value={city}
                onFocus={() => setShowDropdown(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setShowDropdown(false);
                  } else if (e.key === 'Enter' && showDropdown && suggestions.length > 0) {
                    e.preventDefault();
                    handleChooseSuggestion(suggestions[0]);
                  }
                }}
                onChange={(e) => {
                  onCityChange(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="e.g., Sreeramnagar, Kulana, Jhajjar, Sonipat"
                aria-label="Your village, town, or city"
                aria-describedby={liveAqiError ? 'city-helper city-error' : 'city-helper'}
                aria-autocomplete="list"
                aria-expanded={showDropdown && (searchingPlaces || suggestions.length > 0)}
                autoComplete="off"
                className="w-full rounded-xl border-[1.5px] border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 transition"
              />

              {/* Live Autocomplete Dropdown */}
              {showDropdown && (searchingPlaces || suggestions.length > 0) && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl border border-slate-200/80 bg-white shadow-lg overflow-hidden">
                  {searchingPlaces && suggestions.length === 0 ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className="px-4 py-3 text-xs text-slate-600 flex items-center gap-2"
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Searching villages &amp; cities…
                    </div>
                  ) : (
                    <ul id="location-suggestions-list" role="listbox" aria-label="Location suggestions">
                      {suggestions.map((place, idx) => (
                        <li key={`${place.lat}-${place.lon}-${idx}`}>
                          <button
                            type="button"
                            onClick={() => handleChooseSuggestion(place)}
                            className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 focus-visible:outline-none focus-visible:bg-emerald-50 border-b last:border-b-0 border-slate-100 transition flex items-start gap-2.5"
                          >
                            <MapPin className="w-4 h-4 text-emerald-800 mt-0.5 shrink-0" aria-hidden="true" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {place.shortName}
                              </div>
                              <div className="text-xs text-slate-600 truncate">{place.label}</div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onUseMyLocation}
              disabled={gpsLoading || liveAqiLoading}
              aria-label="Use my current GPS location"
              className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap transition"
              title="Use your device GPS to detect your current village or city"
            >
              {gpsLoading ? (
                <span role="status" aria-live="polite" className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Locating…
                </span>
              ) : (
                <>
                  <LocateFixed className="w-4 h-4" aria-hidden="true" />
                  Use My Location
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onFetchLiveAqi}
              disabled={liveAqiLoading || gpsLoading}
              aria-label="Check live air quality for selected location"
              className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-slate-200/80 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap transition"
            >
              {liveAqiLoading ? (
                <span role="status" aria-live="polite" className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Fetching…
                </span>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  Check Live Air
                </>
              )}
            </button>
          </div>
          {liveAqiError && (
            <p id="city-error" role="alert" className="text-xs font-medium text-red-700">
              {liveAqiError}
            </p>
          )}

          {/* Compact Map Preview Card */}
          {mapEmbedUrl && (
            <div className="mt-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200/80 bg-white/90 text-xs">
                <span className="font-semibold text-slate-900 truncate">
                  📍 {coords.label || city} ({coords.lat.toFixed(4)}, {coords.lon.toFixed(4)})
                </span>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lon}#map=13/${coords.lat}/${coords.lon}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline shrink-0"
                >
                  Open Map <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <iframe
                title={`Map preview for ${coords.label || city}`}
                src={mapEmbedUrl}
                className="w-full h-44 border-0 block"
                loading="lazy"
              />
            </div>
          )}
        </div>

        {/* Household Profile */}
        <div className="flex flex-col gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Users className="w-4 h-4 text-emerald-800" />
            Who Lives With You?
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="Household Profile">
            {HOUSEHOLD_PROFILES.map((item) => {
              const isSelected = profile === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onProfileChange(item.value)}
                  className={`text-left px-3.5 py-2.5 rounded-xl border-[1.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 transition ${
                    isSelected
                      ? 'bg-emerald-800 border-emerald-800 text-white shadow-sm'
                      : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:border-emerald-700 hover:text-emerald-900'
                  }`}
                >
                  <div className="text-sm font-semibold leading-tight">{item.value}</div>
                  <div
                    className={`text-xs mt-0.5 ${
                      isSelected ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Daily Commute */}
        <div className="flex flex-col gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Car className="w-4 h-4 text-emerald-800" />
            How Do You Travel?
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Daily Commute">
            {COMMUTE_OPTIONS.map((item) => {
              const isSelected = commute === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onCommuteChange(item)}
                  className={`px-3.5 py-2 rounded-xl border-[1.5px] text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 transition ${
                    isSelected
                      ? 'bg-emerald-800 border-emerald-800 text-white shadow-sm'
                      : 'bg-slate-50/70 border-slate-200/80 text-slate-600 hover:border-emerald-700 hover:text-emerald-900'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-200/80 flex flex-col items-center gap-4 text-center">
        <p className="text-sm text-slate-600">
          <strong className="text-emerald-900">Quick Tip:</strong> {aqiMeta.advice}
        </p>

        <button
          type="button"
          onClick={onGeneratePlan}
          disabled={isGenerating}
          aria-label="Start journey and generate personalized daily air plan"
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 border border-amber-300/40 px-7 py-3 text-sm font-extrabold text-amber-300 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-70 transition"
        >
          {isGenerating ? (
            <span role="status" aria-live="polite" className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Making Your Plan…
            </span>
          ) : (
            <>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Start Journey
            </>
          )}
        </button>
      </div>
    </section>
  );
}
