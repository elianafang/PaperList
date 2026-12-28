"""Bibliographic lookups. Only public names, DBLP PIDs and DOIs go upstream."""
import html
import json
import re
import threading
import time
import unicodedata
import urllib.error
import urllib.parse as parse
import urllib.request
import xml.etree.ElementTree as ET
from collections import OrderedDict, deque

DBLP = "https://api.dblp.org/v1/"
PID = re.compile(r'[A-Za-z0-9_~-]+(?:/[A-Za-z0-9_.~-]+)+')
DOI = re.compile(r'10\.[0-9]{4,9}/[^\s<>"\x00-\x1f\x7f]+', re.I)
TYPES = {'journal':'期刊', 'conference':'会议', 'preprint':'预印本', 'book':'书籍', 'other':'其他'}


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def clean(value, limit=300):
    return ' '.join(str(value or '').split())[:limit]


def markup(value):
    return clean(html.unescape(re.sub(r'<[^>]*>', '', str(value or ''))), 4000)


def norm(value):
    return ''.join(c for c in unicodedata.normalize('NFKD', value.casefold()) if c.isalnum())


def name_matches(query, name):
    """Use the same byline test for search, the library and CV. No initial expansion."""
    def parts(s):
        base = re.sub(r'\s+\d{4}$','',s.strip())
        return tuple(filter(None,(norm(t) for t in re.split(r'[\s,，]+',base))))
    a,b=parts(query),parts(name)
    if not a or not b:
        return False
    if a==b:
        return True
    if any(len(s)<2 for s in (*a,*b)):
        return False
    if len(a)==len(b)==2:
        return a==b[::-1]
    # DBLP or the profile can use compact pinyin or separate given-name syllables.
    def forms(tokens):
        result={''.join(tokens)}
        if len(tokens)==2:
            result.add(''.join(reversed(tokens)))
        return result
    return bool(forms(a)&forms(b))


def aslist(value):
    return value if isinstance(value, list) else [value] if value else []


def first(value):
    return next(iter(aslist(value)), '')


def doi_key(value):
    v = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi\s*:\s*)', '', str(value or '').strip(), flags=re.I)
    if re.match(r'^https?://', str(value).strip(), re.I):
        v = parse.unquote(v.split('?',1)[0].split('#',1)[0])
    if len(v) > 512 or not DOI.fullmatch(v):
        return ''
    return v.lower()


def valid_pid(pid):
    return bool(isinstance(pid, str) and len(pid) <= 180 and PID.fullmatch(pid)
                and not set(pid.split('/')).intersection({'.', '..'}))


def affiliation_match(unit, affiliations):
    q = norm(unit)
    if not q:
        return 'none'
    for aff in affiliations:
        full = norm(aff)
        if q == full:
            return 'match'
        if len(q) >= 4 and (q in full or (len(full) >= 10 and full in q)):
            return 'possible'
        for part in aff.split(','):
            words = re.findall(r'[a-zA-Z]+', part)
            initials = ''.join(w[0] for w in words if w.lower() not in ('of','for','at','and','the'))
            if len(q) >= 2 and q == norm(initials):
                return 'possible'
    return 'unknown' if not affiliations else 'other'


class HTTPSOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if parse.urlsplit(newurl).netloc != parse.urlsplit(req.full_url).netloc or not newurl.startswith('https://'):
            raise Problem('数据源返回了意外跳转，请稍后再试。', 502)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Remote:
    """Keep a small, ephemeral lookup cache and serialize requests by provider."""
    def __init__(self):
        self.lock = threading.Lock()
        self.cache = OrderedDict()
        self.times = deque()
        self.retry = {}

    def read(self, url):
        site = parse.urlsplit(url).netloc
        is_dblp = site == 'api.dblp.org'
        with self.lock:
            now = time.monotonic()
            if url in self.cache:
                when, raw = self.cache[url]
                if now - when < 600:
                    self.cache.move_to_end(url)
                    return raw
            if self.retry.get(site, 0) > now:
                raise Problem('数据源暂时限制查询，请稍后再试。', 429)
            if is_dblp:
                while self.times and now-self.times[0] > 86400:
                    self.times.popleft()
                if len(self.times)>=600:
                    raise Problem('今天的 DBLP 查询已达上限，请稍后再试。',429)
                if self.times:
                    time.sleep(max(0, self.times[-1]+1.1-now))
                self.times.append(time.monotonic())
            req = urllib.request.Request(url, headers={'User-Agent':'PaperList/0.1 (local bibliography)',
                'Accept':'application/xml' if url.endswith('.xml') else 'application/json'})
            try:
                with urllib.request.build_opener(HTTPSOnly()).open(req, timeout=23) as response:
                    raw = response.read(16*1024*1024+1)
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    raise Problem('没有查到这条记录，请检查输入。',404)
                if e.code == 429:
                    retry = e.headers.get('Retry-After','')
                    self.retry[site] = time.monotonic()+max(60,int(retry) if retry.isdigit() else 300)
                    raise Problem('数据源访问受限，请稍后重试。',429)
                raise Problem(f'{site} 暂时无法查询（{e.code}），请稍后重试。',502)
            except (OSError, TimeoutError, urllib.error.URLError):
                raise Problem(f'未能连接 {site}，请检查网络后重试。',502)
            if len(raw)>16*1024*1024:
                raise Problem('该作者的档案过大，请使用 DOI 添加。',413)
            self.cache[url]=(now,raw)
            while len(self.cache)>40 or sum(len(v[1]) for v in self.cache.values())>24*1024*1024:
                self.cache.popitem(last=False)
            return raw


