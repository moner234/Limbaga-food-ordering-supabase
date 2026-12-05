import { useEffect, useState } from 'react';

/** Load data when the page opens (and again whenever `deps` change or reload() is called). */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let stale = false;
    setState((s) => ({ ...s, loading: true, error: '' }));
    fn()
      .then((data) => !stale && setState({ data, error: '', loading: false }))
      .catch((e) => !stale && setState({ data: null, error: e.message, loading: false }));
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Re-run `fn` every `ms` milliseconds while the page is open. */
export function useInterval(fn, ms) {
  useEffect(() => {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms]);
}
