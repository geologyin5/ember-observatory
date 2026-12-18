from pathlib import Path
from html.parser import HTMLParser
import json
class Page(HTMLParser):
    def __init__(self):
        super().__init__();self.ids=set();self.nav=[];self.in_nav=False;self.current=[];self.links=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:
            assert a['id'] not in self.ids,a['id'];self.ids.add(a['id'])
        if tag=='nav':self.in_nav=True
        if tag=='a' and self.in_nav:
            self.nav.append(a['href'])
            if a.get('aria-current')=='page':self.current.append(a['href'])
        if tag in ('a','script','link','img'):
            v=a.get('href') or a.get('src')
            if v and not v.startswith(('https:','http:','#')):self.links.append(v.split('#')[0].split('?')[0])
    def handle_endtag(self,tag):
        if tag=='nav':self.in_nav=False
pages=sorted(Path('.').glob('*.html'));assert len(pages)==12
reference=None
for p in pages:
    h=Page();h.feed(p.read_text());assert h.current==[p.name],p
    if reference is None:reference=h.nav
    assert h.nav==reference and len(h.nav)==12,p
    for link in h.links:
        if link=='data/research-summary.json':continue
        assert Path(link).is_file(),(p,link)
records=json.loads(Path('data/benchmark-cases.json').read_text())['records']
assert len(records)==len({r['id'] for r in records})==48
assert sum(r['baseline']=='recovered' for r in records)==33
assert sum(r['baseline']=='missed' for r in records)==15
catalog=json.loads(Path('data/cases.json').read_text())['cases']
for c in catalog:
    p=Path('data')/c['path'];d=json.loads(p.read_text());assert d['id']==c['id']
    for f in d['frames']:
        if 'thumbnail' in f:assert (p.parent/f['thumbnail']).is_file()
        for name in f['layers'].values():assert (p.parent/name).is_file()
print('Validated twelve pages, identical navigation, links, 48 benchmark records and published assets')

evo=json.loads(Path('data/evolution.json').read_text())
assert len(evo['cases'])==48
assert {c['id'] for c in evo['cases']}=={r['id'] for r in records}
for c in evo['cases']:
    r=next(r for r in records if r['id']==c['id'])
    assert c['baseline']==r['baseline'] and c['reference_gate']==r['reference_gate'] and c['stages']==r['stages']
for a in evo['arms']:
    assert 6+len(a['gains'])-len(a['losses'])==a['measured']
    assert set(a['gains']+a['losses'])<={c['id'] for c in evo['cases']}
print('Validated evolution case provenance and paired counts')

sens=json.loads(Path('data/sensitivity.json').read_text())
assert len(sens['rows'])==36
for v,arm in {(r['version'],r['arm']) for r in sens['rows']}:
    group=[r for r in sens['rows'] if r['version']==v and r['arm']==arm]
    overall=next(r for r in group if r['axis']=='overall')
    assert overall['trials']==144
    for axis in ('amplitude','acceleration'):
        bins=[r for r in group if r['axis']==axis]
        for k in ('trials','recovered','tracks','control_overlap'):
            assert sum(r[k] for r in bins)==overall[k],(v,arm,axis,k)
    assert all(0<=r['recovered']<=r['trials'] for r in group)
for p in sens['paired']:
    assert p['both']+p['gained']+p['lost']+p['neither']==144
print('Validated sensitivity strata and paired injection counts')

# Confirm published atlas paths align with archive frame indices and arm totals.
for c in catalog:
    d=json.loads((Path('data')/c['path']).read_text())
    points=d.get('reference',[])
    assert d['width']>0 and d['height']>0
    assert len({p['frame'] for p in points})==len(points)
    for p in points:
        assert 0<=p['frame']<len(d['frames']) and 0<=p['x']<d['width'] and 0<=p['y']<d['height']
for a in evo['arms']:
    matched={r['id'] for r in records if r['stages']['profile']}
    assert len((matched-set(a['losses']))|set(a['gains']))==a['measured']
print('Validated published atlas coordinate indices and experimental outcome counts')
