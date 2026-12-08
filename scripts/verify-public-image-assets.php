<?php
$frontend = dirname(__DIR__);
$manifest = json_decode(file_get_contents($frontend.'/src/lib/static-image-assets.json'), true, flags: JSON_THROW_ON_ERROR);
$rows = [];
foreach ($manifest as $source => $entry) {
    $original = $frontend.'/public'.$source;
    $size = getimagesize($original);
    foreach (['webp', 'avif'] as $format) {
        if (! isset($entry[$format])) continue;
        $file = $frontend.'/public'.$entry[$format];
        $encoded = getimagesize($file);
        $decoded = str_ends_with($file, '.avif') ? imagecreatefromavif($file) : imagecreatefromwebp($file);
        if (!$decoded) throw new RuntimeException('Cannot decode '.$file);
        imagedestroy($decoded);
        $pass = $encoded && $encoded[0] === $size[0] && $encoded[1] === $size[1] && filesize($file) < filesize($original);
        $rows[] = ['source' => $source, 'asset' => $entry[$format], 'width' => $encoded[0], 'height' => $encoded[1],
            'beforeBytes' => filesize($original), 'afterBytes' => filesize($file), 'sourceSha256' => hash_file('sha256', $original),
            'assetSha256' => hash_file('sha256', $file), 'status' => $pass ? 'PASS' : 'FAIL'];
    }
    foreach ($entry['responsive'] ?? [] as $variant) {
        $file = $frontend.'/public'.$variant['url'];
        $encoded = getimagesize($file);
        $decoded = str_ends_with($file, '.avif') ? imagecreatefromavif($file) : imagecreatefromwebp($file);
        if (!$decoded) throw new RuntimeException('Cannot decode '.$file);
        imagedestroy($decoded);
        $pass = $encoded && $encoded[0] === $variant['width'] && $encoded[1] === $variant['height']
            && abs($encoded[1] - $size[1] * $encoded[0] / $size[0]) <= 0.5
            && filesize($file) < filesize($original);
        $rows[] = ['source'=>$source, 'asset'=>$variant['url'], 'width'=>$encoded[0], 'height'=>$encoded[1],
            'beforeBytes'=>filesize($original), 'afterBytes'=>filesize($file),
            'sourceSha256'=>hash_file('sha256', $original), 'assetSha256'=>hash_file('sha256', $file),
            'status'=>$pass ? 'PASS' : 'FAIL'];
    }
}
$pass = count($rows) > 0 && count(array_filter($rows, fn ($row) => $row['status'] !== 'PASS')) === 0;
file_put_contents($frontend.'/artifacts/mobile-performance-20261206/image-assets.json', json_encode(['status' => $pass ? 'PASS' : 'FAIL', 'rows' => $rows], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
echo count($rows).' image alternatives: '.($pass ? 'PASS' : 'FAIL')."\n";
exit($pass ? 0 : 1);
