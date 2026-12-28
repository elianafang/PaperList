import io
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch
from app import Library
from sources import Problem
from updates import RELEASES, release_info
from windows import win_update


class Windows(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)

    def test_print_uses_only_cv_fields(self):
        library=Library(self.root)
        library.run('add',dict(profile=dict(name='Li Mingyuan'),papers=[
            dict(title='A test',authors=['Mingyuan Li'],note='PRIVATE_NOTE'),
            dict(title='B test',authors=['Another Person'])]))
        result=library.run('cv-print',{'format':'pdf'})
        self.assertIn('A test',str(result))
        self.assertNotIn('B test',str(result))
        self.assertNotIn('PRIVATE_NOTE',str(result))
        self.assertTrue(all(p['style'] in result['styles'] for p in result['blocks']))

    def test_choose_windows_archive_only(self):
        tag='v0.1.2'
        url=RELEASES+'/download/'+tag+'/'
        def record(n,size):
            return dict(name=n,size=size,browser_download_url=url+n,state='uploaded')
        mac='PaperList-'+tag+'-macOS.zip'
        win='PaperList-'+tag+'-Windows-x64.zip'
        assets=[record(mac,400),record(mac+'.sig',64)]
        def read():
            meta=dict(tag_name=tag,assets=assets,draft=False,prerelease=False)
            return release_info(json.dumps(meta),'Windows-x64')
        self.assertFalse(read()['signed'])
        assets.extend([record(win,123),record(win+'.sig',64)])
        self.assertTrue(read()['signed'])
        self.assertEqual(read()['url'],url+win)

    def test_verify_before_staging(self):
        pkg=self.root/'package'
        pkg.mkdir()
        (pkg/'update.zip.sig').write_bytes(b'x'*64)
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w') as z:
            for n in ('version.txt','site/app.py','site/static/index.html','PaperList.Desktop.exe','python/python.exe'):
                z.writestr('PaperList/bin/'+n,'0.1.2')
        (pkg/'update.zip').write_bytes(buf.getvalue())
        with patch.object(win_update,'validate',side_effect=Problem('invalid signature')):
            with self.assertRaises(Problem):
                win_update.prepare(self.root,pkg,'0.1.2')
            self.assertFalse(list(self.root.glob('.update-*')))
        with patch.object(win_update,'validate'):
            self.assertRaises(Problem,win_update.prepare,self.root,pkg,'0.1.3')
            uid=win_update.prepare(self.root,pkg,'0.1.2')
            self.assertTrue((self.root/('.update-'+uid)/'bin/site/app.py').exists())
            with zipfile.ZipFile(pkg/'update.zip','a') as z:
                z.writestr('PaperList/bin/../../escape','not allowed')
            self.assertRaises(Problem,win_update.prepare,self.root,pkg,'0.1.2')
            self.assertFalse((self.root/'escape').exists())
