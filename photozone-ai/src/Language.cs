using System;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Linq;
using System.Globalization;
namespace PhotoZone {
enum Op { None, Pause, Guide, Cancel, Dictate, StopText, Type, Open, Switch, Numbers, Grid, ZoomCell, Hide,
    Point, Nudge, Click, Double, Right, Drag, Display, Scroll, Key, Window, Media, Search, ReadTitle }
sealed class Intent {
    public Op Kind;
    public string Value;
    public int A,B;
    public Intent(Op kind,string value="",int a=0,int b=0){Kind=kind;Value=value;A=a;B=b;}
    public bool NeedsApproval {
        get { return Kind==Op.Click||Kind==Op.Double||Kind==Op.Right||Kind==Op.Drag||Kind==Op.Search||
          (Kind==Op.Window&&Value=="close")||(Kind==Op.Key&&new[]{"paste","save","enter","cut","undo","redo","backspace","delete","close tab","copy","select all","new tab","refresh","space","back","forward"}.Contains(Value)); }
    }
    public string Describe(){
        if(Kind==Op.None)return "No matching command";
        if(Kind==Op.Type)return "Type "+Value.Length+" characters";
        if(Kind==Op.Point&&Value=="coordinates")return "Move to "+A+", "+B;
        if(Kind==Op.Point)return "Move to "+Value;
        if(Kind==Op.Double)return ("Double click "+Value).Trim();
        if(Kind==Op.Right)return ("Right click "+Value).Trim();
        if(Kind==Op.Nudge)return "Move "+Value+" "+A+" px";
        if(Kind==Op.Display)return (Value=="grid"?"Show grid on display ":"Move to display ")+A;
        if(Kind==Op.ZoomCell)return "Zoom into cell "+Value;
        if(Kind==Op.Dictate)return "Start dictation";
        if(Kind==Op.Numbers)return "Label visible controls";
        if(Kind==Op.Window)return char.ToUpperInvariant(Value[0])+Value.Substring(1)+" window";
        if(Kind==Op.Key)return "Press "+Value;
        return (Kind+" "+Value+(A>0?" "+A:"")).Trim();
    }
}
static class Language {
    static readonly string[] Ones="zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".Split(' ');
    static readonly string[] Tens="zero ten twenty thirty forty fifty sixty seventy eighty ninety".Split(' ');
    static readonly Regex NumberWords=new Regex(@"\b(?:(?:one|two|three|four|five|six|seven|eight|nine) hundred(?: and)?(?: )?)?(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b|\b(?:one|two|three|four|five|six|seven|eight|nine) hundred\b");
    static readonly Dictionary<string,string> Punctuation=new Dictionary<string,string>{
        {"full stop","."},{"period","."},{"comma",","},{"question mark","?"},{"exclamation mark","!"},{"exclamation point","!"},{"semicolon",";"},{"colon",":"},{"open parenthesis","("},{"close parenthesis",")"},{"dash","-"},{"at sign","@"},{"percent sign","%"},{"slash","/"},{"underscore","_"}};
    static readonly Dictionary<string,string> Fixes=new Dictionary<string,string>{
        {"teh","the"},{"adress","address"},{"recieve","receive"},{"seperate","separate"},{"definately","definitely"},{"dont","don't"},{"cant","can't"},{"im","I'm"},{"thier","their"},{"tommorow","tomorrow"},{"wierd","weird"},{"becuase","because"},{"alot","a lot"},{"i","I"},{"ive","I've"},{"wont","won't"}};
    public static string Clean(string input) {
        if(string.IsNullOrWhiteSpace(input)||input.Length>1000)return "";
        string s=Regex.Replace(input,@"\[[^\]]{0,100}\]|\([^)]{0,100}\)|<\|[^|]*\|>|[♪♫]"," ");
        s=Regex.Replace(s,@"[\p{C}\s]+"," ").Trim();
        if(Regex.IsMatch(s,@"^(?:blank[ _-]?audio|music|noise|footsteps?|thank you for watching|silence|inaudible|applause|no speech)[.!?]*$",RegexOptions.IgnoreCase))return "";
        return s;
    }
    public static string Text(string input,bool correct) {
        string result=Regex.Replace(input,@"\b("+string.Join("|",Punctuation.Keys)+@")\b",m=>Punctuation[m.Value.ToLowerInvariant()],RegexOptions.IgnoreCase);
        result=Regex.Replace(result,@"\s+([.!?,:;%)]|@|_)","$1");
        result=Regex.Replace(result,@"([(@_])\s+","$1");
        result=Regex.Replace(result,@"([.!?,])\1+$","$1");
        if(correct)result=Regex.Replace(result,@"\b[a-zA-Z]+\b",m=>{
            string value;if(!Fixes.TryGetValue(m.Value.ToLowerInvariant(),out value))return m.Value;
            return char.IsUpper(m.Value[0])?char.ToUpperInvariant(value[0])+value.Substring(1):value;});
        return result.Trim();
    }
    public static string Numbers(string s){
        return NumberWords.Replace(s,m=>{
            int n=0;
            foreach(string word in m.Value.Split(' ','-')){
                int one=Array.IndexOf(Ones,word),ten=Array.IndexOf(Tens,word);
                if(one>=0)n+=one;else if(ten>=0)n+=ten*10;else if(word=="hundred")n*=100;
            }
            return n.ToString();
        });
    }
    public static Intent Parse(string raw,bool dictating,bool correct,bool wake){
        string original=Clean(raw);
        if(original.Length==0)return new Intent(Op.None);
        string s=original.ToLowerInvariant().TrimEnd(' ','.','!', '?',',');
        if(Regex.IsMatch(s,@"^(?:(?:photo ?zone|photo zone ai|photozone ai)[, ]+)?(?:stop listening|pause listening|microphone off|go to sleep|emergency stop)$"))return new Intent(Op.Pause);
        if(dictating){
            if(Regex.IsMatch(s,@"^(?:stop (?:typing|dictation|dictating)|command mode|end dictation)$"))return new Intent(Op.StopText);
            return new Intent(Op.Type,Text(original,correct));
        }
        var prefix=Regex.Match(s,@"^(?:hey,? )?photo ?zone(?: ai)?[ ,]+");
        if(wake&&!prefix.Success)return new Intent(Op.None);
        original=original.Substring(prefix.Length).TrimStart();
        original=Regex.Replace(original,@"^(?:(?:please|could you|can you|would you|i want you to)[, ]+)+","",RegexOptions.IgnoreCase);
        s=original.ToLowerInvariant().TrimEnd(' ','.','!', '?',',');
        if(s=="cancel"||s=="never mind")return new Intent(Op.Cancel);
        if(Regex.IsMatch(s,@"^(?:start (?:typing|dictating|dictation)|dictation mode|take dictation)$"))return new Intent(Op.Dictate);
        var match=Regex.Match(original,@"^(type|write|insert text|dictate|type literally)[,: ]+(.+)$",RegexOptions.IgnoreCase);
        if(match.Success){
            string body=match.Groups[2].Value;
            bool literal=body.StartsWith("literally ",StringComparison.OrdinalIgnoreCase);
            return new Intent(Op.Type,literal?body.Substring(10):Text(body,correct));
        }
        if(s=="help"||s=="show commands"||s=="show settings"||s=="voice guide")return new Intent(Op.Guide);
        if(s=="what window is this"||s=="current window"||s=="show window title")return new Intent(Op.ReadTitle);
        if(s=="show grid"||s=="grid"||s=="mouse grid"||s=="show the grid")return new Intent(Op.Grid);
        if(s=="show numbers"||s=="number controls"||s=="show labels")return new Intent(Op.Numbers);
        if(s=="hide numbers"||s=="hide grid"||s=="hide labels"||s=="clear grid")return new Intent(Op.Hide);
        match=Regex.Match(s,@"^(?:open|start|launch|run) (?:the )?(.{1,80})$");
        if(match.Success)return new Intent(Op.Open,match.Groups[1].Value);
        match=Regex.Match(s,@"^(?:switch to|focus|show window) (?!(?:screen|monitor|display) )(.{1,100})$");
        if(match.Success)return new Intent(Op.Switch,match.Groups[1].Value);
        match=Regex.Match(s,@"^(?:search the web for|search for|look up) (.{1,250})$");
        if(match.Success)return new Intent(Op.Search,match.Groups[1].Value);
        s=Numbers(s.Replace("top left corner","top left").Replace("top right corner","top right").Replace("bottom left corner","bottom left").Replace("bottom right corner","bottom right").Replace("middle of the screen","center").Replace("center of the screen","center").Replace("middle","center").Replace("double-click","double click").Replace("right-click","right click").Replace("mouse pointer","mouse").Replace("cursor","mouse").Replace("centre","center"));
        match=Regex.Match(s,@"^(?:move (?:the )?(?:mouse )?to |switch to |go to |show grid on )(?:screen|monitor|display) (\d{1,2})$");
        if(match.Success)return new Intent(Op.Display,s.StartsWith("show grid")?"grid":"center",int.Parse(match.Groups[1].Value));
        s=Regex.Replace(s,@"^(?:mouse|pointer) (to |up|down|left|right)","move $1");
        s=Regex.Replace(s,@"^(?:move|go) (?:the )?(?:mouse )?to the ","move to ");
        s=Regex.Replace(s,@"^(?:click|tap) (?:on )?button ","click ");
        s=Regex.Replace(s,@"^tap\b","click");
        match=Regex.Match(s,@"^(?:zoom (?:in )?(?:on )?|refine |grid )(?:cell )?(\d{1,2})$");
        if(match.Success)return new Intent(Op.ZoomCell,match.Groups[1].Value);
        match=Regex.Match(s,@"^(?:move (?:the )?(?:mouse )?to |go to )(?:x )?(\d{1,5})[, ]+(?:y )?(\d{1,5})$");
        if(match.Success)return new Intent(Op.Point,"coordinates",int.Parse(match.Groups[1].Value),int.Parse(match.Groups[2].Value));
        match=Regex.Match(s,@"^(?:move|nudge)(?: the)?(?: mouse)? (up|down|left|right)(?: (?:by )?(\d{1,4})(?: pixels?)?)?$");
        if(match.Success)return new Intent(Op.Nudge,match.Groups[1].Value,Count(match,2,50,2000));
        match=Regex.Match(s,@"^(?:scroll|wheel)(?: the page)? (up|down)(?: (\d{1,2})(?: lines?| times?)?)?$");
        if(match.Success)return new Intent(Op.Scroll,match.Groups[1].Value,Count(match,2,3,15));
        match=Regex.Match(s,@"^(click|left click|double click|right click|move(?: the)?(?: mouse)? to|point (?:at|to)|go to|drag(?: the mouse)? to|choose)(?: (?:on )?(?:the )?(?:number |cell )?(.{1,96}))?$");
        if(match.Success){
            string v=match.Groups[1].Value,t=match.Groups[2].Value;
            var op=v=="right click"?Op.Right:v=="double click"?Op.Double:v.StartsWith("drag")?Op.Drag:v.EndsWith("click")?Op.Click:Op.Point;
            return new Intent(op,t);
        }
        if(Regex.IsMatch(s,@"^\d{1,2}$"))return new Intent(Op.Point,s);
        match=Regex.Match(s,@"^(minimize|maximize|restore|close|snap left|snap right)(?: (?:the |this |current )?window)?$");
        if(match.Success)return new Intent(Op.Window,match.Groups[1].Value);
        if(s=="play pause"||s=="pause music"||s=="next track"||s=="previous track"||s=="mute"||s=="toggle mute"||s=="volume up"||s=="volume down")return new Intent(Op.Media,s);
        s=Regex.Replace(Regex.Replace(s,@"^(?:press|hit) (?:the )?",""),@" key$","").Replace("control c","copy").Replace("control v","paste").Replace("control s","save").Replace("control z","undo");
        if(s=="arrow up"||s=="arrow down"||s=="arrow left"||s=="arrow right")s=s.Substring(6);
        if(s=="up arrow"||s=="down arrow"||s=="left arrow"||s=="right arrow")s=s.Split(' ')[0];
        if(s=="turn the volume up"||s=="turn up the volume")s="volume up";
        if(s=="turn the volume down"||s=="turn down the volume")s="volume down";
        if(s=="go back")s="back";if(s=="go forward")s="forward";
        if(s=="control a")s="select all";if(s=="control x")s="cut";
        if(s=="control f")s="find";if(s=="control t")s="new tab";
        if(s=="return")s="enter";if(s=="new line")s="enter";
        if(s=="page down"||s=="page up"||s=="select all"||s=="copy"||s=="paste"||s=="cut"||s=="save"||s=="undo"||s=="redo"||s=="backspace"||s=="delete"||s=="enter"||s=="tab"||s=="shift tab"||s=="escape"||s=="space"||s=="home"||s=="end"||s=="left"||s=="right"||s=="up"||s=="down"||s=="zoom in"||s=="zoom out"||s=="reset zoom"||s=="find"||s=="new tab"||s=="close tab"||s=="next tab"||s=="previous tab"||s=="refresh"||s=="back"||s=="forward")return new Intent(Op.Key,s);
        return new Intent(Op.None);
    }
    static int Count(Match m,int group,int fallback,int max){int n;return int.TryParse(m.Groups[group].Value,out n)?Math.Max(1,Math.Min(n,max)):fallback;}
}
}