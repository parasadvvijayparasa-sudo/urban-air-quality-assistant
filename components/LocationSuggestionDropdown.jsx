'use client';

import { Loader2, MapPin } from 'lucide-react';

/** Accessible listbox dropdown displaying geocoded village, town, and city suggestions. */
export default function LocationSuggestionDropdown({
  searchingPlaces,
  suggestions,
  activeIndex,
  onSelect,
}) {
  return (
    <div
      aria-busy={searchingPlaces}
      className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl border border-slate-200/80 bg-white shadow-lg overflow-hidden"
    >
      {searchingPlaces && suggestions.length === 0 ? (
        <div role="status" aria-live="polite" className="px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          Searching villages &amp; cities…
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
