using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using Box=System.Drawing.Rectangle;
using Pt=System.Drawing.Point;

namespace PhotoZone {
static class GridMath {
    public static List<Box> Cells(Box r){
        if(r.Width<6||r.Height<4)throw new Exception("Maximum grid detail. Say move to a number.");
        var cells=new List<Box>();
        for(int y=0;y<4;y++)for(int x=0;x<6;x++)
            cells.Add(Box.FromLTRB(r.Left+x*r.Width/6,r.Top+y*r.Height/4,r.Left+(x+1)*r.Width/6,r.Top+(y+1)*r.Height/4));
        return cells;
    }
    public static Pt Center(Box r){return new Pt(r.Left+r.Width/2,r.Top+r.Height/2);}
    public static Pt? Location(Intent cmd,Box m,Pt cursor){
        var s=cmd.Value;
        if(cmd.Kind==Op.Nudge){
            int x=s=="left"?-cmd.A:s=="right"?cmd.A:0,y=s=="up"?-cmd.A:s=="down"?cmd.A:0;
            return new Pt(cursor.X+x,cursor.Y+y);
        }
        if(s==""||s=="here")return cursor;
        if(s=="coordinates"){
            var p=new Pt(m.Left+cmd.A,m.Top+cmd.B);
            if(!m.Contains(p))throw new Exception("Coordinates exceed the current screen.");
            return p;
        }
        if(!new[]{"center","top left","top right","bottom left","bottom right","top","bottom","left","right","top center","bottom center","center left","center right"}.Contains(s))return null;
        return new Pt(s.Contains("left")?m.Left+5:s.Contains("right")?m.Right-6:Center(m).X,
            s.Contains("top")?m.Top+5:s.Contains("bottom")?m.Bottom-6:Center(m).Y);
    }
}
class FloatWindow:Window{
    public FloatWindow(bool transparent){
        WindowStyle=WindowStyle.None;ResizeMode=ResizeMode.NoResize;ShowActivated=false;ShowInTaskbar=false;
        AllowsTransparency=true;Background=Brushes.Transparent;Topmost=true;WindowStartupLocation=WindowStartupLocation.Manual;
        SourceInitialized+=delegate{
            var h=new WindowInteropHelper(this).Handle;
            Desktop.SetWindowLong(h,-20,Desktop.GetWindowLong(h,-20)|0x08000080|(transparent?32:0));
            HwndSource.FromHwnd(h).AddHook(delegate(IntPtr w,int msg,IntPtr wp,IntPtr lp,ref bool handled){
                if(msg==0x21){handled=true;return (IntPtr)3;}return IntPtr.Zero;
            });
        };
    }
    public void Place(Box area,bool center){
        var h=new WindowInteropHelper(this).Handle;
        // Place on the correct display before reading the per-monitor scale.
        Desktop.SetWindowPos(h,(IntPtr)(-1),area.X,area.Y,0,0,0x11);
        var matrix=HwndSource.FromHwnd(h).CompositionTarget.TransformToDevice;
        int width=center?Math.Min(area.Width,(int)Math.Ceiling(Width*matrix.M11)):area.Width;
        int height=center?(int)Math.Ceiling(Height*matrix.M22):area.Height;
        Desktop.SetWindowPos(h,(IntPtr)(-1),area.Left+(area.Width-width)/2,area.Top+(center?8:0),width,height,0x10);
    }
}
sealed class PointerMap {
    readonly List<FloatWindow> windows=new List<FloatWindow>();
    List<Box> cells;
    List<Target> targets;
    IntPtr owner;
    public void Clear(){
        foreach(var w in windows)w.Close();
        windows.Clear();cells=null;targets=null;owner=IntPtr.Zero;
    }
    public void Draw(Box area,IntPtr h){
        Clear();cells=GridMath.Cells(area);owner=h;
        targets=cells.Select(c=>new Target{At=GridMath.Center(c),Window=h}).ToList();
        Paint(System.Windows.Forms.Screen.FromPoint(GridMath.Center(area)).Bounds);
    }
    public void Refine(string id,IntPtr h){
        int n;if(owner!=h||cells==null||!int.TryParse(id,out n)||n<1||n>cells.Count)throw new Exception("Show the grid first. Use cells 1 to 24.");
        var next=cells[n-1];
        if(next.Width<120||next.Height<80)throw new Exception("For finer movement use move right five, or move down two.");
        Draw(next,h);
    }
    public void Labels(List<Target> values,IntPtr h){
        Clear();
        if(values.Count==0)throw new Exception("No accessible controls here. Try show grid.");
        owner=h;targets=values;
        foreach(var screen in System.Windows.Forms.Screen.AllScreens)
            if(values.Any(t=>screen.Bounds.Contains(t.At)))Paint(screen.Bounds);
    }
    void Paint(Box bounds){
        var canvas=new Canvas{IsHitTestVisible=false};
        var w=new FloatWindow(true){Width=1,Height=1,Content=canvas};
        windows.Add(w);w.Show();w.Place(bounds,false);
        var m=PresentationSource.FromVisual(w).CompositionTarget.TransformFromDevice;
        for(int i=0;i<targets.Count;i++){
            var p=targets[i].At;if(!bounds.Contains(p))continue;
            if(cells!=null){
                var r=cells[i];
                var border=new Border{BorderBrush=Brushes.Teal,BorderThickness=new Thickness(1),Width=r.Width*m.M11,Height=r.Height*m.M22};
                Canvas.SetLeft(border,(r.Left-bounds.Left)*m.M11);Canvas.SetTop(border,(r.Top-bounds.Top)*m.M22);canvas.Children.Add(border);
            }
            var tag=new Border{Background=Brushes.MidnightBlue,BorderBrush=Brushes.White,BorderThickness=new Thickness(1),CornerRadius=new CornerRadius(4),Width=27,Height=20,
                Child=new TextBlock{Text=(i+1).ToString(),Foreground=Brushes.White,TextAlignment=TextAlignment.Center,FontWeight=FontWeights.Bold,FontSize=12}};
            Canvas.SetLeft(tag,Math.Max(0,Math.Min(bounds.Width*m.M11-27,(p.X-bounds.Left)*m.M11-13)));
            Canvas.SetTop(tag,Math.Max(0,Math.Min(bounds.Height*m.M22-20,(p.Y-bounds.Top)*m.M22-10)));
            canvas.Children.Add(tag);
        }
    }
    public Target Find(string id,IntPtr h){
        int n;
        if(!int.TryParse(id,out n))return null;
        if(h!=owner||targets==null||n<1||n>targets.Count)throw new Exception("Show numbers or grid first, then use a displayed number.");
        return targets[n-1];
    }
}
}
