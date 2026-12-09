<?php
// Responsive static fallbacks only. CMS uploads and full-size originals are unchanged.
$root = dirname(__DIR__);
$path = $root.'/src/lib/static-image-assets.json';
$manifest = json_decode(file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
foreach ($manifest as $source => &$entry) {
    $image = imagecreatefromwebp($root.'/public'.$source);
    $sets = [];
    foreach (['webp', 'avif'] as $format) {
        $items = [];
        foreach ([480, 768] as $width) {
            if ($width >= $entry['width']) continue;
            $height = (int) round($entry['height'] * $width / $entry['width']);
            $resized = imagescale($image, $width, $height, IMG_BICUBIC_FIXED);
            $url = '/img/krek/optimized/'.pathinfo($source, PATHINFO_FILENAME).'-'.$width.'.'.$format;
            $file = $root.'/public'.$url;
            $ok = $format === 'webp' ? imagewebp($resized, $file, 76) : imageavif($resized, $file, 58, 6);
            if (!$ok) throw new RuntimeException('Cannot encode '.$url);
            imagedestroy($resized);
            $items[] = $url.' '.$width.'w';
            $sets[] = ['url'=>$url, 'width'=>$width, 'height'=>$height];
        }
        if (isset($entry[$format])) $items[] = $entry[$format].' '.$entry['width'].'w';
        $entry[$format.'SrcSet'] = implode(', ', $items);
    }
    $entry['responsive'] = $sets;
    imagedestroy($image);
}
unset($entry);
file_put_contents($path, json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n");
echo "Responsive static variants generated.\n";
