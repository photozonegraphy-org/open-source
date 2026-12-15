using System;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Linq;
using System.Diagnostics;
using System.Windows.Automation;
using System.Drawing;
using System.Windows.Forms;
using System.Threading;
using System.Text.RegularExpressions;

namespace PhotoZone {
sealed class Target {public string Name;public Point At;public IntPtr Window; public int[] Identity;}
static class Desktop{
    [StructLayout(LayoutKind.Sequential)]struct GuiInfo{public int size,flags;public IntPtr active,focus,capture,menu,move,caret;public int left,top,right,bottom;}
    [DllImport("user32.dll")]static extern bool GetGUIThreadInfo(uint id,ref GuiInfo gi);
    [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]static extern IntPtr GetAncestor(IntPtr w,uint flags);
    [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")]static extern bool GetCursorPos(out Point pt);
    [DllImport("user32.dll")]static extern bool SetCursorPos(int x,int y);
    [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr w,StringBuilder b,int n);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr w,StringBuilder b,int n);
    [DllImport("user32.dll")]static extern bool ShowWindowAsync(IntPtr w,int cmd);
    [DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32.dll")]static extern bool IsIconic(IntPtr w);
    [DllImport("user32.dll")]static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")]static extern bool MoveWindow(IntPtr w,int x,int y,int width,int height,bool repaint);
    [DllImport("user32.dll")]internal static extern bool RegisterHotKey(IntPtr w,int id,uint mods,uint vk);
    [DllImport("user32.dll")]internal static extern bool UnregisterHotKey(IntPtr w,int id);
    [DllImport("user32.dll")]internal static extern int GetWindowLong(IntPtr w,int index);
    [DllImport("user32.dll")]internal static extern int SetWindowLong(IntPtr w,int index,int bits);
    [DllImport("user32.dll")]internal static extern bool SetWindowPos(IntPtr w,IntPtr after,int x,int y,int cx,int cy,uint flags);
    [DllImport("user32.dll")]internal static extern bool SetProcessDpiAwarenessContext(IntPtr mode);
    [DllImport("user32.dll")]static extern uint SendInput(uint count,Input[] input,int size);
    [StructLayout(LayoutKind.Explicit,Size=40)]struct Input{
        [FieldOffset(0)]public uint type;
        [FieldOffset(8)]public ushort vk;
        [FieldOffset(10)]public ushort scan;
        [FieldOffset(12)]public uint flags;
        [FieldOffset(16)]public int mouseData;
        [FieldOffset(20)]public uint mouseFlags;
    }
    public static IntPtr Foreground {get{return GetForegroundWindow();}}
    public static IntPtr Focused(IntPtr h){
        if(h==IntPtr.Zero)return IntPtr.Zero;
        var info=new GuiInfo{size=Marshal.SizeOf(typeof(GuiInfo))};
        int id;uint thread=GetWindowThreadProcessId(h,out id);return thread!=0&&GetGUIThreadInfo(thread,ref info)?info.focus:IntPtr.Zero;
    }
    public static string Caption(IntPtr w){var b=new StringBuilder(300);GetWindowText(w,b,b.Capacity);return b.ToString();}
    static string AppName(IntPtr w){
        int pid;GetWindowThreadProcessId(w,out pid);
        if(pid<=0)return "";
        using(var p=Process.GetProcessById(pid))return p.ProcessName;
    }
    static readonly HashSet<string> Restricted=new HashSet<string>(StringComparer.OrdinalIgnoreCase){
        "cmd","powershell","powershell_ise","WindowsTerminalPreview","wslhost","Git-Bash","wezterm-gui","alacritty","putty","pwsh","wt","WindowsTerminal","OpenConsole","conhost","wsl","bash","mintty","regedit","taskmgr","mmc","mshta","rundll32","regsvr32","msiexec","cscript","wscript","python","pythonw","node","java","javaw","ruby","perl","schtasks","explorer","runas","consent","credentialuibroker","LogonUI","LockApp","KeePass","KeePassXC","1Password","Bitwarden","WindowsSecurity","SecHealthUI","RemoteDesktop","mstsc","AnyDesk","TeamViewer","PhotoZoneAI","PhotoZoneAI-Setup"};
    public static bool Blocked(string app,string title,string cls){
        if(string.IsNullOrEmpty(app)||Restricted.Contains(app)&&!app.Equals("explorer",StringComparison.OrdinalIgnoreCase))return true;
        if(app.Equals("explorer",StringComparison.OrdinalIgnoreCase)&&cls!="CabinetWClass")return true;
        return Regex.IsMatch(title,@"\b(passwords?|passcodes?|sign[ -]?in|log[ -]?in|payment|checkout|banking|terminal|command prompt|powershell|credential|security code|administrator|remote desktop|windows security)\b",RegexOptions.IgnoreCase)||
            cls=="ConsoleWindowClass"||cls=="CASCADIA_HOSTING_WINDOW_CLASS";
    }
    public static bool SafeWindow(IntPtr h){
        try{
            if(h==IntPtr.Zero||!IsWindowVisible(h))return false;
            var b=new StringBuilder(100);GetClassName(h,b,100);
            return !Blocked(AppName(h),Caption(h),b.ToString());
        }catch{return false;}
    }
    public static void Guard(IntPtr h){
        if(h==IntPtr.Zero||Foreground!=h)throw new Exception("The active window changed. Repeat the command.");
        if(!SafeWindow(h))throw new Exception("Controls are unavailable in this window.");
    }
    static void GuardFocus(IntPtr h,bool text){
        Guard(h);
        var a=AutomationElement.FocusedElement;
        if(a==null||a.Current.IsPassword)throw new Exception("Private or unavailable field. Choose another target.");
        var c=a.Current;int pid;GetWindowThreadProcessId(h,out pid);
        if(c.ProcessId!=pid&&GetAncestor(Focused(h),2)!=h)throw new Exception("Could not check the focused control.");
        if(Regex.IsMatch(c.AutomationId+" "+c.Name+ " "+c.ClassName,@"\b(password|passcode|terminal|console|pin|cvv|otp|credit card|verification code|security code|address bar|address and search bar)\b",RegexOptions.IgnoreCase))throw new Exception("This field is protected.");
        if(text){
            if(AppName(h).Equals("explorer",StringComparison.OrdinalIgnoreCase))throw new Exception("Use an editor for text input.");
            if(!c.IsEnabled||!c.HasKeyboardFocus||(c.ControlType!=ControlType.Edit&&c.ControlType!=ControlType.Document&&c.ControlType!=ControlType.ComboBox))throw new Exception("Place the caret in a writable text field first.");
            object pattern;
            if(a.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)&&((ValuePattern)pattern).Current.IsReadOnly)throw new Exception("That field is read-only.");
            if(c.ControlType==ControlType.Document&&!a.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)&&
                !Regex.IsMatch(AppName(h),@"^(notepad|wordpad|winword|write|soffice.bin)$",RegexOptions.IgnoreCase))
                throw new Exception("Choose an editable field Windows can verify.");
        }
        Guard(h);
    }
    public static int[] TextField(IntPtr h){
        GuardFocus(h,true);
        var e=AutomationElement.FocusedElement;
        if(e==null||e.Current.IsPassword)throw new Exception("Choose an editable field.");
        return e.GetRuntimeId();
    }
    public static int[] CurrentField(IntPtr h){
        GuardFocus(h,false);
        return AutomationElement.FocusedElement.GetRuntimeId();
    }
    public static string ControlName(Point p){
        var e=AutomationElement.FromPoint(new System.Windows.Point(p.X,p.Y));
        if(e==null||e.Current.IsPassword||e.Current.ControlType==ControlType.Edit)return "";
        string text=e.Current.Name??"";
        return text.Length>60?text.Substring(0,60)+"…":text;
    }
    public static int[] AtPoint(Point p,IntPtr h){
        ValidateClick(p,h);
        return AutomationElement.FromPoint(new System.Windows.Point(p.X,p.Y)).GetRuntimeId();
    }
    public static Point Cursor {get{Point p;if(!GetCursorPos(out p))throw new Exception("Pointer unavailable.");return p;}}
    public static Rectangle Monitor {get{return Screen.FromPoint(Cursor).Bounds;}}
    public static void Move(Point p){
        if(!Screen.AllScreens.Any(s=>s.Bounds.Contains(p))||!SetCursorPos(p.X,p.Y))throw new Exception("That point is outside the available displays.");
    }
    static void Send(params Input[] inputs){
        if(SendInput((uint)inputs.Length,inputs,40)!=inputs.Length)throw new Exception("Windows blocked the input. No retry was sent.");
    }
    static void NoModifiers(){
        foreach(int key in new[]{16,17,18,91,92})if(GetAsyncKeyState(key)<0)throw new Exception("Release modifier keys and try again.");
    }
    static Input K(int key,bool up){return new Input{type=1,vk=(ushort)key,flags=(uint)((up?2:0)+(key>=33&&key<=46?1:0))};}
    static Input Mouse(uint f,int data=0){return new Input{mouseFlags=f,mouseData=data};}
    static void Keys(params int[] keys){
        NoModifiers();
        Send(keys.Select(v=>K(v,false)).Concat(keys.Reverse().Select(v=>K(v,true))).ToArray());
    }
    static readonly Dictionary<string,int[]> Chords=new Dictionary<string,int[]> {
        {"save",new[]{17,83}},{"copy",new[]{17,67}},{"paste",new[]{17,86}},{"cut",new[]{17,88}},{"select all",new[]{17,65}},{"undo",new[]{17,90}},{"redo",new[]{17,89}},
        {"new tab",new[]{17,84}},{"close tab",new[]{17,87}},{"previous tab",new[]{17,16,9}},{"next tab",new[]{17,9}},
        {"zoom in",new[]{17,187}},{"zoom out",new[]{17,189}},{"reset zoom",new[]{17,48}},{"find",new[]{17,70}},
        {"tab",new[]{9}},{"shift tab",new[]{16,9}},{"backspace",new[]{8}},{"enter",new[]{13}},{"escape",new[]{27}},{"space",new[]{32}},{"delete",new[]{46}},
        {"page up",new[]{33}},{"page down",new[]{34}},{"end",new[]{35}},{"home",new[]{36}},{"left",new[]{37}},{"up",new[]{38}},{"right",new[]{39}},{"down",new[]{40}},
        {"refresh",new[]{116}},{"back",new[]{18,37}},{"forward",new[]{18,39}},
        {"volume up",new[]{175}},{"volume down",new[]{174}},{"mute",new[]{173}},{"toggle mute",new[]{173}},
        {"play pause",new[]{179}},{"pause music",new[]{179}},{"next track",new[]{176}},{"previous track",new[]{177}}};
    public static void Dispatch(Intent cmd,IntPtr h){
        if(cmd.Kind==Op.Media){Keys(Chords[cmd.Value]);return;}
        Guard(h);
        if(cmd.Kind==Op.Type){
            GuardFocus(h,true);NoModifiers();
            if(cmd.Value.Length>800||cmd.Value.Length==0||cmd.Value.Any(char.IsControl))throw new Exception("Use a short, plain text phrase.");
            Send(cmd.Value.SelectMany(c=>new[]{new Input{type=1,scan=c,flags=4},new Input{type=1,scan=c,flags=6}}).ToArray());
        }else if(cmd.Kind==Op.Key){
            if(AppName(h).Equals("explorer",StringComparison.OrdinalIgnoreCase)&&new[]{"delete","paste","enter","cut","redo","undo","space"}.Contains(cmd.Value))
                throw new Exception("Manage files manually in File Explorer.");
            GuardFocus(h,cmd.Value=="paste");Keys(Chords[cmd.Value]);}
        else if(cmd.Kind==Op.Scroll){
            if(GetAncestor(WindowFromPoint(Cursor),2)!=h)throw new Exception("Move the pointer inside the active window first.");
            Send(Mouse(0x800,120*cmd.A*(cmd.Value=="up"?1:-1)));
        }else if(cmd.Kind==Op.Window){
            if(cmd.Value=="close"){Keys(18,115);return;}
            if(cmd.Value.StartsWith("snap")){
                var area=Screen.FromHandle(h).WorkingArea;
                ShowWindowAsync(h,9);
                if(!MoveWindow(h,area.Left+(cmd.Value=="snap right"?area.Width/2:0),area.Top,area.Width/2,area.Height,true))throw new Exception("This window cannot be resized.");
            }else ShowWindowAsync(h,cmd.Value=="maximize"?3:cmd.Value=="restore"?9:6);
        }else throw new Exception("Unsupported action.");
    }
    public static void ValidateClick(Point p,IntPtr h){
        Guard(h);
        if(GetAncestor(WindowFromPoint(p),2)!=h)throw new Exception("Choose a point inside the active window.");
        var e=AutomationElement.FromPoint(new System.Windows.Point(p.X,p.Y));
        if(e==null||e.Current.IsPassword||!e.Current.IsEnabled)throw new Exception("That control is protected or unavailable.");
        if(Regex.IsMatch(e.Current.Name,@"\b(password|confirm purchase|place order|pay now|transfer money|approve sign.in|allow access|run as administrator|empty recycle bin)\b",RegexOptions.IgnoreCase))throw new Exception("Finish this action manually.");
    }
    public static void Click(Intent cmd,Point p,Point origin,IntPtr h){
        ValidateClick(p,h);NoModifiers();
        if(AppName(h).Equals("explorer",StringComparison.OrdinalIgnoreCase)&&(cmd.Kind==Op.Drag||cmd.Kind==Op.Double))
            throw new Exception("Open and move files manually in File Explorer.");
        if(cmd.Kind==Op.Drag){
            ValidateClick(origin,h); Move(origin); Send(Mouse(2));
            try{
                for(int i=1;i<=20;i++){Guard(h);Move(new Point(origin.X+(p.X-origin.X)*i/20,origin.Y+(p.Y-origin.Y)*i/20));Thread.Sleep(12);}
            }finally{Send(Mouse(4));}
            return;
        }
        Move(p);Guard(h);
        if(cmd.Kind==Op.Right)Send(Mouse(8),Mouse(16));
        else if(cmd.Kind==Op.Double)Send(Mouse(2),Mouse(4),Mouse(2),Mouse(4));
        else Send(Mouse(2),Mouse(4));
    }
    public static List<Target> Controls(IntPtr h){
        var result=new List<Target>(); if(!SafeWindow(h))return result;
        var start=Stopwatch.StartNew();
        var root=AutomationElement.FromHandle(h);
        var walker=TreeWalker.ControlViewWalker;
        var queue=new Queue<AutomationElement>();queue.Enqueue(root);
        int visited=0;
        while(queue.Count>0&&result.Count<80&&visited<420&&start.ElapsedMilliseconds<2400){
            var parent=queue.Dequeue();
            try{
                var c=walker.GetFirstChild(parent);
                while(c!=null&&visited++<420&&result.Count<80&&start.ElapsedMilliseconds<2400){
                    var info=c.Current;var t=info.ControlType;
                    if(!info.IsPassword&&info.IsEnabled&&!info.IsOffscreen){
                        if(t==ControlType.Button||t==ControlType.CheckBox||t==ControlType.TabItem||t==ControlType.MenuItem||t==ControlType.Hyperlink||t==ControlType.RadioButton||t==ControlType.ListItem||t==ControlType.ComboBox||t==ControlType.Edit){
                            var b=info.BoundingRectangle;
                            if(!b.IsEmpty&&b.Width>4&&b.Height>4){
                                var pt=new Point((int)(b.Left+b.Width/2),(int)(b.Top+b.Height/2));
                                if(GetAncestor(WindowFromPoint(pt),2)==h)
                                    result.Add(new Target{Name=info.Name,At=pt,Window=h,Identity=c.GetRuntimeId()});
                            }
                        }
                        queue.Enqueue(c);
                    }
                    c=walker.GetNextSibling(c);
                }
            }catch(ElementNotAvailableException){}catch(InvalidOperationException){}
        }
        return result;
    }
    public static void Switch(string name){
        var candidates=new List<IntPtr>();
        foreach(var proc in Process.GetProcesses())using(proc){
            try{IntPtr w=proc.MainWindowHandle;
                if(w==IntPtr.Zero||!IsWindowVisible(w)||!SafeWindow(w))continue;
                if(proc.ProcessName.Equals(name,StringComparison.OrdinalIgnoreCase)||Caption(w).IndexOf(name,StringComparison.OrdinalIgnoreCase)>=0)candidates.Add(w);
            }catch{}
        }
        if(candidates.Count!=1)throw new Exception(candidates.Count==0?"No matching window.":"More than one match. Use a longer title.");
        var target=candidates[0];if(IsIconic(target))ShowWindowAsync(target,9);
        if(!SetForegroundWindow(target))throw new Exception("Windows kept the current window in front.");
    }
    static readonly Dictionary<string,string> SystemApps=new Dictionary<string,string>{
        {"calculator","calc.exe"},{"notepad","notepad.exe"},{"note pad","notepad.exe"},{"paint","mspaint.exe"},{"magnifier","magnify.exe"},
        {"snipping tool","SnippingTool.exe"},{"character map","charmap.exe"}};
    public static bool AllowedApp(string file){
        if(string.IsNullOrWhiteSpace(file)||!Regex.IsMatch(file,@"^[a-zA-Z]:\\")||!file.EndsWith(".exe",StringComparison.OrdinalIgnoreCase))return false;
        var name=Path.GetFileNameWithoutExtension(file);
        return !Restricted.Contains(name)&&!Regex.IsMatch(name,@"^(?:python|cmd|pwsh|powershell|msbuild|rundll|wsl|regsvr|mshta|script|wt\d|cscript|wscript|installutil|msiexec|certutil|diskpart|reg|format|shutdown|taskkill|bcdedit|schtasks|netsh|control|csc|powershell_ise|cmdkey|runas|systemsettings)",RegexOptions.IgnoreCase);
    }
    public static bool BuiltIn(string name){
        return SystemApps.ContainsKey(name)||new[]{"file explorer","explorer","downloads","documents","pictures","browser","web browser"}.Contains(name);
    }
    public static void Open(string name,Dictionary<string,string> favorites,bool approved){
        string file;
        if(SystemApps.TryGetValue(name,out file))file=Path.Combine(Environment.SystemDirectory,file);
        else if(name=="file explorer"||name=="explorer"||name=="downloads"||name=="documents"||name=="pictures"){
            var path=name=="documents"?Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments):
                name=="pictures"?Environment.GetFolderPath(Environment.SpecialFolder.MyPictures):
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),name=="downloads"?"Downloads":"");
            Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),"\""+path+"\""){UseShellExecute=false});return;
        }else if(name=="browser"||name=="web browser"){Process.Start("https://www.bing.com/");return;}
        else if(!approved||!favorites.TryGetValue(name,out file)||!AllowedApp(file))throw new Exception("App not in the approved list. Add it under Apps.");
        if(!File.Exists(file))throw new Exception("That app is not installed at the expected location.");
        Process.Start(new ProcessStartInfo(file){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(file)});
    }
}
}