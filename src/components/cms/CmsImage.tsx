'use client';
import * as React from 'react';
import type { MediaBlock } from './CmsProvider';
import staticImageAssets from '@/lib/static-image-assets.json';

/** Cover a responsive frame with the saved rectangle of the original image. */
export function CmsImage({ src, alt, title, crop, focal = { x: 50, y: 50 }, className, srcSet, mobileSrc, mobileSrcSet, mobileCrop, mobileFocal, filter, dimensions, mobileDimensions, imageStyle, overlay = 0, rotation = 0, mobileRotation = 0, adjustmentsBaked = false, mobileAdjustmentsBaked = false, sizes = '100vw', priority = false, optimizeStatic = false }: {
  src: string; alt: string; title?: string; crop?: MediaBlock['crop_data'];
  focal?: { x: number; y: number }; className?: string;
  srcSet?: string | null; mobileSrc?: string | null; mobileSrcSet?: string | null;
  mobileCrop?: MediaBlock['crop_data']; mobileFocal?: {x:number;y:number} | null; filter?: string;
  dimensions?: {width: number; height: number} | null; mobileDimensions?: {width: number; height: number} | null;
  imageStyle?: MediaBlock['image_style']; overlay?: number; rotation?: number; mobileRotation?: number;
  adjustmentsBaked?: boolean; mobileAdjustmentsBaked?: boolean; sizes?: string; priority?: boolean; optimizeStatic?: boolean;
}) {
  const frame = React.useRef<HTMLSpanElement>(null);
  const image = React.useRef<HTMLImageElement>(null);
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  const [natural, setNatural] = React.useState({ width: 0, height: 0 });
  const [mobile, setMobile] = React.useState(false);
  const responsive = !!(mobileSrc || mobileCrop || mobileFocal || mobileRotation || imageStyle?.alignment);
  React.useEffect(() => {
    if (!responsive) return;
    const query = window.matchMedia('(max-width: 767px)');
    const sync = () => setMobile(query.matches);
    sync(); query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, [responsive]);
  if (mobile) { rotation = mobileSrc ? mobileRotation : rotation; crop = mobileCrop ?? (mobileSrc ? null : crop); focal = mobileFocal ?? focal; if (mobileSrc) dimensions = mobileDimensions; }
  if (!mobile && imageStyle?.alignment) focal = { x: imageStyle.alignment === 'left' ? 0 : imageStyle.alignment === 'right' ? 100 : 50, y: focal.y };
  const baked = mobile && mobileSrc ? mobileAdjustmentsBaked : adjustmentsBaked;
  if (baked) { crop = null; rotation = 0; }
  const adjusted = imageStyle && [imageStyle.brightness, imageStyle.contrast, imageStyle.saturation].some(value => value != null && value !== 100);
  const imageFilter = baked ? undefined : filter ?? (adjusted ? `brightness(${imageStyle.brightness ?? 100}%) contrast(${imageStyle.contrast ?? 100}%) saturate(${imageStyle.saturation ?? 100}%)` : undefined);
  if (crop && crop.unit !== 'percent' && dimensions?.width && dimensions?.height) {
    crop = {x: crop.x / dimensions.width * 100, y: crop.y / dimensions.height * 100,
      width: crop.width / dimensions.width * 100, height: crop.height / dimensions.height * 100, unit:'percent'};
  }
  const geometry = !!(rotation || (crop && crop.width > 0 && crop.height > 0));
  React.useEffect(() => {
    if (!geometry || !frame.current) return;
    // Cached images may already have loaded before hydration installs onLoad.
    if (image.current?.complete && image.current.naturalWidth) setNatural({width:image.current.naturalWidth,height:image.current.naturalHeight});
    const observer = new ResizeObserver(([entry]) => setSize(previous => previous.width === entry.contentRect.width && previous.height === entry.contentRect.height ? previous : {width:entry.contentRect.width,height:entry.contentRect.height}));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [geometry, src, mobileSrc, mobile]);
  const swapped = rotation % 180 !== 0;
  const rotated = swapped ? {width:natural.height, height:natural.width} : natural;
  let style: React.CSSProperties = { objectPosition: `${focal.x}% ${focal.y}%` };
  if (crop && crop.width > 0 && crop.height > 0 && natural.width && size.width) {
    const dx = crop.unit === 'percent' ? rotated.width / 100 : 1;
    const dy = crop.unit === 'percent' ? rotated.height / 100 : 1;
    const width = crop.width * dx, height = crop.height * dy;
    const scale = Math.max(size.width / width, size.height / height);
    style = { position: 'absolute', maxWidth: 'none', objectFit: 'fill',
      width: rotated.width * scale, height: rotated.height * scale,
      left: -crop.x * dx * scale + (size.width - width * scale) * focal.x / 100,
      top: -crop.y * dy * scale + (size.height - height * scale) * focal.y / 100 };
  }
  if (rotation && natural.width && size.width) {
    const scale = Math.max(size.width / rotated.width, size.height / rotated.height);
    const virtualWidth = typeof style.width === 'number' ? style.width : rotated.width * scale;
    const virtualHeight = typeof style.height === 'number' ? style.height : rotated.height * scale;
    const left = typeof style.left === 'number' ? style.left : (size.width - virtualWidth) * focal.x / 100;
    const top = typeof style.top === 'number' ? style.top : (size.height - virtualHeight) * focal.y / 100;
    const width = swapped ? virtualHeight : virtualWidth, height = swapped ? virtualWidth : virtualHeight;
    style = {position:'absolute', maxWidth:'none', objectFit:'fill', width, height,
      left:left + (virtualWidth - width)/2, top:top + (virtualHeight - height)/2, transform:'rotate(' + rotation + 'deg)'};
  }
  // Only known static, uncropped fallback assets use these lossless-geometry
  // alternatives. Explicit CMS variants/crops and uploaded images keep their URLs.
  const asset = optimizeStatic && !srcSet && !mobileSrc && !geometry ? (staticImageAssets as Record<string, {webp?:string;avif?:string;webpSrcSet?:string;avifSrcSet?:string}>)[src] : undefined;
  return <span ref={frame} className="relative block h-full w-full overflow-hidden">
    <picture>
    {mobileSrc && <source media="(max-width: 767px)" srcSet={mobileSrcSet || mobileSrc} sizes={sizes} />}
    {asset?.avif && <source media="(min-width: 768px)" type="image/avif" srcSet={asset.avifSrcSet ?? asset.avif} sizes={sizes || "100vw"} />}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={image} key={src + (mobileSrc ?? '')} src={asset?.webp ?? src} srcSet={srcSet || asset?.webpSrcSet || undefined} sizes={sizes || (asset ? "100vw" : undefined)} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" alt={alt} title={title} className={className ?? 'h-full w-full object-cover'} style={{...style, filter: imageFilter}}
      onLoad={geometry ? (event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight }) : undefined} />
    </picture>
    {imageStyle?.gradient && imageStyle.gradient !== 'none' && <span aria-hidden className="pointer-events-none absolute inset-0"
      style={{background: `linear-gradient(to ${imageStyle.gradient}, rgba(8,19,38,${imageStyle.gradient_start ?? .9}), rgba(8,19,38,${imageStyle.gradient_middle ?? ((imageStyle.gradient_start ?? .9) + (imageStyle.gradient_end ?? .35)) / 2}), rgba(8,19,38,${imageStyle.gradient_end ?? .35}))`}} />}
    {overlay > 0 && <span aria-hidden className="pointer-events-none absolute inset-0" style={{backgroundColor: `rgba(8, 19, 38, ${overlay})`}} />}
  </span>;
}
