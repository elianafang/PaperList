<p align="center"><img src="static/logo.svg" width="68" alt="PaperList"></p>
<h1 align="center">PaperList</h1>
<p align="center">自己的学术主页，留在自己的电脑上。</p>
<p align="center">A local, private publication list with DOI lookup and batch import from DBLP.</p>
<p align="center"><a href="https://github.com/elianafang/PaperList/releases/latest"><b>下载最新版</b></a> · <a href="https://github.com/elianafang/PaperList/issues">反馈问题</a></p>

输入 DOI 添加单篇论文，或者按姓名查找 DBLP 作者，核对署名单位后批量勾选。主页按年份和发表渠道汇总记录，支持搜索、收藏和私人笔记。

![PaperList 本机个人主页与两种导入方式](previews/home.png)

<details>
<summary>查看批量选择和导入后的主页</summary>

以下截图使用公开文献演示，首次启动时论文库为空。

![批量选择论文](previews/choose.png)
![导入后按年份和发表渠道筛选](previews/library.png)

</details>

## 在 Mac 上使用

1. 在 Releases 下载 `PaperList-v0.1.0-macOS.zip` 并解压。在 Finder 里双击 **打开 PaperList.command**。浏览器会打开个人主页。使用期间保留终端窗口。
2. 按作者导入时，填写论文上的署名。建议用英文全名，署名单位可选。若出现同名作者，先核对单位、别名和 DBLP ID，再查看论文。DBLP 的作者机构可能缺失或者是历史单位。
3. 勾选要添加的论文。可先按年份、类型、标题或作者筛选，再点「全选筛选结果」。全选包含还没滚动加载出来的匹配论文，切换筛选会保留已选项。第一次导入时可以同时保存主页资料。
4. 如果论文没有出现在 DBLP 中，可在「添加论文」中切换到「DOI 查询」。例如 `10.1038/nature14539` 或 `https://doi.org/10.1038/nature14539`。确认预览再添加。
5. 在主页点论文标题可以修改信息、记录笔记或移除条目。点星标可收藏。右上角可以导出 JSON 或合并已有备份。恢复时保留同一论文的现有记录，也保留已填写的主页资料。
6. 返回终端按 Control + C 停止服务。再次使用时仍从启动器打开，旧会话链接不能复用。

需要 Python 3.9 及以上，无需第三方运行库。也可以在项目目录执行 `python3 -B app.py`。如默认浏览器无法启动，运行 `python3 -B app.py --no-open` 并在本机浏览器打开终端给出的私密地址。

## 私密范围

- 服务仅监听电脑本机的 `127.0.0.1`。每次启动会生成新的会话凭据，请勿分享启动链接。无需注册，无公开个人主页，无云同步。
- 论文库在 Mac 上保存为 `~/Library/Application Support/PaperList/papers.sqlite3`。本机数据库和 JSON 备份未另行加密，同一系统账户下能读取文件的程序或用户也能看到内容。
- 作者检索向 [DBLP](https://dblp.org/faq/How%2Bto%2Buse%2Bthe%2Bdblp%2Bsearch%2BAPI.html) 发送姓名，选定作者后再按其 DBLP ID 读取发表记录。单位仅用于本机比对，同名档案按批加载。外部数据源仅在查找时使用，已有论文可以离线浏览。
- DOI 查询使用 [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/)，未找到时再查询 [DataCite](https://support.datacite.org/docs/api-get-doi)。点击论文详情中的外部链接会打开对应网站。
- 重复识别优先使用 DOI 与 DBLP 记录 ID，标识不全时再比较标题、年份和作者。预印本和正式版本可能分开收录。年度统计按本机收录的记录计算，不包含引文统计。

## 开发验证

- 运行 `python3 -B -m unittest discover -s tests -v` 做离线测试，需要允许本机回环监听。
- 使用已装 Playwright 和 Chrome 的环境运行 `node tests/ui.cjs`，可用环境变量 `CHROME_PATH` 指定浏览器。它会联网检索公开示例，用独立临时库测试两种导入、同名筛选、去重、收藏、笔记、备份和重启，并更新 `previews` 下的截图。
