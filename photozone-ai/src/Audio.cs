using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Diagnostics;
using System.Text;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
namespace PhotoZone {
sealed class Segment {
    public readonly List<short[]> Blocks=new List<short[]>();
    public IntPtr Window,Focus; public long At;
    public byte[] Wave(){
        int count=Blocks.Count*320;
        double power=0;
        foreach(var b in Blocks)foreach(short v in b)power+=(double)v*v;
        double gain=Math.Min(30,3800/Math.Max(1,Math.Sqrt(power/count)));
        using(var s=new MemoryStream())
        using(var w=new BinaryWriter(s)){
            w.Write(Encoding.ASCII.GetBytes("RIFF"));w.Write(36+count*2);
            w.Write(Encoding.ASCII.GetBytes("WAVEfmt ")); w.Write(16); w.Write((short)1); w.Write((short)1);
            w.Write(16000);w.Write(32000);w.Write((short)2);w.Write((short)16);
            w.Write(Encoding.ASCII.GetBytes("data"));w.Write(count*2);
            foreach(var b in Blocks)foreach(short v in b)w.Write((short)Math.Max(-32767,Math.Min(32767,Math.Round(v*gain))));
            return s.ToArray();
        }
    }
}
sealed class VoiceActivity {
    public int Silence=55;public int Threshold=155;
    readonly List<short[]> lead=new List<short[]>();
    readonly List<double> levels=new List<double>(),noise=new List<double>();
    Segment active;
    int sounded,quiet,clock,run,best;double floor,last,filtered;
    public int Meter;public bool Speaking {get{return sounded>5;}}
    public Segment Frame(short[] b){
        double power=0;int crosses=0;
        for(int i=0;i<b.Length;i++){
            var x=b[i];double prev=filtered;
            filtered=.965*(prev+x-last);last=x;
            if(filtered*prev<0)crosses++;
            power+=filtered*filtered;
            b[i]=(short)Math.Min(32767,Math.Max(-32767,filtered));
        }
        double rms=Math.Sqrt(power/b.Length);
        Meter=(int)Math.Min(100,Math.Sqrt(rms/4600)*100);
        noise.Add(rms);if(noise.Count>150)noise.RemoveAt(0);
        if(++clock%10==0&&noise.Count>=35){
            double[] sorted=noise.OrderBy(v=>v).ToArray();
            double baseline=sorted[sorted.Length/10];
            double rate=(sorted[sorted.Length*85/100]<baseline*1.55)?.56:(active==null||baseline<floor?.24:.025);
            floor+=rate*(baseline-floor);
        }
        bool loud=rms>Math.Max(Threshold,floor*(sounded>5?1.7:2.65))&&crosses>1&&crosses<148;
        if(active==null){
            if(!loud){lead.Add(b);if(lead.Count>17)lead.RemoveAt(0);return null;}
            var h=Desktop.Foreground;
            active=new Segment{Window=h,Focus=Desktop.Focused(h)};
            active.Blocks.AddRange(lead);lead.Clear();
        }
        active.Blocks.Add(b);levels.Add(rms);
        if(loud){sounded++;quiet=0;best=Math.Max(best,++run);}else{quiet++;run=0;}
        bool full=levels.Count>=950;
        if(quiet<Silence&&!full&&!(sounded<5&&quiet>=16))return null;
        var phrase=active;active=null;
        bool ok=sounded>=7&&best>=3;
        if(ok){
            var dynamicRange=levels.Take(levels.Count-quiet).OrderBy(v=>v).ToArray();
            ok=dynamicRange[dynamicRange.Length*9/10]>dynamicRange[dynamicRange.Length/10]*1.15;
        }
        if(quiet>12)phrase.Blocks.RemoveRange(phrase.Blocks.Count-quiet+12,quiet-12);
        quiet=run=sounded=best=0;levels.Clear();
        phrase.At=DateTime.UtcNow.Ticks;
        return ok?phrase:null;
    }
}
// Buffer ownership stays on this thread, including reset and unprepare.
sealed class Recorder {
    [StructLayout(LayoutKind.Sequential,Pack=2)]struct WaveFormat{
        public ushort tag,channels;public uint rate,bytes;public ushort align,bits,extra;
    }
    [StructLayout(LayoutKind.Sequential)]struct Header{
        public IntPtr data;public uint size,recorded;public IntPtr user;public uint flags,loops;public IntPtr next,reserved;
    }
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]struct Caps{
        public ushort mid,pid;public uint driver;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string name;
        public uint formats;public ushort channels,reserved;
    }
    [DllImport("winmm.dll")]static extern uint waveInGetNumDevs();
    [DllImport("winmm.dll",CharSet=CharSet.Unicode)]static extern uint waveInGetDevCaps(UIntPtr id,out Caps caps,uint size);
    [DllImport("winmm.dll")]static extern uint waveInOpen(out IntPtr wave,uint device,ref WaveFormat format,IntPtr cb,IntPtr id,uint flags);
    [DllImport("winmm.dll")]static extern uint waveInPrepareHeader(IntPtr wave,IntPtr hdr,int size);
    [DllImport("winmm.dll")]static extern uint waveInUnprepareHeader(IntPtr wave,IntPtr hdr,int size);
    [DllImport("winmm.dll")]static extern uint waveInAddBuffer(IntPtr wave,IntPtr hdr,int size);
    [DllImport("winmm.dll")]static extern uint waveInStart(IntPtr wave);
    [DllImport("winmm.dll")]static extern uint waveInReset(IntPtr wave);
    [DllImport("winmm.dll")]static extern uint waveInClose(IntPtr wave);
    public static string[] Inputs(){
        var names=new List<string>{"Windows default microphone"};
        for(uint i=0;i<waveInGetNumDevs();i++){
            Caps c;names.Add(waveInGetDevCaps((UIntPtr)i,out c,(uint)Marshal.SizeOf(typeof(Caps)))==0?c.name:"Input "+(i+1));
        }
        return names.ToArray();
    }
    static void Check(uint result){if(result!=0)throw new Exception("Microphone unavailable ("+result+"). Check Windows microphone privacy and the selected device.");}
    public static void Capture(int input,VoiceActivity gate,Action<Segment> deliver,Action<int,bool> level,CancellationToken cancel){
        var fmt=new WaveFormat{tag=1,channels=1,rate=16000,bytes=32000,align=2,bits=16};
        int size=Marshal.SizeOf(typeof(Header));
        var buffers=new List<IntPtr>();
        IntPtr h;Check(waveInOpen(out h,unchecked((uint)input),ref fmt,IntPtr.Zero,IntPtr.Zero,0));
        try{
            for(int i=0;i<20;i++){
                var head=new Header{data=Marshal.AllocHGlobal(640),size=640};
                IntPtr ptr=Marshal.AllocHGlobal(size);buffers.Add(ptr);Marshal.StructureToPtr(head,ptr,false);
                Check(waveInPrepareHeader(h,ptr,size));Check(waveInAddBuffer(h,ptr,size));
            }
            Check(waveInStart(h));
            int pos=0,tick=0;var wait=Stopwatch.StartNew();
            while(!cancel.IsCancellationRequested){
                var ptr=buffers[pos];var head=(Header)Marshal.PtrToStructure(ptr,typeof(Header));
                if((head.flags&1)==0){
                    if(wait.ElapsedMilliseconds>4500)throw new Exception("No audio from this input. Reconnect the microphone or choose another.");
                    cancel.WaitHandle.WaitOne(6);continue;
                }
                wait.Restart();
                if(head.recorded==640){
                    short[] block=new short[320];Marshal.Copy(head.data,block,0,320);
                    Segment seg=gate.Frame(block);
                    if(seg!=null)deliver(seg);
                    if(++tick%5==0)level(gate.Meter,gate.Speaking);
                }
                Check(waveInAddBuffer(h,ptr,size));pos=(pos+1)%buffers.Count;
            }
        }finally{
            waveInReset(h);
            foreach(IntPtr ptr in buffers){
                waveInUnprepareHeader(h,ptr,size);
                Marshal.FreeHGlobal(Marshal.ReadIntPtr(ptr));Marshal.FreeHGlobal(ptr);
            }
            waveInClose(h);
        }
    }
}
static class Speech {
    public static void CheckRuntime(){
        string[] dependencies={"vcruntime140.dll","vcruntime140_1.dll","msvcp140.dll","vcomp140.dll"};
        if(dependencies.Any(file=>!File.Exists(Path.Combine(Environment.SystemDirectory,file))))
            throw new Exception("Install the Microsoft VC++ x64 runtime using the button below. Then reopen PhotoZone AI.");
        string root=AppDomain.CurrentDomain.BaseDirectory;
        foreach(var file in new[]{"whisper-cli.exe","whisper.dll","ggml.dll","ggml-base.dll","ggml-cpu-x64.dll"})
            if(!File.Exists(Path.Combine(root,file)))throw new Exception("Missing engine files. Run setup again and choose Repair.");
    }
    public static string Recognize(byte[] input,string model,int threads,bool careful,CancellationToken cancel){
        string runtime=AppDomain.CurrentDomain.BaseDirectory;
        var launch=new ProcessStartInfo(Path.Combine(runtime,"whisper-cli.exe"),
            "-m \""+model+"\" -l en -t "+Math.Max(1,Math.Min(8,threads))+" -nt -np -sns -nf -bo 1 -bs "+(careful?"3":"1")+" -f - -of memory");
        launch.WorkingDirectory=runtime;launch.UseShellExecute=false;launch.CreateNoWindow=true;
        launch.RedirectStandardInput=launch.RedirectStandardOutput=launch.RedirectStandardError=true;
        launch.StandardOutputEncoding=Encoding.UTF8;
        using(var proc=Process.Start(launch))
        using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancel)){
            timeout.CancelAfter(TimeSpan.FromSeconds(75));
            using(timeout.Token.Register(()=>{try{if(!proc.HasExited)proc.Kill();}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}})){
                Task<string> text=proc.StandardOutput.ReadToEndAsync();
                var errors=proc.StandardError.ReadToEndAsync();
                using(var pipe=proc.StandardInput.BaseStream)pipe.Write(input,0,input.Length);
                proc.WaitForExit();cancel.ThrowIfCancellationRequested();
                if(timeout.IsCancellationRequested)throw new Exception("Recognition took too long. Try a smaller English model.");
                if(proc.ExitCode!=0||errors.Result.Contains("failed to initialize"))throw new Exception("Speech engine could not start. Check the model and Microsoft VC++ x64 runtime.");
                return Language.Clean(text.Result);
            }
        }
    }
}
}