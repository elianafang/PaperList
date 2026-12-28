"""PaperList's GitHub release channel. The library and its metadata never leave the computer."""
import hashlib
import json
import os
import plistlib
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from sources import Problem

VERSION = '0.1.1'
INTERVAL = 12 * 3600
REPO = 'elianafang/PaperList'
RELEASES = f'https://github.com/{REPO}/releases'
LATEST = f'https://api.github.com/repos/{REPO}/releases/latest'
MAX_BYTES = 80 * 1024 * 1024
ROOT = Path(__file__).resolve().parent


def version_key(version):
    if not isinstance(version, str) or not re.fullmatch(r'(?:0|[1-9][0-9]{0,6})(?:\.(?:0|[1-9][0-9]{0,6})){2}', version):
        raise Problem('版本号格式异常，请稍后再试。')
    return tuple(map(int, version.split('.')))


class GitHubRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        url = urllib.parse.urlsplit(newurl)
        if (url.scheme != 'https' or url.netloc not in
                {'release-assets.githubusercontent.com', 'objects.githubusercontent.com',
                 'github-releases.githubusercontent.com'}):
            raise Problem('更新地址异常，已停止下载。')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, limit):
    req = urllib.request.Request(url, headers={'User-Agent': 'PaperList/' + VERSION,
        'Accept': 'application/vnd.github+json' if url == LATEST else 'application/octet-stream'})
    try:
        with urllib.request.build_opener(GitHubRedirect()).open(req, timeout=30) as response:
            if response.status != 200:
                raise Problem('更新服务暂时不可用。')
            body = response.read(limit + 1)
    except urllib.error.HTTPError as e:
        if e.code in (403, 429):
            raise Problem('GitHub 暂时限制检查频率，请稍后再试。')
        raise Problem(f'未能获取更新（HTTP {e.code}）。')
    except (OSError, urllib.error.URLError):
        raise Problem('无法连接 GitHub，请检查网络后重试。')
    if len(body) > limit:
        raise Problem('更新文件超过大小限制。')
    return body


def release_info(raw, platform='macOS'):
    release = json.loads(raw)
    tag = release['tag_name']
    if (release.get('prerelease') is not False or release.get('draft') is not False
            or not isinstance(tag, str) or not tag.startswith('v')):
        raise Problem('没有可用的正式版。')
    version = tag[1:]
    version_key(version)
    name = f'PaperList-{tag}-{platform}.zip'
    base = RELEASES + '/download/' + tag + '/'
    assets = {item['name']:item for item in release['assets']
              if item.get('state')=='uploaded' and item.get('browser_download_url')==base+item['name']}
    archive = assets.get(name,{})
    size = archive.get('size',0)
    signed = type(size) is int and 0 < size <= MAX_BYTES and assets.get(name+'.sig',{}).get('size')==64
    return dict(version=version, name=name, url=base+name, signed=signed, size=size,
                digest=archive.get('digest'), notes=str(release.get('body') or '').strip()[:900])


def desktop_bundle():
    app = ROOT.parent.parent.parent
    if sys.platform != 'darwin' or app.name != 'PaperList.app':
        return None
    try:
        info = plistlib.loads((app/'Contents/Info.plist').read_bytes())
        if (info['CFBundleIdentifier']=='work.pilab.paperlist.local' and
                info['CFBundleShortVersionString']==VERSION and (app/'Contents/MacOS/PaperListUpdate').is_file()):
            return app
    except (KeyError, OSError, ValueError):
        pass
    return None


