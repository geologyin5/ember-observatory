"""Validate explicitly selected publication ZIPs; retain only expected image products."""
import json,re,sys,zipfile,io
from pathlib import Path
from PIL import Image
root=Path('data')
catalog=json.loads((root/'cases.json').read_text())
audit={x['id']:x for x in json.loads((root/'benchmark-cases.json').read_text())['records']}
published={x['id']:x for x in catalog['cases']}
for archive in sorted(Path(sys.argv[1]).glob('*.zip')):
    key=archive.stem
    assert key in audit,key
    expected=audit[key]
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        d=json.loads(z.read('summary.json'))
        assert d['schema']==1 and d['id']==key
        assert d['category']==expected['baseline']
        assert d['audit']['reference_gate']==expected['reference_gate']
        assert d['audit']['stage_matches']==expected['stages']
        assert 7<=len(d['frames'])<=100
        allowed={'summary.json'}
        for f in d['frames']:
            for p in f['layers'].values():
                assert re.fullmatch(r'frames/(raw|background|signed|mask|residual|future)/[0-9]{2,3}\.png',p)
                allowed.add(p)
        actual={x.filename for x in z.infolist() if not x.is_dir()}
        assert actual==allowed,(actual-allowed,allowed-actual)
        target=root/'cases'/key
        for p in allowed:
            dst=target/p
            dst.parent.mkdir(parents=True,exist_ok=True)
            data=z.read(p)
            if p.endswith('.png'):
                with Image.open(io.BytesIO(data)) as im:
                    assert im.size==(d['width'],d['height'])
                    im.verify()
            dst.write_bytes(data)
        published[key]=dict(id=key,title=key.upper()+' · Baseline '+expected['baseline'],category=expected['baseline'],date=d['frames'][0]['utc'][:10],path='cases/'+key+'/summary.json',tags=[expected['baseline'],'guided gate passed' if expected['reference_gate'] else 'guided gate not passed'])
for key,c in published.items():
    p=root/c['path'];d=json.loads(p.read_text())
    for i,f in enumerate(d['frames']):
        dst=p.parent/'thumbs'/f'{i:02d}.webp'
        dst.parent.mkdir(exist_ok=True)
        with Image.open(p.parent/f['layers']['raw']) as im:
            im.thumbnail((128,128))
            im.convert('L').save(dst,'WEBP',quality=78)
        f['thumbnail']=str(dst.relative_to(p.parent))
    p.write_text(json.dumps(d,indent=2,allow_nan=False)+'\n')
    c['thumbnail']=str((p.parent/d['frames'][0]['thumbnail']).relative_to(root))
catalog['cases']=sorted(published.values(),key=lambda c:c['id'])
(root/'cases.json').write_text(json.dumps(catalog,indent=2)+'\n')
print('Published cases:',len(published))
