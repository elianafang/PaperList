"""Build the x64 portable ZIP with a local .NET 8+ SDK and Python 3.9+."""
from hashlib import sha256
from pathlib import Path
import re
import shutil
import subprocess
import sys
import urllib.request
import zipfile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path.insert(0,str(ROOT))
from updates import VERSION

PACKAGES={
    'python.zip':('52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964',
                  'https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip'),
    'net48.zip':('8a7e348538e7eb91351696911689f49e3d4f63f8bab517432bbe159b8b1104a2',
                 'https://api.nuget.org/v3-flatcontainer/microsoft.netframework.referenceassemblies.net48/'
                 '1.0.3/microsoft.netframework.referenceassemblies.net48.1.0.3.nupkg'),
    'webview.zip':('5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa',
                   'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/'
                   '1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg')
}


def unpack(name, cache, dest):
    digest,url=PACKAGES[name]
    archive=cache/name
    if not archive.exists():
        with urllib.request.urlopen(url,timeout=60) as response:
            archive.write_bytes(response.read())
    if sha256(archive.read_bytes()).hexdigest()!=digest:
        raise ValueError('Checksum failed for '+name)
    with zipfile.ZipFile(archive) as z:
        z.extractall(dest)


def build(out):
    cache=out/'archives'
    cache.mkdir(exist_ok=True,parents=True)
    folder=out/'PaperList'
    folder.mkdir()
    binary=folder/'bin'
    site=binary/'site'
    (site/'static').mkdir(parents=True)
    py=binary/'python'
    unpack('python.zip',cache,py)
    (py/'python314._pth').write_text('python314.zip\n.\n../site\n',encoding='ascii')
    refs=out/'net48'
    wv=out/'webview'
    unpack('net48.zip',cache,refs)
    unpack('webview.zip',cache,wv)
    lib=wv/'lib/net462'
    for file in ('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll'):
        shutil.copy2(lib/file,binary)
    shutil.copy2(wv/'runtimes/win-x64/native/WebView2Loader.dll',binary)
    for file in ('LICENSE.txt','NOTICE.txt'):
        shutil.copy2(wv/file,binary/('WebView2-'+file))
    for file in ('app.py','achievements.py','cv_export.py','sources.py','updates.py'):
        shutil.copy2(ROOT/file,site)
    shutil.copy2(HERE/'win_update.py',site)
    for file in (ROOT/'static').iterdir():
        if file.suffix in ('.js','.css','.svg','.html'):
            shutil.copy2(file,site/'static')
    key=re.fullmatch(r'let releaseKey = "([A-Za-z0-9+/]{43}=)"', (ROOT/'macos/UpdateKey.swift').read_text().strip())
    (site/'release_key.txt').write_text(key.group(1),encoding='ascii')
    (binary/'version.txt').write_text(VERSION,encoding='ascii')
    sdks=subprocess.check_output(['dotnet','--list-sdks'],text=True)
    paths=re.findall(r'^(\d+\.\d+\.\d+) \[(.+?)\]',sdks,re.M)
    version,sdk=max(paths,key=lambda pair:tuple(int(n) for n in pair[0].split('.')))
    compiler=Path(sdk)/version/'Roslyn/bincore/csc.dll'
    for file,target in [('Launcher',folder/'PaperList.exe'),('Desktop',binary/'PaperList.Desktop.exe')]:
        assemblies='mscorlib.dll,System.dll,System.Core.dll,System.Drawing.dll,System.Windows.Forms.dll'
        if file=='Desktop':
            assemblies+=',Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.WinForms.dll'
        subprocess.run(['dotnet',str(compiler),'/nologo','/nostdlib+','/langversion:latest','/target:winexe',
                        '/platform:x64','/optimize+','/deterministic+','/warnaserror+','/utf8output','/codepage:65001',
                        '/win32icon:'+str(HERE/'PaperList.ico'),'/win32manifest:'+str(HERE/'app.manifest'),
                        '/lib:'+str(refs/'build/.NETFramework/v4.8'),'/lib:'+str(lib),'/r:'+assemblies,
                        '/out:'+str(target),str(HERE/(file+'.cs'))],check=True)
    destination=out/f'PaperList-v{VERSION}-Windows-x64.zip'
    with zipfile.ZipFile(destination,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=8) as z:
        for item in sorted(folder.rglob('*')):
            if item.is_file():
                z.write(item,item.relative_to(out).as_posix())
    print(destination.name,sha256(destination.read_bytes()).hexdigest())


if __name__=='__main__':
    build(Path(sys.argv[1] if len(sys.argv)>1 else 'build').resolve())
