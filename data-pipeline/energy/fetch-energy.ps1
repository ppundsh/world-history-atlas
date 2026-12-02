# 再生能源的官方統計（經濟部能源署，政府資料開放授權條款－第1版）與大型太陽光電場的範圍（OpenStreetMap，ODbL），
# 下載到 data-pipeline/sources/energy/，再由 build-renew.py 做成 public/data/econ/renew_tw.json。
# 能源署網站不接受雲端來的連線，所以在本機執行：
#   powershell -ExecutionPolicy Bypass -File data-pipeline\energy\fetch-energy.ps1
#   set 332  各年度各縣市太陽光電發電設備同意備案核准情形（data.gov.tw/dataset/16423）：一份檔案清單，清單裡的各年度檔案一併下載
#   set 165  各年度各縣市風力發電設備設置容量統計表（data.gov.tw/dataset/85762）
#   set 49   再生能源裝(設)置容量月資料（data.gov.tw/dataset/160061）
#   -NoOsm   不重抓 OpenStreetMap 的太陽光電場
param([switch]$NoOsm)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$out = Join-Path $root 'data-pipeline\sources\energy'
New-Item -ItemType Directory -Force -Path $out | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$base = 'https://www.moeaea.gov.tw/ECW/populace/opendata/wHandOpenData_File.ashx?set_id='
$ua = 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas)'
function Get-File($url, $file) {
  Write-Host "下載 $file"
  Invoke-WebRequest -Uri $url -OutFile (Join-Path $out $file) -UserAgent $ua -UseBasicParsing
  Start-Sleep -Seconds 2
}
Get-File ($base + '165') 'wind_county.csv'
Get-File ($base + '49') 'renew_monthly.csv'
Get-File ($base + '332') 'solar_files.csv'
# the solar set is a list of files (one per year): fetch each one it names, as solar_<n>.dat (build-renew.py tells
# CSV, xlsx and ods apart by their content), and keep the list's row for each in solar_index.tsv
$raw = [IO.File]::ReadAllBytes((Join-Path $out 'solar_files.csv'))
$text = [Text.Encoding]::UTF8.GetString($raw)
if ($text -notmatch 'FileUrl|檔案') { $text = [Text.Encoding]::GetEncoding(950).GetString($raw) }
$rows = $text | ConvertFrom-Csv
$idx = @("n`turl`trow")
$i = 0
foreach ($row in $rows) {
  $url = ($row.PSObject.Properties | Where-Object { "$($_.Value)" -match '^\s*https?://' } | Select-Object -First 1).Value
  if (-not $url) { continue }
  $url = $url.Trim()
  Get-File $url ("solar_$i.dat")
  $idx += "$i`t$url`t" + (($row.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ' | ')
  $i++
}
[IO.File]::WriteAllLines((Join-Path $out 'solar_index.tsv'), $idx, (New-Object Text.UTF8Encoding $false))
# the solar farms drawn as areas in OpenStreetMap (one request, retried on a busy server)
if (-not $NoOsm) {
  $q = '[out:json][timeout:180];area["ISO3166-1"="TW"][admin_level=2]->.a;(way["power"="plant"]["plant:source"="solar"](area.a);relation["power"="plant"]["plant:source"="solar"](area.a););out tags geom;'
  $ok = $false
  foreach ($u in @('https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter')) {
    for ($t = 0; $t -lt 3 -and -not $ok; $t++) {
      try {
        Write-Host "OpenStreetMap 太陽光電場：$u"
        Invoke-WebRequest -Uri $u -Method Post -Body @{ data = $q } -OutFile (Join-Path $out 'osm_solar.json') -UserAgent $ua -UseBasicParsing -TimeoutSec 240
        $ok = (Get-Content (Join-Path $out 'osm_solar.json') -Raw -Encoding UTF8).TrimStart().StartsWith('{')
      } catch { Write-Host "  忙碌，稍後重試" }
      if (-not $ok) { Start-Sleep -Seconds (30 * ($t + 1)) }
    }
    if ($ok) { break }
  }
  if (-not $ok) { Write-Host 'OpenStreetMap 沒有抓到，之後可再執行一次' }
}
Write-Host "完成：$out"
Get-ChildItem $out | Select-Object Name, Length | Format-Table -AutoSize
