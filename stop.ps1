# 停止 .\start.ps1 開的背景程式（依 PID 檔，只處理自己啟動的那個，不依名稱殺 process）。
#
#   .\stop.ps1                預設名稱 lobj-view
#   .\stop.ps1 -Name other
#   lobj-view --stop          內嵌版（同上）
param([string]$Name = 'lobj-view')
Set-Location -LiteralPath $PSScriptRoot

$StateDir = $env:LOBJ_VIEW_STATE_DIR
if (-not $StateDir) { $StateDir = $PSScriptRoot }
$PidFile = Join-Path $StateDir ".$Name.pid"
$p = $null
if (Test-Path -LiteralPath $PidFile) {
  $id = Get-Content -LiteralPath $PidFile -TotalCount 1
  if ($id -match '^\d+$') { $p = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue }
}
if (-not $p) {
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
  Write-Host "「$Name」沒有在執行"
  exit 0
}
# 確認 PID 沒被別的程式重用
if ($p.ProcessName -ne 'lobj-view') {
  Remove-Item -LiteralPath $PidFile -Force
  Write-Host "PID $($p.Id) 已不是 lobj-view（$($p.ProcessName)），只清掉 PID 檔"
  exit 0
}
Stop-Process -Id $p.Id -Force
[void]$p.WaitForExit(5000)
Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
Write-Host "已停止「$Name」"