class Updates:
    """Only the native bundle is replaceable. Never install over a checkout or data directory."""
    def __init__(self, directory, read=fetch, clock=time.time):
        self.file = Path(directory)/'updates.json'
        self.clock, self.read = clock, read
        self.lock = threading.RLock()
        self.parent = os.getppid()
        self.windows = (sys.platform=='win32' and os.environ.get('PAPERLIST_WIN_HOST')=='1'
                        and ROOT.parent.name=='bin' and (ROOT.parent.parent/'PaperList.exe').is_file()
                        and Path(sys.executable).resolve()==ROOT.parent/'python/python.exe')
        self.platform = 'Windows-x64' if self.windows else 'macOS'
        self.bundle = ROOT.parent.parent if self.windows else desktop_bundle()
        self.can_install = bool(self.bundle and self.bundle.parent in
            (Path('/Applications'), Path.home()/'Applications') and os.access(self.bundle.parent,os.W_OK))
        if self.windows:
            self.can_install=os.access(self.bundle,os.W_OK)
        self.phase, self.error = 'idle',''
        self.release, self.staged = None,None
        self.next_check = 0
        self.automatic, self.schedule, self.last, self.defer_until = True, True, 0, 0
        try:
            prefs = json.loads(self.file.read_text())
            self.automatic = prefs.get('automatic') is not False
            self.schedule = prefs.get('schedule') is not False
            self.last = int(prefs.get('last',0))
            self.defer_until = min(self.clock()+INTERVAL, int(prefs.get('defer',0)))
        except (OSError, ValueError, TypeError, AttributeError, OverflowError):
            pass

    def persist(self):
        data = dict(automatic=self.automatic, schedule=self.schedule, last=self.last, defer=self.defer_until)
        try:
            with tempfile.NamedTemporaryFile('w', dir=self.file.parent, delete=False) as tmp:
                json.dump(data,tmp)
            os.replace(tmp.name, self.file)
        except OSError:
            raise Problem('无法保存更新设置，请检查目录权限。')

    def newer(self):
        return bool(self.release and version_key(self.release['version']) > version_key(VERSION))

    def automatic_allowed(self):
        return self.schedule and self.automatic and self.defer_until <= self.clock()

    def status(self):
        release = self.release or {}
        available = self.newer()
        supported = self.can_install and bool(release.get('signed'))
        return dict(version=VERSION, platform=self.platform, latest=release.get('version',''), last=self.last, phase=self.phase,
                    error=self.error, available=available, automatic=self.automatic, schedule=self.schedule,
                    desktop=bool(self.bundle), canInstall=self.can_install, signed=bool(release.get('signed')),
                    notes=release.get('notes','') if available else '', prepared=bool(self.staged),
                    autoReady=available and supported and self.automatic_allowed() and self.phase=='available')

    def clear_stage(self):
        if self.staged:
            self.staged.cleanup()
            self.staged=None

    def download(self, release):
        stage=tempfile.TemporaryDirectory(prefix='PaperList-download-')
        try:
            signature=self.read(release['url']+'.sig',64)
            archive=self.read(release['url'],release['size'])
            if len(signature)!=64 or len(archive)!=release['size']:
                raise Problem('安装包不完整，请重新检查更新。')
            if release['digest'] and 'sha256:'+hashlib.sha256(archive).hexdigest()!=release['digest']:
                raise Problem('更新文件校验失败，已保留当前版本。')
            (Path(stage.name)/'update.zip').write_bytes(archive)
            (Path(stage.name)/'update.zip.sig').write_bytes(signature)
            return stage
        except Exception:
            stage.cleanup()
            raise

    def install(self, release):
        if self.windows:
            from win_update import prepare
            update=prepare(self.bundle,Path(self.staged.name),release['version'])
            self.clear_stage()
            print('upgrade '+update,flush=True)
            return
        # The native helper verifies the pinned signature, bundle, running process and version
        # again before swapping anything. It outlives this server during the relaunch.
        command = [str(self.bundle/'Contents/MacOS/PaperListUpdate'),str(self.parent),
                   self.staged.name,release['version']]
        result=subprocess.run(command,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
                              stderr=subprocess.DEVNULL,start_new_session=True)
        if result.returncode:
            raise Problem('更新签名、应用版本或安装目录校验未通过，已保留原版。')

    def request(self, args):
        cmd=args.get('action','status')
        auto=args.get('auto') is True
        with self.lock:
            if cmd=='status':
                return self.status()
            if cmd=='settings' and self.phase!='installing':
                before=self.schedule,self.automatic,self.defer_until
                if type(args.get('schedule')) is bool:
                    self.schedule=args['schedule']
                if type(args.get('automatic')) is bool:
                    self.automatic=args['automatic']
                    if self.automatic:self.defer_until=0
                try:
                    self.persist()
                except Problem:
                    self.schedule,self.automatic,self.defer_until=before
                    raise
                if self.schedule and not before[0]:
                    self.next_check=0
                if not self.automatic_allowed():
                    self.clear_stage()
                return self.status()
            if self.phase in ('checking','downloading','installing'):
                return self.status()
            if cmd=='check':
                if auto and (not self.schedule or self.clock()<self.next_check):
                    return self.status()
                self.clear_stage()
                self.phase='checking'
            elif cmd=='later':
                self.defer_until=self.clock()+INTERVAL
                self.persist()
                self.clear_stage()
                return self.status()
            elif cmd in ('download','install'):
                if not (self.newer() and args.get('version')==self.release['version']
                        and self.can_install and self.release['signed'] and self.phase=='available'):
                    raise Problem('当前没有可安装的已签名新版，请重新检查。')
                if auto and not self.automatic_allowed():
                    return self.status()
                if cmd=='install' and not self.staged:
                    raise Problem('请重新下载安装包。')
                self.phase='downloading' if cmd=='download' else 'installing'
            else:
                raise Problem('未知的更新操作。')
            self.error=''
        try:
            if cmd=='check':
                latest=release_info(self.read(LATEST,1024*1024),self.platform)
                with self.lock:
                    self.release=latest
                    self.last=int(self.clock())
                    self.next_check=self.last+INTERVAL
                    self.persist()
                    self.phase='available' if self.newer() else 'current'
            elif cmd=='download':
                package=self.download(self.release)
                with self.lock:
                    self.clear_stage()
                    self.staged=package
                    if auto and not self.automatic_allowed():self.clear_stage()
                    self.phase='available'
            else:
                self.install(self.release)
        except Exception as e:
            with self.lock:
                self.phase='failed'
                self.clear_stage()
                self.error=str(e) if isinstance(e,Problem) else '更新信息异常或下载失败，请稍后重试。'
                if cmd=='check':self.release=None
                self.next_check=self.clock()+3600
        with self.lock:
            return self.status()

    def start(self):
        # Wall-clock deadlines also catch up after sleep. No network in isolated test libraries.
        def scheduled():
            while True:
                self.request(dict(action='check',auto=True))
                time.sleep(60)
        threading.Thread(target=scheduled,name='PaperList version check',daemon=True).start()
