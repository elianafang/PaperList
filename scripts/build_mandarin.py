"""Build the offline pronunciation table from local copies of the Unicode files.
Usage: python3 scripts/build_mandarin.py Unihan.zip license.txt
https://www.unicode.org/Public/17.0.0/ucd/Unihan.zip
https://www.unicode.org/license.txt
"""
from collections import defaultdict
import json
from pathlib import Path
import sys
import unicodedata
from zipfile import ZipFile


def build(archive, license_path):
    with ZipFile(archive) as data:
        readings = data.read('Unihan_Readings.txt').decode('utf8')
    grouped = defaultdict(list)
    for line in readings.splitlines():
        if '\tkMandarin\t' not in line:
            continue
        code, _, values = line.split('\t')
        syllable = unicodedata.normalize('NFD', values.split()[0]).replace('u\u0308', 'ü')
        spelling = ''.join(c for c in syllable if c.isalpha())
        grouped[spelling].append(chr(int(code[2:], 16)))
    license_text = Path(license_path).read_text(encoding='utf8')
    output = Path(__file__).resolve().parents[1] / 'static' / 'mandarin.js'
    table = {key: ''.join(grouped[key]) for key in sorted(grouped)}
    output.write_text('/* Generated from Unicode 17.0.0 Unihan kMandarin by scripts/build_mandarin.py\n'
                      'https://www.unicode.org/Public/17.0.0/ucd/Unihan.zip\n' + license_text +
                      '*/\nconst mandarinSyllables = ' +
                      json.dumps(table, ensure_ascii=False, indent=2) + ';\n', encoding='utf8')


if __name__ == '__main__':
    build(*sys.argv[1:])
