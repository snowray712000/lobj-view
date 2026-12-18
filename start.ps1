# 在背景（隱藏視窗）啟動 lobj-view；Windows 版的 start.sh。相容 Windows PowerShell 5.1 與 PowerShell 7。
#
#   .\start.ps1                       互動模式（每項顯示預設值，直接 Enter 採用）
#   .\start.ps1 -Yes                  全部用上次的值或預設
#   .\start.ps1 -Dir D:\data -BindHost 127.0.0.1,192.168.1.5 -Port 8080 -Yes
#   .\start.ps1 -Restart              已在執行時直接關閉並重啟
#   lobj-view --start [同上的參數]    用內嵌在執行檔裡的這支腳本啟動（不需要另外下載）；停止：lobj-view --stop
#   .\start.ps1 -Name other           自訂名稱（預設 lobj-view；PID 檔與 log 以此命名）
#
# 預設值：上次的輸入（記在 .start.env，不含密碼）；沒有的話 dir = 執行時所在資料夾，host = 127.0.0.1。
# 管理密碼：登入網頁後才有管理權限。只存 argon2 雜湊，不存明文；密碼只經由環境變數交給子程序。
# 輸出記在 <Name>.log / <Name>.err.log；停止用 .\stop.ps1。
# 沒有 dev 模式（那需要 cargo 與原始碼，請用 start.sh）。
param(
  [string]$Name = 'lobj-view',
  [string]$Dir = '',
  [string]$BindHost = '',
  [string]$Port = '',
  [Alias('r')][switch]$Restart,
  [Alias('y')][switch]$Yes
)
$ErrorActionPreference = 'Stop'
$OrigPwd = (Get-Location).Path
Set-Location -LiteralPath $PSScriptRoot

# 由 `lobj-view --start` 啟動時，LOBJ_VIEW_EXE 是執行檔路徑、LOBJ_VIEW_STATE_DIR 是設定資料夾
$Embedded = $env:LOBJ_VIEW_EXE
$StateDir = $env:LOBJ_VIEW_STATE_DIR
if (-not $StateDir) { $StateDir = $PSScriptRoot }
if ($Embedded) { $StopHint = 'lobj-view --stop' } else { $StopHint = '.\stop.ps1' }

$App = 'lobj-view'
$PwEnv = 'LOBJ_VIEW_ADMIN_PASSWORD'
$StateFile = Join-Path $StateDir 'start.env'
$LegacyFile = Join-Path $PSScriptRoot '.start.env'
$DefPort = '8080'

function Die($msg) { Write-Host "錯誤: $msg" -ForegroundColor Red; exit 1 }

# 沒有互動式輸入（例如被排程呼叫）時自動視為 -Yes
if (-not [Environment]::UserInteractive -or [Console]::IsInputRedirected) { $Yes = [switch]$true }

$setDir = $Dir -ne ''; $setHost = $BindHost -ne ''; $setPort = $Port -ne ''
$savedPort = ''
$readFile = $StateFile
if (-not (Test-Path -LiteralPath $readFile)) { $readFile = $LegacyFile }
if (Test-Path -LiteralPath $readFile) {
  foreach ($line in Get-Content -LiteralPath $readFile -Encoding UTF8) {
    if ($line -match '^START_DIR=(.*)$'  -and -not $setDir)  { $Dir = $Matches[1] }
    if ($line -match '^START_HOST=(.*)$' -and -not $setHost) { $BindHost = $Matches[1] }
    if ($line -match '^START_PORT=(.*)$') { $savedPort = $Matches[1] }
  }
}
if ($Dir -eq '') { $Dir = $OrigPwd }
if ($BindHost -eq '') { $BindHost = '127.0.0.1' }
if (-not $setPort) { if ($savedPort -ne '') { $Port = $savedPort } else { $Port = $DefPort } }

# ---------------------------------------------------------------- 執行檔
$exe = $null
if ($Embedded) { $exe = $Embedded }
foreach ($c in @(".\$App.exe", ".\target\release\$App.exe")) {
  if ($exe) { break }
  if (Test-Path -LiteralPath $c) { $exe = (Resolve-Path -LiteralPath $c).Path; break }
}
if (-not $exe) { Die "找不到 $App.exe（應與 start.ps1 放在同一層）" }

