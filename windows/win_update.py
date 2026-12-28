"""Validation and staging for the portable Windows app. Uses CPython's OpenSSL 3."""
import base64
import ctypes as C
import hashlib
import io
import secrets
import shutil
import sys
import zipfile
from pathlib import Path, PurePosixPath
from sources import Problem


def valid_signature(lib, key, signature, message):
    if len(key)!=32 or len(signature)!=64:
        return False
    ptr, buf, size = C.c_void_p, C.c_char_p, C.c_size_t
    def bind(name, result, *params):
        function=getattr(lib, 'EVP_'+name)
        function.argtypes=params
        function.restype=result
        return function
    new=bind('PKEY_new_raw_public_key_ex',ptr,ptr,buf,buf,buf,size)
    release=bind('PKEY_free',None,ptr)
    context=bind('MD_CTX_new',ptr)
    free=bind('MD_CTX_free',None,ptr)
    start=bind('DigestVerifyInit',C.c_int,ptr,ptr,ptr,ptr,ptr)
    check=bind('DigestVerify',C.c_int,ptr,buf,size,buf,size)
    public=new(None,b'ED25519',None,key,len(key))
    ctx=context()
    try:
        return bool(public and ctx and start(ctx,None,None,None,public)==1 and
                    check(ctx,signature,len(signature),message,len(message))==1)
    finally:
        free(ctx)
        release(public)


def validate(archive, signature, version):
    lib=C.CDLL(str(Path(sys.executable).parent/'libcrypto-3.dll'))
    public=base64.b64decode(Path(__file__).with_name('release_key.txt').read_text().strip(),validate=True)
    message=f'PaperList-Windows-x64\n{version}\n'.encode()+hashlib.sha256(archive).digest()
    if not valid_signature(lib,public,signature,message):
        raise Problem('Windows 更新签名验证失败，已保留当前版本。')


def prepare(root, package, version):
    archive=(package/'update.zip').read_bytes()
    validate(archive,(package/'update.zip.sig').read_bytes(),version)
    # Only extract the exact verified bytes. The fixed launcher never touches
    # the library or any file outside its own program directory.
    name=secrets.token_hex(16)
    stage=root/('.update-'+name)
    stage.mkdir()
    try:
        with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
            if sum(f.file_size for f in bundle.infolist())>350*1024*1024:
                raise ValueError()
            for member in bundle.infolist():
                path=PurePosixPath(member.filename)
                if member.is_dir() or path.parts[:2]!=('PaperList','bin'):
                    continue
                if '..' in path.parts or '\\' in member.filename or ':' in member.filename:
                    raise ValueError()
                dest=stage.joinpath(*path.parts[1:])
                dest.parent.mkdir(parents=True, exist_ok=True)
                with bundle.open(member) as src, dest.open('xb') as out:
                    shutil.copyfileobj(src,out)
        for file in ('PaperList.Desktop.exe','python/python.exe','site/app.py','site/static/index.html'):
            if not (stage/'bin'/file).is_file():
                raise ValueError()
        if (stage/'bin/version.txt').read_text().strip()!=version:
            raise ValueError()
        return name
    except Exception:
        shutil.rmtree(stage,ignore_errors=True)
        raise Problem('无法准备 Windows 更新，请将程序解压到可写的文件夹。')
