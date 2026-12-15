using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using System.Net;
using Microsoft.Win32;
using Pt=System.Drawing.Point;

namespace PhotoZone {
static class Entry {
    [STAThread] public static void Main(){
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        try{Desktop.SetProcessDpiAwarenessContext((IntPtr)(-4));}catch(EntryPointNotFoundException){}
        bool first;
        using(var instance=new Mutex(true,@"Local\PhotoZoneAI_English_1",out first)){
            if(!first){MessageBox.Show("PhotoZone AI is already open. Check the top of the screen or the taskbar.");return;}
            var app=new Application();
            var win=new ConsoleWindow();
            app.DispatcherUnhandledException+=delegate(object o,DispatcherUnhandledExceptionEventArgs e){
                win.Stop("Paused");e.Handled=true;MessageBox.Show(e.Exception.GetBaseException().Message,"PhotoZone AI");
            };
            app.ShutdownMode=ShutdownMode.OnMainWindowClose;
            app.Run(win);
        }
    }
}
sealed partial class ConsoleWindow {
    readonly PointerMap map=new PointerMap();
    readonly FloatWindow bar=new FloatWindow(false){Width=638,Height=78};
    readonly ProgressBar meter=new ProgressBar{Maximum=100,Height=4,Foreground=Brushes.Turquoise,Background=StyleKit.Muted,BorderThickness=new Thickness(0)};
    readonly TextBlock phase=StyleKit.Label("Paused",13,true),detail=StyleKit.Label("Use Listen to begin.",13);
    readonly DispatcherTimer decision=new DispatcherTimer{Interval=TimeSpan.FromSeconds(20)};
    Button listen,settings,allow,deny;
    CancellationTokenSource session;
    IntPtr handle,textWindow;
    int[] textIdentity;
    bool dictating,closing;
    Action pending;
    DateTime expiry;
    string lastVerified;DateTime verifiedModified;
    protected override void OnSourceInitialized(EventArgs e){
        base.OnSourceInitialized(e);
        handle=new WindowInteropHelper(this).Handle;
        HwndSource.FromHwnd(handle).AddHook(HotKey);
        bool toggle=Desktop.RegisterHotKey(handle,11,0x4003,0x20);
        bool off=Desktop.RegisterHotKey(handle,12,0x4003,0x78);
        hotkeys.Text=(toggle?"Ctrl + Alt + Space   Start / pause":"Start shortcut unavailable")+"     ·     "+(off?"Ctrl + Alt + F9   Stop and cancel":"Stop shortcut unavailable. Use the bar.");
        SystemEvents.SessionSwitch+=LockChanged;SystemEvents.PowerModeChanged+=PowerChanged;
        BuildBar();
    }
    IntPtr HotKey(IntPtr h,int msg,IntPtr key,IntPtr extra,ref bool handled){
        if(msg==0x312){
            if(key.ToInt32()==12||pending!=null)Stop("Stopped");else if(key.ToInt32()==11)Toggle();
            handled=true;
        }
        return IntPtr.Zero;
    }
    void LockChanged(object sender,SessionSwitchEventArgs e){
        if(e.Reason==SessionSwitchReason.SessionLock||e.Reason==SessionSwitchReason.ConsoleDisconnect||e.Reason==SessionSwitchReason.RemoteDisconnect)SecurePause();
    }
    void PowerChanged(object sender,PowerModeChangedEventArgs e){if(e.Mode==PowerModes.Suspend)SecurePause();}
    void SecurePause(){
        Dispatcher.BeginInvoke(DispatcherPriority.Send,new Action(()=>{Stop("Paused");actions.IsChecked=false;allowMic.IsChecked=false;}));
    }
    void Finish(){
        closing=true;Stop("Closed");
        SystemEvents.SessionSwitch-=LockChanged;SystemEvents.PowerModeChanged-=PowerChanged;
        if(handle!=IntPtr.Zero){Desktop.UnregisterHotKey(handle,11);Desktop.UnregisterHotKey(handle,12);}
        bar.Close();
    }
    void BuildBar(){
        listen=StyleKit.ActionButton("Listen",Toggle,true);
        settings=StyleKit.ActionButton("Settings",()=>ShowSettings(0));
        allow=StyleKit.ActionButton("Allow once",Accept,true);
        deny=StyleKit.ActionButton("Cancel",()=>Stop("Cancelled"));
        var dock=new DockPanel{Margin=new Thickness(14,7,6,7)};
        bar.Content=new Border{Background=StyleKit.Ink,CornerRadius=new CornerRadius(10),Child=dock,BorderBrush=StyleKit.Muted,BorderThickness=new Thickness(1)};
        var buttons=StyleKit.Row(listen,settings,allow,deny,StyleKit.ActionButton("Quit",Close));
        // A WPF button can request keyboard focus independently of WM_MOUSEACTIVATE.
        foreach(Button button in buttons.Children)button.Focusable=false;
        buttons.VerticalAlignment=VerticalAlignment.Center;DockPanel.SetDock(buttons,Dock.Right);dock.Children.Add(buttons);
        phase.Foreground=Brushes.Aquamarine;detail.Foreground=Brushes.White;
        phase.Margin=detail.Margin=new Thickness(0,1,7,3);detail.TextWrapping=TextWrapping.NoWrap;detail.TextTrimming=TextTrimming.CharacterEllipsis;
        meter.Margin=new Thickness(0,3,12,0);
        dock.Children.Add(new StackPanel{VerticalAlignment=VerticalAlignment.Center,Children={phase,detail,meter}});
        decision.Tick+=delegate{Stop("Request expired");};Buttons(false);
        bar.Closing+=delegate(object sender,System.ComponentModel.CancelEventArgs args){
            if(!closing){args.Cancel=true;ShowSettings(0);}
        };
    }
    void Buttons(bool review){
        if(listen==null)return;
        allow.Visibility=deny.Visibility=review?Visibility.Visible:Visibility.Collapsed;
        settings.Visibility=listen.Visibility=review?Visibility.Collapsed:Visibility.Visible;
        detail.TextWrapping=review?TextWrapping.Wrap:TextWrapping.NoWrap;
        bar.Height=review?126:78;
        if(bar.IsVisible)PositionBar();
    }
    void PositionBar(){
        var work=System.Windows.Forms.Screen.PrimaryScreen.WorkingArea;
        bar.Width=Math.Min(650,SystemParameters.WorkArea.Width-8);
        bar.Place(work,true);
    }
    void ShowBar(){if(!bar.IsVisible)bar.Show();PositionBar();}
    void ShowSettings(int tab){
        Stop("Paused");bar.Hide();tabs.SelectedIndex=tab;Show();WindowState=WindowState.Normal;Activate();
    }
    void Tell(string a,string b){
        phase.Text="PhotoZone AI    /    "+a;detail.Text=b;detail.ToolTip=b;
    }
    public void Stop(string reason){
        var old=session;session=null;if(old!=null)old.Cancel();
        dictating=false;textWindow=IntPtr.Zero;textIdentity=null;
        pending=null;decision.Stop();map.Clear();meter.Value=0;
        if(listen!=null){listen.Content="Listen";listen.IsEnabled=true;Buttons(false);}
        Tell("Mic off",reason);start.Content="Start listening";
    }
    void Accept(){
        var action=pending;bool valid=action!=null&&DateTime.UtcNow<=expiry&&actions.IsChecked==true;
        Stop("Request closed");
        if(!valid)return;
        try{action();Tell("Mic off","Action sent. Choose Listen to resume.");}
        catch(Exception e){Tell("Cancelled",e.GetBaseException().Message);}
    }
    void Review(string info,Action act){
        Stop("Review");pending=act;expiry=DateTime.UtcNow.AddSeconds(20);
        Buttons(true);
        if(info.Length>100){bar.Height=Math.Min(370,130+Math.Ceiling(info.Length/34.0)*19);if(bar.IsVisible)PositionBar();}
        Tell("Mic off   /   Allow within 20 seconds?",info);
        decision.Start();
    }
    async void Toggle(){
        if(session!=null||pending!=null){Stop("Stopped");return;}
        if(download!=null||closing)return;
        var m=Choice;
        if(allowMic.IsChecked!=true||!m.Installed){
            ShowSettings(0);status.Text=!m.Installed?"Choose and download an English model first.":"Allow local microphone use before starting.";return;
        }
        var current=session=new CancellationTokenSource();
        bool careful=beam.IsChecked==true;
        int mic=input.SelectedIndex-1,threads=Math.Min(8,Math.Max(1,m.Threads));
        var gate=new VoiceActivity{Silence=(int)Math.Round(pause.Value*50),Threshold=new[]{60,155,400}[level.SelectedIndex]};
        Hide();ShowBar();listen.Content="Pause";Tell("Starting","Checking "+m.Name+"…");
        try{
            Speech.CheckRuntime();
            var stamp=System.IO.File.GetLastWriteTimeUtc(m.Location);
            if(lastVerified!=m.Location||verifiedModified!=stamp){
                await Task.Run(()=>m.Verify(m.Location));
                if(session!=current)return;lastVerified=m.Location;verifiedModified=stamp;
            }
            Tell(Mode(),"Listening in English. Say “show commands” for help.");
            using(var queue=new BlockingCollection<Segment>(2)){
                var token=current.Token;
                var capture=Task.Run(()=>{
                    try{
                        Recorder.Capture(mic,gate,s=>{
                            if(!queue.TryAdd(s))Post(current,()=>Tell(Mode(),"Queue full. Pause or choose a smaller model."));
                        },(n,s)=>Post(current,()=>{meter.Value=n;if(s)phase.Text="PhotoZone AI    /    "+Mode()+"   •   Hearing speech";}),token);
                    }finally{queue.CompleteAdding();}
                });
                var consume=Task.Run(async delegate{
                    try{
                        foreach(var seg in queue.GetConsumingEnumerable(token)){
                            token.ThrowIfCancellationRequested();
                            if(Stale(seg))continue;
                            Post(current,()=>Tell(Mode(),"Recognizing locally…"));
                            string words=Speech.Recognize(seg.Wave(),m.Location,threads,careful,token);
                            token.ThrowIfCancellationRequested();
                            await Dispatcher.InvokeAsync(()=>Handle(seg,words,current)).Task.Unwrap();
                        }
                    }finally{current.Cancel();}
                });
                await Task.WhenAll(capture,consume);
            }
        }catch(Exception e){
            if(session==current){Stop(e.GetBaseException().Message);if(!closing){ShowSettings(1);status.Text=e.GetBaseException().Message;}}
        }finally{
            if(session==current)Stop("Microphone disconnected.");
            current.Dispose();
        }
    }
    void Post(CancellationTokenSource current,Action fn){
        Dispatcher.BeginInvoke(new Action(()=>{if(session==current)fn();}));
    }
    static bool Stale(Segment seg){return DateTime.UtcNow.Ticks-seg.At>TimeSpan.FromSeconds(20).Ticks;}
    string Mode(){return actions.IsChecked!=true?"Preview":dictating?"Dictation":"Listening";}
    bool Approval(Intent cmd){return cmd.NeedsApproval||cmd.Kind==Op.Open&&(cmd.Value.EndsWith("browser")||favorites.ContainsKey(cmd.Value));}
    string Describe(Intent cmd){
        if(cmd.Kind==Op.Open&&!Desktop.BuiltIn(cmd.Value)&&!favorites.ContainsKey(cmd.Value))return "Unknown app. Choose a trusted app under Apps.";
        return cmd.Describe();
    }
    static void SameFocus(Segment clip){
        Desktop.Guard(clip.Window);
        if(clip.Focus!=Desktop.Focused(clip.Window))throw new Exception("Focus changed. Please repeat.");
    }
    async Task Handle(Segment seg,string words,CancellationTokenSource current){
        if(current!=session||current.IsCancellationRequested)return;
        try{
            if(Stale(seg))throw new Exception("Old phrase dropped. Choose a faster model.");
            var cmd=PhotoZone.Language.Parse(words,dictating,correct.IsChecked==true,prefix.IsChecked==true);
            var h=seg.Window;
            string heard=captions.IsChecked==true&&words.Length>0?words+"   ·   ":"";
            if(string.Equals(words.TrimEnd(' ','.',',','!','?'),cmd.Describe().Trim(),StringComparison.OrdinalIgnoreCase))heard="";
            if(cmd.Kind==Op.Pause){Stop("Listening paused.");return;}
            if(cmd.Kind==Op.Guide){ShowSettings(3);return;}
            if(cmd.Kind==Op.None){Tell(Mode(),heard+(words.Length==0?"No clear speech.":"Try “show commands”."));return;}
            if(cmd.Kind==Op.Hide||cmd.Kind==Op.Cancel){map.Clear();Tell(Mode(),"Overlay cleared.");return;}
            if(cmd.Kind==Op.StopText){dictating=false;textIdentity=null;Tell(Mode(),"Command mode.");return;}
            if(actions.IsChecked!=true){
                if(cmd.Kind==Op.Dictate)dictating=true;
                Tell("Preview",heard+Describe(cmd)+(Approval(cmd)?"  ·  would ask":""));return;
            }
            if(cmd.Kind==Op.Dictate){
                SameFocus(seg);textIdentity=Desktop.TextField(h);textWindow=h;dictating=true;
                Tell(Mode(),"Speak in phrases. Say “stop dictation” when finished.");return;
            }
            if(cmd.Kind==Op.ReadTitle){Desktop.Guard(h);Tell(Mode(),Desktop.Caption(h));return;}
            if(cmd.Kind==Op.Display){
                var screens=System.Windows.Forms.Screen.AllScreens;
                if(cmd.A<1||cmd.A>screens.Length)throw new Exception("Use screen 1 to "+screens.Length+".");
                var bounds=screens[cmd.A-1].Bounds;
                map.Clear();Desktop.Move(GridMath.Center(bounds));
                if(cmd.Value=="grid")map.Draw(bounds,h);
                Tell(Mode(),"Display "+cmd.A+"   ·   "+bounds.Width+" × "+bounds.Height);return;
            }
            if(cmd.Kind==Op.Grid){map.Draw(Desktop.Monitor,h);Tell(Mode(),"Say “zoom cell five” or “move to five”.");return;}
            if(cmd.Kind==Op.ZoomCell){map.Refine(cmd.Value,h);Tell(Mode(),"Choose a cell from 1 to 24.");return;}
            if(cmd.Kind==Op.Numbers){
                Desktop.Guard(h);map.Clear();Tell(Mode(),"Finding visible controls…");
                var found=await Task.Run(()=>Desktop.Controls(h));if(current!=session||current.IsCancellationRequested||Stale(seg))return;
                Desktop.Guard(h);map.Labels(found,h);Tell(Mode(),found.Count+" controls   ·   Say “click three” or “hide numbers”.");return;
            }
            if(cmd.Kind==Op.Point||cmd.Kind==Op.Nudge||cmd.Kind==Op.Click||cmd.Kind==Op.Double||cmd.Kind==Op.Right||cmd.Kind==Op.Drag){
                if(cmd.Kind!=Op.Point&&cmd.Kind!=Op.Nudge)Desktop.Guard(h);
                Pt origin=Desktop.Cursor;
                var place=GridMath.Location(cmd,Desktop.Monitor,origin);
                if(!place.HasValue){
                    var target=map.Find(cmd.Value,h);
                    if(target==null||target.Identity!=null){
                        var controls=await Task.Run(()=>Desktop.Controls(h));if(current!=session||current.IsCancellationRequested||Stale(seg))return;
                        SameFocus(seg);
                        var matches=controls.Where(t=>target==null?string.Equals(t.Name,cmd.Value,StringComparison.OrdinalIgnoreCase):
                            target.Identity.SequenceEqual(t.Identity)&&target.Name==t.Name&&target.At==t.At).ToList();
                        if(matches.Count!=1)throw new Exception("No unique match. Say “show numbers” or “show grid”.");
                        target=matches[0];
                    }
                    place=target.At;
                }
                var pos=place.Value;
                if(cmd.Kind==Op.Nudge||cmd.Kind==Op.Point){Desktop.Move(pos);Tell(Mode(),"Pointer   ·   "+pos.X+", "+pos.Y);return;}
                map.Clear();
                int[] id=Desktop.AtPoint(pos,h);
                string label=Desktop.ControlName(pos);
                int[] startId=cmd.Kind==Op.Drag?Desktop.AtPoint(origin,h):null;
                Review(cmd.Describe()+" "+label+" at "+pos.X+", "+pos.Y+" in "+Desktop.Caption(h),delegate{
                    SameFocus(seg);
                    if(!id.SequenceEqual(Desktop.AtPoint(pos,h))||label!=Desktop.ControlName(pos)||(startId!=null&&!startId.SequenceEqual(Desktop.AtPoint(origin,h))))throw new Exception("Target changed. Request cancelled.");
                    Desktop.Click(cmd,pos,origin,h);
                });return;
            }
            map.Clear();
            if(cmd.Kind==Op.Open&&!Desktop.BuiltIn(cmd.Value)&&!favorites.ContainsKey(cmd.Value))throw new Exception(Describe(cmd));
            bool needsWindow=cmd.Kind!=Op.Open&&cmd.Kind!=Op.Switch&&cmd.Kind!=Op.Media&&cmd.Kind!=Op.Search;
            if(needsWindow)SameFocus(seg);
            if(cmd.Kind==Op.Type&&dictating){
                if(h!=textWindow||!textIdentity.SequenceEqual(Desktop.TextField(h)))throw new Exception("Dictation target changed. Start dictation again.");
                cmd.Value+=" ";
            }
            int[] field=cmd.Kind==Op.Key&&Approval(cmd)?Desktop.CurrentField(h):null;
            Action perform=delegate{
                if(field!=null&&!field.SequenceEqual(Desktop.CurrentField(h)))throw new Exception("Focused control changed. Request cancelled.");
                if(needsWindow)SameFocus(seg);
                if(cmd.Kind==Op.Open)Desktop.Open(cmd.Value,favorites,true);
                else if(cmd.Kind==Op.Switch)Desktop.Switch(cmd.Value);
                else if(cmd.Kind==Op.Search)Process.Start("https://www.bing.com/search?q="+Uri.EscapeDataString(cmd.Value));
                else Desktop.Dispatch(cmd,h);
            };
            if(Approval(cmd)){
                string msg=cmd.Describe()+(needsWindow?" in "+Desktop.Caption(h):cmd.Kind==Op.Search?" via Bing online":favorites.ContainsKey(cmd.Value)?"   "+favorites[cmd.Value]:"   Bing online");
                Review(msg,perform);return;
            }
            perform();Tell(Mode(),heard+Describe(cmd));
        }catch(Exception e){if(session==current){if(dictating){Stop(e.GetBaseException().Message);return;}Tell(Mode(),e.GetBaseException().Message);}}
    }
}
}
