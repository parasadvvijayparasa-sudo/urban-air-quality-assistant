/**
 * Standardized JSON fetch helper with consistent handling for network errors,
 * non-2xx HTTP status codes, malformed JSON payloads, and request abortion.
 */
export async function fetchJson(url, options = {}, fallbackError = 'Request failed.') {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error(fallbackError);
  }

  let data;
  try {
    data = await res.json();
  } catch {
    if (!res.ok) {
      throw new Error(fallbackError);
    }
    throw new Error('The service returned an invalid JSON response.');
  }

  if (!res.ok) {
    throw new Error(data?.error || fallbackError);
  }

  return data;
}

/**
 * Sends a JSON POST request through fetchJson with standard headers.
 */
export function postJson(url, payload, { signal, fallbackError = 'Request failed.' } = {}) {
  return fetchJson(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      ...(signal ? { signal } : {}),
    },
    fallbackError
  );
}
