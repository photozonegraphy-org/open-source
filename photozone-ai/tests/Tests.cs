using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Threading;
using System.Speech.Synthesis;
using System.Speech.AudioFormat;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Box=System.Drawing.Rectangle;
using Pt=System.Drawing.Point;
namespace PhotoZone {
sealed partial class ConsoleWindow {
    internal void CheckStates(){
        BuildBar();
        Tests.Assert(allowMic.IsChecked==false&&actions.IsChecked==false&&session==null,"safe default");
        var example=new Segment{At=DateTime.UtcNow.Ticks};
        using(var s=session=new CancellationTokenSource()){
            Handle(example,"click",s).Wait();
            Tests.Assert(pending==null&&phase.Text.Contains("Preview")&&detail.Text.Contains("Click"),"dry run");
            Handle(example,"start dictation",s).Wait();
            Tests.Assert(dictating,"dictation preview");
            Handle(example,"stop dictation",s).Wait();
            Tests.Assert(!dictating,"command preview");
            Handle(example,"pause listening",s).Wait();
            Tests.Assert(s.IsCancellationRequested&&session==null,"pause");
        }
        actions.IsChecked=true;
        int count=0;Review("Test approval",()=>count++);
        Tests.Assert(pending!=null&&count==0&&session==null,"no action before consent");
        Accept();Accept();
        Tests.Assert(count==1&&pending==null,"single use");
        Review("Expired",()=>count++);expiry=DateTime.UtcNow.AddMinutes(-1);Accept();
        Review("Stop",()=>count++);Stop("cancel");Accept();
        Tests.Assert(count==1,"expired and cancelled actions");
        Tests.Assert(Approval(new Intent(Op.Open,"browser")),"online browser approval");
        actions.IsChecked=false;Tell("Preview","Open Notepad   ·   Open notepad");
        Tests.Render(bar,650,78,"bar");
        foreach(int i in new[]{1,2,3,0}){
            tabs.SelectedIndex=i;Tests.Render(this,730,690,"settings"+i);
        }
    }
}
static class Tests{
    static int checks;
    internal static void Assert(bool ok,string title){if(!ok)throw new Exception("FAILED: "+title);checks++;}
    static Intent Parse(string phrase){return Language.Parse(phrase,false,true,false);}
    static void Commands(){
        foreach(var check in new[]{
            "switch to screen two|Display|center","show grid on monitor 2|Display|grid","tap button save|Click|save","open notepad|Open|notepad","Could you please open the calculator?|Open|calculator","show numbers|Numbers|","switch to paint|Switch|paint",
            "click three|Click|3","double-click number eleven|Double|11","right click on Save|Right|save","move the cursor to top right|Point|top right",
            "show grid|Grid|","zoom cell twenty-four|ZoomCell|24","move to one hundred and eight, forty|Point|coordinates",
            "drag to cell six|Drag|6","move left by fifty pixels|Nudge|left","say anything|None|","scroll down four|Scroll|down",
            "press control c|Key|copy","close this window|Window|close","type literally comma|Type|comma","write teh adress comma please|Type|the address, please",
            "PhotoZone, start dictation|Dictate|","stop listening|Pause|","[footsteps]|None|","[BLANK_AUDIO]|None|","start typing|Dictate|",
            "play pause|Media|play pause","look up sunrise|Search|sunrise","delete my files|None|","run cmd|Open|cmd","press windows r|None|",
            "control alt delete|None|","turn off my computer|None|","click|Click|","mute|Media|mute","press the enter key|Key|enter","go back|Key|back"}){
            var fields=check.Split('|');var cmd=Parse(fields[0]);
            Assert(cmd.Kind.ToString()==fields[1]&&cmd.Value==fields[2],check+" got "+cmd.Describe()+" "+cmd.Value);
        }
        Assert(!Desktop.BuiltIn(Parse("run cmd").Value),"No arbitrary launch");
        Assert(Language.Parse("open notepad",false,true,true).Kind==Op.None,"prefix required");
        Assert(Language.Parse("photo zone open notepad",false,true,true).Kind==Op.Open,"prefix understood");
        Assert(Language.Parse("pause listening",true,true,true).Kind==Op.Pause,"always pause");
        Assert(Language.Parse("stop dictation",true,true,true).Kind==Op.StopText,"return to commands");
        Assert(Language.Parse("delete",true,true,false).Kind==Op.Type,"dictation is not a command");
        foreach(string s in new[]{"click","right click","double click","drag to 5","press enter","save","paste","cut","copy","undo","redo","delete","close window","close tab","search for trees"})
            Assert(Parse(s).NeedsApproval,s+" approval");
        foreach(string s in new[]{"powershell","cmd","mshta","wt","python","wscript","regedit","conhost","WindowsTerminal","taskmgr","msiexec","consent","PhotoZoneAI"})
            Assert(Desktop.Blocked(s,"",""),"block "+s);
        Assert(Desktop.Blocked("chrome","Sign in - Password",""),"private windows");
        Assert(!Desktop.AllowedApp(@"C:\Windows\System32\cmd.exe")&&!Desktop.AllowedApp(@"\\host\path\app.exe")&&!Desktop.AllowedApp("bad.bat"),"blocked favorites");
        Assert(Desktop.AllowedApp(@"C:\Apps\PhotoEditor.exe"),"favorite");
        foreach(var direction in new[]{"left","right","up","down"})
            for(int i=1;i<=1500;i++){
                var c=Parse("move the mouse "+direction+" by "+i+" pixels");
                Assert(c.Kind==Op.Nudge&&c.Value==direction&&c.A==i,"distance "+i);
            }
        for(int i=1;i<=80;i++)Assert(Parse("click number "+i).Value==i.ToString(),"number "+i);
    }
    static void Layout(){
        foreach(var r in new[]{new Box(0,0,1920,1080),new Box(-1366,200,1366,768),new Box(2048,-1027,1801,1027)}){
            var cells=GridMath.Cells(r);
            Assert(cells.Count==24&&cells.Sum(c=>c.Width*c.Height)==r.Width*r.Height,"grid coverage");
            foreach(var cell in cells)Assert(cells.Count(c=>c.Contains(GridMath.Center(cell)))==1,"grid unique");
            Assert(GridMath.Location(Parse("move to 0 0"),r,new Pt()).Value==r.Location,"monitor origin");
        }
        var d=new Device{Threads=16,Total=8192,Available=2500,Disk=10000};
        Assert(d.Pick(true)==3,"available matters more than total");d.Available=6000;
        Assert(d.Pick(true)==6&&d.Pick(false)==3,"speed and quality");d.Disk=2;
        Assert(d.Pick(false)<0,"disk reserve");d.Disk=4000;d.Available=1300;
        Assert(d.Pick(true)<0,"room for Windows");
        Assert(Model.All.Length==7&&Model.All.Select(m=>m.Sha).Distinct().Count()==7,"unique hashes");
        Assert(Model.All.All(m=>m.Url.StartsWith("https://huggingface.co/")&&m.Id.Contains(".en")),"English downloads");
    }
    internal static void Render(Window w,int width,int height,string name){
        var body=(FrameworkElement)w.Content;
        var pane=body as System.Windows.Controls.Panel;if(pane!=null)pane.Background=w.Background;
        body.Measure(new Size(width,height));body.Arrange(new Rect(0,0,width,height));body.UpdateLayout();
        var bmp=new RenderTargetBitmap(width,height,96,96,PixelFormats.Pbgra32);bmp.Render(body);
        var enc=new PngBitmapEncoder();enc.Frames.Add(BitmapFrame.Create(bmp));
        using(var file=File.Create(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,name+".png")))enc.Save(file);
        Assert(body.ActualHeight>0,"WPF layout");
    }
    static void Package(){
        string dir=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"test-"+Guid.NewGuid().ToString("N"));
        Setup.Package(dir,false);Setup.Package(dir,false);
        foreach(var file in new[]{"PhotoZoneAI.exe","whisper.dll","whisper-cli.exe","ggml.dll","ggml-base.dll","ggml-cpu-x64.dll","PhotoZone.txt","Whisper.txt","whisper.cpp.txt"})
            Assert(File.Exists(Path.Combine(dir,file)),"package "+file);
        Assert(Model.Hash(Path.Combine(dir,"PhotoZoneAI.exe"))==Model.Hash(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"PhotoZoneAI.exe")),"byte identical");
        string keep=Path.Combine(dir,"PhotoZone.txt");File.AppendAllText(keep,"test");
        Setup.Package(dir,true);
        Assert(File.Exists(keep)&&Directory.GetFiles(dir).Length==1,"removed packaged files only");
        File.Delete(keep);Directory.Delete(dir);
    }
    static void Audio(string model){
        var g=new VoiceActivity();
        for(int i=0;i<250;i++)Assert(g.Frame(new short[320])==null,"silence");
        for(int i=0;i<250;i++)Assert(g.Frame(Enumerable.Range(0,320).Select(x=>(short)(800*Math.Sin(2*Math.PI*x/40))).ToArray())==null,"steady tone");
        if(string.IsNullOrEmpty(model))return;
        Model.All[0].Verify(model);int matched=0;
        foreach(string phrase in new[]{"Open Notepad","Show grid","Scroll down","Move left","Start dictation","Pause listening"}){
            var data=new MemoryStream();
            using(var synth=new SpeechSynthesizer()){
                synth.SetOutputToAudioStream(data,new SpeechAudioFormatInfo(16000,AudioBitsPerSample.Sixteen,AudioChannel.Mono));
                synth.Speak(phrase);synth.SetOutputToNull();
            }
            var raw=data.ToArray();
            var gate=new VoiceActivity();
            Segment phraseAudio=null;
            for(int i=-640*45;i<raw.Length+640*70;i+=640){
                short[] block=new short[320];
                if(i>=0&&i<raw.Length)Buffer.BlockCopy(raw,i,block,0,Math.Min(640,raw.Length-i));
                var v=gate.Frame(block);if(v!=null)phraseAudio=v;
            }
            Assert(phraseAudio!=null,"speech gate "+phrase);
            var heard=Speech.Recognize(phraseAudio.Wave(),model,4,false,CancellationToken.None);
            var a=Parse(phrase);var b=Parse(heard);
            bool ok=a.Kind==b.Kind&&a.Value==b.Value&&a.A==b.A;
            Console.WriteLine(phrase+" -> "+heard+"    "+(ok?"matched":"miss"));
            if(ok)matched++;
        }
        Console.WriteLine("Synthetic speech matches: "+matched+"/6");Assert(matched>=4,"speech recognition smoke test");
    }
    [STAThread]public static int Main(string[] args){
        try{
            Commands();Layout();Package();
            new Application();
            new ConsoleWindow().CheckStates();Render(new Setup(),490,447,"setup");
            Speech.CheckRuntime();
            Audio(args.FirstOrDefault());
            Console.WriteLine("PASS "+checks+" checks");return 0;
        }catch(Exception e){Console.WriteLine(e);return 1;}
    }
}
}
