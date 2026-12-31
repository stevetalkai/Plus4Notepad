import { useLayoutEffect, useRef } from 'react';
import './toolbarLayout.css';

// Match main's WrappingHStack: each control, pinned script and separator takes
// its own place in the flow instead of moving an entire group to the next row.
export function ToolbarLayout({ label, children }) {
  const root = useRef(null);
  useLayoutEffect(() => {
    const toolbar = root.current, view = toolbar.ownerDocument.defaultView;
    let frame = null;
    const measure = () => {
      const available = toolbar.clientWidth;
      const density = available < 640 ? 'icons' : available < 1300 ? 'compact' : 'regular';
      if (toolbar.dataset.density !== density) toolbar.dataset.density = density;
    };
    const position = () => {
      frame = null;
      const width = toolbar.ownerDocument.documentElement.clientWidth;
      for (const popup of toolbar.querySelectorAll('.app-popover[open] > .popover-content, .compact-toolbar-tip')) {
        // A button can wrap to either edge. Keep its menu in the window while
        // retaining that menu's normal alignment and vertical position.
        popup.style.transform = '';
        const bounds = popup.getBoundingClientRect();
        if (!bounds.width) continue;
        const offset = Math.max(12 - bounds.left, Math.min(0, width - 12 - bounds.right));
        if (offset) popup.style.transform = `translateX(${offset}px)`;
      }
    };
    const request = () => { if (frame === null) frame = view.requestAnimationFrame(position); };
    // Set the density before paint. Popup placement runs after the new
    // rows settle, and must not reserve a fixed height above the tab strip.
    const resize = new view.ResizeObserver(() => { measure(); request(); });
    resize.observe(toolbar);
    const changes = new view.MutationObserver(request);
    changes.observe(toolbar, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    view.addEventListener('resize', request);
    measure();
    position();
    return () => {
      resize.disconnect(); changes.disconnect(); view.removeEventListener('resize', request);
      if (frame !== null) view.cancelAnimationFrame(frame);
    };
  }, []);
  return <div ref={root} className="toolbar" role="toolbar" aria-label={label}>{children}</div>;
}
