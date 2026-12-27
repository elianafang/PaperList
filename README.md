<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a></p>

<p align="center"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/static/logo.svg" width="96" alt="PaperList"></p>
<h1 align="center">PaperList</h1>
<p align="center">
  <strong>自己的学术主页，留在自己的电脑上。</strong><br>
  按姓名从 DBLP 批量勾选论文，用 DOI 补录，离线也能随时查阅。
</p>
<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/sources-zh.svg" height="20" alt="作者检索 · DBLP　DOI · Crossref / DataCite"><br>
  <img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/runtime.svg" height="20" alt="v0.1.0 · macOS ZIP · Python 3.9+">
</p>
<p align="center">
  <a href="https://github.com/elianafang/PaperList/releases/download/v0.1.0/PaperList-v0.1.0-macOS.zip"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/actions/download-zh.svg" height="40" alt="立即下载"></a>
  <a href="https://elianafang.github.io/PaperList/"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/actions/promo-zh.svg" height="40" alt="观看宣传片"></a>
  <a href="https://github.com/elianafang/PaperList/issues/new"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/actions/feedback-zh.svg" height="40" alt="反馈建议"></a>
</p>

<p align="center"><img src="https://cdn.jsdelivr.net/gh/elianafang/PaperList@7565944/docs/paperlist.gif" width="1024" alt="检索作者、批量勾选论文、按年份筛选和用 DOI 添加单篇论文"></p>
<p align="center"><em>动图使用公开文献演示。首次打开时，你的论文库为空。</em></p>

## 📦 在 Mac 上开始使用

1. 确认已安装 **Python 3.9 或更高版本**。无需安装第三方依赖。
2. 点击上方「立即下载」或前往 [Releases](https://github.com/elianafang/PaperList/releases/latest) 获取 ZIP。解压后，在访达中双击 **打开 PaperList.command**。
3. 浏览器会自动打开主页。使用期间请保留终端窗口，结束时回到终端按 `Control + C`。下次双击启动器即可继续使用。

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
- 已导入的论文可离线查看。GitHub 反馈公开可见，请先遮住个人信息，不要上传论文库、备份或私人笔记。

</details>

<details>
<summary><strong>遇到同名作者或重复论文怎么办？</strong></summary>

DBLP 的机构信息可能缺失或过时。可以分批查看更多同名作者，对照别名、DBLP ID 和论文标题确认。未找到的论文可用 DOI 补录。

PaperList 优先按 DOI 和 DBLP 记录 ID 识别重复项，标识不全时再比较标题、年份和作者。预印本和正式版可能分开收录。年度统计只计算本机收录的论文，不包含引用次数。

</details>

<details>
<summary><strong>数据存在哪里？如何换电脑？</strong></summary>

Mac 上的论文库位于 `~/Library/Application Support/PaperList/papers.sqlite3`。在主页右上角导出 JSON，在新电脑上导入即可。合并时保留已有的重复条目和已填写的主页资料。

数据库和 JSON 备份没有额外加密。能读取文件的本机用户或程序也能查看内容，请妥善保管备份。

</details>

<details>
<summary><strong>如何从源码运行和测试？</strong></summary>

在项目目录执行 `python3 -B app.py`。若浏览器未自动打开，可运行 `python3 -B app.py --no-open`，再用本机浏览器打开终端显示的地址。

- 离线测试运行 `python3 -B -m unittest discover -s tests -v`，需要允许本机回环监听。
- 界面测试运行 `node tests/ui.cjs`，需要 Playwright 和 Chrome。可用 `CHROME_PATH` 指定浏览器。测试会联网检索公开示例，在独立临时库中验证导入、筛选、去重、收藏、笔记、备份和重启，并更新 `previews` 下的截图。

</details>
