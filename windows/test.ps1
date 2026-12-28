$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$env:PYTHONUTF8 = '1'
python -B -m unittest discover -s tests -v
if ($LASTEXITCODE) { throw 'Unit tests failed' }
python -B windows/package.py build
if ($LASTEXITCODE) { throw 'Packaging failed' }

$dest = Join-Path $env:RUNNER_TEMP '论文库 Windows test'
$archive = Get-Item build/PaperList-v*-Windows-x64.zip
Expand-Archive -LiteralPath $archive.FullName -DestinationPath $dest
$root = Join-Path $dest PaperList
$python = Join-Path $root 'bin\python\python.exe'
if ((Get-AuthenticodeSignature $python).Status -ne 'Valid') { throw 'Check the embedded CPython signature' }
& $python -I -B -c "import app, ssl, sqlite3, win_update, ctypes, pathlib, sys; lib=ctypes.CDLL(str(pathlib.Path(sys.executable).parent/'libcrypto-3.dll')); assert not win_update.valid_signature(lib,bytes(range(32)),bytes(64),b'wrong'); print('Embedded Python, SQLite, OpenSSL OK')"
if ($LASTEXITCODE) { throw 'Embedded library check failed' }
$edge = Get-ChildItem "${env:ProgramFiles(x86)}\Microsoft\EdgeWebView\Application\*\msedgewebview2.exe" -ErrorAction SilentlyContinue
if (!$edge) {
    $installer = Join-Path $env:RUNNER_TEMP 'MicrosoftEdgeWebview2Setup.exe'
    Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $installer
    $cert = Get-AuthenticodeSignature $installer
    if ($cert.Status -ne 'Valid' -or $cert.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw 'Unexpected WebView2 installer signature' }
    $setup = Start-Process $installer -ArgumentList '/silent','/install' -PassThru -Wait
    Write-Host 'WebView2 setup returned' $setup.ExitCode
}
$stdout=Join-Path $env:RUNNER_TEMP 'paperlist-stdout.txt'
$stderr=Join-Path $env:RUNNER_TEMP 'paperlist-stderr.txt'
$app=Start-Process (Join-Path $root 'PaperList.exe') -ArgumentList '--verify-exports' -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
if (!$app.WaitForExit(100000)) { throw 'Timed out starting the Windows desktop app' }
Get-Content $stdout
Get-Content $stderr
if ($app.ExitCode -ne 0) { throw "Windows app test failed with $($app.ExitCode)" }
foreach ($extension in 'pdf','docx','json') {
    if (!(Select-String -Quiet -LiteralPath $stdout -Pattern "^Verified $extension ")) { throw "Missing $extension" }
}
Write-Host "Verified the ZIP, desktop host, temporary library and three native file exports."
