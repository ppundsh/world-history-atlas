# 日本、韓國、中華人民共和國水電資料模式的官方發電統計，下載到 data-pipeline/sources/energy/，
# 再由 build-official.py 做成 public/data/econ/official_<地區>.json。這些機關的網站不接受雲端來的連線，所以在本機執行：
#   powershell -ExecutionPolicy Bypass -File data-pipeline\energy\fetch-official.ps1            （全部）
#   powershell -ExecutionPolicy Bypass -File data-pipeline\energy\fetch-official.ps1 -Only jp   （只抓日本）
#   jp  資源エネルギー庁 電力調査統計「1-(2) 都道府県別発電所数、出力」（機械判読用レイアウト的 Excel），
#       以及 FIT／FIP 情報公表用ウェブサイト「A表 都道府県別認定・導入量」（最新一季；含住宅屋頂的太陽能與風力）
#   kr  한국전력거래소 EPSIS「발전기 현황」：全部發電機組的清單（約 140 MB，一次請求）
#   中華人民共和國：國家能源局的表格是圖片，已人工抄錄在 data-pipeline/energy/official/，這裡不抓。
#   之後執行：python data-pipeline/energy/build-official.py
param([ValidateSet('all', 'jp', 'kr')][string]$Only = 'all', [int]$Year = (Get-Date).Year)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$out = Join-Path $root 'data-pipeline\sources\energy'
New-Item -ItemType Directory -Force -Path $out | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas)'
if ($Only -in 'all', 'jp') {
  # the latest fiscal year's table that is there (the file is named by the year it is published in)
  $ok = $false
  foreach ($y in @($Year, ($Year - 1))) {
    $u = "https://www.enecho.meti.go.jp/statistics/electric_power/ep002/xls/$y/1-2-${y}n.xlsx"
    try {
      Write-Host "日本：$u"
      $r = Invoke-WebRequest -Uri $u -UserAgent $ua -UseBasicParsing -OutFile (Join-Path $out 'jp_1-2.xlsx') -PassThru
      $b = [IO.File]::ReadAllBytes((Join-Path $out 'jp_1-2.xlsx'))
      if ($b.Length -gt 1000 -and $b[0] -eq 0x50 -and $b[1] -eq 0x4B) { $ok = $true; Set-Content (Join-Path $out 'jp_1-2.url') $u -Encoding UTF8; break }
      Write-Host "  不是 Excel 檔（$($b.Length) bytes），試前一年"
    } catch { Write-Host "  沒有：$($_.Exception.Message)" }
    Start-Sleep -Seconds 2
  }
  if (-not $ok) { Write-Host '日本沒有抓到：請在瀏覽器開 https://www.enecho.meti.go.jp/statistics/electric_power/ep002/results.html 下載「1-(2)都道府県別発電所数、出力」（機械判読用），存成 data-pipeline\sources\energy\jp_1-2.xlsx' }
}
if ($Only -in 'all', 'jp') {
  # FIT/FIP: the newest 'A表 都道府県別認定・導入量' linked from the publication page (its file id changes every quarter)
  try {
    $pg = 'https://www.fit-portal.go.jp/PublicInfoSummary'
    Write-Host "日本 FIT／FIP：$pg"
    $html = [Net.WebUtility]::HtmlDecode((Invoke-WebRequest -Uri $pg -UserAgent $ua -UseBasicParsing).Content)   # the page writes its Japanese as &#…; entities
    $m = [regex]::Match($html, '<a[^>]+href="([^"]*FileDownload\?file=[^"]+)"[^>]*>\s*A表[^<]*都道府県別認定・導入量[\s\S]*?（([^）]+)時点）')
    if (-not $m.Success) { throw 'A表 的連結沒找到（網頁改版？）' }
    $u = $m.Groups[1].Value -replace '&amp;', '&'
    if ($u -notmatch '^https?:') { $u = 'https://www.fit-portal.go.jp' + $u }
    Start-Sleep -Seconds 2
    Write-Host "  $($m.Groups[2].Value)：$u"
    Invoke-WebRequest -Uri $u -UserAgent $ua -UseBasicParsing -OutFile (Join-Path $out 'jp_fit_a.xlsx')
    $b = [IO.File]::ReadAllBytes((Join-Path $out 'jp_fit_a.xlsx'))
    if (-not ($b.Length -gt 1000 -and $b[0] -eq 0x50 -and $b[1] -eq 0x4B)) { throw "不是 Excel 檔（$($b.Length) bytes）" }
    Set-Content (Join-Path $out 'jp_fit_a.url') "$u`t$($m.Groups[2].Value)`t$pg" -Encoding UTF8
  } catch { Write-Host "  FIT／FIP 沒有抓到：$($_.Exception.Message)。可在瀏覽器開 https://www.fit-portal.go.jp/PublicInfoSummary 下載最新的「A表 都道府県別認定・導入量」，存成 data-pipeline\sources\energy\jp_fit_a.xlsx" }
}
if ($Only -in 'all', 'kr') {
  Write-Host '韓國：EPSIS 발전기 현황（約 140 MB，請稍候）'
  $page = Invoke-WebRequest -Uri 'https://epsis.kpx.or.kr/epsisnew/selectEkpoBcrGrid.do?menuId=020901' -UserAgent $ua -UseBasicParsing -SessionVariable ses
  [IO.File]::WriteAllText((Join-Path $out 'kr_epsis_page.html'), $page.Content, (New-Object Text.UTF8Encoding $false))
  Start-Sleep -Seconds 2
  $body = @{ srchDate = ''; selMemgubun = ''; selTelgramform = ''; selGensource = ''; selGentype = ''; selRegion = ''; selBusiType = ''; menuId = '020901' }
  Invoke-WebRequest -Uri 'https://epsis.kpx.or.kr/epsisnew/selectEkpoBcr.ajax' -Method Post -Body $body -WebSession $ses -UserAgent $ua -UseBasicParsing `
    -Headers @{ 'X-Requested-With' = 'XMLHttpRequest' } -OutFile (Join-Path $out 'kr_epsis_raw.js') -TimeoutSec 600
}
Write-Host "完成：$out"
Get-ChildItem $out -Filter '*' | Where-Object { $_.Name -match '^(jp_|kr_)' } | Select-Object Name, Length | Format-Table -AutoSize
