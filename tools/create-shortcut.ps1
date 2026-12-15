# デスクトップとスタートメニューに「どこでもコメントオーバーレイ」のショートカットを作る。
# 中身は 起動.bat を最小化で実行するだけ。アイコンは assets\icon.ico。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bat  = Join-Path $root '起動.bat'
$icon = Join-Path $root 'assets\icon.ico'
$name = 'どこでもコメントオーバーレイ.lnk'

$targets = @(
  [Environment]::GetFolderPath('Desktop'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) '')
)

$shell = New-Object -ComObject WScript.Shell
foreach ($dir in $targets) {
  $path = Join-Path $dir $name
  $lnk = $shell.CreateShortcut($path)
  $lnk.TargetPath = Join-Path $env:SystemRoot 'System32\cmd.exe'
  $lnk.Arguments = '/c "' + $bat + '"'
  $lnk.WorkingDirectory = $root
  $lnk.IconLocation = $icon + ',0'
  $lnk.WindowStyle = 7   # 最小化で起動（黒い画面を出さない）
  $lnk.Description = 'Twitchのコメントをゲーム画面に流すオーバーレイ'
  $lnk.Save()
  Write-Host "作成: $path"
}
Write-Host ''
Write-Host 'デスクトップの「どこでもコメントオーバーレイ」を右クリック → 「タスクバーにピン留めする」で固定できます。'
Write-Host '（Windows 11 では「その他のオプションを確認」の中にある場合があります）'
