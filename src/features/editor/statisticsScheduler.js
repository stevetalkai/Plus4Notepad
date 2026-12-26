// Content, selection and cursor events can describe the same edit. Coalesce
// their full-document statistics, with at most one pending 80 ms refresh.
export function createStatisticsScheduler(refresh, { delay = 80, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let timer = null, disposed = false;
  return {
    request() {
      if (disposed || timer !== null) return;
      timer = setTimer(() => {
        timer = null;
        if (!disposed) refresh();
      }, delay);
    },
    dispose() {
      disposed = true;
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
  };
}
