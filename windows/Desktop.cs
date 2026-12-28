using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("PaperList")]
[assembly: System.Reflection.AssemblyVersion("0.1.1.0")]

sealed class Desktop : Form {
    readonly WebView2 web = new WebView2 { Dock=DockStyle.Fill, DefaultBackgroundColor=Color.FromArgb(16,16,18) };
    readonly string bin = AppDomain.CurrentDomain.BaseDirectory;
    readonly string data;
    readonly bool test;
    Process service;
    string origin;
    bool closing, saving;
    int result = 1;

    [STAThread]
    public static int Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using (var form = new Desktop(args.Length==1 && args[0]=="--verify-exports")) {
            Application.Run(form);
            return form.result;
        }
    }

    Desktop(bool verify) {
        test = verify;
        data = test ? Path.Combine(Path.GetTempPath(),"PaperList-check-"+Guid.NewGuid().ToString("N")) :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PaperList");
        Text = "PaperList";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(area.Width,1200),Math.Min(area.Height,840));
        MinimumSize = new Size(700,500);
        BackColor = web.DefaultBackgroundColor;
        Controls.Add(web);
        Shown += async (sender,e) => {
            try { await Start(); }
            catch (Exception ex) { Fail("无法启动 PaperList。请解压整个文件夹，确认已安装 Microsoft Edge WebView2 运行时。",ex); }
        };
        FormClosing += (sender,e) => {
            if (saving && e.CloseReason==CloseReason.UserClosing) {e.Cancel=true;return;}
            closing = true;
            if (service!=null) {
                try {
                    service.StandardInput.Close();
                    if (!service.WaitForExit(3500)) service.Kill();
                } catch (InvalidOperationException) {} catch (IOException) {}
                service.Dispose();
            }
        };
    }

    void Fail(string msg, Exception ex) {
        if (closing) return;
        if (test) Console.Error.WriteLine(msg+" "+ex);
        else MessageBox.Show(this,msg,"PaperList",MessageBoxButtons.OK,MessageBoxIcon.Warning);
        result=1; saving=false; Close();
    }

    async Task Start() {
        Directory.CreateDirectory(data);
        var info=new ProcessStartInfo(Path.Combine(bin,"python","python.exe"),
            "-I -B -u -X utf8 app.py --desktop"+(test ? " --data-dir \""+data+"\"" : "")) {
            WorkingDirectory=Path.Combine(bin,"site"), UseShellExecute=false, CreateNoWindow=true,
            RedirectStandardOutput=true, RedirectStandardInput=true, RedirectStandardError=true
        };
        if (!test && Environment.GetEnvironmentVariable("PAPERLIST_PORTABLE")=="1")
            info.EnvironmentVariables["PAPERLIST_WIN_HOST"]="1";
        service=Process.Start(info);
        service.ErrorDataReceived += (sender,e)=>{if(test && e.Data!=null)Console.Error.WriteLine(e.Data);};
        service.BeginErrorReadLine();
        var ready=service.StandardOutput.ReadLineAsync();
        if (await Task.WhenAny(ready, Task.Delay(20000))!=ready) throw new TimeoutException();
        string link=await ready;
        if (link==null || !Regex.IsMatch(link,@"^http://127\.0\.0\.1:[0-9]+/#[a-zA-Z0-9_-]{43}$"))
            throw new InvalidDataException("Local library unavailable.");
        origin=new Uri(link).GetLeftPart(UriPartial.Authority)+"/";
        WatchService();
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"WebView2"));
        await web.EnsureCoreWebView2Async(env);
        var core=web.CoreWebView2;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.NavigationStarting += (sender,e)=> { e.Cancel=e.Uri!=link && e.Uri!=origin; };
        core.NewWindowRequested += (sender,e)=> {
            e.Handled=true;
            Uri url;
            if (e.IsUserInitiated && Uri.TryCreate(e.Uri,UriKind.Absolute,out url) && url.Scheme=="https" &&
                (url.Host=="dblp.org" || url.Host=="doi.org" || url.Host=="github.com")) {
                try { Process.Start(new ProcessStartInfo(url.AbsoluteUri){UseShellExecute=true}); }
                catch (Exception) { MessageBox.Show("无法打开默认浏览器。"); }
            }
        };
        core.PermissionRequested += (sender,e)=> { e.State=CoreWebView2PermissionState.Deny; };
        core.DownloadStarting += (sender,e)=> {e.Cancel=true;};
        await core.AddScriptToExecuteOnDocumentCreatedAsync("window.paperListWindows=true;");
        core.WebMessageReceived += (sender,e)=> {
            if (e.Source!=origin || saving || closing) return;
            string message;
            try { message=e.TryGetWebMessageAsString(); }
            catch (ArgumentException) { return; }
            if(message==null)return;
            saving=true;
            BeginInvoke(new Action(async ()=>await Save(message)));
        };
        core.Navigate(link);
        if(test) await Verify();
        else {
            await WaitFor("!!document.querySelector('main .hero')");
            Console.WriteLine("ready");
            result=0;
        }
    }

    async void WatchService() {
        try {
            var line=await service.StandardOutput.ReadLineAsync();
            if (closing) return;
            if (!test && line!=null && Regex.IsMatch(line,@"^upgrade [a-f0-9]{32}$")) {
                Console.WriteLine(line);
                result=42; Close(); return;
            }
            Fail("本机服务已退出，请重新打开 PaperList。",null);
        } catch(Exception ex) { if(!closing) Fail("本机连接已断开。",ex); }
    }

    async Task Save(string message) {
        string temp=null, answer="failed";
        try {
            string[] fields=message.Split(new[]{'\n'},3);
            string ext=fields[0];
            if (fields.Length!=3 || (ext!="pdf" && ext!="docx" && ext!="json")) throw new InvalidDataException();
            string stem=fields[1];
            foreach (char c in Path.GetInvalidFileNameChars()) stem=stem.Replace(c,'_');
            string label=ext=="pdf"?"PDF 学术简历":ext=="docx"?"Word 学术简历":"PaperList 备份";
            string path;
            using (var dialog=new SaveFileDialog {
                DefaultExt=ext, AddExtension=true, OverwritePrompt=true, RestoreDirectory=true,
                FileName=stem+"."+ext, Filter=label+" (*."+ext+")|*."+ext
            }) {
                if (test) path=Path.Combine(data,Path.GetFileName(dialog.FileName));
                else {
                    if (dialog.ShowDialog(this)!=DialogResult.OK) {answer="cancel";return;}
                    path=dialog.FileName;
                }
            }
            if (!String.Equals(Path.GetExtension(path),"."+ext,StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("File extension mismatch.");
            temp=Path.Combine(Path.GetDirectoryName(path),".pl-"+Guid.NewGuid().ToString("N")+"."+ext);
            if (ext=="pdf") {
                if(await web.CoreWebView2.ExecuteScriptAsync("!!document.querySelector('#cvPrint p')")!="true")
                    throw new InvalidDataException("Missing CV.");
                var settings=web.CoreWebView2.Environment.CreatePrintSettings();
                settings.ShouldPrintHeaderAndFooter=false;
                settings.ShouldPrintBackgrounds=false;
                settings.PageWidth=210/25.4;
                settings.PageHeight=297/25.4;
                if(!await web.CoreWebView2.PrintToPdfAsync(temp,settings)) throw new IOException("PDF failed.");
            } else File.WriteAllBytes(temp,Convert.FromBase64String(fields[2]));
            string magic=ext=="pdf"?"%PDF-":ext=="docx"?"PK\u0003\u0004":"{";
            using(var stream=File.OpenRead(temp)) {
                foreach(byte b in Encoding.ASCII.GetBytes(magic))
                    if(stream.ReadByte()!=b) throw new InvalidDataException("Invalid file type.");
            }
            if(File.Exists(path)) File.Replace(temp,path,null);
            else File.Move(temp,path);
            answer="saved";
        } catch(Exception ex) {
            if(test) Console.Error.WriteLine(ex);
        } finally {
            if(temp!=null) {try {File.Delete(temp);} catch (IOException) {} catch (UnauthorizedAccessException) {}}
            saving=false;
            if(!closing) web.CoreWebView2.PostWebMessageAsString(answer);
        }
    }

    async Task WaitFor(string expression) {
        for(int i=0;i<120;i++) {
            await Task.Delay(150);
            if(await web.CoreWebView2.ExecuteScriptAsync(expression)=="true") return;
        }
        throw new TimeoutException(expression);
    }

    // This mode always starts with a temporary database, a separate WebView
    // profile and synthetic data. It never invokes dialogs or the update channel.
    async Task Verify() {
        await WaitFor("!!document.querySelector('main .hero')");
        await web.CoreWebView2.ExecuteScriptAsync(@"void api('add',{profile:{name:'Li Mingyuan'},papers:[
          {title:'Offline Test Paper',year:'2026',kind:'journal',authors:['Mingyuan Li'],note:'PRIVATE_NOTE'}
        ]}).then(r=>{state=r;render()})");
        await WaitFor("!!document.querySelector('.cvActions .primary')");
        foreach(string ext in new[]{"pdf","docx","json"}) {
            string command=ext=="json"?"void backup()":"document.querySelector('[data-value="+ext+"]').click()";
            await web.CoreWebView2.ExecuteScriptAsync(command);
            await WaitFor("!cvBusy && !savingOnWindows");
            var files=Directory.GetFiles(data,"*."+ext);
            if(files.Length!=1 || new FileInfo(files[0]).Length<100) throw new InvalidDataException(ext);
            Console.WriteLine("Verified "+ext+" "+new FileInfo(files[0]).Length);
        }
        result=0;Close();
    }
}
