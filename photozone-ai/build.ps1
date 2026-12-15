param([switch]$Test,[string]$TestModel='')
$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
$fw="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$csc="$fw\csc.exe"
$refs=@('/nologo','/r:System.Xaml.dll','/r:Microsoft.CSharp.dll','/optimize+','/platform:x64','/codepage:65001','/r:System.Net.Http.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll')
foreach ($name in @('WindowsBase','PresentationFramework','PresentationCore','UIAutomationTypes','UIAutomationClient')){
    $refs+="/r:$fw\WPF\$name.dll"
}
function Build-Managed([string[]]$paramsList){
    & $csc @refs @paramsList
    if($LASTEXITCODE -ne 0){throw 'Compilation failed'}
}

foreach($directory in @('build','downloads')){
    [void][IO.Directory]::CreateDirectory((Join-Path $PSScriptRoot $directory))
}
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
$archive='build\whisper-bin-x64.zip'
if(!(Test-Path -LiteralPath $archive)){
    Invoke-WebRequest -UseBasicParsing 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.2/whisper-bin-x64.zip' -OutFile $archive
}
if((Get-FileHash $archive -Algorithm SHA256).Hash -ne '49dcc16de826f20bd53d44f947a1ae49dfa81f86cad67a64d80820cb192d674a'){throw 'Unexpected whisper.cpp archive'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
$zip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path $archive))
$runtime=@()
try {
    foreach($entry in $zip.Entries){
        if($entry.FullName -match '^Release/(ggml[-a-z0-9]*\.dll|whisper\.dll|whisper-cli\.exe)$'){
            $file=Join-Path $PSScriptRoot ('build\'+$entry.Name)
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$file,$true)
            $runtime+=$file
        }
    }
} finally {$zip.Dispose()}
if($runtime.Count -lt 5){throw 'No compatible CPU runtime in archive'}
# The five-bar mark is drawn here so all icon sizes can be rebuilt without a design tool.
Add-Type -AssemblyName System.Drawing
function Write-VoiceMark([string]$file){
    $out=[IO.BinaryWriter]::new([IO.File]::Create($file))
    $sizes=@(16,24,32,48,64,128,256)
    $chunks=[Collections.Generic.List[byte[]]]::new()
    try{
        $out.Write([uint16]0);$out.Write([uint16]1);$out.Write([uint16]$sizes.Count)
        $offset=6+16*$sizes.Count
        foreach($side in $sizes){
            $bitmap=[Drawing.Bitmap]::new($side,$side)
            $gfx=[Drawing.Graphics]::FromImage($bitmap)
            $pen=[Drawing.Pen]::new([Drawing.Color]::FromArgb(130,235,205),3.0)
            $brush=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(20,45,64))
            $path=[Drawing.Drawing2D.GraphicsPath]::new()
            $buffer=[IO.MemoryStream]::new()
            try{
                $gfx.SmoothingMode='AntiAlias'
                $gfx.ScaleTransform(($side/32.0),($side/32.0))
                $path.AddArc(0,0,12,12,180,90);$path.AddArc(20,0,12,12,270,90)
                $path.AddArc(20,20,12,12,0,90);$path.AddArc(0,20,12,12,90,90);$path.CloseFigure()
                $gfx.FillPath($brush,$path);$pen.StartCap='Round';$pen.EndCap='Round'
                $x=6
                foreach($half in @(3,7,10,5,2)){
                    $gfx.DrawLine($pen,$x,(16-$half),$x,(16+$half));$x+=5
                }
                $bitmap.Save($buffer,[Drawing.Imaging.ImageFormat]::Png)
                $data=$buffer.ToArray();$chunks.Add($data)
                $out.Write([byte]($side%256));$out.Write([byte]($side%256));$out.Write([uint16]0)
                $out.Write([uint16]1);$out.Write([uint16]32);$out.Write([int]$data.Length);$out.Write([int]$offset)
                $offset+=$data.Length
            }finally{$buffer.Dispose();$path.Dispose();$brush.Dispose();$pen.Dispose();$gfx.Dispose();$bitmap.Dispose()}
        }
        foreach($data in $chunks){$out.Write([byte[]]$data)}
    }finally{$out.Dispose()}
}
Write-VoiceMark (Join-Path $PSScriptRoot 'build\voice.ico')
$sources=@('src\Audio.cs','src\Desktop.cs','src\Models.cs','src\Language.cs','src\Views.cs','src\Overlay.cs','src\Main.cs','src\StyleKit.cs')
Build-Managed (@('/target:winexe','/win32icon:build\voice.ico','/win32manifest:src\app.manifest','/out:build\PhotoZoneAI.exe')+$sources)

Copy-Item -LiteralPath '..\LICENSE' -Destination 'build\PhotoZone.txt'
$payload=Join-Path $PSScriptRoot 'build\payload.zip'
$stream=[IO.File]::Create($payload)
$bundle=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
try{
    foreach($file in ($runtime+@('build\PhotoZoneAI.exe','build\PhotoZone.txt','licenses\Whisper.txt','licenses\whisper.cpp.txt'))){
        $full=(Resolve-Path -LiteralPath $file).Path
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($bundle,$full,[IO.Path]::GetFileName($full))
    }
} finally {$bundle.Dispose();$stream.Dispose()}
$installer=@('src\Setup.cs','/resource:build\payload.zip,payload')
Build-Managed (@('/target:winexe','/win32icon:build\voice.ico','/win32manifest:src\app.manifest','/out:build\PhotoZoneAI-Setup.exe','src\StyleKit.cs')+$installer)
if($Test){
    Build-Managed (@('/target:exe','/main:PhotoZone.Tests','/out:build\Checks.exe',"/r:$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Speech\v4.0_4.0.0.0__31bf3856ad364e35\System.Speech.dll",'tests\Tests.cs')+$sources+$installer)
    & "$PSScriptRoot\build\Checks.exe" $TestModel
    if($LASTEXITCODE -ne 0){throw 'Tests failed'}
}
Copy-Item -LiteralPath 'build\PhotoZoneAI-Setup.exe' -Destination 'downloads\PhotoZoneAI-Setup.exe'
$hash=(Get-FileHash 'downloads\PhotoZoneAI-Setup.exe' -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  PhotoZoneAI-Setup.exe" | Set-Content -Encoding Ascii 'downloads\PhotoZoneAI-Setup.exe.sha256'
Write-Output "Installer SHA-256 $hash"
} finally { Pop-Location }
