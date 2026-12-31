import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { locate, timeline } from './timeline.js';

function measureLines(text, width, style) {
  const context = document.createElement('canvas').getContext('2d');
  context.font = (style.bold ? '700 ' : '400 ') + style.size + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
  const widths = new Map();
  return timeline(text, Math.max(100, width - 70), s => {
    if (!widths.has(s)) widths.set(s, context.measureText(s).width);
    return widths.get(s);
  }, style);
}

export function usePlayback(script, style) {
  const [width, resize] = useState(window.innerWidth);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const saved = useRef({ offset: script.offset ?? 0, ratio: 0 });
  const track = useMemo(() => measureLines(script.text, width, style),
    [width, script, style.size, style.bold, style.pace, style.pauses]);
  const { lines, duration } = track;
  const index = locate(lines, time);
  const cue = lines[index];
  const ratio = cue ? Math.max(0, Math.min(1, (time - cue.start) / cue.duration)) : 0;
  useLayoutEffect(() => {
    const { offset, ratio } = saved.current;
    const line = lines[locate(lines, offset, 'offset')];
    if (line) setTime(line.start + line.duration * ratio);
  }, [track]);
  useEffect(() => {
    saved.current = { offset: cue?.offset ?? 0, ratio };
  }, [cue, ratio]);
  useEffect(() => {
    const onResize = () => resize(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => {
    if (!script.key || !style.resume) return;
    const save = () => {
      try {
        const position = saved.current;
        const finished = position.offset === lines.at(-1)?.offset && position.ratio >= .999;
        localStorage.setItem(script.key, String(finished ? 0 : position.offset));
      } catch { /* private browsing or storage limit */ }
    };
    const interval = setInterval(save, 1500);
    window.addEventListener('pagehide', save);
    return () => { clearInterval(interval); save(); window.removeEventListener('pagehide', save); };
  }, [script, lines, style.resume]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const delta = (now - last) / 1000;
      last = now;
      setTime(value => Math.min(duration, value + delta));
    }, 33);
    return () => clearInterval(timer);
  }, [playing, duration]);
  useEffect(() => { if (time >= duration) setPlaying(false); }, [time, duration]);

  function toggle() {
    if (!playing && (time === 0 || time >= duration)) setTime(-style.countdown);
    if (playing && time < 0) setTime(0);
    setPlaying(!playing);
  }
  function step(n) {
    setTime(lines[Math.max(0, Math.min(index + n, lines.length - 1))]?.start ?? 0);
  }
  function restart() { setPlaying(false); setTime(0); }
  return { time, seek: setTime, index, lines, ratio, duration, playing, toggle, step, restart };
}
