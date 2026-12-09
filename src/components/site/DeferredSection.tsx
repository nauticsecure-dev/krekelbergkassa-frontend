'use client';
import {useDeferredValue, type ReactNode} from 'react';

/** Defer client updates while keeping lower sections in the initial server HTML.
 * Empty streaming fallbacks require JavaScript to reveal their content. */
export function DeferredSection({children}: {children:()=>ReactNode}) {
  const render = useDeferredValue(children);
  return <SectionBody render={render} />;
}
function SectionBody({render}: {render:()=>ReactNode}) {return render();}
