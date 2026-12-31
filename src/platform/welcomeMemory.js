// Reduce the memory target once, after the untouched welcome screen settles.
// The first interaction restores the normal target for the rest of this visit.
const ACTIVITY = ['pointerdown', 'keydown', 'compositionstart', 'beforeinput', 'wheel', 'dragenter', 'pagehide'];

export function watchWelcomeMemory(target, setIdle) {
  let idle = false;
  const timer = target.setTimeout(() => {
    idle = true;
    setIdle(true);
  }, 4000);

  function resume() {
    target.clearTimeout(timer);
    for (const event of ACTIVITY) target.removeEventListener(event, resume, true);
    if (idle) {
      idle = false;
      setIdle(false);
    }
  }

  for (const event of ACTIVITY) target.addEventListener(event, resume, { capture: true, passive: true });
  return resume;
}
