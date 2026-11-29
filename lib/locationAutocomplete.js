/**
 * Decide whether a city change should skip its one autocomplete fetch.
 * A stale selection is cleared when the city no longer matches the selected value.
 * @param {string|null} skippedCity City queued by a place selection.
 * @param {string} query Current city input.
 * @returns {{shouldSkip: boolean, nextSkippedCity: string|null}} Skip decision.
 */
export function consumeAutocompleteSkip(skippedCity, query) {
  if (!skippedCity) return { shouldSkip: false, nextSkippedCity: null };
  if (skippedCity === query) return { shouldSkip: true, nextSkippedCity: null };
  return { shouldSkip: false, nextSkippedCity: null };
}

/**
 * Calculate the next active autocomplete option index.
 * @param {number} currentIndex Current active option index.
 * @param {number} optionCount Number of available options.
 * @param {'ArrowDown'|'ArrowUp'} key Navigation key.
 * @returns {number} Next active option index.
 */
export function getNextAutocompleteIndex(currentIndex, optionCount, key) {
  if (optionCount <= 0) return -1;
  if (key === 'ArrowDown') return (currentIndex + 1) % optionCount;
  if (key === 'ArrowUp') return currentIndex <= 0 ? optionCount - 1 : currentIndex - 1;
  return currentIndex;
}
