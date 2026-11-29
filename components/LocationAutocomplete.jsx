'use client';

import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { formatLiveAqiHelper, getNextAutocompleteIndex } from '@/lib/locationAutocomplete';
import { useCitySuggestions } from '@/lib/useCitySuggestions';
import LocationActionButtons from './LocationActionButtons';
import LocationMapPreview from './LocationMapPreview';
import LocationSuggestionDropdown from './LocationSuggestionDropdown';

function createAutocompleteKeyHandler({
  suggestions,
  activeIndex,
  showDropdown,
  setShowDropdown,
  setActiveIndex,
  chooseSuggestion,
}) {
  return (event) => {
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
}

function useDismissOnOutsideClick(containerRef, setOpen) {
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [containerRef, setOpen]);
}

function LocationLabel({ liveAqiInfo }) {
  return (
    <label
      htmlFor="city-input"
      className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-900"
    >
      <span className="inline-flex items-center gap-1.5">
        <MapPin className="w-4 h-4 text-emerald-800" aria-hidden="true" />
        Your Village, Town, or City
      </span>
      <span id="city-helper" className="text-xs font-medium text-slate-600">
        {formatLiveAqiHelper(liveAqiInfo)}
      </span>
    </label>
  );
}

/** Location combobox with geocoded suggestions, keyboard navigation, GPS, and map preview. */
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

  useDismissOnOutsideClick(containerRef, setShowDropdown);

  const chooseSuggestion = (place) => {
    const selectedCity = place.shortName || place.label || '';
    skipNextFetchRef.current =
      (city || '').trim() === selectedCity.trim() ? null : selectedCity;
    setShowDropdown(false);
    setActiveIndex(-1);
    setSuggestions([]);
    onSelectPlace(place);
  };

  const handleKeyDown = createAutocompleteKeyHandler({
    suggestions,
    activeIndex,
    showDropdown,
    setShowDropdown,
    setActiveIndex,
    chooseSuggestion,
  });

  const isExpanded = showDropdown && (searchingPlaces || suggestions.length > 0);

  return (
    <div className="md:col-span-2 flex flex-col gap-2" ref={containerRef}>
      <LocationLabel liveAqiInfo={liveAqiInfo} />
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
            aria-expanded={isExpanded}
            autoComplete="off"
            className="w-full rounded-xl border-[1.5px] border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 transition"
          />
          {isExpanded && (
            <LocationSuggestionDropdown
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
      {liveAqiError && (
        <p id="city-error" role="alert" className="text-xs font-medium text-red-700">
          {liveAqiError}
        </p>
      )}
      <LocationMapPreview coords={coords} city={city} />
    </div>
  );
}
