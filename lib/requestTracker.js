/**
 * Tracks overlapping async operations so stale responses never overwrite newer state
 * and superseded requests are aborted when an AbortController is supported.
 */
export function createRequestTracker() {
  let latestId = 0;
  let activeController = null;

  return {
    begin() {
      latestId += 1;
      const id = latestId;
      if (activeController) {
        activeController.abort();
      }
      activeController = typeof AbortController !== 'undefined' ? new AbortController() : null;
      return {
        id,
        signal: activeController?.signal,
        isCurrent: () => id === latestId,
      };
    },
    currentId() {
      return latestId;
    },
    isCurrent(id) {
      return id === latestId;
    },
    reset() {
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
    },
  };
}
