// MIT. The overlay is a separate local, non-activating, click-through window.
// The separate, optional practice input path is in TrackedPlay.cs.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace Meridian {
    internal sealed class HudFrame {
        public int w {get;set;}
        public int h {get;set;}
        public double x {get;set;}
        public double y {get;set;}
        public double size {get;set;}
        public bool tab {get;set;}
        public bool flip {get;set;}
        public bool automated {get;set;}
        public string next {get;set;}
        public string move {get;set;}
        public string label {get;set;}
        public string detail {get;set;}
        public string value {get;set;}
        public int percent {get;set;}
        public int opacity {get;set;}
        public string corner {get;set;}
        public string mode {get;set;}
        public double[] history {get;set;}
        internal byte Alpha {get{return (byte)(opacity==0?255:(255*opacity+50)/100);}}
        public bool Valid() {
            if(!String.IsNullOrEmpty(next) && (!automated ||
               !Regex.IsMatch(next,@"\A[a-h][1-8][a-h][1-8][qrbn]?\z"))) return false;
            if((percent!=0 && (percent<75 || percent>130)) ||
               (opacity!=0 && (opacity<50 || opacity>100)) ||
               (corner!=null && !Regex.IsMatch(corner,@"\A(auto|tl|tr|bl|br)\z")) ||
               (mode!=null && !Regex.IsMatch(mode,@"\A(normal|compact|history)\z"))) return false;
            if(history!=null) {
                if(history.Length>12) return false;
                foreach(double v in history) if(double.IsNaN(v) || Math.Abs(v)>10) return false;
            }
            return w>=112 && w<=16384 && h>=112 && h<=16384 && size>0 && size<=1 &&
                x>=0 && y>=0 && x+size<=1.003 && y+size*w/h<=1.003 &&
                label!=null && label.Length<=36 && detail!=null && detail.Length<=60 &&
                value!=null && value.Length<=16 &&
                Regex.IsMatch(move??"x",@"\A(?:[a-h][1-8][a-h][1-8][qrbn]?)?\z");
        }
        public PointF Center(int i, Rectangle board) {
            int file=move[i]-'a', rank='8'-move[i+1];
            if(flip){file=7-file;rank=7-rank;}
            return new PointF(board.X+(file+.5f)*board.Width/8,board.Y+(rank+.5f)*board.Height/8);
        }
        public Rectangle Board(Rectangle source) {
            int side=(int)Math.Round(size*source.Width);
            return new Rectangle(source.Left+(int)Math.Round(x*source.Width),
                source.Top+(int)Math.Round(y*source.Height),side,side);
        }
    }

    // Both surfaces are click-through. Repainting the small card never
    // reallocates the board-sized bitmap or changes the target window.
    internal class HudSurface : Form {
        public HudSurface() {
            FormBorderStyle=FormBorderStyle.None;
            ShowInTaskbar=false;
            StartPosition=FormStartPosition.Manual;
            AutoScaleMode=AutoScaleMode.None;
            Text="Meridian HUD";
        }
        protected override bool ShowWithoutActivation {get{return true;}}
        protected override CreateParams CreateParams {
            get {
                var p=base.CreateParams;
                p.ExStyle|=0x80000|0x20|0x80|0x08000000; // layered, transparent, tool, no activate
                return p;
            }
        }
    }

    internal sealed class Hud : HudSurface {
        readonly HudSurface arrow=new HudSurface();
        Rectangle lastBoard;
        bool lastFlip;
        string lastMove;
        byte lastAlpha;
        internal bool ArrowVisible {get{return arrow.Visible;}}
        internal int ArrowPaints {get;private set;}
        internal IntPtr ArrowHandle {get{return arrow.Handle;}}
        protected override void OnVisibleChanged(EventArgs e) {
            base.OnVisibleChanged(e);
            if(!Visible && arrow!=null && !arrow.IsDisposed && arrow.Visible) arrow.Hide();
        }
        [StructLayout(LayoutKind.Sequential)] struct Box {
            public int left,top,right,bottom;
            public Rectangle Bounds {get {return Rectangle.FromLTRB(left,top,right,bottom);}}
        }
        [StructLayout(LayoutKind.Sequential, Pack=1)] struct Blend {public byte op,flags,alpha,format;}
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern bool IsWindow(IntPtr handle);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr handle);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr handle);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr handle,out Box r);
        [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr handle,out Box r);
        [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr handle,ref Point pt);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr handle,out uint id);
        [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr handle);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr handle,StringBuilder text,int count);
        [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out Box r,int size);
        [DllImport("user32.dll")] static extern bool UpdateLayeredWindow(IntPtr window,IntPtr dc,ref Point dest,
            ref Size size,IntPtr source,ref Point from,int key,ref Blend blend,int flags);
        [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
        [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc,IntPtr obj);
        [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr obj);
        [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int height,int flags);
        readonly Timer refresh=new Timer{Interval=90};
        readonly Stopwatch clock=Stopwatch.StartNew();
        readonly uint self=(uint)Process.GetCurrentProcess().Id;
        readonly Action<string> notify;
        IntPtr target;
        uint targetProcess;
        int title;
        long armed,last;
        HudFrame frame;
        string raw;
        bool changed;
        Rectangle previous;
        public Hud(Action<string> status) {
            notify=status;
            refresh.Tick+=(s,e)=>TickOverlay(GetForegroundWindow(),clock.ElapsedMilliseconds);
        }
        protected override void Dispose(bool disposing) {
            if(disposing) {refresh.Dispose();arrow.Dispose();}
            base.Dispose(disposing);
        }
        public void Stop(string status=null) {
            refresh.Stop();
            if(arrow.Visible) arrow.Hide();
            if(Visible) Hide();
            target=IntPtr.Zero; targetProcess=0; title=0;
            raw=null; frame=null;
            if(status!=null) notify(status);
        }
        public void Receive(string data) {
            if(data=="off") {Stop();return;}
            if(data=="arm") {
                Stop();
                armed=last=clock.ElapsedMilliseconds;
                refresh.Start();
                notify("armed");
                return;
            }
            if(!refresh.Enabled) return;
            if(data=="renew") {
                if(target==IntPtr.Zero) armed=clock.ElapsedMilliseconds;
                return;
            }
            if(data=="hide") {last=clock.ElapsedMilliseconds;frame=null;raw=null;Hide();return;}
            if(data.Length>1200) {Stop("error");return;}
            if(data!=raw) {
                try {
                    var next=new JavaScriptSerializer{MaxJsonLength=1200,RecursionLimit=3}.Deserialize<HudFrame>(data);
                    if(next==null || !next.Valid()) {Stop("error");return;}
                    raw=data;frame=next;changed=true;
                } catch(Exception) { Stop("error");return; }
            }
            last=clock.ElapsedMilliseconds;
        }
        // Only the selected source has its caption hashed in memory. If a
        // browser changes tabs, suppress the HUD until the user comes back.
        static int Caption(IntPtr h) {
            var s=new StringBuilder(512);
            GetWindowText(h,s,s.Capacity);
            return s.ToString().GetHashCode();
        }
        static Rectangle Source(IntPtr h,HudFrame f) {
            Box window,visible,client;
            if(!GetWindowRect(h,out window)) return Rectangle.Empty;
            if(DwmGetWindowAttribute(h,9,out visible,16)!=0) visible=window;
            var origin=new Point();
            var inner=GetClientRect(h,out client)&&ClientToScreen(h,ref origin)
                ?new Rectangle(origin,client.Bounds.Size):visible.Bounds;
            // A shared browser tab occupies the bottom of the client area.
            if(f.tab) {
                int height=(int)Math.Round(inner.Width*(double)f.h/f.w);
                if(height<112 || height>inner.Height+3) return Rectangle.Empty;
                return new Rectangle(inner.X,inner.Bottom-height,inner.Width,height);
            }
            var best=Rectangle.Empty;
            double delta=.032;
            foreach(var r in new[]{visible.Bounds,window.Bounds,inner}) {
                if(r.Width<112||r.Height<112) continue;
                double d=Math.Abs((double)r.Width*f.h/r.Height/f.w-1);
                if(d<delta) {best=r;delta=d;}
            }
            return best;
        }
        [DllImport("dwmapi.dll")] static extern int DwmFlush();
        internal bool Listening {get{return refresh.Enabled;}}
        internal bool Linked(out IntPtr active,out HudFrame current,out Rectangle board) {
            active=GetForegroundWindow();
            current=frame;
            board=Rectangle.Empty;
            uint pid;
            if(!Listening || target==IntPtr.Zero || active!=target || current==null ||
               clock.ElapsedMilliseconds-last>1700 || !IsWindowVisible(target) || IsIconic(target) ||
               GetWindowThreadProcessId(target,out pid)==0 || pid!=targetProcess || Caption(target)!=title)
                return false;
            var source=Source(active,current);
            if(source.IsEmpty || source!=previous) return false;
            board=current.Board(source);
            return true;
        }
        internal bool SendingMove {get;set;}
        internal void ClearForPlay() {
            if(Visible) Hide();
            if(arrow.Visible) arrow.Hide();
            changed=true;
            DwmFlush();
        }
        internal void TickOverlay(IntPtr active,long now) {
            try {
                if(SendingMove) return;
                if(now-last>10000){Stop("expired");return;}
                if(target==IntPtr.Zero && now-armed>20000){Stop("expired");return;}
                if(frame==null||now-last>2300){Hide();return;}
                uint pid;
                if(target!=IntPtr.Zero&&(!IsWindow(target)||GetWindowThreadProcessId(target,out pid)==0||pid!=targetProcess)){
                    Stop("closed");return;
                }
                if(active==IntPtr.Zero||IsIconic(active)||!IsWindowVisible(active)||
                    (target!=IntPtr.Zero&&target!=active)||GetWindowThreadProcessId(active,out pid)==0||pid==self) {
                    if(Visible) Hide();return;
                }
                var area=Source(active,frame);
                if(area.IsEmpty){Hide();return;}
                if(target==IntPtr.Zero) {
                    target=active; targetProcess=pid; title=Caption(target); notify("bound");
                }
                if(Caption(active)!=title) {if(Visible) Hide();return;}
                if(!changed && area==previous && Visible) return;
                previous=area;
                changed=false;
                var board=frame.Board(area);
                if(board.Width<100 || board.Width>8192){Hide();return;}
                float scale=Math.Max(.78f,Math.Min(2.5f,GetDpiForWindow(active)/96f));
                scale*=frame.percent==0 ? 1f : frame.percent/100f;
                scale=Math.Min(scale, Math.Min(area.Width/156f,area.Height/122f));
                var card=Card(area,board,scale,frame);
                if(frame.move=="") {
                    if(arrow.Visible) arrow.Hide();
                } else if(!arrow.Visible || board!=lastBoard || lastFlip!=frame.flip ||
                          lastMove!=frame.move || lastAlpha!=frame.Alpha) {
                    var crop=ArrowBounds(frame,board);
                    if((long)crop.Width*crop.Height>21000000) {Stop("error");return;}
                    using(var image=PaintFrame(frame,board,card,crop,scale,true,false))
                        Present(arrow,image,crop,frame.Alpha);
                    lastBoard=board;lastFlip=frame.flip;lastMove=frame.move;lastAlpha=frame.Alpha;
                    ArrowPaints++;
                }
                using(var image=PaintFrame(frame,board,card,card,scale,false,true))
                    Present(this,image,card,frame.Alpha);
            } catch(Exception) {Stop("error");}
        }
        internal static Rectangle ArrowBounds(HudFrame f, Rectangle board) {
            var a=f.Center(0,board);var b=f.Center(2,board);
            int margin=(int)Math.Ceiling(board.Width*.061)+2;
            return Rectangle.Intersect(board,Rectangle.FromLTRB(
                (int)Math.Min(a.X,b.X)-margin,(int)Math.Min(a.Y,b.Y)-margin,
                (int)Math.Max(a.X,b.X)+margin+1,(int)Math.Max(a.Y,b.Y)+margin+1));
        }
        static float Clearance(Rectangle r,PointF p) {
            float dx=Math.Max(0,Math.Max(r.Left-p.X,p.X-r.Right));
            float dy=Math.Max(0,Math.Max(r.Top-p.Y,p.Y-r.Bottom));
            return dx*dx+dy*dy;
        }
        internal static Rectangle Card(Rectangle area,Rectangle board,float scale,HudFrame f=null) {
            bool compact=f!=null && f.mode=="compact";
            int gap=(int)(10*scale),w=Math.Min(area.Width-2*gap,(int)((compact?178:216)*scale));
            int h=(int)((compact?54:(f!=null && f.mode=="history")?98:78)*scale);
            int right=area.Right-board.Right,left=board.Left-area.Left;
            int x=right>=w+2*gap ? board.Right+gap : left>=w+2*gap ? board.Left-w-gap : board.Right-w-gap;
            int y=board.Top+gap;
            if(Math.Max(right,left)<w+2*gap) {
                if(board.Top-area.Top>h+2*gap)y=board.Top-h-gap;
                else if(area.Bottom-board.Bottom>h+2*gap)y=board.Bottom+gap;
                else y=area.Top+gap;
            }
            if(f!=null && f.corner!=null && f.corner!="auto") {
                x=f.corner.EndsWith("l") ? area.Left+gap : area.Right-gap-w;
                y=f.corner.StartsWith("t") ? area.Top+gap : area.Bottom-gap-h;
            }
            var preferred=new Rectangle(Math.Max(area.Left+gap,Math.Min(area.Right-w-gap,x)),
                Math.Max(area.Top+gap,Math.Min(area.Bottom-h-gap,y)),w,h);
            if(f==null||String.IsNullOrEmpty(f.move)||!preferred.IntersectsWith(board)) return preferred;
            // A tight crop can leave no margin for the card. Keep the move
            // endpoints visible, retaining the usual corner when safe.
            PointF src=f.Center(0,board),dst=f.Center(2,board);
            float clear=Math.Min(Clearance(preferred,src),Clearance(preferred,dst));
            if(clear>=board.Width*board.Width/256f) return preferred;
            foreach(int px in new[]{area.Left+gap,area.Right-gap-w})
                foreach(int py in new[]{area.Top+gap,area.Bottom-gap-h}) {
                    var alternate=new Rectangle(px,py,w,h);
                    float space=Math.Min(Clearance(alternate,src),Clearance(alternate,dst));
                    if(space>clear) {clear=space;preferred=alternate;}
                }
            return preferred;
        }
        static GraphicsPath Round(Rectangle r,float rad) {
            var path=new GraphicsPath();
            float d=rad*2;
            path.AddArc(r.Left,r.Top,d,d,180,90);path.AddArc(r.Right-d,r.Top,d,d,270,90);
            path.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);path.AddArc(r.Left,r.Bottom-d,d,d,90,90);
            path.CloseFigure();return path;
        }
        internal static Bitmap PaintFrame(HudFrame f,Rectangle b,Rectangle card,Rectangle box,float scale,bool drawArrow=true,bool drawCard=true) {
            var bmp=new Bitmap(box.Width,box.Height,PixelFormat.Format32bppPArgb);
            using(var g=Graphics.FromImage(bmp)) {
                g.SmoothingMode=SmoothingMode.AntiAlias;
                g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
                g.TranslateTransform(-box.X,-box.Y);
                if(drawArrow && f.move!="") {
                    var a=f.Center(0,b);var z=f.Center(2,b);
                    float cell=b.Width/8f, r=cell*.36f;
                    float dx=z.X-a.X,dy=z.Y-a.Y,len=(float)Math.Sqrt(dx*dx+dy*dy);
                    if(len>0) {
                        dx/=len;dy/=len;
                        var end=new PointF(z.X-dx*r,z.Y-dy*r);
                        var start=new PointF(a.X+dx*cell*.14f,a.Y+dy*cell*.14f);
                        var gold=Color.FromArgb(232,255,191,56);
                        using(var dark=new Pen(Color.FromArgb(125,50,29,5),cell*.115f))
                        using(var line=new Pen(gold,cell*.08f))
                        using(var ring=new Pen(gold,cell*.065f))
                        using(var tip=new SolidBrush(gold)) {
                            line.StartCap=dark.StartCap=LineCap.Round;
                            g.DrawLine(dark,start,end);g.DrawLine(line,start,end);
                            g.DrawEllipse(dark,z.X-r,z.Y-r,r*2,r*2);
                            g.DrawEllipse(ring,z.X-r,z.Y-r,r*2,r*2);
                            float t=cell*.18f;
                            g.FillPolygon(tip,new[]{end,
                                new PointF(end.X-t*dx-t*.7f*dy,end.Y-t*dy+t*.7f*dx),
                                new PointF(end.X-t*dx+t*.7f*dy,end.Y-t*dy-t*.7f*dx)});
                        }
                    }
                }
                if(!drawCard) return bmp;
                using(var path=Round(card,13*scale))
                using(var bg=new SolidBrush(Color.FromArgb(245,23,26,28)))
                using(var border=new Pen(Color.FromArgb(155,92,107,104),scale))
                using(var accent=new SolidBrush(Color.FromArgb(146,228,186)))
                using(var muted=new SolidBrush(Color.FromArgb(192,198,203)))
                using(var small=new Font("Segoe UI",11*scale,FontStyle.Regular,GraphicsUnit.Pixel))
                using(var brand=new Font("Segoe UI",10*scale,FontStyle.Bold,GraphicsUnit.Pixel))
                using(var main=new Font("Segoe UI",19*scale,FontStyle.Bold,GraphicsUnit.Pixel))
                using(var score=new Font("Segoe UI",15*scale,FontStyle.Bold,GraphicsUnit.Pixel))
                using(var format=new StringFormat{Trimming=StringTrimming.EllipsisCharacter,FormatFlags=StringFormatFlags.NoWrap}) {
                    g.FillPath(bg,path);g.DrawPath(border,path);
                    float x=card.Left+13*scale,y=card.Top+8*scale,width=Math.Max(1,card.Width-26*scale);
                    g.FillEllipse(accent,x,y+4*scale,6*scale,6*scale);
                    string name=f.automated ? (f.flip?"AUTO  ·  BLACK  ·  Esc":"AUTO  ·  WHITE  ·  Esc") : "MERIDIAN";
                    g.DrawString(name,brand,accent,x+11*scale,y);
                    float right=f.value.Length==0?0:Math.Min(width/2,g.MeasureString(f.value,score).Width+4*scale);
                    g.DrawString(f.label,main,Brushes.White,new RectangleF(x,y+13*scale,width-right,29*scale),format);
                    if(right>0) g.DrawString(f.value,score,accent,x+width-right+3*scale,y+17*scale);
                    if(f.mode!="compact")
                        g.DrawString(f.detail,small,muted,new RectangleF(x,y+43*scale,width,19*scale),format);
                    if(f.mode=="history" && f.history!=null && f.history.Length>0) {
                        var mid=y+70*scale;
                        using(var rule=new Pen(Color.FromArgb(76,201,216,211),scale))
                        using(var trace=new Pen(Color.FromArgb(145,220,180),1.8f*scale)) {
                            g.DrawLine(rule,x,mid,x+width,mid);
                            var previous=new PointF();
                            for(int i=0;i<f.history.Length;i++) {
                                var q=new PointF(x+width*i/Math.Max(1,f.history.Length-1),
                                                 mid-(float)Math.Tanh(f.history[i]/3)*10*scale);
                                if(i!=0) g.DrawLine(trace,previous,q);
                                previous=q;
                            }
                            g.FillEllipse(accent,previous.X-2*scale,previous.Y-2*scale,4*scale,4*scale);
                        }
                    }
                }
            }
            return bmp;
        }
        static void Present(Form layer,Bitmap image, Rectangle box,byte alpha) {
            var size=image.Size; var dest=box.Location;var zero=new Point();
            var blend=new Blend{alpha=alpha,format=1};
            IntPtr dc=CreateCompatibleDC(IntPtr.Zero),bitmap=IntPtr.Zero,old=IntPtr.Zero;
            try {
                bitmap=image.GetHbitmap(Color.FromArgb(0));
                old=SelectObject(dc,bitmap);
                if(!UpdateLayeredWindow(layer.Handle,IntPtr.Zero,ref dest,ref size,dc,ref zero,0,ref blend,2))
                    throw new InvalidOperationException();
                if(!layer.Visible) layer.Show();
                if(!SetWindowPos(layer.Handle,new IntPtr(-1),box.X,box.Y,box.Width,box.Height,0x0010))
                    throw new InvalidOperationException();
            } finally {
                if(old!=IntPtr.Zero) SelectObject(dc,old);
                if(bitmap!=IntPtr.Zero) DeleteObject(bitmap);
                if(dc!=IntPtr.Zero) DeleteDC(dc);
            }
        }
    }
}
