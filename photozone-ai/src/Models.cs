using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
namespace PhotoZone {
sealed class Model {
    public readonly string Id,Name,Sha,Use;
    public readonly int Bytes,Threads,Low,High;
    public Model(string id,string name,int bytes,string sha,int threads,int low,int high,string use){
        Id=id; Name=name; Bytes=bytes; Sha=sha; Threads=threads; Low=low; High=high; Use=use;
    }
    public static readonly Model[] All = {
        new Model("tiny.en-q5_1", "Tiny · compact", 32166155, "c77c5766f1cef09b6b7d47f21b546cbddd4157886b3b5d6d4f709e91e66c7c2b", 2, 350, 650, "Quick commands on low-power PCs"),
        new Model("base.en-q5_1", "Base · compact", 59721011, "4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f", 2, 450, 800, "Lightweight everyday controls"),
        new Model("base.en", "Base", 147964211, "a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002", 4, 550, 950, "Everyday commands and short notes"),
        new Model("small.en-q5_1", "Small · compact", 190098681, "bfdff4894dcb76bbf647d56263ea2a96645423f1669176f4844a1bf8e478ad30", 4, 800, 1400, "More speech detail with less storage"),
        new Model("small.en", "Small", 487614201, "c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d", 6, 1100, 1750, "Dictation on a modern laptop"),
        new Model("medium.en-q5_0", "Medium · compact", 539225533, "76733e26ad8fe1c7a5bf7531a9d41917b2adc0f20f2e4f5531688a8c6cd88eb0", 8, 1500, 2400, "Longer phrases, slower responses"),
        new Model("medium.en", "Medium", 1533774781, "cc37e93478338ec7700281a7ac30a10128929eb8f427dda2e865faa8f6da4356", 12, 2500, 3600, "Accuracy-focused dictation on fast CPUs"),
    };
    public const string Revision="5359861c739e955e79d9a303bcbc70fb988958b1";
    public static readonly string Home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PhotoZone AI");
    public static readonly string Folder=Path.Combine(Home,"Models");
    public string FileName {get {return "ggml-"+Id+".bin";}}
    public string Location {get{return Path.Combine(Folder,FileName);}}
    public string Url {get{return "https://huggingface.co/ggerganov/whisper.cpp/resolve/"+Revision+"/"+FileName;}}
    public string Size {get{return ((double)Bytes/1000000).ToString("0.0")+" MB";}}
    public bool Installed {get{var f=new FileInfo(Location);return f.Exists&&f.Length==Bytes;}}
    public override string ToString(){return Name+"    ·    "+Size+(Installed?"    ·    Local":"");}
    public static string Hash(string file){
        using(var sha=SHA256.Create())
        using(var input=File.OpenRead(file))return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
    }
    public void Verify(string file){
        if(new FileInfo(file).Length!=Bytes||Hash(file)!=Sha)throw new InvalidDataException("This model failed verification. Download it again.");
    }
    public void Import(string source,CancellationToken token){
        if(string.Equals(Path.GetFullPath(source),Location,StringComparison.OrdinalIgnoreCase)){Verify(source);return;}
        Directory.CreateDirectory(Folder);
        string pending=Location+"."+Guid.NewGuid().ToString("N")+".part";
        try{
            using(var src=File.OpenRead(source))
            using(var dst=new FileStream(pending,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                if(src.Length!=Bytes)throw new InvalidDataException("Choose the matching "+FileName+" file.");
                var chunk=new byte[131072];int n;
                while((n=src.Read(chunk,0,chunk.Length))>0){token.ThrowIfCancellationRequested();dst.Write(chunk,0,n);}
            }
            Verify(pending);token.ThrowIfCancellationRequested();
            if(File.Exists(Location))File.Replace(pending,Location,null);else File.Move(pending,Location);
        }finally{if(File.Exists(pending))File.Delete(pending);}
    }
    public async Task Fetch(IProgress<int> progress,CancellationToken token){
        Directory.CreateDirectory(Folder);
        string pending=Location+"."+Guid.NewGuid().ToString("N")+".part";
        try{
            using(var http=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false})){
                http.Timeout=TimeSpan.FromMinutes(5);
                Uri uri=new Uri(Url);
                for(int redirects=0;;redirects++){
                    if(redirects>6||uri.Scheme!=Uri.UriSchemeHttps)throw new InvalidDataException("Unexpected model host redirect.");
                    using(var res=await http.GetAsync(uri,HttpCompletionOption.ResponseHeadersRead,token).ConfigureAwait(false)){
                        if((int)res.StatusCode>=300&&(int)res.StatusCode<400&&res.Headers.Location!=null){uri=new Uri(uri,res.Headers.Location);continue;}
                        res.EnsureSuccessStatusCode();
                        long got=0; int count,last=-1;var buffer=new byte[131072];
                        using(var stream=await res.Content.ReadAsStreamAsync().ConfigureAwait(false))
                        using(var cancel=token.Register(()=>stream.Dispose()))
                        using(var output=new FileStream(pending,FileMode.CreateNew,FileAccess.Write,FileShare.None,buffer.Length,true)){
                            while((count=await stream.ReadAsync(buffer,0,buffer.Length,token).ConfigureAwait(false))>0){
                                got+=count;
                                if(got>Bytes)throw new InvalidDataException("Unexpected model size.");
                                await output.WriteAsync(buffer,0,count,token).ConfigureAwait(false);
                                int pct=(int)(got*100/Bytes);
                                if(pct!=last)progress.Report(last=pct);
                            }
                        }
                        break;
                    }
                }
            }
            token.ThrowIfCancellationRequested(); Verify(pending);token.ThrowIfCancellationRequested();
            if(File.Exists(Location))File.Replace(pending,Location,null);
            else File.Move(pending,Location);
        }finally{if(File.Exists(pending))File.Delete(pending);}
    }
}
class Device {
    [StructLayout(LayoutKind.Sequential)] struct Mem { public uint size,load; public ulong total,available,page,freePage,virt,freeVirt,extra; }
    [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx(ref Mem stats);
    public long Total,Available,Disk; public int Threads;
    public static Device Inspect(){
        var m=new Mem{size=(uint)Marshal.SizeOf(typeof(Mem))};
        if(!GlobalMemoryStatusEx(ref m))throw new Exception("Windows could not report available memory.");
        return new Device{Total=(long)m.total/1048576, Available=(long)m.available/1048576, Threads=Environment.ProcessorCount,
            Disk=new DriveInfo(Path.GetPathRoot(Model.Home)).AvailableFreeSpace/1048576};
    }
    public int Pick(bool quality){
        int choice=-1;
        for(int i=0;i<Model.All.Length;i++){
            Model m=Model.All[i];
            if(!quality&&i>3)continue;
            if(Threads>=m.Threads&&Available>=m.High+Math.Max(900,Total/10)&&Disk>=(m.Installed?0:m.Bytes/1048576)+250)choice=i;
        }
        return choice;
    }
    public override string ToString(){
        return string.Format("{0:F1} GiB available of {1:F1} GiB RAM   ·   {2} CPU threads   ·   {3:F1} GiB disk free",Available/1024.0,Total/1024.0,Threads,Disk/1024.0);
    }
}
}