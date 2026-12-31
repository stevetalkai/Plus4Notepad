import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, GripVertical, MousePointer2, Pause, Play, RotateCcw, Settings2, X } from 'lucide-react';
import { t } from '../../i18n/zh-Hans.js';
import { clock, defaults, loadStyle } from './timeline.js';
import { panel, receiveScript, snapEdges } from './bridge.js';
import { KeySettings, useKeys } from './KeySettings.jsx';
import { usePlayback } from './playback.js';
import './prompter.css';

const label = name => t(`app.prompter_${name}`);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const close = () => panel.close();

export function Prompter() {
  const [script, show] = useState(null);
  const [locked, lock] = useState(false);
  useEffect(() => receiveScript(show, () => lock(false)), []);
  return script && <Player key={script.id} script={script} locked={locked} lock={lock} />;
}

function Icon({ action, onClick, children }) {
  return <button type="button" title={label(action)} aria-label={label(action)} onClick={onClick}>{children}</button>;
}

function Player({ script, locked, lock }) {
  const [style, update] = useState(loadStyle);
  const [settings, configure] = useState(false);
  const change = patch => update(previous => ({ ...previous, ...patch }));
  const p = usePlayback(script, style);
  const speed = step => change({ pace: clamp(style.pace + step, 60, 600) });
  const toggleLock = async () => {
    await panel.setIgnoreCursorEvents(!locked);
    lock(!locked);
  };
  const shortcuts = useKeys(p, toggleLock);
  useEffect(() => {
    try { localStorage.setItem('prompter.style.v1', JSON.stringify(style)); } catch { /* session only */ }
  }, [style]);
  useEffect(() => style.snap ? snapEdges() : undefined, [style.snap]);
  useEffect(() => {
    const key = e => {
      if (e.key === 'Escape') { settings ? configure(false) : close(); return; }
      if (e.target.matches('input, select') || settings || e.ctrlKey || e.altKey || e.metaKey) return;
      const actions = { ' ': p.toggle, ArrowLeft: () => p.step(-1), ArrowRight: () => p.step(1),
        ArrowUp: () => speed(10), ArrowDown: () => speed(-10), Home: p.restart };
      if (Object.hasOwn(actions, e.key)) { e.preventDefault(); actions[e.key](); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const lineHeight = Math.ceil(style.size * 1.46);
  const scrolling = style.mode === 'scroll';
  const from = Math.max(0, p.index - (scrolling ? 12 : 0));
  const rows = style.mode === 'lyrics' ? 1 : 2;
  const to = p.index + (scrolling ? 13 : rows);
  return <main className={'prompt ' + (locked || style.pure ? 'prompt-pure' : '') + (locked ? ' locked' : '')}
    style={{ '--prompt-ink': style.ink, '--prompt-paper': style.paper, '--prompt-opacity': style.opacity,
      '--prompt-size': style.size + 'px', '--prompt-weight': style.bold ? 700 : 400 }}>
    <header>
      <span className="prompt-grip" onMouseDown={e => { if (!e.button) panel.startDragging(); }}>
        <GripVertical size={15} />{label('title')}
      </span>
      <select value={style.mode} aria-label={label('appearance')} onChange={e => change({ mode: e.target.value })}>
        {['lyrics', 'speech', 'scroll'].map(id => <option value={id} key={id}>{label(id)}</option>)}
      </select>
      <Icon action="appearance" onClick={() => configure(!settings)}><Settings2 /></Icon>
      <Icon action={locked ? 'unlock' : 'lock'} onClick={toggleLock}><MousePointer2 /></Icon>
      <Icon action="close" onClick={close}><X /></Icon>
    </header>
    <div className="prompt-display" title={label('wheel')}
      onMouseDown={e => { if (!e.button) panel.startDragging(); }}
      onWheel={e => { const dir = Math.sign(e.deltaY); e.altKey ? speed(-dir * 10) : p.step(dir); }}>
      {p.time < 0 ? <b>{Math.ceil(-p.time)}</b> :
        p.lines.slice(from, to).map((line, i) => {
          const delta = i + from - p.index;
          const shift = scrolling ? delta - p.ratio * Number(p.index < p.lines.length - 1) : delta - (rows - 1) / 2;
          return <div key={line.offset} style={{ transform: 'translateY(' + (lineHeight * shift) + 'px)',
            opacity: delta === 0 ? 1 : .45 }}>{line.text}</div>;
        })}
    </div>
    <footer>
      <Icon action="restart" onClick={p.restart}><RotateCcw /></Icon>
      <Icon action="previous" onClick={() => p.step(-1)}><ChevronLeft /></Icon>
      <Icon action={p.playing ? 'pause' : 'play'} onClick={p.toggle}>{p.playing ? <Pause /> : <Play />}</Icon>
      <Icon action="next" onClick={() => p.step(1)}><ChevronRight /></Icon>
      <input type="range" aria-label={label('seek')} min={0} max={p.duration} step=".01" value={Math.max(0, p.time)}
        onChange={e => p.seek(Number(e.target.value))} />
      <span title={label('estimate')}>{clock(Math.max(0, p.time))} / {clock(p.duration)}</span>
      <button title={label('pace')} onClick={() => configure(true)}>{style.pace}</button>
    </footer>
    {settings && <Settings shortcuts={shortcuts} style={style} change={change} done={() => configure(false)} />}
    <i className="prompt-resize" onMouseDown={() => panel.startResizeDragging('SouthEast')} />
  </main>;
}

function Settings({ style, change, done, shortcuts }) {
  return <section className="prompt-settings">
    <header><strong>{label('appearance')}</strong><button onClick={() => change(defaults)}>{label('reset')}</button>
      <Icon action="close" onClick={done}><X /></Icon></header>
    <div className="prompt-options">
      {['pace', 'size', 'opacity'].map((key, i) => <label key={key}>{label(key)}
        <input type="range" min={[60, 16, 0][i]} max={[600, 54, 1][i]} step={[10, 1, .01][i]}
          value={style[key]} onChange={e => change({ [key]: Number(e.target.value) })} />
        {style[key]}
      </label>)}
      <label>{label('countdown')}<select value={style.countdown} onChange={e => change({ countdown: Number(e.target.value) })}>
        {[0, 3, 5].map(seconds => <option key={seconds} value={seconds}>{seconds ? t('app.prompter_seconds', { seconds }) : label('off')}</option>)}
      </select></label>
      <label>{label('background')}<input type="color" value={style.paper} onChange={e => change({ paper: e.target.value })} /></label>
      <label>Aa<input type="color" value={style.ink} onChange={e => change({ ink: e.target.value })} />
        <input type="checkbox" checked={style.bold} onChange={e => change({ bold: e.target.checked })} /><b>B</b></label>
      {['pauses', 'resume', 'snap', 'pure'].map(key => <label key={key}><input type="checkbox"
        checked={style[key]} onChange={e => change({ [key]: e.target.checked })} />{label(key)}</label>)}
    </div>
    <KeySettings {...shortcuts} />
    <small>{label('space')} · {label('toggle')}　 ←/→ · {label('previous')} / {label('next')}　 ↑/↓ · {label('pace')}</small>
  </section>;
}
