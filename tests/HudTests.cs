using System;
using System.Collections.Generic;
using System.Drawing;
using System.Diagnostics;
using System.Threading;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Meridian;

static class HudTests {
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    static int tested;
    sealed class FakeSource:Form {
        protected override bool ShowWithoutActivation {get{return true;}}
    }
    static void Source() {
        using(var win=new FakeSource {
            ShowInTaskbar=false,FormBorderStyle=FormBorderStyle.None,Text="Study",
            StartPosition=FormStartPosition.Manual,
            Bounds=new Rectangle(SystemInformation.VirtualScreen.Right+400,160,1320,850)
        }){
            win.Shown+=(s,e)=>{
                Console.WriteLine(win.Handle.ToInt64());
                new Thread(()=>{
                    string cmd;
                    while((cmd=Console.ReadLine())!=null && cmd!="exit") {
                        var title=cmd;
                        win.Invoke(new Action(()=>win.Text=title));
                        Console.WriteLine("ok");
                    }
                    win.BeginInvoke(new Action(win.Close));
                }){IsBackground=true}.Start();
            };
            Application.Run(win);
        }
    }
    static void Attached(Hud hud,List<string> events,string data) {
        using(var src=Process.Start(new ProcessStartInfo(Application.ExecutablePath,"--source"){
            CreateNoWindow=true,UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true
        })) {
            try {
                var handle=new IntPtr(long.Parse(src.StandardOutput.ReadLine()));
                hud.Receive("arm");
                hud.Receive(data);
                hud.TickOverlay(handle,0);
                Check(hud.Visible && events[events.Count-1]=="bound" && hud.Width<400 && hud.Height<240 && hud.ArrowVisible,
                    "actual Windows link, layered draw and placement over offscreen fixture");
                Check(hud.Handle!=GetForegroundWindow() && (GetWindowLong(hud.Handle,-20)&0x080800a0)==0x080800a0,
                    "foreground undisturbed and transparent after Show");
                Check((GetWindowLong(hud.ArrowHandle,-20)&0x080800a0)==0x080800a0,"arrow also click-through");
                var paints=hud.ArrowPaints;
                hud.Receive(data.Replace("M5","M4"));
                hud.TickOverlay(handle,0);
                Check(hud.Visible && hud.ArrowVisible && hud.ArrowPaints==paints,"card update reuses arrow");
                hud.Receive(data.Replace("c7c8r",""));
                hud.TickOverlay(handle,0);
                Check(hud.Visible && !hud.ArrowVisible,"checking retains card");
                hud.Receive(data);
                hud.TickOverlay(handle,0);
                Check(hud.ArrowVisible && hud.ArrowPaints==paints+1,"arrow restored");
                hud.TickOverlay(IntPtr.Zero,0);
                Check(!hud.Visible && !hud.ArrowVisible,"lost focus");
                hud.TickOverlay(handle,0);
                Check(hud.Visible,"refocused");
                src.StandardInput.WriteLine("Other");
                Check(src.StandardOutput.ReadLine()=="ok","caption fixture");
                hud.TickOverlay(handle,0);
                Check(!hud.Visible,"changed tab");
                src.StandardInput.WriteLine("Study");
                src.StandardOutput.ReadLine();
                hud.TickOverlay(handle,0);
                Check(hud.Visible,"original tab");
                hud.TickOverlay(handle,6000);
                Check(!hud.Visible,"stale heartbeat");
                hud.Receive(data);
                hud.TickOverlay(handle,0);
                Check(hud.Visible,"renewal");
            }finally{
                src.StandardInput.Close();
                if(!src.WaitForExit(5000)) throw new Exception("Test window shutdown failed");
            }
            hud.TickOverlay(IntPtr.Zero,0);
            Check(!hud.Visible && events[events.Count-1]=="closed","source closed");
        }
    }
    static void Check(bool ok,string text) {
        if(!ok) throw new InvalidOperationException(text);
        tested++;
        Console.WriteLine("PASS "+text);
    }
    static int[] Pixels(Bitmap bitmap) {
        var data=bitmap.LockBits(new Rectangle(0,0,bitmap.Width,bitmap.Height),
            System.Drawing.Imaging.ImageLockMode.ReadOnly,bitmap.PixelFormat);
        try {
            int[] pixels=new int[bitmap.Width*bitmap.Height];
            for(int y=0;y<bitmap.Height;y++)
                Marshal.Copy(IntPtr.Add(data.Scan0,y*data.Stride),pixels,y*bitmap.Width,bitmap.Width);
            return pixels;
        } finally {bitmap.UnlockBits(data);}
    }
    static string Square(int index) {
        return ""+(char)('a'+index%8)+(char)('1'+index/8);
    }
    static void Crops() {
        int pairs=0, rasters=0;
        var f=new HudFrame();
        foreach(int side in new[]{100,257,384,704,1023,2160}) {
            var board=new Rectangle(-side-80,-24,side,side);
            foreach(bool flip in new[]{true,false}) {
                f.flip=flip;
                for(int i=0;i<64;i++) for(int j=0;j<64;j++) {
                    if(i==j) continue;
                    f.move=Square(i)+Square(j);
                    var crop=Hud.ArrowBounds(f,board);
                    if(!board.Contains(crop) || !crop.Contains(Point.Round(f.Center(0,board))) ||
                       !crop.Contains(Point.Round(f.Center(2,board))))
                        throw new Exception("Lost arrow endpoint "+f.move);
                    pairs++;
                }
                if(side!=384 && side!=704) continue;
                foreach(string name in new[]{"b1c3","a1h8","h8a8","e1g1","e2e4","b7a8n"}) {
                    f.move=name;
                    var crop=Hud.ArrowBounds(f,board);
                    using(var full=Hud.PaintFrame(f,board,board,board,1.25f,true,false))
                    using(var small=Hud.PaintFrame(f,board,board,crop,1.25f,true,false)) {
                        int[] a=Pixels(full),b=Pixels(small);
                        int dx=crop.X-board.X,dy=crop.Y-board.Y;
                        int drawn=0;
                        for(int y=0;y<side;y++) for(int x=0;x<side;x++) {
                            int pixel=(x>=dx && x<dx+crop.Width && y>=dy && y<dy+crop.Height) ?
                                    b[(y-dy)*crop.Width+x-dx] : 0;
                            if(pixel!=a[y*side+x])
                                throw new Exception("Cropped arrow differs "+name+" at "+x+","+y);
                            if(pixel!=0) drawn++;
                        }
                        if(drawn==0) throw new Exception("Empty arrow "+name);
                    }
                    rasters++;
                }
            }
        }
        Check(pairs==48384,"all source and destination pairs, six board sizes, both orientations");
        Check(rasters==24,"identical pixels for full-board and cropped arrow rendering");
    }
    [STAThread] static void Main(string[] args) {
        if(args[0]=="--source") {Source();return;}
        if(args[0]=="--replay") {PlayTests.Replay(args[1]);return;}
        PlayTests.Run();
        if(args[0]=="--play") return;
        Crops();
        var events=new List<string>();
        var f=new HudFrame{w=1320,h=850,x=96.0/1320,y=78.0/850,size=704.0/1320,
            move="c7c8r",label="c8=R",detail="Promote to rook  ·  d28",value="M5"};
        var area=new Rectangle(-1400,120,1320,850);
        var b=f.Board(area);
        Check(f.Valid() && b==new Rectangle(-1304,198,704,704),"multi-monitor crop");
        var card=Hud.Card(area,b,1.25f);
        Check(!card.IntersectsWith(b) && area.Contains(card),"HUD in free margin");
        Check(f.Center(2,b)==new PointF(b.X+220,b.Y+44),"White perspective");
        f.flip=true;
        Check(f.Center(2,b)==new PointF(b.X+484,b.Y+660),"Black perspective");
        f.flip=false;
        using(var bmp=Hud.PaintFrame(f,b,card,area,1.25f)) {
            Check(bmp.GetPixel(0,0).A==0 && bmp.GetPixel(316,149).A>0,"transparent surface and arrow");
            bmp.Save(Path.Combine(args[0],"hud-layer.png"));
        }
        f.mode="history"; f.corner="bl"; f.opacity=70; f.history=new double[]{-2.4,0.2,-0.5,0.5,2.1};
        var low=Hud.Card(area,b,1f,f);
        Check(f.Valid() && low.Bottom==area.Bottom-10 && low.Left==area.Left+10 && f.Alpha==179,"corner and opacity");
        using(var graph=Hud.PaintFrame(f,b,low,low,1f,false,true)) graph.Save(Path.Combine(args[0],"hud-history.png"));
        f.mode="compact";
        Check(Hud.Card(area,b,1f,f).Height<low.Height,"compact card");
        f.history=new double[13];
        Check(!f.Valid(),"bound history input");
        f.mode=null;f.corner=null;f.opacity=0;f.history=null;
        f.move="g7g8n";
        foreach(bool flip in new[]{false,true}) {
            f.flip=flip;
            var compact=Hud.Card(b,b,1.25f,f);
            Check(b.Contains(compact) && !compact.Contains(Point.Round(f.Center(0,b))) &&
                  !compact.Contains(Point.Round(f.Center(2,b))),"tight crop leaves both move endpoints clear");
        }
        f.flip=false;
        f.move="c7c8r";
        string data=new JavaScriptSerializer().Serialize(f);
        using(var hud=new Hud(events.Add)) {
            Check((GetWindowLong(hud.Handle,-20)&0x080800a0)==0x080800a0,"click-through, non-activating, layered tool window");
            hud.Receive("arm");
            hud.Receive(data);
            Check(events.Count==1 && events[0]=="armed","explicit activation");
            hud.Receive("hide");
            Check(!hud.Visible,"hidden on uncertain board");
            hud.Receive(data.Replace("c7c8r","a0z9"));
            Check(events[events.Count-1]=="error","fail closed on invalid coordinates");
            hud.Receive("off");
            Check(!hud.Visible,"session cleanup");
            Attached(hud,events,data);
        }
    }
}