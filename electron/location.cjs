const { execFile } = require('node:child_process');
const { join } = require('node:path');
const { promisify } = require('node:util');

const run = promisify(execFile);
const readPosition = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Device
$watcher = [System.Device.Location.GeoCoordinateWatcher]::new()
$clock = [Diagnostics.Stopwatch]::StartNew()
try {
    [void]$watcher.TryStart($true, [TimeSpan]::FromSeconds(10))
    $position = $watcher.Position.Location
    while ($position.IsUnknown -and $clock.Elapsed.TotalSeconds -lt 12 -and
           $watcher.Status -ne 'Disabled' -and $watcher.Permission -ne 'Denied') {
        Start-Sleep -Milliseconds 200
        $position = $watcher.Position.Location
    }

    if ($watcher.Permission -eq 'Denied') {
        @{ ok = $false; reason = 'permission' } | ConvertTo-Json -Compress
    } elseif ($watcher.Status -eq 'Disabled') {
        @{ ok = $false; reason = 'disabled' } | ConvertTo-Json -Compress
    } elseif ($position.IsUnknown) {
        @{ ok = $false; reason = 'unavailable' } | ConvertTo-Json -Compress
    } else {
        @{
            ok = $true
            latitude = $position.Latitude
            longitude = $position.Longitude
            accuracy = $position.HorizontalAccuracy
        } | ConvertTo-Json -Compress
    }
} finally {
    $watcher.Dispose()
}
`;

async function getWindowsLocation() {
  if (process.platform !== 'win32') return { ok: false, reason: 'unavailable' };
  const powershell = join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
  try {
    const { stdout } = await run(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', readPosition], {
      windowsHide: true, timeout: 16_000, maxBuffer: 16_384,
    });
    return JSON.parse(stdout);
  } catch (error) {
    return { ok: false, reason: error.killed ? 'timeout' : 'unavailable' };
  }
}

module.exports = { getWindowsLocation };
