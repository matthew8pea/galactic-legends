# Builds GalacticLegends.zip for itch.io: only the files the game loads, with
# index.html at the top of the zip, which is where itch.io looks for it.
# Double-click make-zip.bat to run it; the zip lands in your Downloads folder
# and replaces the previous one there.
#
# The list below is an allow-list rather than "everything except". The dev
# tools (smoke.js, validate.js, CLAUDE.md, devlog.md, .vscode,
# this script) stay out without anyone having to remember them, and a new dev
# file can never leak into an upload. The cost runs the other way: a NEW file
# the game loads has to be added here. The index.html check below catches the
# usual case of that, a new <script> or <link> tag.
#
# Entries are written one at a time with forward slashes. Compress-Archive in
# Windows PowerShell 5.1 writes backslashes, which a Linux web server (itch.io's)
# can take as part of the file name, and then "sounds/Blaster.mp3" is not found.
#
# ASCII only in this file: PowerShell 5.1 reads a .ps1 without a BOM as ANSI.

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

# Downloads is asked of Windows rather than assumed to be USERPROFILE\Downloads,
# because it can be moved (to OneDrive or another drive) and the old path then
# still exists but is not the folder the owner opens.
$downloads = $null
try { $downloads = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path } catch {}
if (-not $downloads) { $downloads = Join-Path $env:USERPROFILE 'Downloads' }
$zipPath = Join-Path $downloads 'GalacticLegends.zip'

$files   = @('index.html', 'game.js', 'styles.css', 'sprite-kit.js', 'starfight.js', 'end-event.js', 'favicon.png')
$folders = @('sounds', 'music', 'cursors', 'videos')

# Files inside those folders that stay in the game folder and out of the zip.
# The trailer's .webm is the same video as the .mp4 beside it, 23.6 MB of it,
# and it is only there for VS Code's built-in browser, which cannot play an
# .mp4. Every browser a player uses plays the .mp4, and the game asks for that
# one first (DOOM_TRAILER_SOURCES in game.js). The owner, 2026-11-10: "do 16".
# Do not delete the file itself: the game still falls back to it at home.
# The .mp4 stays out too since Update 4.0 (2026-11-14): the Doom Event tile
# starts the event now and the trailer is vaulted (DOOM_TRAILER_VAULTED in
# game.js), so nothing asks for the video and it was 17.7 MB of the download.
# Turning the trailer back on means taking the .mp4 off this list again.
$skipInZip = @('videos/doom-event-trailer.webm', 'videos/doom-event-trailer.mp4')

# The fonts folder is packed differently from the folders above: only the font
# files styles.css loads go in, plus the licence text beside each family. The
# folder holds whole families (Inter alone is 54 files, about 18 MB) and the
# game loads nine files out of it. The list is read out of styles.css further
# down rather than typed here, so it cannot drift from what the game loads: a
# face added to styles.css ships, and a file nothing loads stays in the game
# folder and out of the zip (the owner, 2026-11-10: "make sure to not load or
# delete any unused font files"). That covers the seven spare Aurebesh
# weights, the unused Inter and Orbitron weights and inter-digits.woff2.
$fontFolder = 'fonts'

function Fail($msg) {
    Write-Host ''
    Write-Host "FAILED - $msg" -ForegroundColor Red
    Write-Host 'No zip was made.'
    exit 1
}

$missing = @(($files + $folders + $fontFolder) | Where-Object { -not (Test-Path (Join-Path $root $_)) })
if ($missing.Count) { Fail ("missing from the game folder: " + ($missing -join ', ')) }

# Every url('./fonts/...') in styles.css is a font the game can load. A path
# there that points at nothing does not fail in the browser, the text just
# falls back to Arial, so it is checked here before anything is uploaded.
$css = Get-Content (Join-Path $root 'styles.css') -Raw
$fontFiles = @([regex]::Matches($css, "url\('\./($fontFolder/[^']+)'\)") | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
if (-not $fontFiles.Count) { Fail "styles.css names no font files under $fontFolder/, so the zip would ship without its fonts." }
$lostFonts = @($fontFiles | Where-Object { -not (Test-Path (Join-Path $root $_)) })
if ($lostFonts.Count) { Fail ("styles.css loads font files that are not in the game folder: " + ($lostFonts -join ', ')) }

# Everything index.html loads from this folder must be in the zip. Links with a
# ':' (the Discord invite, the feedback form) are off-site, and ?v=N cache-busts
# are stripped.
$html = Get-Content (Join-Path $root 'index.html') -Raw
$refs = [regex]::Matches($html, '(?:src|href)="([^"#?]*)') | ForEach-Object { $_.Groups[1].Value } |
    Where-Object { $_ -and $_ -notmatch ':' } | Sort-Object -Unique
$unpacked = @($refs | Where-Object {
    $ref = $_
    -not ($files -contains $ref) -and -not ($folders | Where-Object { $ref.StartsWith("$_/") })
})
if ($unpacked.Count) {
    Fail ("index.html loads files this script does not pack: " + ($unpacked -join ', ') + ". Add them to the list at the top of make-zip.ps1.")
}

$entries = @()
foreach ($f in $files) {
    $entries += [pscustomobject]@{ Full = (Join-Path $root $f); Name = $f }
}
foreach ($d in $folders) {
    Get-ChildItem -Path (Join-Path $root $d) -File -Recurse | ForEach-Object {
        $name = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
        if ($skipInZip -notcontains $name) {
            $entries += [pscustomobject]@{ Full = $_.FullName; Name = $name }
        }
    }
}
foreach ($f in $fontFiles) {
    $entries += [pscustomobject]@{ Full = (Join-Path $root $f.Replace('/', '\')); Name = $f }
}
# The licence texts (OFL.txt, Font License.txt) travel with the fonts they cover.
Get-ChildItem -Path (Join-Path $root $fontFolder) -File -Recurse -Filter '*.txt' | ForEach-Object {
    $entries += [pscustomobject]@{
        Full = $_.FullName
        Name = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
    }
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
    foreach ($e in $entries) {
        [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $e.Full, $e.Name, 'Optimal')
    }
} finally {
    $zip.Dispose()
}

$mb = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
Write-Host ''
Write-Host "Made GalacticLegends.zip  ($($entries.Count) files, $mb MB)" -ForegroundColor Green
Write-Host $zipPath
