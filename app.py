"""Private local PaperList service. Python 3.9+, standard library only."""
import argparse, contextlib, json, os, re, secrets, sqlite3, sys, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree.ElementTree import ParseError
from achievements import credits, cv_blocks, profile, validate_claim
import cv_export
from updates import Updates
from sources import Problem, TYPES, doi_key, norm, clean, valid_pid, authors, dblp_papers, doi_paper

ROOT = Path(__file__).resolve().parent
STATIC = {'/':('index.html','text/html'),'/app.js':('app.js','text/javascript'),
          '/style.css':('style.css','text/css'),'/logo.svg':('logo.svg','image/svg+xml'),
          '/mandarin.js':('mandarin.js','text/javascript'),'/names.js':('names.js','text/javascript'),
          '/updates.js':('updates.js','text/javascript'),'/academic.js':('academic.js','text/javascript'),'/sheets.svg':('sheets.svg','image/svg+xml')}


def record(p):
    if not isinstance(p,dict) or not isinstance(p.get('authors',[]),list):
        raise Problem('论文信息格式不正确。')
    title=clean(p.get('title'),4000)
    year=clean(p.get('year'),16)
    doi=doi_key(p.get('doi'))
    key=clean(p.get('key'),500)
    if not title or (year and not re.fullmatch('[0-9]{4}',year)) or (p.get('doi') and not doi):
        raise Problem('请检查标题、年份和 DOI。')
    if key and (not re.fullmatch(r'[a-zA-Z0-9_.~:-]+(?:/[a-zA-Z0-9_.~:-]+)+',key) or '..' in key):
        raise Problem('DBLP 记录编号不正确。')
    item = dict(title=title,year=year,doi=doi,key=key,venue=clean(p.get('venue'),1000),
                authors=[clean(x) for x in p.get('authors',[]) if clean(x)],
                source=p.get('source') if p.get('source') in ('DBLP','Crossref','DataCite') else '本地',
                kind=p.get('kind') if p.get('kind') in TYPES else 'other',
                note=str(p.get('note') or '')[:8000],star=bool(p.get('star')))
    ids=p.get('authorPids')
    if (isinstance(ids,list) and len(ids)==len(item['authors']) and any(ids)
            and all(v=='' or valid_pid(v) for v in ids)):
        item['authorPids']=ids
    if p.get('claim') is not None:
        item['claim'] = validate_claim(p['claim'],item['authors'])
    return item


class Seen:
    """Never collapse distinct DOIs or DBLP keys on a similar title alone."""
    def __init__(self, papers):
        self.dois=set()
        self.keys=set()
        self.titles={}
        for p in papers:
            self.add(p)

    def add(self,p):
        doi,key=p['doi'],p['key']
        fingerprint=(norm(p['title']),p['year'])
        if (doi and doi in self.dois) or (key and key in self.keys):
            return False
        if all(fingerprint):
            for other in self.titles.get(fingerprint,[]):
                if doi and other['doi'] or key and other['key']:
                    continue
                if (p['kind']=='preprint')!=(other['kind']=='preprint'):
                    continue
                if p['authors'] and other['authors'] and norm(p['authors'][0])!=norm(other['authors'][0]):
                    continue
                return False
        if doi: self.dois.add(doi)
        if key: self.keys.add(key)
        self.titles.setdefault(fingerprint,[]).append(p)
        return True


