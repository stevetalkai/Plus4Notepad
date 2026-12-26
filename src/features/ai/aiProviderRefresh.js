// Refresh suggestions once the native build deadline passes. Long delays are
// split because browser timers clamp intervals above a signed 32-bit integer.
export function scheduleProviderRefresh(deadline, refresh, {
  now = Date.now, schedule = setTimeout, cancel = clearTimeout,
} = {}) {
  if (!Number.isFinite(deadline)) return () => {};
  let timer, disposed = false;
  const tick = () => {
    if (disposed) return;
    const remaining = deadline - now();
    if (remaining <= 0) { refresh(); return; }
    timer = schedule(tick, Math.min(remaining + 50, 2_147_483_647));
  };
  timer = schedule(tick, Math.max(0, Math.min(deadline - now() + 50, 2_147_483_647)));
  return () => { disposed = true; cancel(timer); };
}

export function guideProviders(providers, knownProviders) {
  if (!knownProviders) return providers;
  const allowed = new Set(knownProviders.map(provider => provider.id.toLowerCase()));
  return providers.filter(provider => allowed.has(provider.id));
}
