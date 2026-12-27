
"""Offline tests. Run from the project directory with unittest discover."""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.parse import parse_qs, urlsplit

from app import Library, make_server
from sources import Problem, authors, dblp_papers, doi_key, doi_paper, name_matches


def pub(**kwargs):
    return dict({'title':'A Method','year':'2024','authors':['Z. Doe'],'kind':'journal',
                 'key':'journals/test/1','doi':'10.1234/Test'}, **kwargs)


class Sources(unittest.TestCase):
    def test_name_similarity(self):
        self.assertTrue(name_matches('Wang Wei','Wei Wang 0123'))
        self.assertTrue(name_matches('Wei Wang','Wei Wang 0023'))
        self.assertFalse(name_matches('Wei Wang','Jiawei Wang'))

    def test_disambiguation_and_pagination(self):
        def fetch(url):
            parts = urlsplit(url)
            self.assertEqual(parts.netloc,'api.dblp.org')
            query = parse_qs(parts.query)
            self.assertEqual(query['q'], ['Wei Wang'])
            self.assertNotIn('Example', url)
            self.assertEqual(query['f'], ['100'])
            def person(i,aff):
                return {'info':{'author':'Wei Wang 000'+str(i),'url':'https://dblp.org/pid/w/'+str(i),
                                'notes':{'note':{'@type':'affiliation','text':aff}}}}
            hits = [person(1,'Other'),person(2,'Example University'),person(3,'')]
            return json.dumps({'result':{'hits':{'@total':'201','hit':hits}}})
        result=authors('Wei Wang','Example University',100,fetch)
        self.assertEqual(result['next'],103)
        self.assertEqual([p['pid'] for p in result['people']],['w/2','w/3','w/1'])
        self.assertEqual([p['match'] for p in result['people']],['match','unknown','other'])

    def test_pid_and_records(self):
        def fetch(url):
            self.assertTrue(url.endswith('/pid/10/1.xml'))
            return b'''<dblpperson pid="10/1">
            <r><inproceedings key="conf/x/A"><author pid="10/1">Z. Doe 0001</author>
            <title>Alpha <i>and</i> Beta.</title><year>2021</year><booktitle>X</booktitle>
            <ee>https://doi.org/10.1234/ABC</ee></inproceedings></r>
            <r><article key="journals/t/B"><author pid="10/1">Z. Doe</author><title>Another</title><year>2023</year></article></r>
            <r><book><editor>Z. Doe</editor><title>Edited</title></book></r>
            <r><article><author pid="11/1">Other</author><title>Incorrect PID</title></article></r>
            </dblpperson>'''
        papers=dblp_papers('10/1',fetch)
        self.assertEqual([p['title'] for p in papers],['Another','Alpha and Beta'])
        self.assertEqual(papers[1]['authors'],['Z. Doe'])
        self.assertEqual(papers[1]['kind'],'conference')
        self.assertEqual(papers[1]['doi'],'10.1234/abc')
        self.assertRaises(Problem,dblp_papers,'../1',fetch)

    def test_crossref(self):
        self.assertEqual(doi_key('https://doi.org/10.1234%2FABC?utm_source=example'),'10.1234/abc')
        def fetch(url):
            self.assertEqual(url,'https://api.crossref.org/works/10.1234/abc')
            return json.dumps({'message':{'DOI':'10.1234/ABC','title':['My <i>paper</i>'],
                'author':[{'given':'A','family':'Lee'}],'published':{'date-parts':[[2025,1]]},
                'container-title':['ABC'],'type':'journal-article'}})
        p=doi_paper('doi: 10.1234/ABC',fetch)
        self.assertEqual((p['title'],p['authors'],p['year'],p['kind']),('My paper',['A Lee'],'2025','journal'))
        self.assertRaises(Problem,doi_paper,'invalid',fetch)

    def test_datacite_only_after_not_found(self):
        def fetch(url):
            if 'crossref.org' in url:
                raise Problem('not found',404)
            self.assertEqual(url,'https://api.datacite.org/dois/10.1234/abc')
            return json.dumps({'data':{'attributes':{'doi':'10.1234/abc','titles':[{'title':'Dataset'}],
                'creators':[{'name':'Lee, A'}],'publicationYear':2025}}})
        self.assertEqual(doi_paper('10.1234/ABC',fetch)['source'],'DataCite')
        def limited(url):
            self.assertIn('crossref.org',url)
            raise Problem('limited',429)
        self.assertRaises(Problem,doi_paper,'10.1234/ABC',limited)


class Local(unittest.TestCase):
    def setUp(self):
        d=tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.root=Path(d.name)
        self.library=Library(self.root)

    def test_dedup_and_editions(self):
        rows=[pub(),pub(doi='10.1234/test',key=''),pub(doi='',title='Other title'),
              pub(doi='',key=''),pub(doi='10.1234/z',key='journals/test/2'),
              pub(doi='',key='',kind='preprint')]
        self.assertEqual(self.library.run('add',{'papers':rows})['added'],3)
        flags=self.library.candidates([pub(key=''),pub(doi='',key='journals/test/3',title='New')])
        self.assertEqual([p['exists'] for p in flags['papers']],[True,False])

    def test_empty_and_invalid_batch(self):
        for batch in ([],[pub(),{'title':''}]):
            self.assertRaises(Problem,self.library.run,'add',{'papers':batch,'profile':{'name':'New'}})
        result=self.library.run('library',{})
        self.assertFalse(result['papers'])
        self.assertFalse(result['profile']['name'])

    def test_persist_and_restore(self):
        prefs={'name':'Z. Doe','unit':'ABC'}
        i=self.library.run('add',{'papers':[pub()],'profile':prefs})['papers'][0]['id']
        self.library.run('edit',{'id':i,'note':'Private','title':'Edition'})
        self.library.run('star',{'id':i,'star':True})
        result=Library(self.root).run('library',{})
        self.assertEqual(result['profile'],prefs)
        self.assertTrue(result['papers'][0]['star'])
        other=Library(self.root/'second')
        self.assertEqual(other.run('add',result)['papers'][0]['note'],'Private')
        self.assertEqual(other.run('add',result)['added'],0)
        self.assertEqual(self.library.run('delete',{'id':i})['papers'],[])
        self.assertRaises(Problem,self.library.run,'edit',{'id':i})

    def test_visitor_cannot_access_data(self):
        with make_server(self.root) as server:
            worker=threading.Thread(target=server.serve_forever,daemon=True)
            worker.start()
            def request(secret,origin,host=server.address):
                conn=http.client.HTTPConnection(server.address,timeout=4)
                try:
                    conn.request('POST','/api/library',b'{}',{'Origin':origin,'Host':host,'X-Paperlist':secret})
                    res=conn.getresponse()
                    res.read()
                    return res.status
                finally:
                    conn.close()
            try:
                local='http://'+server.address
                self.assertEqual(request('',local),403)
                self.assertEqual(request(server.secret,'https://other.com'),403)
                self.assertEqual(request(server.secret,local,'other.com'),403)
                self.assertEqual(request(server.secret,local),200)
            finally:
                server.shutdown()
                worker.join()

if __name__=='__main__':
    unittest.main()
