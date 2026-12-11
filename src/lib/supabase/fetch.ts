/**
 * fetch with a time limit, so an unreachable database surfaces as an error
 * (and the page's error screen) instead of a page that never finishes loading.
 *
 * A timeout is reported as an AbortError: the Supabase client retries failed
 * reads, which is useful for a refused connection but would multiply the wait
 * on a server that has stopped answering.
 */
export function fetchWithTimeout(ms = 10_000): typeof fetch {
  return async (input, init) => {
    const timeout = AbortSignal.timeout(ms);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      return await fetch(input, { ...init, signal });
    } catch (error) {
      if (timeout.aborted) throw new DOMException(`Supabase did not respond within ${ms / 1000}s`, "AbortError");
      throw error;
    }
  };
}