$PidFile = Join-Path $StateDir ".$Name.pid"
$LogOut = Join-Path $StateDir "$Name.log"
$LogErr = Join-Path $StateDir "$Name.err.log"

# ---------------------------------------------------------------- 已在執行？
function Get-Running {
  if (-not (Test-Path -LiteralPath $PidFile)) { return $null }
  $p = (Get-Content -LiteralPath $PidFile -TotalCount 1)
  if ($p -notmatch '^\d+$') { return $null }
  return Get-Process -Id ([int]$p) -ErrorAction SilentlyContinue
}
$running = Get-Running
if (-not $running -and (Test-Path -LiteralPath $PidFile)) { Remove-Item -LiteralPath $PidFile -Force }
if ($running) {
  if (-not $Restart -and -not $Yes) {
    Write-Host "「$Name」已在執行（PID $($running.Id)）。"
    Write-Host '  1) 關閉並重新啟動'
    Write-Host '  2) 不動，結束'
    Write-Host '  3) 看 log（Ctrl+C 離開）'
    $ans = Read-Host '選擇 [1]'
    if ($ans -eq '' -or $ans -eq '1') { $Restart = [switch]$true }
    elseif ($ans -eq '3') { Get-Content -LiteralPath $LogOut -Wait -Tail 40; exit 0 }
    else { exit 0 }
  }
  if ($Restart) {
    & "$PSScriptRoot\stop.ps1" -Name $Name
  } else {
    Write-Host "「$Name」已在執行。查看 log: Get-Content $LogOut -Wait    重啟: 加 -Restart"
    exit 0
  }
}

# ---------------------------------------------------------------- 互動
$Pw = ''
if (-not $Yes) {
  $ans = Read-Host "資料夾 dir [$Dir]"
  if ($ans -ne '') { $Dir = $ans }

  $hv = New-Object System.Collections.ArrayList
  $hl = New-Object System.Collections.ArrayList
  [void]$hv.Add('127.0.0.1'); [void]$hl.Add('本機（只有這台電腦連得到）')
  try {
    Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
      Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } |
      ForEach-Object { [void]$hv.Add($_.IPAddress); [void]$hl.Add($_.InterfaceAlias) }
  } catch { }
  [void]$hv.Add('0.0.0.0'); [void]$hl.Add('所有介面（區網都連得到；已選這個就不用再選其他）')

  Write-Host '監聽位址 host（可多選，例如 1,3 或 1 3；也可直接輸入 IP）：'
  for ($i = 0; $i -lt $hv.Count; $i++) {
    $mark = ''
    if ((",$BindHost,") -like "*,$($hv[$i]),*") { $mark = '  ← 目前' }
    Write-Host ('  {0}) {1,-15} {2}{3}' -f ($i + 1), $hv[$i], $hl[$i], $mark)
  }
  $ans = Read-Host "選擇 [$BindHost]"
  if ($ans -ne '') {
    $picked = @()
    foreach ($tok in ($ans -split '[,\s]+' | Where-Object { $_ -ne '' })) {
      if ($tok -match '^\d+$') {
        $n = [int]$tok
        if ($n -lt 1 -or $n -gt $hv.Count) { Die "沒有第 $n 項" }
        $v = $hv[$n - 1]
      } else { $v = $tok }
      if ($picked -notcontains $v) { $picked += $v }
    }
    if ($picked.Count -gt 0) { $BindHost = $picked -join ',' }
  }

  $ans = Read-Host "Port [$Port]"
  if ($ans -ne '') { $Port = $ans }

  # 管理密碼：不存進任何檔案；有輸入才交給 server
  $s1 = Read-Host '管理密碼（Enter 沿用目前的；未設定過就是預設 admin）' -AsSecureString
  $Pw = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s1))
  if ($Pw -ne '') {
    $s2 = Read-Host '再輸入一次' -AsSecureString
    $Pw2 = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s2))
    if ($Pw -ne $Pw2) { Die '兩次輸入的密碼不同' }
  }
}

