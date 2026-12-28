<p align="center"><a href="README.md">简体中文</a> · <b>English</b></p>

<p align="center"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1528594/static/logo.svg" width="96" alt="PaperList"></p>
<h1 align="center">PaperList</h1>
<p align="center">
  <strong>Your publications, on your own computer.</strong><br>
  Import from DBLP or DOI, review your publication record and export a PDF or Word CV.
</p>
<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/sources-en.svg" height="20" alt="Author search · DBLP　DOI · Crossref / DataCite"><br>
  <img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1348f8e/docs/runtime.svg" height="20" alt="v0.1.1 · macOS ZIP · Windows x64">
</p>
<p align="center">
  <a href="https://github.com/elianafang/PaperList/releases/download/v0.1.1/PaperList-v0.1.1-macOS.zip"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1348f8e/docs/actions/get-mac.svg" width="90" alt="Download for macOS"></a>
  <a href="https://github.com/elianafang/PaperList/releases/download/v0.1.1/PaperList-v0.1.1-Windows-x64.zip"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1348f8e/docs/actions/get-windows.svg" width="108" alt="Download for Windows x64"></a>
  <a href="https://elianafang.github.io/PaperList/?lang=en"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/actions/promo-en.svg" width="75" alt="Watch the promo video in Chinese"></a>
  <a href="https://github.com/elianafang/PaperList/issues/new"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/actions/feedback-en.svg" width="99" alt="Feedback"></a>
</p>

<p align="center"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/paperlist.gif" width="1024" alt="Search by author, select papers, filter by year and add a paper by DOI"></p>
<p align="center"><em>The demo uses public records. Your library starts empty.</em></p>

## 📦 Get started on Windows

1. Download the [Windows 10/11 x64 portable ZIP](https://github.com/elianafang/PaperList/releases/download/v0.1.1/PaperList-v0.1.1-Windows-x64.zip). Choose **Extract All** in File Explorer. Keep the `bin` folder next to the launcher.
2. Double-click **PaperList.exe**. The ZIP includes Python. You can export a CV without Office. If prompted, install the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).
3. Click the version to check for updates. PaperList checks at startup and every 12 hours by default. Automatic installation is optional and requires a writable folder.

Windows requires .NET Framework 4.8. The executable has no Authenticode signature. Download it from this repository and compare the SHA-256 on the release page. PaperList uses the `.sig` file for automatic updates.

## 📦 Get started on macOS

1. The desktop ZIP requires **Apple silicon, macOS 14 or later** and Apple’s `/usr/bin/python3` (3.9+). Install the Command Line Tools with `xcode-select --install` if needed.
2. Click **macOS**, unzip the archive and drag **PaperList.app** to Applications. This build has not been notarized by Apple. Verify the download source before opening it.
3. Upgrading from v0.1.0? Stop the old launcher with `Control + C` in Terminal, then open the new app. It uses your existing library.

Click the version in the header to check for updates. By default, PaperList checks at startup and every 12 hours. You can disable automatic checks or installation. Automatic installation requires a writable Applications folder. The interface and promo video are in Chinese.

## 🎓 Export your academic CV

1. Enter a Chinese name or unspaced pinyin such as `李明远` or `limingyuan`. Pick the byline used in your papers, such as `Mingyuan Li`, then confirm the DBLP author and papers.
2. Open “成果统计” for counts by publication type and author role. Add aliases or review individual bylines under “核对署名” to resolve ambiguous matches.
3. Choose “导出学术简历” for a **PDF** or **Word** for an editable **.docx**. The CV includes your own publications. Filters in the statistics view narrow the selection. Private notes stay out of the CV.

**JSON backups contain your entire library, including private notes.** Use PDF or Word when sharing a CV.

## 📚 Build your library

| Task | How it works |
| --- | --- |
| Import papers in bulk | Open “添加论文” and enter your published name. Try your full name in English. Add an affiliation to help distinguish authors with the same name. Check aliases and the DBLP ID, then select your papers. |
| Import a subset | Filter by year, type, title or author. “全选筛选结果” selects all matches, including those outside the current view. Your selections survive filter changes. |
| Add a missing paper | Switch to “DOI 查询”, paste a DOI such as `10.1038/nature14539` or a full DOI URL, and review the record before adding it. |
| Organize your papers | Browse by year or venue. Star a favorite, or click its title to edit details, write a private note or remove the entry. |

<details>
<summary>View screenshots of the home page, paper selection and filters</summary>

![Empty library](https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/previews/home.png)
![Selecting papers from DBLP](https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/previews/choose.png)
![Filtering publications by year and venue](https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/previews/library.png)

</details>

## ❓ FAQ

<details>
<summary><strong>Who can see my profile? What goes online?</strong></summary>

The app listens only on `127.0.0.1` on your computer. There are no accounts or cloud sync. Each launch creates a new session. Keep the startup link private.

- Author search sends the name to [DBLP](https://dblp.org/faq/How%2Bto%2Buse%2Bthe%2Bdblp%2Bsearch%2BAPI.html). When you select an author, PaperList retrieves publications by DBLP ID. Affiliation matching happens locally.
- DOI lookup sends the DOI to [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) and tries [DataCite](https://support.datacite.org/docs/api-get-doi) if no record is found. Opening an external paper link takes you to that site.
- Update checks contact GitHub Releases without sending your profile or publications. You can browse saved papers offline. GitHub issues are public. Remove personal details and keep library files, backups and private notes out of reports.

</details>

<details>
<summary><strong>How do I handle namesakes and duplicates?</strong></summary>

DBLP affiliations can be missing or outdated. Load more matches and check aliases, DBLP IDs and paper titles. Use a DOI to add papers missing from DBLP.

PaperList checks DOIs and DBLP record IDs first. When identifiers are incomplete, it compares titles, years and authors. A preprint and its published version may appear separately. Yearly counts reflect records in your library and exclude citation metrics.

</details>

<details>
<summary><strong>Where is my data? How do I move it to another computer?</strong></summary>

On macOS, PaperList stores your library at `~/Library/Application Support/PaperList/papers.sqlite3`. Export JSON from the top right of the home page and import it on the new computer. Merging keeps existing entries for duplicates and preserves completed profile fields.

Windows stores the library at `%LOCALAPPDATA%\PaperList\papers.sqlite3`. The database and JSON exports have no additional encryption. Users or programs with read access can see their contents. Store backups securely.

</details>

<details>
<summary><strong>How do I run and test the source code?</strong></summary>

Run `python3 -B app.py` in the project directory. If the browser fails to open, run `python3 -B app.py --no-open` and open the address printed in Terminal on the same computer.

- With .NET SDK 8 or later, run `python -B windows/package.py build` to build the Windows x64 ZIP in an empty output directory. Run `PaperList.exe --verify-exports` on Windows to test all three exports with a temporary library.
- On a Mac, build with `macos/package.sh /tmp/PaperList-build` using an empty destination. Run `/tmp/PaperList-build/PaperList.app/Contents/MacOS/PaperList --verify-exports` to test all three save panels against a temporary library.
- Run `python3 -B -m unittest discover -s tests -v` for offline tests. Allow local loopback connections.
- Run `node tests/ui.cjs` with Playwright and Chrome installed. Set `CHROME_PATH` to choose a browser. The tests query public sample records online, use a temporary library to verify imports, filters, duplicate handling, favorites, notes, backups and restarts, and refresh the screenshots in `previews`.

</details>
