'use client';

import { useLayoutEffect, useState, useSyncExternalStore, type RefObject } from 'react';
import type { YardCameraState, YardProjection } from './yardViewport';
import { layoutYardLabels, type YardLabel } from './yardLabels';

/** Only this overlay subscribes to zoom/pan; the fleet scene does not rerender. */
export function YardBoatLabels({ candidates, camera, projection, scene }: {
  candidates: YardLabel[]; camera: YardCameraState; projection: YardProjection; scene: RefObject<SVGSVGElement>;
}) {
  const view = useSyncExternalStore(camera.subscribe, camera.getSnapshot, camera.getServerSnapshot);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const svg = scene.current;
    if (!svg) return;
    const update = () => setSize({ width: svg.clientWidth, height: svg.clientHeight });
    const observer = new ResizeObserver(update);
    observer.observe(svg); update();
    return () => observer.disconnect();
  }, [scene]);
  const labels = layoutYardLabels(candidates.map(candidate => ({ ...candidate,
    x: (candidate.x * view.scale + view.x) * projection.pixelsPerMeter + projection.x,
    y: (candidate.y * view.scale + view.y) * projection.pixelsPerMeter + projection.y,
  })), size.width, size.height);
  return <div aria-hidden="true" className="pointer-events-none absolute inset-0" data-yard-label-layer>
    {labels.map(label => <span key={label.id} data-yard-boat-label data-boat-id={label.id}
      className="absolute whitespace-nowrap rounded border border-white/20 bg-slate-950/90 px-2 py-1 font-mono text-white shadow-sm"
      style={{ left: label.x, top: label.y, transform: 'translate(-50%, -100%)', fontSize: 12, lineHeight: '14px',
        borderColor: label.priority ? '#93c5fd' : undefined }}>{label.text}</span>)}
  </div>;
}