# 0.0.0.0 已涵蓋所有介面，再綁其他位址同一個 port 會衝突
if ((",$BindHost,") -like '*,0.0.0.0,*') {
  if ($BindHost -ne '0.0.0.0') { Write-Host '已選 0.0.0.0，其餘位址不需要另外監聽' }
  $BindHost = '0.0.0.0'
}

# 驗證
if (-not (Test-Path -LiteralPath $Dir -PathType Container)) { Die "資料夾不存在: $Dir" }
$Dir = (Resolve-Path -LiteralPath $Dir).Path
if ($Port -notmatch '^\d+$') { Die "Port 必須是數字: $Port" }

# 記住這次的輸入（不含密碼）；格式與 start.sh 的 .start.env 相同
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($StateFile,
  "# start 上次的輸入（自動產生，不含密碼）`nSTART_DIR=$Dir`nSTART_HOST=$BindHost`nSTART_PORT=$Port`nSTART_MODE=release`n", $utf8)

# ---------------------------------------------------------------- 啟動
$argList = @('--dir', "`"$Dir`"", '--host', $BindHost, '--port', $Port)
if ($Pw -ne '') { Set-Item -Path "Env:$PwEnv" -Value $Pw }
try {
  $proc = Start-Process -FilePath $exe -ArgumentList $argList -WorkingDirectory $PSScriptRoot `
    -WindowStyle Hidden -PassThru -RedirectStandardOutput $LogOut -RedirectStandardError $LogErr
} finally {
  if ($Pw -ne '') { Remove-Item -Path "Env:$PwEnv" -ErrorAction SilentlyContinue }
}
Set-Content -LiteralPath $PidFile -Value $proc.Id

# ---------------------------------------------------------------- 確認啟動成功
function Fail($msg) {
  Write-Host "啟動失敗：$msg" -ForegroundColor Red
  Write-Host '---- log 最後 40 行 ----'
  foreach ($f in @($LogOut, $LogErr)) {
    if (Test-Path -LiteralPath $f) { Get-Content -LiteralPath $f -Tail 40 }
  }
  Write-Host '----'
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
  exit 1
}

$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
$deadline = (Get-Date).AddSeconds(15)
$healthDeadline = $null
$shown = ''
while ($true) {
  Start-Sleep -Milliseconds 300
  $text = ''
  foreach ($f in @($LogOut, $LogErr)) {
    if (Test-Path -LiteralPath $f) {
      try { $text += (Get-Content -LiteralPath $f -Raw -ErrorAction Stop) + "`n" } catch { }
    }
  }
  $urls = @()
  foreach ($l in ($text -split "`r?`n")) {
    if ($l -match 'ssh -L') { continue }
    foreach ($m in [regex]::Matches($l, 'https?://[^\s]+')) { $urls += $m.Value }
  }
  $urls = $urls | Select-Object -Unique
  if ($urls) {
    if (-not $healthDeadline) { $healthDeadline = (Get-Date).AddSeconds(10) }
    if (-not $curl) { Write-Host '（沒有 curl.exe，略過 health check）'; $shown = $text; break }
    $ok = $false
    foreach ($u in $urls) {
      $r = & curl.exe -fsSk --max-time 2 "$u/api/health" 2>$null
      if ($r -eq 'ok') { $ok = $true; break }
    }
    if ($ok) { $shown = $text; break }
    if ((Get-Date) -gt $healthDeadline) { Fail '網址 10 秒內沒有回 ok（/api/health）' }
  }
  if ($proc.HasExited) { Fail '程式已結束' }
  if ((Get-Date) -gt $deadline) { Fail '等待 15 秒仍未啟動' }
}

Write-Host "已啟動 $App（PID $($proc.Id)）"
Write-Host "  資料夾: $Dir"
Write-Host "  log:    $LogOut"
if ($Name -eq $App) { Write-Host "  停止:   $StopHint" } else { Write-Host "  停止:   $StopHint -Name $Name" }
foreach ($l in ($shown -split "`r?`n")) {
  if ($l -match 'lobj-view[: ]|本機:|區網:|警告|注意|管理密碼') { Write-Host "  $l" }
}
Write-Host '  管理權限：在網頁右上方「登入」（沒登入仍可做原本就能做的事）'
