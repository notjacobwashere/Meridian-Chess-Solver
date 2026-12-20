// MIT. No system input is submitted by these tests.
using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using Meridian;

static class PlayTests {
    static void Check(bool ok,string label) {
        if(!ok) throw new Exception("AutoPlay: "+label);
    }
    static void Evidence() {
        var json=new JavaScriptSerializer();
        string fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        var q=new PlayRequest{op="move",move="e2e4",session=1,key=14,revision=7,
          proof=Convert.ToBase64String(new byte[1728]),grid=PlayEvidence.Occupancy(fen)};
        Check(q.grid=="bbbbbbbbbbbbbbbb................................wwwwwwwwwwwwwwww","occupancy");
        var data=json.Serialize(new {type="board",revision=7,state=new {fen,turn="w",legal=new[]{"e2e4","d2d4"},end=""}});
        var cmd=json.Serialize(new {action="start",revision=7,key=14,mode="balanced",practice=false,duration=15});
        var result=json.Serialize(new {type="result",key=14,done=true,stopped=false,practice=false,best=q.move,
            rows=new[]{new {uci=q.move}},book="smart"});
        var e=new PlayEvidence();
        e.Observe(data);e.Request(cmd);
        Check(!e.Allows(q,"w"),"no provisional moves");
        e.Observe(result);
        Check(e.Allows(q,"w") && !e.Allows(q,"b"),"correct player only");
        e.Observe(result.Replace("\"key\":14","\"key\":13").Replace("true","false"));
        Check(e.Allows(q,"w"),"late provisional frame from prior search");
        e.Observe(result.Replace("\"key\":14","\"key\":13"));
        Check(e.Allows(q,"w"),"late final from prior search");
        q.move="d2d4";
        Check(!e.Allows(q,"w"),"cannot substitute another legal move");
        q.move="e2e4";
        q.revision++;
        Check(!e.Allows(q,"w") && !e.SamePosition(q,"w"),"stale board");
        q.revision--;
        q.key++;
        Check(!e.Allows(q,"w") && e.SamePosition(q,"w"),"stale analysis");
        q.key--;
        q.grid=q.grid.Substring(1)+".";
        Check(!e.Allows(q,"w"),"wrong occupancy");
        q.grid=PlayEvidence.Occupancy(fen);
        foreach(string invalid in new[]{result.Replace("true","false"),result.Replace("false","true"),
                 result.Replace("smart","choose"),result.Replace("\"uci\":\"e2e4\"","\"uci\":\"d2d4\"")}) {
            e.Observe(invalid);
            Check(!e.Allows(q,"w"),"must have a final, consistent, non-interactive recommendation");
        }
        e.Request(cmd.Replace("balanced","maximum").Replace("15","0"));e.Observe(result);
        Check(!e.Allows(q,"w"),"untimed");
        e.Request(cmd);e.Observe(result);e.Request("{\"action\":\"stop\"}");
        Check(!e.Allows(q,"w"),"cancel");
        e.Request(cmd);e.Observe(result);e.Observe(data);
        Check(!e.Allows(q,"w"),"new board invalidates old search");
        var f=new HudFrame {w=960,h=640,x=1.0/6,y=0,size=2.0/3,flip=false,
            automated=true,next=q.move,move="",label="e4",detail="Book",value="+0.1"};
        q.layout=new double[]{f.w,f.h,f.x,f.y,f.size,0,0};
        Check(q.Matches(f),"works even without arrows");
        f.x-=.0001;
        Check(!q.Matches(f),"crop changed");
        f.x=q.layout[2];f.automated=false;
        Check(!q.Matches(f),"HUD alone cannot play");
        Console.WriteLine("PASS AutoPlay engine, side, search, timing and HUD guards");
    }
    static void Geometry() {
        var board=new Rectangle(-840,10,640,640);
        var q=new PlayRequest{op="move",move="e2e4"};
        var m=PlayInput.Squares(q,false,board);
        Check(m.Length==2 && m[0]==new Point(-480,530) && m[1]==new Point(-480,370),"e4");
        q.move="e7e5";
        m=PlayInput.Squares(q,true,board);
        Check(m[0]==new Point(-560,530) && m[1]==new Point(-560,370),"Black flipped");
        q.move="e8g8";
        var castle=PlayInput.Squares(q,true,board);
        Check(castle[0]==new Point(-560,610) && castle[1]==new Point(-720,610),"castle");
        q.op="promote";q.move="h2h1n";q.options="qbnr";
        Check(PlayInput.Squares(q,true,board)[0]==new Point(-800,210),"Black underpromotion");
        q.move="a7a8r";
        Check(PlayInput.Squares(q,false,board)[0]==new Point(-800,290),"White underpromotion");
        q.options="qbnq";
        Check(PlayInput.Squares(q,false,board).Length==0,"reject invalid choice menu");
        var desktop=new Rectangle(-1920,0,4480,1440);
        var old=new Point(60,45);
        Check(Marshal.SizeOf(typeof(PlayInput.Input))==40,"Windows x64 INPUT layout");
        foreach(bool swap in new[]{false,true}) {
            var batch=PlayInput.Batch(desktop,old,m,swap);
            Check(batch.Length==5,"single drag and restore");
            for(int i=0;i<3;i++) {
                var a=batch[i*2].mouse;
                var at=new Point(desktop.Left+a.x*desktop.Width/65536,desktop.Top+a.y*desktop.Height/65536);
                Check(a.flags==0xc001 && at==(i==2?old:m[i]),"virtual screen motion");
                if(i==0) Check(batch[1].mouse.flags==(swap?8:2) && batch[3].mouse.flags==(swap?16:4),
                    "correct primary button");
            }
        }
        Check(PlayInput.Batch(desktop,old,new[]{new Point(-3000,4)},false)==null,"off screen");
        Console.WriteLine("PASS AutoPlay castling, promotions, swapped buttons, multi-monitor drag coordinates and pointer restore");
    }
    static void Samples() {
        using(var bmp=new Bitmap(640,640))
        using(var g=Graphics.FromImage(bmp)) {
            var check=new byte[1728]; int index=0;
            for(int row=0;row<8;row++) for(int col=0;col<8;col++)
                g.FillRectangle((row+col)%2==0?Brushes.Beige:Brushes.SeaGreen,col*80,row*80,80,80);
            for(int y=0;y<24;y++) for(int x=0;x<24;x++) {
                var c=(x/3+y/3)%2==0?Color.Beige:Color.SeaGreen;
                check[index++]=(byte)(c.R-2); check[index++]=c.G;check[index++]=c.B;
            }
            var proof=Convert.ToBase64String(check);
            Check(PlayInput.Matches(bmp,proof),"coarse calibration");
            g.FillEllipse(Brushes.Black,170,170,60,60);
            Check(!PlayInput.Matches(bmp,proof),"single square mismatch");
            g.Clear(Color.Black);
            Check(!PlayInput.Matches(bmp,Convert.ToBase64String(new byte[1728])),"uniform video");
        }
        Console.WriteLine("PASS AutoPlay foreground board color check, change detection and blank capture guard");
    }
    // Optional end-to-end bridge from the locally generated board in autoplay_flow.py.
    internal static void Replay(string folder) {
        var json=new JavaScriptSerializer();
        string[] frames=File.ReadAllLines(Path.Combine(folder,"frame.jsonl"));
        var e=new PlayEvidence();
        e.Observe(frames[0]);e.Request(frames[1]);e.Observe(frames[2]);
        var q=json.Deserialize<PlayRequest>(frames[3]);
        var f=json.Deserialize<HudFrame>(frames[4]);
        Check(q.Matches(f),"replayed HUD frame");
        Check(e.Allows(q,f.flip?"b":"w"),"replayed live service result");
        using(var feed=new Bitmap(Path.Combine(folder,"source.png")))
        using(var board=feed.Clone(f.Board(new Rectangle(0,0,feed.Width,feed.Height)),feed.PixelFormat))
            Check(PlayInput.Matches(board,q.proof),"screen vs scaled video");
        // Decode the actual Win32 packet for the isolated browser fixture.
        var desktop=new Rectangle(0,0,1920,1080);
        var bounds=f.Board(new Rectangle(0,0,f.w,f.h));
        var points=PlayInput.Squares(q,f.flip,bounds);
        var batch=PlayInput.Batch(desktop,new Point(5,5),points,false);
        Check(batch.Length==5,"one drag");
        foreach(int i in new[]{0,2}) {
            var p=batch[i].mouse;
            Check(batch[1].mouse.flags==2 && batch[3].mouse.flags==4,"button pair");
            Console.WriteLine("POINT "+(p.x*desktop.Width/65536)+" "+(p.y*desktop.Height/65536));
        }
        Console.WriteLine("PASS real engine and captured video through native input checks (dry run)");
    }
    static void Delivery() {
        var points=new[]{new Point(150,240),new Point(150,120)};
        var start=new Point(10,10);
        var batch=PlayInput.Batch(new Rectangle(0,0,1024,768),start,points,false);
        foreach(bool cancel in new[]{false,true}) {
            var log=new System.Collections.Generic.List<uint>();
            var elapsed=System.Diagnostics.Stopwatch.StartNew();
            bool ok=System.Threading.Tasks.Task.Run(()=>PlayInput.Deliver(new Rectangle(0,0,1024,768),batch,points,start,
                input=>{log.Add(input.mouse.flags); return true;},p=>true,
                p=>!cancel || p==points[0],p=>!cancel,()=>true)).GetAwaiter().GetResult();
            Check(ok!=cancel,"delivery guard");
            var expected=cancel?"49153,2,4,49153":"49153,2,49153,49153,49153,4,49153";
            Check(string.Join(",",log)==expected,"guarded input order and release");
            if(ok) Check(elapsed.ElapsedMilliseconds>=180,"browser processing delay");
        }
        Check(PlayInput.Near(new Point(11,9),start) && !PlayInput.Near(new Point(14,10),start),"rounding tolerance");
        var packets=new System.Collections.Generic.List<uint>();
        string failure=null;
        var accepted=System.Threading.Tasks.Task.Run(()=>PlayInput.Deliver(new Rectangle(0,0,1024,768),batch,points,start,
            input=>{packets.Add(input.mouse.flags);return true;},p=>true,p=>true,p=>true,()=>true,()=>false,s=>failure=s)).GetAwaiter().GetResult();
        Check(!accepted && failure=="noPress" && string.Join(",",packets)=="49153,2,4,49153","missing press cancels before destination");
        packets.Clear();
        var menu=new[]{points[1]};
        var screen=new Rectangle(0,0,1024,768);
        var picked=System.Threading.Tasks.Task.Run(()=>PlayInput.Deliver(screen,PlayInput.Batch(screen,start,menu,false),menu,start,
            input=>{packets.Add(input.mouse.flags);return true;},p=>true,p=>true,p=>false,()=>true)).GetAwaiter().GetResult();
        Check(picked && string.Join(",",packets)=="49153,2,4,49153","single promotion choice");
        Console.WriteLine("PASS drag-only moves, promotion choice, cancellation, button state and release");
    }
    static void Timing() {
        var q=new PlayRequest{stamp=10000};
        Check(q.AgeAt(9999)==0 && q.AgeAt(9997)==0,"clock rounding");
        Check(q.AgeAt(9996)<0 && q.AgeAt(10601)==601 && q.AgeAt(14001)==4001,"future and delayed samples");
        q.stamp=0;
        Check(q.AgeAt(10000)<0,"missing timestamp");
        Check(PlayRequest.NowMs()>1700000000000L,"precise UTC milliseconds");
        Console.WriteLine("PASS clock rounding, missing, future and delayed samples");
    }
    public static void Run() {Timing();Evidence();Geometry();Samples();Delivery();}
}
