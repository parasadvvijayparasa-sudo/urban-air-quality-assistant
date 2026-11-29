'use client';

import { useEffect, useState } from 'react';
import { SEARCH_DEBOUNCE_MS } from './constants.js';
import { consumeAutocompleteSkip } from './locationAutocomplete.js';

/**
 * Fetches debounced /api/geocode suggestions for the current city query
 * while aborting stale in-flight requests and honoring selection skips.
 */
export function useCitySuggestions(city, skipNextFetchRef) {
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
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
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
