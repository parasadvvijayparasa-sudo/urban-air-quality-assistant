'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, MapPin, RefreshCw } from 'lucide-react';
import { SEARCH_DEBOUNCE_MS } from '@/lib/constants';
import { consumeAutocompleteSkip, getNextAutocompleteIndex } from '@/lib/locationAutocomplete';
import LocationMapPreview from './LocationMapPreview';

function useCitySuggestions(city, skipNextFetchRef) {
  const [suggestions, setSuggestions] = useState([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const query = (city || '').trim();
    const skipDecision = consumeAutocompleteSkip(skipNextFetchRef.current, query);
    skipNextFetchRef.current = skipDecision.nextSkippedCity;
    if (skipDecision.shouldSkip) {
      setSearchingPlaces(false);
      return;
    }
    if (query.length < 2) {
      setSuggestions([]);
      setActiveIndex(-1);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingPlaces(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        const data = await res.json();
        setSuggestions(Array.isArray(data?.results) ? data.results : []);
        setActiveIndex(-1);
      } catch (err) {
        if (err?.name !== 'AbortError') setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setSearchingPlaces(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [city, skipNextFetchRef]);

  return { suggestions, setSuggestions, searchingPlaces, activeIndex, setActiveIndex };
}

function formatLiveAqiHelper(liveAqiInfo) {
  if (!liveAqiInfo) return 'Type any village, town, or city to check live air';
  const dust = liveAqiInfo.pm25 != null ? ` · Fine Dust: ${liveAqiInfo.pm25}` : '';
  return `Live: ${liveAqiInfo.resolvedName}${dust}`;
}

function SuggestionDropdown({ searchingPlaces, suggestions, activeIndex, onSelect }) {
  return (
    <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl border border-slate-200/80 bg-white shadow-lg overflow-hidden">
      {searchingPlaces && suggestions.length === 0 ? (
        <div role="status" aria-live="polite" className="px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />Searching villages &amp; cities…
        </div>
      ) : (
        <ul id="location-suggestions-list" role="listbox" aria-label="Location suggestions">
          {suggestions.map((place, index) => (
            <li role="none" key={`${place.lat}-${place.lon}-${place.shortName}`}>
              <button
                id={`location-suggestion-${index}`}
                type="button"
                role="option"
                aria-selected={activeIndex === index}
                onClick={() => onSelect(place)}
                className={`w-full text-left px-4 py-2.5 hover:bg-emerald-50 border-b last:border-b-0 border-slate-100 transition flex items-start gap-2.5 ${activeIndex === index ? 'bg-emerald-50' : ''}`}
              >
                <MapPin className="w-4 h-4 text-emerald-800 mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{place.shortName}</div>
                  <div className="text-xs text-slate-600 truncate">{place.label}</div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LocationActionButtons({ gpsLoading, liveAqiLoading, onUseMyLocation, onFetchLiveAqi }) {
  return (
    <>
      <button
        type="button"
        onClick={onUseMyLocation}
        disabled={gpsLoading || liveAqiLoading}
        aria-label="Use my current GPS location"
        className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap transition"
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
    </>
  );
}

export default function LocationAutocomplete({
  city,
  onCityChange,
  coords,
  onSelectPlace,
  onUseMyLocation,
  gpsLoading,
  onFetchLiveAqi,
  liveAqiLoading,
  liveAqiInfo,
  liveAqiError,
}) {
  const [showDropdown, setShowDropdown] = useState(false);
  const skipNextFetchRef = useRef(null);
  const containerRef = useRef(null);
  const { suggestions, setSuggestions, searchingPlaces, activeIndex, setActiveIndex } =
    useCitySuggestions(city, skipNextFetchRef);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setShowDropdown(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const chooseSuggestion = (place) => {
    const selectedCity = place.shortName || place.label || '';
    skipNextFetchRef.current =
      (city || '').trim() === selectedCity.trim() ? null : selectedCity;
    setShowDropdown(false);
    setActiveIndex(-1);
    setSuggestions([]);
    onSelectPlace(place);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setShowDropdown(false);
      setActiveIndex(-1);
      return;
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestions.length > 0) {
      event.preventDefault();
      setShowDropdown(true);
      setActiveIndex((index) => getNextAutocompleteIndex(index, suggestions.length, event.key));
      return;
    }
    const targetSuggestion = suggestions[activeIndex >= 0 ? activeIndex : 0];
    if (event.key === 'Enter' && showDropdown && targetSuggestion) {
      event.preventDefault();
      chooseSuggestion(targetSuggestion);
    }
  };

  return (
    <div className="md:col-span-2 flex flex-col gap-2" ref={containerRef}>
      <label htmlFor="city-input" className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-900">
        <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4 text-emerald-800" />Your Village, Town, or City</span>
        <span id="city-helper" className="text-xs font-medium text-slate-600">
          {formatLiveAqiHelper(liveAqiInfo)}
        </span>
      </label>
      <div className="relative flex flex-col sm:flex-row gap-2.5">
        <div className="relative w-full">
          <input
            id="city-input"
            type="text"
            role="combobox"
            aria-controls="location-suggestions-list"
            aria-activedescendant={activeIndex >= 0 ? `location-suggestion-${activeIndex}` : undefined}
            value={city}
            onFocus={() => setShowDropdown(true)}
            onKeyDown={handleKeyDown}
            onChange={(event) => {
              onCityChange(event.target.value);
              setShowDropdown(true);
              setActiveIndex(-1);
            }}
            placeholder="e.g., Sreeramnagar, Kulana, Jhajjar, Sonipat"
            aria-label="Your village, town, or city"
            aria-describedby={liveAqiError ? 'city-helper city-error' : 'city-helper'}
            aria-autocomplete="list"
            aria-expanded={showDropdown && (searchingPlaces || suggestions.length > 0)}
            autoComplete="off"
            className="w-full rounded-xl border-[1.5px] border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 transition"
          />
          {showDropdown && (searchingPlaces || suggestions.length > 0) && (
            <SuggestionDropdown
              searchingPlaces={searchingPlaces}
              suggestions={suggestions}
              activeIndex={activeIndex}
              onSelect={chooseSuggestion}
            />
          )}
        </div>
        <LocationActionButtons
          gpsLoading={gpsLoading}
          liveAqiLoading={liveAqiLoading}
          onUseMyLocation={onUseMyLocation}
          onFetchLiveAqi={onFetchLiveAqi}
        />
      </div>
      {liveAqiError && <p id="city-error" role="alert" className="text-xs font-medium text-red-700">{liveAqiError}</p>}
      <LocationMapPreview coords={coords} city={city} />
    </div>
  );
}
