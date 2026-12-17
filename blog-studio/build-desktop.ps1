# Build from the project folder; never launches an interactive window.
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$root=$PSScriptRoot
$stage=Join-Path $root 'local\build'
if(!(Test-Path -LiteralPath $stage)){New-Item -ItemType Directory -Path $stage | Out-Null}
if((Get-Item -LiteralPath $stage).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)){throw 'Unexpected linked build path'}
$files=@('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')
if(!(Test-Path -LiteralPath (Join-Path $stage $files[0]))){
 $package=Join-Path $stage 'webview2.nupkg'
 Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4370.26/microsoft.web.webview2.1.0.4370.26.nupkg' -OutFile $package -TimeoutSec 90
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $a=[IO.Compression.ZipFile]::OpenRead($package)
 try{foreach($entry in $a.Entries){
  if($entry.FullName -match '^lib/net462/Microsoft.Web.WebView2.(Core|WinForms).dll$|^runtimes/win-x64/native/WebView2Loader.dll$|^LICENSE.txt$'){
   [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $stage $entry.Name),$false)
  }
 }}finally{$a.Dispose()}
}
foreach($file in $files){
 $src=Join-Path $stage $file
 $sig=Get-AuthenticodeSignature -LiteralPath $src
 if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=Microsoft Corporation,'){throw 'Microsoft SDK signature check failed'}
 $out=Join-Path $root $file
 if(Test-Path -LiteralPath $out){if((Get-FileHash -LiteralPath $src).Hash -ne (Get-FileHash -LiteralPath $out).Hash){throw 'Different runtime file exists'}}
 else{Copy-Item -LiteralPath $src -Destination $out}
}
$license=Join-Path $root 'WebView2-LICENSE.txt'
if(!(Test-Path -LiteralPath $license)){Copy-Item -LiteralPath (Join-Path $stage 'LICENSE.txt') -Destination $license}
# Editable master: studio.svg. Small, optically adjusted frames & full artwork
# are combined in the multi-resolution studio.ico source and embedded in the PE.
$icoPath=Join-Path $root 'studio.ico'
if(!(Test-Path -LiteralPath $icoPath -PathType Leaf)){throw 'Missing studio.ico'}
$csc=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$exe=Join-Path $root 'Elohim Blog Studio.exe'
$target=Join-Path $stage 'Elohim Blog Studio.exe'
& $csc '/nologo' '/target:winexe' '/platform:x64' '/optimize+' '/codepage:65001' "/win32icon:$icoPath" "/out:$target" '/reference:System.Windows.Forms.dll' '/reference:System.Drawing.dll' '/reference:System.Web.Extensions.dll' '/reference:Microsoft.CSharp.dll' "/reference:$root\Microsoft.Web.WebView2.Core.dll" "/reference:$root\Microsoft.Web.WebView2.WinForms.dll" (Join-Path $root 'Desktop.cs')
if($LASTEXITCODE -ne 0){throw 'C# build failed'}
if(Test-Path -LiteralPath $exe){
 if((Get-Item -LiteralPath $exe).VersionInfo.ProductName -notin @('','Elohim Studio',$null)){throw 'Unrelated program already at output path'}
}
[IO.File]::Copy($target,$exe,$true)
$test=Start-Process -FilePath $exe -ArgumentList '--check' -WorkingDirectory $root -WindowStyle Hidden -Wait -PassThru
if(Test-Path -LiteralPath (Join-Path $root 'local\startup-check.log')){Get-Content (Join-Path $root 'local\startup-check.log') -Encoding UTF8 -Tail 4}
if($test.ExitCode -ne 0){throw ('Startup check failed: '+$test.ExitCode)}
Get-Item -LiteralPath $exe | Select-Object FullName,Length