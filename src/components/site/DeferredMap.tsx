'use client';
import {useEffect, useRef, useState} from 'react';

/** Browser loading=lazy can start maps thousands of pixels below the viewport. */
export function DeferredMap({src}: {src:string}) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible,setVisible] = useState(false);
  useEffect(() => {
    if (!frame.current) return;
    if (!('IntersectionObserver' in window)) {setVisible(true);return;}
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {setVisible(true);observer.disconnect();}
    }, {rootMargin:'150px'});
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={frame} data-deferred-map className="h-full min-h-[420px] w-full bg-sand-100">
    {visible && <iframe title="Google Maps · Krekelberg Nautic" src={src} className="h-full min-h-[420px] w-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />}
  </div>;
}
