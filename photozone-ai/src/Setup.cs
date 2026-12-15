using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
[assembly: AssemblyTitle("PhotoZone AI Setup")]
[assembly: AssemblyVersion("0.1.0.0")]
namespace PhotoZone {
sealed class Setup:Window{
    static readonly string home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PhotoZone AI","App");
    static readonly string exe=Path.Combine(home,"PhotoZoneAI.exe");
    static readonly string link=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"PhotoZone AI.lnk");
    static readonly string desktop=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"PhotoZone AI.lnk");
    CheckBox icon,open;
    TextBlock info;
    Button install,remove;
    [STAThread] static void Main(){
        new Application().Run(new Setup());
    }
    public Setup(){
        Title="PhotoZone AI Setup";Width=550;SizeToContent=SizeToContent.Height;WindowStartupLocation=WindowStartupLocation.CenterScreen;
        ResizeMode=ResizeMode.CanMinimize;FontFamily=new FontFamily("Segoe UI");FontSize=14;Background=Brushes.White;
        var body=new StackPanel{Margin=new Thickness(28)};
        Content=body;
        body.Children.Add(StyleKit.Label("PhotoZone AI",28,true));
        body.Children.Add(StyleKit.Label("English voice control   /   Windows x64   /   Preview 0.1",15));
        body.Children.Add(StyleKit.Label("This installs the desktop app, whisper.cpp and a Start menu shortcut for your Windows account. No startup service, administrator privileges or microphone access is requested by setup."));
        body.Children.Add(StyleKit.Label(home,13,true));
        body.Children.Add(StyleKit.Label("Choose one English model in the app. The smallest is 32.2 MB. You can also import a matching file without going online."));
        icon=StyleKit.Check("Add a desktop shortcut",false);open=StyleKit.Check("Open PhotoZone AI after setup",true);
        body.Children.Add(icon);body.Children.Add(open);
        info=StyleKit.Label("App and model license notices are included in the installation folder.",13);
        body.Children.Add(info);
        install=StyleKit.ActionButton(File.Exists(exe)?"Repair / update":"Install for me",()=>Run(false),true);
        remove=StyleKit.ActionButton("Remove app",()=>Run(true));remove.IsEnabled=File.Exists(exe);
        body.Children.Add(StyleKit.Row(install,remove,StyleKit.ActionButton("Close",Close)));
    }
    static void Shortcut(string location,bool deleting){
        if(deleting&&!File.Exists(location))return;
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic item=shell.CreateShortcut(location);
        if(File.Exists(location)&&!string.Equals(item.TargetPath,exe,StringComparison.OrdinalIgnoreCase))return;
        if(deleting){File.Delete(location);return;}
        item.TargetPath=exe;item.WorkingDirectory=home;item.Description="PhotoZone AI desktop voice control";item.Arguments="";item.Save();
    }
    static byte[] Hash(Stream input){using(var sha=SHA256.Create())return sha.ComputeHash(input);}
    internal static void Package(string folder,bool removeFiles){
        using(var zip=new ZipArchive(typeof(Setup).Assembly.GetManifestResourceStream("payload"),ZipArchiveMode.Read)){
            if(zip.GetEntry("PhotoZoneAI.exe")==null||zip.GetEntry("whisper-cli.exe")==null)throw new InvalidDataException("Missing application files.");
            if(!removeFiles)Directory.CreateDirectory(folder);
            foreach(var entry in zip.Entries){
                if(!Regex.IsMatch(entry.FullName,@"^(?:PhotoZoneAI\.exe|whisper-cli\.exe|whisper\.dll|ggml[-a-z0-9]*\.dll|[A-Za-z.-]+\.txt)$"))throw new InvalidDataException("Unexpected package entry.");
                var file=Path.Combine(folder,entry.FullName);
                if(File.Exists(file)&&(File.GetAttributes(file)&FileAttributes.ReparsePoint)!=0)throw new IOException("A file link prevents installation.");
                if(removeFiles){
                    if(!File.Exists(file))continue;
                    bool same;
                    using(var src=entry.Open())using(var dest=File.OpenRead(file))same=Hash(src).SequenceEqual(Hash(dest));
                    if(same)File.Delete(file);
                }else{
                    string tmp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
                    try{
                        entry.ExtractToFile(tmp);
                        if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);
                    }finally{if(File.Exists(tmp))File.Delete(tmp);}
                }
            }
        }
    }
    void Run(bool deleting){
        if(deleting&&MessageBox.Show(this,"Remove matching PhotoZone AI files and shortcuts? Downloaded models are kept in the Models folder.","Remove PhotoZone AI",MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
        try{
            if(Process.GetProcessesByName("PhotoZoneAI").Length>0){info.Text="Quit PhotoZone AI before continuing.";return;}
            Package(home,deleting);Shortcut(link,deleting);if(deleting||icon.IsChecked==true)Shortcut(desktop,deleting);
            remove.IsEnabled=!deleting;
            if(deleting){install.Content="Install for me";info.Text="Removed matching files. Model downloads are unchanged.";return;}
            info.Text="Installed. Open PhotoZone AI from Start to choose your speech model.";
            install.Content="Repair / update";
            if(open.IsChecked==true){Process.Start(new ProcessStartInfo(exe){UseShellExecute=false,WorkingDirectory=home});Close();}
        }catch(Exception e){info.Text=e.GetBaseException().Message+" Close the desktop app and try again.";}
    }
}
}
