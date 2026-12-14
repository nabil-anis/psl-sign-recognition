# Regenerates precache.json, the list of files the service worker stores for offline use.
# Run after adding or removing site files, then bump VERSION in sw.js.
# vendor/mediapipe (22 MB, camera hand finder) is not precached: the service worker caches it
# the first time the camera is used.
#   powershell -ExecutionPolicy Bypass -File website\tools\build-precache.ps1
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$skip = '^(tools/|validation/|vendor/mediapipe/|serve\.ps1$|README\.md$|sw\.js$|precache\.json$|vercel\.json$|\.vercelignore$|\.gitignore$|vendor/LICENSES\.md$)'
$files = Get-ChildItem $root -Recurse -File |
  ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') } |
  Where-Object { $_ -notmatch $skip -and $_ -notmatch '^\.' } |
  Sort-Object
$list = @('./') + $files
[IO.File]::WriteAllText((Join-Path $root 'precache.json'), (ConvertTo-Json @($list) -Compress))
"{0} files, {1:N1} MB" -f $list.Count, ((Get-ChildItem $root -Recurse -File | Where-Object { $files -contains $_.FullName.Substring($root.Length + 1).Replace('\', '/') } | Measure-Object Length -Sum).Sum / 1MB)
