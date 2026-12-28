"""Editable OOXML and native macOS PDF exports. No network or private library files."""
from io import BytesIO
from pathlib import Path
import json
import subprocess
import sys
from tempfile import TemporaryDirectory
from xml.sax.saxutils import escape, quoteattr
from zipfile import ZipFile, ZIP_DEFLATED

from sources import Problem

# Point size, bold, color, space before, space after.
STYLES = {
    'Title': (19, True, '16161B', 0, 6),
    'Body': (12, False, '242531', 0, 4),
    'Contact': (11, False, '474B5B', 0, 5),
    'Heading1': (15, True, '16161B', 9, 4),
    'Heading2': (12, True, '932F55', 8, 4),
    'Summary': (12, False, '242531', 0, 4),
    'Paper': (12, True, '16161B', 3, 1),
    'Authors': (11, False, '303540', 0, 0),
    'Source': (10.5, False, '474B5B', 0, 3),
}
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PKG = 'http://schemas.openxmlformats.org/package/2006/relationships'
ROOT = Path(__file__).resolve().parent


def word(blocks):
    """A small self-contained package, including native styles, links and a page field."""
    def rel(key, kind, target, external=False):
        mode = ' TargetMode="External"' if external else ''
        return f'<Relationship Id="{key}" Type="{R}/{kind}" Target={quoteattr(target)}{mode}/>'

    def relationships(entries):
        return f'<Relationships xmlns="{PKG}">{"".join(entries)}</Relationships>'

    links = [rel('styles','styles','styles.xml'),rel('footer','footer','footer1.xml')]
    styles = [f'<w:styles xmlns:w="{W}"><w:docDefaults><w:rPrDefault><w:rPr>'
              '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体"/>'
              '<w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>'
              '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">'
              '<w:name w:val="Normal"/></w:style>']
    for key,(size,bold,color,before,after) in STYLES.items():
        heading = key.startswith('Heading')
        name = 'heading '+key[-1] if heading else key
        outline = f'<w:outlineLvl w:val="{int(key[-1])-1}"/>' if heading else ''
        east = '黑体' if bold else '宋体'
        fonts = f'<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="{east}"/>'
        strong = '<w:b/>' if bold else ''
        styles.append(f'<w:style w:type="paragraph" w:styleId="{key}"><w:name w:val="{name}"/>'
                      '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>'
                      f'<w:pPr><w:spacing w:before="{before*20}" w:after="{after*20}" '
                      f'w:line="{round(size*29)}" w:lineRule="exact"/>{outline}</w:pPr>'
                      f'<w:rPr>{fonts}{strong}<w:color w:val="{color}"/><w:sz w:val="{int(2*size)}"/>'
                      '</w:rPr></w:style>')
    styles.append('</w:styles>')
    doc = [f'<w:document xmlns:w="{W}" xmlns:r="{R}"><w:body>']
    for block in blocks:
        keep = '<w:keepNext/>' if block['keep'] else ''
        doc.append(f'<w:p><w:pPr><w:pStyle w:val="{block["style"]}"/>{keep}<w:keepLines/></w:pPr>')
        for run in block['runs']:
            prop = '<w:b/>' if run.get('bold') else ''
            if 'url' in run:
                key = 'link'+str(len(links))
                links.append(rel(key,'hyperlink',run['url'],True))
                doc.append(f'<w:hyperlink r:id="{key}">')
                prop += '<w:color w:val="932F55"/>'
            doc.append(f'<w:r><w:rPr>{prop}</w:rPr><w:t xml:space="preserve">{escape(run["text"])}</w:t></w:r>')
            if 'url' in run:
                doc.append('</w:hyperlink>')
        doc.append('</w:p>')
    doc.append('<w:sectPr><w:footerReference w:type="default" r:id="footer"/>'
               '<w:pgSz w:w="12240" w:h="15840"/>'
               '<w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440" '
               'w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>')
    footer = (f'<w:ftr xmlns:w="{W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'
              '<w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>')
    types = ['<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
             '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
             '<Default Extension="xml" ContentType="application/xml"/>']
    for part,kind in [('document','document.main'),('styles','styles'),('footer1','footer')]:
        types.append(f'<Override PartName="/word/{part}.xml" '
                     f'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.{kind}+xml"/>')
    types.append('</Types>')
    data = BytesIO()
    with ZipFile(data,'w',compression=ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml',''.join(types))
        z.writestr('_rels/.rels',relationships([rel('main','officeDocument','word/document.xml')]))
        z.writestr('word/document.xml',''.join(doc))
        z.writestr('word/styles.xml',''.join(styles))
        z.writestr('word/footer1.xml',footer)
        z.writestr('word/_rels/document.xml.rels',relationships(links))
    return data.getvalue()


def pdf(blocks):
    """Pass only printable content to the bundled, local PDF typesetter via stdin."""
    if sys.platform != 'darwin':
        raise Problem('PDF 排版目前支持 macOS，请先导出 Word。')
    with TemporaryDirectory(prefix='PaperList-CV-') as tmp:
        binary = ROOT.parent.parent/'MacOS'/'PaperListPDF'
        try:
            if ROOT.name!='Site' or not binary.is_file():
                # Source checkout on macOS with Command Line Tools. No compiler needed in the app.
                binary = Path(tmp)/'PaperListPDF'
                subprocess.run(['/usr/bin/clang','-fobjc-arc','-framework','AppKit',
                                str(ROOT/'cvpdf.m'),'-o',str(binary)],check=True,
                               capture_output=True,timeout=45)
            payload = json.dumps(dict(styles=STYLES,blocks=blocks),ensure_ascii=False).encode()
            result = subprocess.run([str(binary)], input=payload, capture_output=True,
                                    timeout=90,check=True).stdout
            if result.startswith(b'%PDF-'):
                return result
        except (OSError,subprocess.SubprocessError):
            pass
    raise Problem('PDF 生成失败。请先下载 Word，源码版请检查 Mac 命令行工具。',500)
