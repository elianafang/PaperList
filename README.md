<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a></p>

<p align="center"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1528594/static/logo.svg" width="96" alt="PaperList"></p>
<h1 align="center">PaperList</h1>
<p align="center">
  <strong>自己的学术主页，留在自己的电脑上。</strong><br>
  从 DBLP 或 DOI 导入论文，统计个人成果，一键导出 PDF 或 Word 学术简历。
</p>
<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/sources-zh.svg" height="20" alt="作者检索 · DBLP　DOI · Crossref / DataCite"><br>
  <img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1348f8e/docs/runtime.svg" height="20" alt="v0.1.1 · macOS ZIP · Windows x64">
</p>
<p align="center">
  <a href="https://github.com/elianafang/PaperList/releases/download/v0.1.1/PaperList-v0.1.1-macOS.zip"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1348f8e/docs/actions/get-mac.svg" width="90" alt="下载 macOS"></a>
  <a href="https://github.com/elianafang/PaperList/releases/download/v0.1.1/PaperList-v0.1.1-Windows-x64.zip"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@1348f8e/docs/actions/get-windows.svg" width="108" alt="下载 Windows x64"></a>
  <a href="https://elianafang.github.io/PaperList/"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/actions/promo-zh.svg" width="101" alt="观看宣传片"></a>
  <a href="https://github.com/elianafang/PaperList/issues/new"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/actions/feedback-zh.svg" width="88" alt="反馈建议"></a>
</p>

<p align="center"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/paperlist.gif" width="1024" alt="检索作者、批量勾选论文、按年份筛选和用 DOI 添加单篇论文"></p>
<p align="center"><em>动图使用公开文献演示。首次打开时，你的论文库为空。</em></p>

## 📦 在 Windows 上开始使用

