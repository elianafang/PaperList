using System;
using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("PaperList")]
[assembly: System.Reflection.AssemblyVersion("0.1.1.0")]

// The small launcher stays outside bin. The running app, runtime and libraries
// are replaced together, only after a verified update and a clean exit.
static class Launcher {
    static readonly string root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string bin=Path.Combine(root,"bin");
    static string rollback, staged;
    static bool test;

    static void CheckDirectory(string path) {
        if ((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0) throw new IOException();
    }

    static void Swap(string id) {
        staged=Path.Combine(root,".update-"+id);
        string candidate=Path.Combine(staged,"bin");
        CheckDirectory(bin);CheckDirectory(staged);CheckDirectory(candidate);
        if (!File.Exists(Path.Combine(candidate,"PaperList.Desktop.exe"))) throw new InvalidDataException();
        string previous=Path.Combine(staged,"previous");
        Directory.Move(bin,previous);
        rollback=previous;
        try { Directory.Move(candidate,bin); }
        catch { Restore();throw; }
    }

    static void Restore() {
        if (rollback==null) return;
        if (Directory.Exists(bin)) Directory.Move(bin,Path.Combine(staged,"failed"));
        Directory.Move(rollback,bin);
        rollback=null;
    }

    [STAThread] public static int Main(string[] args) {
        test=args.Length==1 && args[0]=="--verify-exports";
        try {
            while(true) {
                var start=new ProcessStartInfo(Path.Combine(bin,"PaperList.Desktop.exe"),test?"--verify-exports":""){
                    UseShellExecute=false,WorkingDirectory=bin,RedirectStandardOutput=true,
                    RedirectStandardError=true,CreateNoWindow=true
                };
                start.EnvironmentVariables["PAPERLIST_PORTABLE"]="1";
                string request=null;
                using(var process=Process.Start(start)) {
                    process.ErrorDataReceived+=(s,e)=>{if(test && e.Data!=null)Console.Error.WriteLine(e.Data);};
                    process.BeginErrorReadLine();
                    string line;
                    while((line=process.StandardOutput.ReadLine())!=null) {
                        if(test) Console.WriteLine(line);
                        if(line=="ready") rollback=null;
                        if(Regex.IsMatch(line,@"^upgrade [a-f0-9]{32}$"))request=line.Substring(8);
                    }
                    process.WaitForExit();
                    if(rollback!=null) {Restore();continue;}
                    if(test || process.ExitCode!=42 || request==null) return process.ExitCode;
                }
                Swap(request);
            }
        } catch(Exception ex) {
            if(test) Console.Error.WriteLine(ex);
            else {
                try { Restore(); } catch (IOException) {}
                MessageBox.Show("无法启动或替换程序。请关闭其他 PaperList 窗口，将完整压缩包解压到可写目录后重试。论文库保存在本机用户目录。","PaperList");
            }
            return 1;
        }
    }
}
