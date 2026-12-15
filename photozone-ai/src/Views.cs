using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Microsoft.Win32;
using System.Text.RegularExpressions;

namespace PhotoZone {
sealed partial class ConsoleWindow:Window {
    readonly TabControl tabs=new TabControl{BorderBrush=StyleKit.Line};
    readonly ComboBox models=StyleKit.Select(Model.All,Math.Max(0,Array.FindIndex(Model.All,v=>v.Installed)));
    readonly ComboBox input=StyleKit.Select(new[]{"Windows default microphone"},0),level=StyleKit.Select(new[]{"Quiet speech","Normal","Noisy room"},1);
    readonly CheckBox quality=StyleKit.Check("Prefer accuracy over speed"),actions=StyleKit.Check("Allow desktop actions for this session"),
        allowMic=StyleKit.Check("Allow local microphone use when I start listening"),prefix=StyleKit.Check("Require “PhotoZone” before commands"),
        correct=StyleKit.Check("Correct common spelling mistakes in dictated text",true),beam=StyleKit.Check("Careful decoding (slower)"),
        captions=StyleKit.Check("Show recognized speech on the floating bar",true);
    readonly Slider pause=new Slider{Minimum=.5,Maximum=3.5,Value=1.1,TickFrequency=.1,IsSnapToTickEnabled=true,Width=240,Margin=new Thickness(0,7,10,6)};
    readonly TextBlock modelInfo=StyleKit.Label(""),specs=StyleKit.Label(""),status=StyleKit.Label(""),hotkeys=StyleKit.Label("",12),progressText=StyleKit.Label("",13);
    readonly ProgressBar progress=new ProgressBar{Height=5,Margin=new Thickness(0,8,0,6),Maximum=100};
    readonly Dictionary<string,string> favorites=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    Button get,cancel,start,import;
    CancellationTokenSource download;
    Model Choice{get{return (Model)models.SelectedItem;}}
    StackPanel Tab(string name){
        var panel=new StackPanel{Margin=new Thickness(21,14,21,20)};
        tabs.Items.Add(new TabItem{Header=name,Padding=new Thickness(15,9,15,9),Content=new ScrollViewer{Content=panel,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled}});
        return panel;
    }
    void Help(StackPanel p,string title,string text){
        p.Children.Add(StyleKit.Label(title,18,true));p.Children.Add(StyleKit.Label(text));
    }
    public ConsoleWindow(){
        Title="PhotoZone AI   •   Voice control";FontFamily=new FontFamily("Segoe UI");FontSize=14;
        Width=Math.Min(770,SystemParameters.WorkArea.Width);Height=Math.Min(746,SystemParameters.WorkArea.Height);
        MinHeight=400;MinWidth=480;WindowStartupLocation=WindowStartupLocation.CenterScreen;Background=StyleKit.Ice;Foreground=StyleKit.Ink;
        var shell=new DockPanel{Margin=new Thickness(20,12,20,16)};Content=shell;
        var title=new DockPanel();
        var exit=StyleKit.ActionButton("Quit",Close);exit.VerticalAlignment=VerticalAlignment.Center;DockPanel.SetDock(exit,Dock.Right);title.Children.Add(exit);
        title.Children.Add(StyleKit.Label("PhotoZone AI    /    English voice control",22,true));DockPanel.SetDock(title,Dock.Top);shell.Children.Add(title);
        var bottom=new StackPanel();DockPanel.SetDock(bottom,Dock.Bottom);shell.Children.Add(bottom);
        bottom.Children.Add(status);
        bottom.Children.Add(allowMic);bottom.Children.Add(actions);
        start=StyleKit.ActionButton("Start listening",Toggle,true);
        var hide=StyleKit.ActionButton("Show floating bar",delegate{ShowBar();Hide();});
        bottom.Children.Add(StyleKit.Row(start,hide,StyleKit.ActionButton("Voice guide",delegate{tabs.SelectedIndex=3;})));
        bottom.Children.Add(hotkeys);shell.Children.Add(tabs);
        actions.Checked+=delegate{Policy();};actions.Unchecked+=delegate{Policy();};Policy();
        BuildModels();BuildAudio();BuildApps();BuildGuide();
        Closing+=delegate{if(download!=null)download.Cancel();Finish();};
    }
    void Policy(){
        status.Text=actions.IsChecked==true?"Desktop actions enabled. Clicks, edits such as Paste, and sensitive commands require a manual decision. Dictation types directly.":"Preview mode  ·  Hear commands and see the proposed action without controlling other apps.";
    }
    void BuildModels(){
        var p=Tab("Speech models");
        Help(p,"Choose an English model","Optional PC check reads available and total memory, logical CPU count and free disk space once. These numbers stay here.");
        p.Children.Add(StyleKit.Row(StyleKit.ActionButton("Check this PC",delegate{
            var device=Device.Inspect();int i=device.Pick(quality.IsChecked==true);
            specs.Text=device+"\n"+(i<0?"No comfortable fit right now. Close other apps and check again.":"Suggested for current headroom: "+Model.All[i].Name);
            if(i>=0&&download==null)models.SelectedIndex=i;
        }),quality));
        p.Children.Add(specs);p.Children.Add(models);p.Children.Add(modelInfo);
        get=StyleKit.ActionButton("Download model",delegate{Acquire(false);},true);
        cancel=StyleKit.ActionButton("Cancel",delegate{if(download!=null)download.Cancel();});cancel.IsEnabled=false;
        import=StyleKit.ActionButton("Import .bin",delegate{Acquire(true);});
        p.Children.Add(StyleKit.Row(get,import,cancel,StyleKit.ActionButton("Model folder",delegate{
            Directory.CreateDirectory(Model.Folder);Process.Start("explorer.exe","\""+Model.Folder+"\"");
        })));
        p.Children.Add(progress);p.Children.Add(progressText);
        p.Children.Add(StyleKit.Label("Downloads come from Hugging Face and are checked against a pinned SHA-256 hash. Local imports must match the selected model. No model or audio is uploaded.",13));
        models.SelectionChanged+=delegate{RefreshModel();};RefreshModel();
    }
    void RefreshModel(){
        var m=Choice;if(m==null)return;
        modelInfo.Text=m.Use+"\nPlan for "+m.Low+"–"+m.High+" MiB during recognition and "+m.Threads+" CPU threads. Memory use varies.";
        progressText.Text=m.Installed?"Local file present. It will be verified before listening.":"Download "+m.Size+" once, then use it offline.";
        get.Content=m.Installed?"Download again":"Download model";progress.Value=0;
    }
    async void Acquire(bool local){
        if(download!=null||session!=null)return;
        var m=Choice;string file=null;
        if(local){
            var choose=new OpenFileDialog{Title="Choose "+m.FileName,Filter="Whisper model|*.bin"};
            if(choose.ShowDialog(this)!=true||session!=null)return;file=choose.FileName;
        }
        var c=download=new CancellationTokenSource();
        models.IsEnabled=get.IsEnabled=start.IsEnabled=import.IsEnabled=false;cancel.IsEnabled=true;
        progress.Value=0;progressText.Text=local?"Verifying local model…":"Connecting to Hugging Face…";
        try{
            if(local)await Task.Run(()=>m.Import(file,c.Token));
            else await m.Fetch(new Progress<int>(value=>{if(download==c){progress.Value=value;progressText.Text=value==100?"Verifying…":"Downloading  ·  "+value+"%";}}),c.Token);
            models.Items.Refresh();models.SelectedItem=m;RefreshModel();progress.Value=100;
            progressText.Text=m.Name+" verified. Allow microphone use below, then start listening.";
        }catch(Exception e){progressText.Text=c.IsCancellationRequested?"Cancelled.":"Model unavailable. "+e.GetBaseException().Message;}
        finally{download=null;c.Dispose();cancel.IsEnabled=false;get.IsEnabled=import.IsEnabled=models.IsEnabled=start.IsEnabled=true;}
    }
    void BuildAudio(){
        var p=Tab("Microphone");
        Help(p,"Audio input","Windows must allow microphone access for desktop apps. Nothing is recorded until you press Start or use the listening shortcut with permission.");
        p.Children.Add(StyleKit.Row(input,StyleKit.ActionButton("List inputs",delegate{input.ItemsSource=Recorder.Inputs();input.SelectedIndex=0;}),
            StyleKit.ActionButton("Privacy settings",delegate{Process.Start("ms-settings:privacy-microphone");})));
        var delay=StyleKit.Label("1.1 seconds");
        pause.ValueChanged+=delegate{delay.Text=pause.Value.ToString("0.0")+" seconds";};
        p.Children.Add(StyleKit.Label("End a phrase after silence",14,true));p.Children.Add(StyleKit.Row(pause,delay,level));
        foreach(var check in new[]{prefix,correct,beam,captions})p.Children.Add(check);
        p.Children.Add(StyleKit.Label("Use headphones. Nearby speech can trigger actions. “Pause listening” always stops capture. Dictation accepts plain speech until “stop dictation”. Shorter pauses respond faster but can split a sentence.",13));
        p.Children.Add(StyleKit.Row(StyleKit.ActionButton("Microsoft VC++ x64 runtime",delegate{Process.Start("https://aka.ms/vs/17/release/vc_redist.x64.exe");})));
    }
    void BuildApps(){
        var p=Tab("Apps");
        Help(p,"Open by name","Built in: Notepad, Calculator, Paint, Magnifier, Snipping Tool, Character Map, File Explorer, Downloads, Documents, Pictures and Browser. Browser opens Bing online.");
        Help(p,"Trusted apps for this session","Pick an installed Windows application you trust and give it a short English name. No scripts, launch arguments or spoken file paths. You review the full path at launch.");
        var alias=new TextBox{MinWidth=220,Padding=new Thickness(6),Margin=new Thickness(0,4,9,4)};
        var list=new ListBox{MaxHeight=150,Margin=new Thickness(0,8,0,8)};
        var note=StyleKit.Label("Enter an alias such as “photo editor”.");
        Action refresh=delegate{list.ItemsSource=favorites.Keys.ToArray();};
        p.Children.Add(StyleKit.Row(alias,StyleKit.ActionButton("Choose app…",delegate{
            var key=alias.Text.Trim().ToLowerInvariant();
            if(!Regex.IsMatch(key,@"^[a-z][a-z0-9 ]{1,38}$")||Desktop.BuiltIn(key)||favorites.ContainsKey(key)){note.Text="Choose a unique name of 2–39 letters, spaces or digits.";return;}
            var f=new OpenFileDialog{Filter="Windows applications|*.exe"};
            if(f.ShowDialog(this)!=true||session!=null)return;
            if(!Desktop.AllowedApp(f.FileName)||new DriveInfo(Path.GetPathRoot(f.FileName)).DriveType!=DriveType.Fixed){note.Text="Choose a trusted app on a fixed local drive.";return;}
            favorites.Add(key,f.FileName);note.Text="Say “open "+key+"” to request "+f.FileName;alias.Text="";refresh();
        })));
        p.Children.Add(note);p.Children.Add(list);
        p.Children.Add(StyleKit.Row(StyleKit.ActionButton("Forget selected",delegate{if(list.SelectedItem!=null)favorites.Remove((string)list.SelectedItem);refresh();})));
    }
    void BuildGuide(){
        var p=Tab("Commands");
        Help(p,"Try a phrase here","Preview the English parser without a microphone. This box never performs an action.");
        var phrase=new TextBox{Padding=new Thickness(7),MaxLength=1000};
        var result=StyleKit.Label("Try “move right twenty pixels”.");
        phrase.TextChanged+=delegate{
            var cmd=PhotoZone.Language.Parse(phrase.Text,false,correct.IsChecked==true,prefix.IsChecked==true);
            result.Text=Describe(cmd)+(Approval(cmd)?"   ·   review required":"");
        };
        p.Children.Add(phrase);p.Children.Add(result);
        Help(p,"Find and point","Show numbers  /  move to three  /  click Save  /  show grid  /  zoom cell five  /  move to twelve  /  hide grid  /  move to 500 300  /  move left ten  /  move to top right. Coordinates start at zero on the pointer’s display. Try “move to monitor two” or “show grid on screen two”.");
        Help(p,"Mouse and windows","Click  /  double click  /  right click  /  drag to five  /  scroll down four  /  open Notepad  /  switch to Paint  /  current window  /  minimize  /  maximize  /  restore  /  snap left  /  close window.");
        Help(p,"Write and edit","Type hello comma world  /  type literally comma  /  start dictation  /  stop dictation  /  select all  /  copy  /  paste  /  cut  /  undo  /  redo  /  save  /  delete  /  backspace  /  press Enter. Use a supported editable field such as Notepad.");
        Help(p,"Navigation and media","Tab  /  shift tab  /  home  /  end  /  page down  /  up  /  escape  /  find  /  new tab  /  next tab  /  previous tab  /  close tab  /  zoom in  /  reset zoom  /  refresh  /  go back  /  search for mountain photography (online)  /  volume up  /  mute  /  play pause  /  next track.");
        Help(p,"Stay in control","Cancel clears labels. Say pause listening to stop. Approval stops listening and discards queued speech. Check the target and press Allow once or Cancel on the bar within 20 seconds. Start again when ready. Never dictate passwords or sensitive data.");
    }
}
}