class Library:
    def __init__(self,directory):
        directory.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.file=directory/'papers.sqlite3'
        with self.db() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS prefs(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
                INSERT OR IGNORE INTO prefs VALUES(1,'{}');
                CREATE TABLE IF NOT EXISTS papers(id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);
            ''')

    @contextlib.contextmanager
    def db(self):
        with contextlib.closing(sqlite3.connect(self.file,timeout=8)) as db:
            with db:
                yield db

    @staticmethod
    def load(db):
        rows=[dict(json.loads(data),id=i) for i,data in db.execute('SELECT id,data FROM papers ORDER BY id DESC')]
        user=json.loads(db.execute('SELECT data FROM prefs WHERE id=1').fetchone()[0])
        owner=profile(user)
        return dict(profile=owner,papers=rows,credits=credits(owner,rows))

    def candidates(self,rows):
        with self.db() as db:
            names=Seen(self.load(db)['papers'])
        new=Seen([])
        result=[]
        for item in rows:
            p=record(item)
            if new.add(p):
                result.append(dict(p,exists=not names.add(p)))
        return {'papers':result}

    def run(self,route,args):
        if route=='match':
            owner=profile(args.get('profile'))
            with self.db() as db:
                rows=[dict(json.loads(data),id=i) for i,data in db.execute('SELECT id,data FROM papers')]
            matched=credits(owner,rows)
            counts={}
            for p in rows:
                c=matched[p['id']]
                if c['position']>0:
                    label=p['authors'][c['position']-1]
                    counts[label]=counts.get(label,0)+1
            return dict(total=len(rows), matched=sum(c['mine'] for c in matched.values()),
                        ambiguous=sum(c['reason']=='ambiguous' for c in matched.values()),
                        names=sorted(counts.items(), key=lambda item:-item[1])[:5])
        if route=='authors':
            return authors(args.get('name'),clean(args.get('unit'),120),args.get('offset',0))
        if route=='works':
            return self.candidates(dblp_papers(args.get('pid')))
        if route=='doi':
            return self.candidates([doi_paper(args.get('doi'))])
        if route in ('cv','cv-print'):
            fmt=args.get('format','pdf')
            if fmt not in ('docx','pdf'):
                raise Problem('请选择 Word 或 PDF。')
            with self.db() as db:
                db.execute('BEGIN')
                data=self.load(db)
            blocks=cv_blocks(data,args.get('ids'))
            if route=='cv-print':
                return {'blocks':blocks, 'styles':cv_export.STYLES}
            return cv_export.pdf(blocks) if fmt=='pdf' else cv_export.word(blocks)
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE' if route!='library' else 'BEGIN')
            before=self.load(db)
            if route=='library': return before
            added=0
            if route=='add':
                items=args.get('papers')
                if not isinstance(items,list) or not items or len(items)>30000:
                    raise Problem('请选择至少一篇论文，单次最多添加 30,000 篇。')
                seen=Seen(before['papers'])
                for item in items:
                    row=record(item)
                    if seen.add(row):
                        db.execute('INSERT INTO papers(data) VALUES(?)',(json.dumps(row,ensure_ascii=False),))
                        added+=1
            elif route in ('edit','delete','star'):
                old=next((p for p in before['papers'] if p['id']==args.get('id')),None)
                if old is None:
                    raise Problem('这篇论文已不存在，请刷新。',409)
                if route=='delete':
                    db.execute('DELETE FROM papers WHERE id=?',(old['id'],))
                else:
                    if route=='star':
                        old['star']=bool(args.get('star'))
                    else:
                        if 'authors' in args and old['authors']!=args['authors']:
                            old.pop('authorPids',None)
                        if 'claim' in args:
                            choice=args['claim']
                            if choice is None:
                                old.pop('claim',None)
                            elif isinstance(choice,dict):
                                old['claim']=dict(choice,owner=before['profile']['name'])
                            else:
                                raise Problem('请检查署名标记。')
                        elif 'authors' in args and old['authors']!=args['authors']:
                            old.pop('claim',None)
                        for key in ('note','venue','kind','title','year','authors'):
                            if key in args: old[key]=args[key]
                    db.execute('UPDATE papers SET data=? WHERE id=?',(json.dumps(record(old),ensure_ascii=False),old['id']))
            elif route!='profile':
                raise Problem('没有此功能。',404)
            if route=='profile' or (route=='add' and args.get('profile') is not None):
                db.execute('UPDATE prefs SET data=? WHERE id=1',(json.dumps(profile(args.get('profile')),ensure_ascii=False),))
            return dict(self.load(db),added=added)


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,status,data,mime='application/json'):
        if not isinstance(data,bytes): data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime+('; charset=utf-8' if mime=='application/json' or mime.startswith('text/') else ''))
        self.send_header('Content-Length',str(len(data)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):
            pass

    def local(self):
        return self.headers.get('Host')==self.server.address

    def do_GET(self):
        path=urlsplit(self.path).path
        if not self.local() or path not in STATIC: return self.reply(404,{})
        file,mime=STATIC[path]
        self.reply(200,(ROOT/'static'/file).read_bytes(),mime)

    def do_POST(self):
        token=self.headers.get('X-Paperlist','')
        if (not self.local() or self.headers.get('Origin')!='http://'+self.server.address
            or not self.path.startswith('/api/') or not secrets.compare_digest(token.encode(),self.server.secret.encode())):
            return self.reply(403,{'error':'请从本机启动器重新打开 PaperList。'})
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=32*1024*1024: raise Problem('请求为空或超过 32 MB。',413)
            args=json.loads(self.rfile.read(length))
            if not isinstance(args,dict): raise Problem('请求无效。')
            route=self.path[5:]
            if route=='updates':
                return self.reply(200,self.server.updates.request(args))
            result=self.server.library.run(route,args)
            if route=='cv':
                mime=('application/pdf' if args.get('format','pdf')=='pdf' else
                      'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
                return self.reply(200,result,mime)
            self.reply(200,result)
        except Problem as e:
            self.reply(e.status,{'error':str(e)})
        except (KeyError,ValueError,TypeError,ParseError,AttributeError):
            self.reply(422,{'error':'无法解析该条目，请核对输入或稍后重试。'})
        except sqlite3.Error:
            self.reply(500,{'error':'本机论文库读写失败，请检查存储空间和目录权限。'})
        except Exception:
            self.reply(500,{'error':'本次操作未完成，请重试。'})


def make_server(directory,port=0):
    server=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    server.library=Library(directory)
    server.updates=Updates(directory)
    server.secret=secrets.token_urlsafe(32)
    server.address='127.0.0.1:'+str(server.server_port)
    return server


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--no-open',action='store_true')
    parser.add_argument('--desktop',action='store_true',help=argparse.SUPPRESS)
    parser.add_argument('--data-dir',type=Path)
    args=parser.parse_args()
    os.umask(0o077)
    base=Path.home()/('Library/Application Support' if sys.platform=='darwin' else '.local/share')
    if sys.platform=='win32':
        base=Path(os.environ.get('LOCALAPPDATA') or Path.home()/'AppData/Local')
    with make_server(args.data_dir or base/'PaperList') as server:
        if args.data_dir is None:
            server.updates.start()
        link='http://'+server.address+'/#'+server.secret
        if args.desktop:
            print(link,flush=True)
            # Do not leave an orphan HTTP service if the desktop host exits unexpectedly.
            if sys.platform=='win32':
                # The parent holds the write end open for the lifetime of the WebView.
                import threading
                def stop_on_eof():
                    try:
                        sys.stdin.buffer.read(1)
                    finally:
                        server.shutdown()
                threading.Thread(target=stop_on_eof,daemon=True).start()
                server.serve_forever()
                return
            server.timeout=2
            while os.getppid()==server.updates.parent and os.getppid()!=1:
                server.handle_request()
            return
        print('PaperList 已启动。使用期间请保留本窗口，按 Control+C 可退出。')
        print('资料保存在',server.library.file)
        if args.no_open or not webbrowser.open(link):
            print('请在本机浏览器打开以下私密链接，请勿分享。',link,sep='\n',flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__=='__main__':
    main()