remote = Remote()


def authors(name, unit='', offset=0, fetch=remote.read):
    name = clean(name,120)
    if len(name)<2 or not any(c.isalpha() for c in name) or not isinstance(offset,int) or not 0<=offset<=100000:
        raise Problem('请填写论文使用的作者姓名，如英文全名。')
    query = parse.urlencode({'q':name,'format':'json','h':1000,'f':offset,'c':0})
    result = json.loads(fetch(DBLP+'search/author/api?'+query))['result']['hits']
    hits = aslist(result.get('hit'))
    people = []
    for item in hits:
        info = item['info']
        pid = parse.urlsplit(info.get('url','')).path.partition('/pid/')[2].removesuffix('.html')
        if not valid_pid(pid):
            continue
        notes = aslist((info.get('notes') or {}).get('note'))
        affs = [clean(n['text']) for n in notes if isinstance(n,dict) and n.get('@type')=='affiliation' and n.get('text')]
        aliases = [clean(x.get('text') if isinstance(x,dict) else x) for x in aslist((info.get('aliases') or {}).get('alias'))]
        display=clean(info['author'])
        exact=any(name_matches(name,x) for x in [display,*aliases])
        people.append(dict(name=display,pid=pid,units=affs,aliases=aliases,exact=exact,
                           match=affiliation_match(unit,affs)))
    people.sort(key=lambda p:(not p['exact'],['match','possible','none','unknown','other'].index(p['match'])))
    total = int(result.get('@total',len(hits)))
    return dict(people=people,total=total,next=offset+len(hits) if hits and offset+len(hits)<total else None)


def dblp_papers(pid,fetch=remote.read):
    if not valid_pid(pid):
        raise Problem('DBLP 作者编号不正确。')
    data = fetch(DBLP+'pid/'+pid+'.xml')
    if b'<!ENTITY' in data or b'<!DOCTYPE' in data:
        raise Problem('DBLP 文档格式异常。',502)
    root = ET.fromstring(data)
    if root.tag!='dblpperson' or root.get('pid',pid)!=pid:
        raise Problem('未能确认作者身份，请重新检索。',502)
    def text(node):
        return clean(''.join(node.itertext()),4000) if node is not None else ''
    rows = []
    for r in root.findall('r'):
        if not len(r):
            continue
        record=r[0]
        title=text(record.find('title')).removesuffix('.')
        if not title or record.tag in ('www','person','proceedings'):
            continue
        key=record.get('key','')
        names=[n for n in record.findall('author') if text(n)]
        if not names or (all(n.get('pid') for n in names) and not any(n.get('pid')==pid for n in names)):
            continue
        venue=next((text(record.find(field)) for field in ('journal','booktitle','publisher','school')
                    if text(record.find(field))), '')
        doi=next((doi_key(text(e)) for e in record.findall('ee') if doi_key(text(e))), '')
        kind={'article':'journal','inproceedings':'conference','book':'book','incollection':'book'}.get(record.tag,'other')
        if key.startswith('journals/corr/') or venue.lower() in ('corr','arxiv') or record.get('publtype')=='informal':
            kind='preprint' if venue.lower() in ('corr','arxiv') or 'arxiv' in doi else 'other'
        rows.append(dict(key=key,title=title,authors=[re.sub(r' \d{4}$','',text(n)) for n in names],
                         authorPids=[n.get('pid') if valid_pid(n.get('pid')) else '' for n in names],
                         year=text(record.find('year')),venue=venue,doi=doi,kind=kind,source='DBLP'))
    rows.sort(key=lambda p:p['year'],reverse=True)
    return rows


def doi_paper(value,fetch=remote.read):
    doi=doi_key(value)
    if not doi:
        raise Problem('请输入完整的 DOI 或 https://doi.org/ 链接。')
    encoded=parse.quote(doi,safe='/')
    try:
        item=json.loads(fetch('https://api.crossref.org/works/'+encoded))['message']
    except Problem as e:
        if e.status!=404:
            raise
        item=json.loads(fetch('https://api.datacite.org/dois/'+encoded))['data']['attributes']
        title=markup((first(item.get('titles')) or {}).get('title'))
        names=[clean(x.get('name')) for x in item.get('creators',[])]
        year=str(item.get('publicationYear') or '')
        venue=clean((item.get('container') or {}).get('title') or item.get('publisher'))
        kind={'JournalArticle':'journal','ConferencePaper':'conference','Preprint':'preprint','Book':'book'}.get(
            (item.get('types') or {}).get('resourceTypeGeneral'),'other')
        source='DataCite'
    else:
        title=markup(first(item.get('title')))
        names=[clean(x.get('name') or ' '.join([x.get('given',''),x.get('family','')])) for x in item.get('author',[])]
        year=''
        for field in ('published','issued','published-print','published-online'):
            parts=first((item.get(field) or {}).get('date-parts'))
            if parts and parts[0]:
                year=str(parts[0])
                break
        venue=markup(first(item.get('container-title')) or item.get('publisher'))
        kind={'journal-article':'journal','proceedings-article':'conference','book':'book',
              'book-chapter':'book','posted-content':'preprint'}.get(item.get('type'),'other')
        source='Crossref'
    if not title or doi_key(item.get('DOI') or item.get('doi') or doi)!=doi:
        raise Problem('无法确认该 DOI 对应的标题，请核对后重试。',502)
    return dict(key='',title=title,authors=[n for n in names if n],year=year,venue=venue,doi=doi,kind=kind,source=source)
