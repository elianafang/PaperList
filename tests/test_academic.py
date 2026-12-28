"""Offline attribution, privacy, CV structure and migration checks."""
import io
import sys
import tempfile
import unittest
from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZipFile

from achievements import cv_blocks
from app import Library
from sources import Problem

def paper(i,*authors,year='2025',kind='journal'):
    return dict(title=f'Paper {i} & learning',authors=list(authors),year=year,
                doi=f'10.1010/example-{i}',kind=kind,venue='Test conference',
                note='private-notes-never-in-cv')

class Academic(unittest.TestCase):
    def setUp(self):
        d=tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.db=Library(Path(d.name))
        self.user=dict(name='陈雨',unit='示例大学',aliases='Yu Chen, Chen Yu；Y. Chen',
                       education='2020 本科\n2024 博士',email='cv@example.org')
        self.rows=[paper(1,'Yu Chen 0002','X',year='2024'),
                   paper(2,'A','陈雨',kind='conference'),
                   paper(3,'Y. Chen','Yu Chen'),
                   paper(4,'Yuxin Chen',year=''),paper(5)]
        self.data=self.db.run('add',dict(profile=self.user,papers=self.rows))

    def test_credits(self):
        c=self.data['credits']
        self.assertEqual([1,2],sorted(i for i in c if c[i]['mine']))
        self.assertTrue(c[1]['first'])
        self.assertTrue(c[2]['last'])
        self.assertFalse(c[2]['corresponding'])
        self.assertEqual(c[3]['reason'],'ambiguous')
        self.assertFalse(c[5]['mine'])
        empty=self.db.run('profile',dict(profile={'name':''}))
        self.assertFalse(any(r['mine'] for r in empty['credits'].values()))

    def test_manual_and_owner_change(self):
        self.db.run('edit',dict(id=1,claim={'position':-1}))
        updated=self.db.run('edit',dict(id=2,claim={'position':2,'cofirst':True,'corresponding':True}))
        self.assertTrue(updated['credits'][2]['first'])
        self.assertTrue(updated['credits'][2]['corresponding'])
        self.assertFalse(updated['credits'][1]['mine'])
        self.assertRaises(Problem,self.db.run,'edit',{'id':2,'claim':{'position':3}})
        added=self.db.run('edit',dict(id=5,claim={'position':0}))
        self.assertTrue(added['credits'][5]['mine'])
        self.assertFalse(added['credits'][5]['first'])
        updated=self.db.run('edit',dict(id=2,authors=['Chen Yu']))
        self.assertFalse(updated['credits'][2]['corresponding'])
        self.assertFalse(updated['credits'][2]['last'])
        changed=self.db.run('profile',dict(profile={'name':'Other'}))
        self.assertFalse(changed['credits'][5]['mine'])
        self.assertRaises(Problem,self.db.run,'cv',{})

    def test_restore_and_migration(self):
        data=self.db.run('edit',dict(id=2,claim={'position':2,'corresponding':True}))
        other=Library(self.db.file.parent/'restore')
        copy=other.run('add',dict(papers=list(reversed(data['papers'])),profile=data['profile']))
        self.assertEqual(copy['profile'],data['profile'])
        self.assertEqual(copy['credits'],data['credits'])
        old=other.run('profile',dict(profile=dict(name='Yu Chen',unit='')))
        self.assertTrue(old['credits'][1]['mine'])
        self.assertFalse(old['credits'][2]['mine'])

    def test_family_and_given_name_order(self):
        db=Library(self.db.file.parent/'order')
        user={'name':'Li Mingyuan'}
        papers=[paper(i,'Other','Mingyuan Li 0001') for i in range(6)]
        state=db.run('add',dict(profile=user,papers=papers+[
            paper(7,'Mingyuan Li','Li Mingyuan'),paper(8,'M. Li'),paper(9,'Mingyuan Li, Jr.')]))
        self.assertEqual(sum(c['mine'] for c in state['credits'].values()),6)
        self.assertEqual(state['credits'][1]['position'],2)
        self.assertIn('共 6 项',str(cv_blocks(state)))
        updated=db.run('edit',dict(id=1,claim={'position':-1}))
        self.assertFalse(updated['credits'][1]['mine'])
        self.assertFalse(updated['credits'][7]['mine'])

    def test_pid_disambiguation_and_display(self):
        db=Library(self.db.file.parent/'pid')
        user=dict(name='Li Mingyuan',unit='',dblpPid='u/1')
        rows=[dict(paper(1,'Other Name','Mingyuan Li'),authorPids=['u/1','u/2']),
              dict(paper(2,'Li Mingyuan'),authorPids=['u/2']),paper(3,'Ming-Yuan Li'),
              paper(4,'mingyuanli'),paper(5,'M. Li'),paper(6,'Li Ming Yuan'),
              paper(7,'Mingyuan Li','Li Mingyuan')]
        state=db.run('add',dict(profile=user,papers=rows))
        self.assertEqual(state['credits'][1]['position'],1)
        self.assertEqual(state['credits'][2]['reason'],'differentPid')
        self.assertEqual(state['credits'][7]['reason'],'ambiguous')
        preview=db.run('match',dict(profile=user))
        self.assertEqual((preview['matched'],preview['ambiguous']),(4,1))
        self.assertIn('共 4 项',str(cv_blocks(state)))
        self.assertNotIn('u/1',str(cv_blocks(state)))
        self.assertFalse(db.run('match',dict(profile={'name':'Unknown'}))['matched'])
        self.assertEqual(db.run('library',{})['profile'],user)
        self.assertFalse(db.run('edit',dict(id=1,authors=['Anonymous']))['credits'][1]['mine'])

    def test_word_and_scope(self):
        data=self.db.run('cv',{'format':'docx'})
        with ZipFile(io.BytesIO(data)) as z:
            for item in z.namelist():
                ET.fromstring(z.read(item))
            xml=z.read('word/document.xml').decode()
            self.assertIn('cv@example.org',xml)
            self.assertIn('陈雨',xml)
            self.assertIn('共 2 项',xml)
            self.assertIn('Paper 1 &amp; learning',xml)
            self.assertLess(xml.index('Paper 2'),xml.index('Paper 1'))
            self.assertNotIn('Paper 3',xml)
            self.assertNotIn('private-notes',xml)
            self.assertNotIn('奖励与荣誉',xml)
            self.assertIn('https://doi.org/10.1010/example-1',z.read('word/_rels/document.xml.rels').decode())
        chosen=str(cv_blocks(self.data,[1,1]))
        self.assertNotIn('Paper 2',chosen)
        self.assertIn('共 1 项',chosen)
        for ids in ([],[1,4],[False],[9999]):
            self.assertRaises(Problem,self.db.run,'cv',dict(ids=ids))

    @unittest.skipUnless(sys.platform=='darwin','Native macOS PDF renderer')
    def test_pdf(self):
        data=self.db.run('cv',{})
        self.assertTrue(data.startswith(b'%PDF-'))
        self.assertIn(b'%%EOF',data[-24:])
