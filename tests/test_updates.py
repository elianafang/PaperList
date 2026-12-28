import json
import hashlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock
from sources import Problem
from updates import Updates, LATEST, RELEASES, INTERVAL, version_key, release_info


def fixture(version='0.1.2', payload=b'mock'):
    name='PaperList-v'+version+'-macOS.zip'
    base=RELEASES+'/download/v'+version+'/'
    def asset(filename,blob):
        return dict(name=filename, state='uploaded', size=len(blob), digest='sha256:'+hashlib.sha256(blob).hexdigest(),
                    browser_download_url=base+filename)
    return dict(tag_name='v'+version, draft=False, prerelease=False,
                assets=[asset(name,payload),asset(name+'.sig',b'x'*64)])


class UpdateTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.release=fixture()
        def read(url,limit):
            if url==LATEST:return json.dumps(self.release).encode()
            return b'x'*64 if url.endswith('.sig') else b'mock'
        self.clock=100000
        self.up=Updates(Path(self.temp.name), Mock(side_effect=read), lambda:self.clock)
        self.up.can_install=True
        self.run_action=lambda action,**kw:self.up.request(dict(action=action,**kw))
        self.addCleanup(self.up.clear_stage)

    def test_versions(self):
        self.assertGreater(version_key('0.10.1'),version_key('0.9.10'))
        for bad in ['0.1','1.0.0-dev','x','0.1.00','0.1.1/2']:
            self.assertRaises(Problem,version_key,bad)
        self.release['prerelease']=True
        self.assertEqual(self.run_action('check')['phase'],'failed')
        self.release=fixture('0.1.0')
        self.assertFalse(self.run_action('check')['available'])
        self.assertRaises(Problem,self.run_action,'install',version='0.1.0')

    def test_schedule(self):
        check=lambda:self.run_action('check',auto=True)
        self.assertTrue(check()['autoReady'])
        self.assertFalse(self.run_action('later')['autoReady'])
        self.clock+=INTERVAL-1
        self.assertFalse(check()['autoReady'])
        self.assertEqual(self.up.read.call_count,1)
        self.clock+=1
        self.assertTrue(check()['autoReady'])
        self.assertEqual(self.up.read.call_count,2)
        self.run_action('settings',automatic=False,schedule=False)
        other=Updates(Path(self.temp.name),self.up.read)
        self.assertFalse(other.request(dict(action='check',auto=True))['automatic'])
        self.assertEqual(self.up.read.call_count,2)
        self.assertTrue(self.run_action('check')['available'])
        self.assertEqual(self.up.read.call_count,3)

    def test_download_controls(self):
        self.run_action('check')
        self.assertTrue(self.run_action('download',version='0.1.2',auto=True)['prepared'])
        self.assertFalse(self.run_action('settings',automatic=False)['prepared'])
        self.assertFalse(self.run_action('download',version='0.1.2',auto=True)['prepared'])
        self.assertTrue(self.run_action('download',version='0.1.2')['prepared'])
        self.up.install=Mock(side_effect=Problem('模拟校验失败'))
        self.run_action('install',version='0.1.2',auto=True)
        self.up.install.assert_not_called()
        self.assertEqual(self.run_action('install',version='0.1.2')['phase'],'failed')
        self.assertIsNone(self.up.staged)

    def test_unsigned_and_wrong_data(self):
        self.release['assets'].pop()
        self.assertFalse(self.run_action('check')['autoReady'])
        self.assertRaises(Problem,self.run_action,'download',version='0.1.2')
        self.release=fixture()
        self.release['assets'][0]['browser_download_url']='https://example.org/other.zip'
        self.assertFalse(release_info(json.dumps(self.release))['signed'])
        self.release=fixture(payload=b'fake')
        self.run_action('check')
        self.assertEqual(self.run_action('download',version='0.1.2')['phase'],'failed')
        self.assertIsNone(self.up.staged)
