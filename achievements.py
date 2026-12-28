"""Local authorship decisions and the shared, private-note-free CV model."""
import re
from urllib.parse import quote

from sources import Problem, TYPES, clean, norm, name_matches, valid_pid

SECTIONS = (('research', '研究方向'), ('education', '教育经历'), ('experience', '工作与学术经历'),
            ('projects', '科研项目'), ('awards', '奖励与荣誉'))
# User-supplied text can also arrive from an old JSON backup.
UNPRINTABLE = re.compile(r'[\x00-\x08\x0b-\x1f\ud800-\udfff\ufffe\uffff]')


def profile(data):
    if not isinstance(data, dict):
        raise Problem('个人信息格式不正确。')
    result = {k:clean(data.get(k), 120) for k in ('name', 'unit')}
    if valid_pid(data.get('dblpPid')):
        result['dblpPid']=data['dblpPid']
    for k, limit in [('position',120), ('email',254), ('website',400), ('aliases',1000)]:
        if clean(data.get(k),limit):
            result[k] = clean(data[k],limit)
    for key, _ in SECTIONS:
        lines = str(data.get(key) or '')[:4000].splitlines()
        text = '\n'.join(line.strip() for line in lines if line.strip())
        if text:
            result[key] = text
    return {k:UNPRINTABLE.sub('',v) for k,v in result.items()}


def validate_claim(data, authors):
    # -1 excludes a record. 0 confirms the work without claiming a byline position.
    if not isinstance(data,dict) or not clean(data.get('owner'),120):
        raise Problem('请先设置个人资料中的作者姓名。')
    pos = data.get('position')
    if type(pos) is not int or not -1 <= pos <= len(authors):
        raise Problem('请重新核对这篇论文的署名位置。')
    return dict(owner=clean(data['owner'],120), position=pos,
                cofirst=pos>=0 and data.get('cofirst') is True,
                corresponding=pos>=0 and data.get('corresponding') is True)


def credits(user, papers):
    """Match a complete signature only. Ambiguous bylines need human confirmation."""
    identity = norm(user['name'])
    aliases = re.split(r'[,，;；、\n]+',user.get('aliases',''))
    signatures = [v for v in [user['name'],*aliases] if norm(v)] if identity else []
    pid = user.get('dblpPid') if identity else None
    result = {}
    for p in papers:
        claim = p.get('claim')
        if claim and identity and name_matches(claim['owner'],user['name']):
            pos = claim['position']
            reason = 'confirmed' if pos>=0 else 'excluded'
        else:
            claim = {}
            ids = p.get('authorPids') or [''] * len(p['authors'])
            by_id = [i for i,v in enumerate(ids,1) if pid and v==pid]
            by_name = [] if by_id else [i for i,name in enumerate(p['authors'],1)
                                        if any(name_matches(s,name) for s in signatures)]
            matches = by_id or [i for i in by_name if not pid or not ids[i-1]]
            pos = matches[0] if len(matches)==1 else -1
            if pos>0:
                reason = 'identifier' if by_id else 'matched'
            elif matches:
                reason = 'ambiguous'
            elif by_name:
                reason = 'differentPid'
            else:
                reason = 'unmatched'
        joint = bool(claim.get('cofirst'))
        result[p['id']] = dict(position=pos, reason=reason, mine=pos>=0,
                               first=pos==1 or joint, cofirst=joint,
                               corresponding=bool(claim.get('corresponding')),
                               last=pos>1 and pos==len(p['authors']))
    return result


def cv_blocks(library, ids=None):
    """Build identical paragraphs for Word and PDF from an allowlist of public fields."""
    user = library['profile']
    if not norm(user['name']):
        raise Problem('请先在个人资料中填写作者姓名。')
    credit = credits(user,library['papers'])
    if ids is not None:
        if not isinstance(ids,list) or any(type(i) is not int for i in ids):
            raise Problem('请重新选择要导出的成果。')
        ids = set(ids)
    rows = [p for p in library['papers'] if credit[p['id']]['mine']
            and (ids is None or p['id'] in ids)]
    if ids is not None and len(rows)!=len(ids):
        raise Problem('成果清单已变化，请刷新后再导出。',409)
    if not rows:
        raise Problem('没有符合条件的本人成果，请先核对署名。')
    rows.sort(key=lambda p:(-int(p['year'] or '0'),p['title'].casefold()))
    blocks = []

    def add(style, runs, keep=False):
        if isinstance(runs,str):
            runs = [dict(text=runs)]
        for r in runs:
            r['text'] = UNPRINTABLE.sub('',r['text'])
        if any(r['text'] for r in runs):
            blocks.append(dict(style=style, runs=runs, keep=keep))

    add('Title',user['name']+'　学术简历',True)
    add('Body','，'.join(filter(None,(user['unit'],user.get('position')))),True)
    add('Contact','　'.join(filter(None,(user.get('email'),user.get('website')))))
    for key, label in SECTIONS:
        if user.get(key):
            add('Heading1',label,True)
            for line in user[key].splitlines():
                add('Body',line)
    add('Heading1','学术成果' if ids is None else '选列学术成果',True)
    kinds = [(title,sum(p['kind']==k for p in rows)) for k,title in TYPES.items()]
    breakdown = '，'.join(f'{title} {n} 项' for title,n in kinds if n)
    add('Summary',f'共 {len(rows)} 项（{breakdown}）',True)
    counts = [sum(credit[p['id']][k] for p in rows) for k in ('first','cofirst','corresponding')]
    first, joint, corr = counts
    roles = []
    if first:
        roles.append(f'第一作者 {first} 项'+(f'（含共同一作 {joint} 项）' if joint else ''))
    if corr:
        roles.append(f'通讯作者 {corr} 项')
    if roles:
        add('Summary','，'.join(roles),True)
    last = None
    for i,p in enumerate(rows,1):
        c = credit[p['id']]
        if last != p['year']:
            last = p['year']
            add('Heading2',last+' 年' if last else '年份未注明',True)
        add('Paper',f"{i}.  {p['title']}",True)
        names = []
        for j,author in enumerate(p['authors'],1):
            if j>1:
                names.append(dict(text=', '))
            names.append(dict(text=author,bold=j==c['position']))
        if names:
            add('Authors',names,True)
        fields = [p['venue'],TYPES[p['kind']]]
        if c['first']:
            fields.append('共同第一作者' if c['cofirst'] else '第一作者')
        if c['corresponding']:
            fields.append('通讯作者')
        meta = [dict(text='，'.join(filter(None,fields)))]
        if p['doi']:
            meta.append(dict(text='　DOI '+p['doi'],url='https://doi.org/'+quote(p['doi'],safe='/')))
        elif p['key']:
            meta.append(dict(text='　DBLP',url='https://dblp.org/rec/'+quote(p['key'],safe='/')))
        add('Source',meta)
    return blocks
