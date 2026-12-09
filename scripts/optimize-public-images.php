<?php
// Reproducible local build assets; originals and CMS uploads remain untouched.
$base = realpath(__DIR__.'/../public/img/krek');
$out = $base.'/optimized';
if (! is_dir($out)) mkdir($out, 0755, true);
$manifest = [];
foreach (glob($base.'/*.webp') as $source) {
    $image = imagecreatefromwebp($source);
    if (! $image) throw new RuntimeException('Cannot decode '.basename($source));
    $name = pathinfo($source, PATHINFO_FILENAME);
    $entry = ['width' => imagesx($image), 'height' => imagesy($image), 'originalBytes' => filesize($source)];
    foreach (['webp' => 76, 'avif' => 58] as $format => $quality) {
        $file = $out.'/'.$name.'.'.$format;
        $ok = $format === 'avif' ? imageavif($image, $file, $quality, 6) : imagewebp($image, $file, $quality);
        if (! $ok) throw new RuntimeException('Cannot encode '.$file);
        if (filesize($file) < filesize($source)) {
            $entry[$format] = '/img/krek/optimized/'.$name.'.'.$format;
            $entry[$format.'Bytes'] = filesize($file);
        }
    }
    imagedestroy($image);
    $manifest['/img/krek/'.basename($source)] = $entry;
}
file_put_contents(__DIR__.'/../src/lib/static-image-assets.json', json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n");
echo 'Optimized '.count($manifest)." local images; originals preserved.\n";