1. 下载 [Windows 10/11 x64 便携版](https://github.com/elianafang/PaperList/releases/download/v0.1.1/PaperList-v0.1.1-Windows-x64.zip)，在资源管理器中选择「全部解压」。请保留 `bin` 文件夹和启动程序的相对位置。
2. 双击 **PaperList.exe**。已内置 Python，无需安装 Office。若提示缺少 WebView2，请安装 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
3. 点击版本号可手动检查更新。默认启动时及每 12 小时自动检查，支持关闭自动安装。请将整个文件夹放在可写位置。

Windows 版使用 .NET Framework 4.8。应用尚未使用 Windows 代码签名证书签名，请从本仓库下载并核对发布页上的 SHA-256。`.sig` 由应用自动更新时使用。

## 📦 在 Mac 上开始使用

1. 使用 **Apple 芯片、macOS 14 或更高版本**。桌面版调用 Apple 命令行工具提供的 `/usr/bin/python3`（3.9+）。若未安装，可在终端运行 `xcode-select --install`。
2. 点击上方「macOS」，解压 ZIP，将 **PaperList.app** 拖入「应用程序」后打开。此版本尚未通过 Apple 公证，请核对下载来源。
3. 从 v0.1.0 升级时，请先在旧版终端按 `Control + C` 退出，再打开新版。原有论文库保留，无需重新导入。

点击页顶版本号可检查更新。默认启动时检查，此后每 12 小时检查一次。可分别关闭自动检查和自动安装。自动安装需要应用位于可写的「应用程序」目录。

## 🎓 导出学术简历

1. 输入中文名或连写拼音，例如 `李明远` 或 `limingyuan`。从候选中选择论文上的署名，如 `Mingyuan Li`，核对 DBLP 作者和论文后再导入。
2. 在「成果统计」查看期刊、会议和作者身份。遇到重名或署名变体，可补充别名，或在「核对署名」中逐篇确认。
3. 点「导出学术简历」保存 **PDF**，点「Word」保存可编辑的 **.docx**。默认收录本人成果，在成果页筛选后只导出匹配项。私人笔记不写入简历。

**JSON 用于备份和恢复整个论文库**，包含私人笔记。分享简历时请选 PDF 或 Word。

## 📚 整理论文

| 我想做什么 | 怎么做 |
| --- | --- |
| 一次导入多篇 | 在「添加论文」中填写论文上的署名，建议用英文全名。可填写署名单位帮助区分同名作者。核对别名和 DBLP ID 后，勾选要导入的论文。 |
| 只选一部分 | 按年份、类型、标题或作者筛选，再点「全选筛选结果」。尚未滚动到的匹配论文也会选中，切换筛选会保留已选项。 |
| 补录单篇 | 切换到「DOI 查询」，输入 `10.1038/nature14539` 或完整 DOI 链接，核对预览后添加。 |
| 整理主页 | 按年份和发表渠道查看论文。点击星标收藏，点击论文标题可编辑信息、写私人笔记或移除条目。 |

<details>
<summary>查看主页、批量勾选和筛选截图</summary>

![首次打开的主页](https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/previews/home.png)
![从 DBLP 批量选择论文](https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/previews/choose.png)
![按年份和发表渠道筛选](https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/previews/library.png)

</details>

## ❓ 常见问题

<details>
<summary><strong>主页会公开吗？哪些信息会发到网上？</strong></summary>

主页只在本机 `127.0.0.1` 提供访问，无需注册，没有云同步。每次启动都会生成新的会话凭据，请勿分享启动链接。

- 查找作者时向 [DBLP](https://dblp.org/faq/How%2Bto%2Buse%2Bthe%2Bdblp%2Bsearch%2BAPI.html) 发送姓名，选定作者后再按 DBLP ID 获取论文。署名单位只在本机比对。
- 查询 DOI 时向 [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) 发送 DOI，未找到时再查 [DataCite](https://support.datacite.org/docs/api-get-doi)。打开论文的外部链接会访问相应网站。
- 版本检查访问 GitHub Releases，不发送论文或个人资料。已导入的论文可离线查看。GitHub 反馈公开可见，请先遮住个人信息，不要上传论文库、备份或私人笔记。

</details>

<details>
<summary><strong>遇到同名作者或重复论文怎么办？</strong></summary>

DBLP 的机构信息可能缺失或过时。可以分批查看更多同名作者，对照别名、DBLP ID 和论文标题确认。未找到的论文可用 DOI 补录。

PaperList 优先按 DOI 和 DBLP 记录 ID 识别重复项，标识不全时再比较标题、年份和作者。预印本和正式版可能分开收录。年度统计只计算本机收录的论文，不包含引用次数。

</details>

<details>
<summary><strong>数据存在哪里？如何换电脑？</strong></summary>

Windows 论文库位于 `%LOCALAPPDATA%\PaperList\papers.sqlite3`。Mac 上的论文库位于 `~/Library/Application Support/PaperList/papers.sqlite3`。在主页右上角导出 JSON，在新电脑上导入即可。合并时保留已有的重复条目和已填写的主页资料。

数据库和 JSON 备份没有额外加密。能读取文件的本机用户或程序也能查看内容，请妥善保管备份。

</details>

<details>
<summary><strong>如何从源码运行和测试？</strong></summary>

在项目目录执行 `python3 -B app.py`。若浏览器未自动打开，可运行 `python3 -B app.py --no-open`，再用本机浏览器打开终端显示的地址。

- Windows x64 打包需要 .NET 8 或更高版本的 SDK。运行 `python -B windows/package.py build`，使用新建的空目录作为输出位置。运行 `PaperList.exe --verify-exports` 可用临时库测试三种导出。
- 在 Mac 上用 `macos/package.sh /tmp/PaperList-build` 构建，目标目录应为空。用 `/tmp/PaperList-build/PaperList.app/Contents/MacOS/PaperList --verify-exports` 在临时论文库中测试三个保存窗口。
- 离线测试运行 `python3 -B -m unittest discover -s tests -v`，需要允许本机回环监听。
- 界面测试运行 `node tests/ui.cjs`，需要 Playwright 和 Chrome。可用 `CHROME_PATH` 指定浏览器。测试会联网检索公开示例，在独立临时库中验证导入、筛选、去重、收藏、笔记、备份和重启，并更新 `previews` 下的截图。

</details>
