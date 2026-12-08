$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path (Split-Path $PSScriptRoot)
$outputRoot = Join-Path $taskRoot 'audit-output/platform-quality-20261206'
$videoFile = Join-Path $outputRoot 'platform-quality-updated-output.mp4'
if ((Get-Item -LiteralPath $videoFile).Length -lt 100000) { throw 'Video encoding incomplete' }
$probe = (& ffprobe -v error -show_entries format=duration,size -of json $videoFile | ConvertFrom-Json)
if ([double]$probe.format.duration -lt 120) { throw 'Video review incomplete' }
$snapshot = Get-Content -Raw -LiteralPath (Join-Path $outputRoot 'source-snapshots.json') | ConvertFrom-Json
$excluded = @('artifact-manifest.json','homepage-retest.json','homepage-run.txt','live-video-run.txt')
$files = @(Get-ChildItem -LiteralPath $outputRoot -File | Where-Object { $_.Extension -in @('.json','.txt','.xml') -and $_.Name -notin $excluded })
$files += Get-Item -LiteralPath $videoFile
$files += Get-ChildItem -LiteralPath (Join-Path $outputRoot 'rendered') -File | Where-Object { $_.Name -match '^(notification-.+|appointment-(nl-NL|en-GB|de-DE|fr-FR)|invoice-(nl-NL|en-GB|de-DE|fr-FR))\.(html|txt|pdf|png)$' }
$archiveFile = Join-Path $outputRoot 'platform-quality-evidence.zip'
$stream = [IO.File]::Open($archiveFile, [IO.FileMode]::Create)
$zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
$artifacts = @()
try {
 foreach ($file in $files) {
  $entry = [IO.Path]::GetRelativePath($outputRoot,$file.FullName).Replace('\','/')
  $artifacts += @{file=$entry;bytes=$file.Length;sha256=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()}
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file.FullName,$entry,[IO.Compression.CompressionLevel]::Fastest) | Out-Null
 }
 foreach ($source in $snapshot.files) {
  $sourceFile = Join-Path $taskRoot $source.file
  if ((Get-FileHash -LiteralPath $sourceFile -Algorithm SHA256).Hash.ToLowerInvariant() -ne $source.sha256) { throw "Source fingerprint changed: $($source.file)" }
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$sourceFile,('sources/'+$source.file),[IO.Compression.CompressionLevel]::Fastest) | Out-Null
 }
 $manifest = @{video=$probe;sourceFingerprint=$snapshot.sourceFingerprint;artifacts=$artifacts} | ConvertTo-Json -Depth 8
 [IO.File]::WriteAllText((Join-Path $outputRoot 'artifact-manifest.json'),$manifest)
 $writer = [IO.StreamWriter]::new($zip.CreateEntry('artifact-manifest.json').Open())
 try { $writer.Write($manifest) } finally { $writer.Dispose() }
} finally { $zip.Dispose(); $stream.Dispose() }
$checkZip = [IO.Compression.ZipFile]::OpenRead($archiveFile)
try { if ($checkZip.Entries.Count -ne ($files.Count + $snapshot.files.Count + 1)) { throw 'Archive entry inventory mismatch' } } finally { $checkZip.Dispose() }
@{archive=$archiveFile;bytes=(Get-Item -LiteralPath $archiveFile).Length;artifactFiles=$files.Count;sourceFiles=$snapshot.files.Count;videoSeconds=$probe.format.duration} | ConvertTo-Json
