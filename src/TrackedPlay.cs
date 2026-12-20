// MIT. Session-scoped input for an explicitly linked practice board.
// The UI can only request an engine-confirmed move, never mouse coordinates.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace Meridian {
    internal sealed class PlayRequest {
        public bool retry {get;set;}
        public string op { get; set; }
        public int session { get; set; }
        public int revision { get; set; }
        public int key { get; set; }
        public string side { get; set; }
        public string move { get; set; }
        public string grid { get; set; }
        public string options { get; set; }
        public string proof { get; set; }
        public double[] layout { get; set; }
        public long stamp { get; set; }

        [DllImport("kernel32.dll")]
        static extern void GetSystemTimePreciseAsFileTime(out long ticks);
        internal static long NowMs() {
            long ticks;
            GetSystemTimePreciseAsFileTime(out ticks);
            return DateTimeOffset.FromFileTime(ticks).ToUnixTimeMilliseconds();
        }
        // WebView and Windows can round the same instant in opposite directions.
        internal long AgeAt(long now) {
            if(stamp<=0 || stamp>now+3) return -1;
            return Math.Max(0L,now-stamp);
        }
        internal bool ValidMove() {
            return session>0 && revision>0 && key>0 && move!=null &&
                Regex.IsMatch(move,@"\A[a-h][1-8][a-h][1-8][qrbn]?\z") &&
                move.Substring(0,2)!=move.Substring(2,2) && proof!=null && proof.Length==2304;
        }
        internal bool Matches(HudFrame f) {
            if(f==null || !f.automated || !f.Valid() || move!=f.next || layout==null || layout.Length!=7)
                return false;
            var expected=new double[]{f.w,f.h,f.x,f.y,f.size,f.flip?1:0,f.tab?1:0};
            for(int i=0;i<expected.Length;i++)
                if(!(Math.Abs(expected[i]-layout[i])<.0000001)) return false;
            return true;
        }
        internal int Choice() {
            if(move==null || move.Length!=5 || options==null || options.Length!=4) return -1;
            foreach(char kind in "qrbn") if(options.IndexOf(kind)<0) return -1;
            return options.IndexOf(move[4]);
        }
    }

    // Only keep references to the most recent pipe frames. Parsing happens
    // once per requested move, never in the search/telemetry loop.
    internal sealed class PlayEvidence {
        string position, command, result;
        public void Observe(string data) {
            if(data.StartsWith("{\"type\":\"board\"",StringComparison.Ordinal)) {
                position=data;
                command=result=null;
            } else if(data.StartsWith("{\"type\":\"result\"",StringComparison.Ordinal) ||
                      (data.Contains("\"done\":true") && data.Contains("\"type\":\"result\""))) {
                // The UI ignores late frames from superseded searches. Don't
                // let them erase a completed result for the current command.
                if(result!=null && command!=null) {
                    try {
                        var json=new JavaScriptSerializer{MaxJsonLength=4194304};
                        if(json.Deserialize<Event>(data).key!=json.Deserialize<Event>(command).key) return;
                    } catch(Exception) { result=null;return; }
                }
                result=data.Contains("\"done\":true") ? data : null;
            } else if(data.StartsWith("{\"type\":\"failure\"",StringComparison.Ordinal) ||
                      data.StartsWith("{\"type\":\"error\"",StringComparison.Ordinal)) {
                result=null;
            }
        }
        public void Request(string data) {
            if(data.StartsWith("{\"action\":\"start\"",StringComparison.Ordinal)) {
                command=data;result=null;
            } else if(data.StartsWith("{\"action\":\"stop\"",StringComparison.Ordinal)) {
                command=result=null;
            }
        }
        sealed class BoardData {
            public string fen {get;set;}
            public string turn {get;set;}
            public string[] legal {get;set;}
            public string end {get;set;}
        }
        sealed class Row {
            public string uci {get;set;}
        }
        sealed class Event {
            public int key {get;set;}
            public int revision {get;set;}
            public bool practice {get;set;}
            public bool done {get;set;}
            public bool stopped {get;set;}
            public string best {get;set;}
            public string book {get;set;}
            public string mode {get;set;}
            public int duration {get;set;}
            public BoardData state {get;set;}
            public Row[] rows {get;set;}
        }
        internal static string Occupancy(string fen) {
            if(String.IsNullOrEmpty(fen)) return null;
            var cells=new StringBuilder(64);
            foreach(char c in fen) {
                if(c==' ') break;
                if(c=='/') continue;
                if(c>='1' && c<='8') cells.Append('.',c-'0');
                else if("PNBRQKpnbrqk".IndexOf(c)>=0) cells.Append(Char.IsUpper(c)?'w':'b');
                else return null;
                if(cells.Length>64) return null;
            }
            return cells.Length==64 ? cells.ToString() : null;
        }
        internal bool SamePosition(PlayRequest q,string side) {
            if(position==null || !q.ValidMove() || (side!="w" && side!="b")) return false;
            try {
                var b=new JavaScriptSerializer{MaxJsonLength=4194304}.Deserialize<Event>(position);
                return b.revision==q.revision && b.state!=null &&
                    b.state.turn==side && String.IsNullOrEmpty(b.state.end) &&
                    b.state.legal!=null && Array.IndexOf(b.state.legal,q.move)>=0 &&
                    !String.IsNullOrEmpty(q.grid) && q.grid==Occupancy(b.state.fen);
            } catch(Exception) {return false;}
        }
        internal bool Allows(PlayRequest q,string side) {
            if(command==null || result==null || !SamePosition(q,side)) return false;
            try {
                var json=new JavaScriptSerializer{MaxJsonLength=4194304};
                var cmd=json.Deserialize<Event>(command);
                var r=json.Deserialize<Event>(result);
                return cmd.revision==q.revision && r.key==q.key &&
                    cmd.key==q.key && !cmd.practice && !(cmd.mode=="maximum" && cmd.duration==0) &&
                    r.done && !r.stopped && !r.practice && r.best==q.move && r.book!="choose" &&
                    r.rows!=null && r.rows.Length>0 && r.rows[0].uci==r.best;
            } catch(Exception) { return false; }
        }
    }

    internal sealed class PracticeLink : IDisposable {
        readonly Hud hud;
        readonly Action<int,string,int> acknowledge;
        readonly PlayEvidence evidence;
        readonly Timer poll=new Timer{Interval=65};
        readonly Stopwatch clock=Stopwatch.StartNew();
        IntPtr target;
        long armedAt, focusedAt, sentAt;
        int session, lastRevision=-1;
        PlayRequest sent;
        bool promotionSent, sending;
        string side;
        Rectangle boundBoard;

        public PracticeLink(Hud overlay, PlayEvidence source, Action<int,string,int> report) {
            hud=overlay; evidence=source; acknowledge=report;
            poll.Tick+=(s,e)=>Tick();
        }
        public void Dispose() { Stop(); poll.Dispose(); }
        public void Stop(string reason=null) {
            int previous=session;
            poll.Stop();
            session=0; side=null; target=IntPtr.Zero; sent=null;
            boundBoard=Rectangle.Empty;
            if(previous!=0 && reason!=null) acknowledge(previous,reason,0);
        }
        public async void Receive(string raw) {
            try {
                if(raw.Length>4000) {Stop("stale");return;}
                var q=new JavaScriptSerializer{MaxJsonLength=4000,RecursionLimit=5}.Deserialize<PlayRequest>(raw);
                if(q==null || q.session<=0) {Stop("stale");return;}
                if(q.op=="arm") {
                    Stop();
                    if(!hud.Listening || (q.side!="w" && q.side!="b")) {
                        acknowledge(q.session,"changed",0);return;
                    }
                    PlayInput.ResetEscape();
                    if(sending) {acknowledge(q.session,"held",0);return;}
                    if(q.retry) lastRevision=-1;
                    session=q.session;
                    side=q.side;
                    armedAt=clock.ElapsedMilliseconds;
                    focusedAt=0;
                    poll.Start();
                    return;
                }
                if(q.session!=session) return;
                if(q.op=="off") {Stop();return;}
                if(q.op!="move" && q.op!="promote") {Stop("stale");return;}
                if(sending) {Stop("held");return;}
                sending=true;
                try { await Apply(q); } finally {sending=false;hud.SendingMove=false;}
            } catch(Exception) {Stop("failed");}
        }
        void Tick() {
            try {
                if(session==0) return;
                if(!hud.Listening) {Stop("changed");return;}
                if(PlayInput.Escape) {Stop("cancelled");return;}
                long now=clock.ElapsedMilliseconds;
                IntPtr active; Rectangle board; HudFrame frame;
                bool linked=hud.Linked(out active,out frame,out board);
                if(target==IntPtr.Zero) {
                    if(now-armedAt>20000) { Stop("timeout"); return; }
                    if(!linked || !frame.automated || !PlayInput.Idle(260)) {focusedAt=0;return;}
                    if(focusedAt==0) {focusedAt=now;return;}
                    if(now-focusedAt<220) return;
                    if(frame.flip!=(side=="b")) {Stop("changed");return;}
                    target=active; boundBoard=board;
                    acknowledge(session,"ready",0);
                } else if(!linked || target!=active) Stop("focus");
                else if(!frame.automated || board!=boundBoard || frame.flip!=(side=="b")) Stop("changed");
                else if(PlayInput.Pressed) Stop("held");
            } catch(Exception) {Stop("failed");}
        }
        bool Current(out HudFrame frame) {
            IntPtr active; Rectangle board;
            return hud.Linked(out active,out frame,out board) && target!=IntPtr.Zero &&
                active==target && board==boundBoard && frame.automated && frame.flip==(side=="b");
        }
        async Task Apply(PlayRequest q) {
            HudFrame view;
            if(!Current(out view)) {Stop("focus");return;}
            var elapsed=Stopwatch.StartNew();
            long age=q.AgeAt(PlayRequest.NowMs());
            bool picker=q.op=="promote";
            if(!q.ValidMove()) {Stop("stale");return;}
            if(age<0) {Stop("clock");return;}
            if(age>4000 || (picker && age>600)) {Stop(picker?"picker":"expired");return;}
            if(!picker) {
                if(q.revision==lastRevision) {Stop("missing");return;}
                if(!q.Matches(view)) {Stop("changed");return;}
                if(age>600 || !evidence.Allows(q,side)) {
                    if(!evidence.SamePosition(q,side)) {Stop("mismatch");return;}
                    // No input has been submitted. Require a fresh analysis,
                    // video sample and full preflight before any new attempt.
                    acknowledge(session,age>600?"resample":"refresh",q.key);
                    return;
                }
            } else {
                // This is a continuation of exactly one prior promotion. Four
                // recognized pieces determine a row, never arbitrary coordinates.
                if(sent==null || sent.move!=q.move || sent.revision!=q.revision ||
                   sent.key!=q.key || promotionSent || clock.ElapsedMilliseconds-sentAt>5200 ||
                   q.Choice()<0 || q.move[3]!=(side=="w"?'8':'1') || !evidence.Allows(sent,side)) {
                    Stop("picker");return;
                }
            }
            if(PlayInput.Escape) {Stop("cancelled");return;}
            if(PlayInput.Pressed) {Stop("held");return;}
            if(!PlayInput.Idle(380)) {
                if(picker) {Stop("picker");return;}
                acknowledge(session,"idle",q.key);
                return;
            }
            var points=PlayInput.Squares(q,view.flip,boundBoard);
            if(!PlayInput.OnScreen(boundBoard)) {Stop("coverage");return;}
            // Suppress the two click-through surfaces for the one foreground
            // color check. The next refresh repaints the current tracker state.
            hud.SendingMove=true;
            hud.ClearForPlay();
            if(!PlayInput.OwnsBoard(target,boundBoard,points)) {Stop("coverage");return;}
            if(!PlayInput.ScreenMatches(boundBoard,q.proof)) {Stop("mismatch");return;}
            if(!Current(out view) || PlayInput.Escape || PlayInput.Pressed || !PlayInput.Idle(350) ||
                !PlayInput.OwnsBoard(target,boundBoard,points)) {Stop("changed");return;}
            if(age+elapsed.ElapsedMilliseconds>650) {
                if(picker) Stop("picker");
                else acknowledge(session,"resample",q.key);
                return;
            }
            if(picker) promotionSent=true;
            else {
                lastRevision=q.revision;
                sent=q;
                sentAt=clock.ElapsedMilliseconds;
                promotionSent=false;
            }
            string failure="failed";
            bool ok=await PlayInput.Submit(target,points,()=>{
                HudFrame live;
                return q.session==session && Current(out live) && evidence.Allows(picker?sent:q,side)
                    && age+elapsed.ElapsedMilliseconds<1300;
            },reason=>failure=reason);
            if(q.session!=session) return;
            if(!ok) {Stop(failure);return;}
            acknowledge(session,"sent",q.key);
        }
    }

    // The board rectangle always comes from the linked HUD and the move
    // comes from the private engine pipe. No arbitrary target or input API.
    internal static class PlayInput {
        [StructLayout(LayoutKind.Sequential)]
        struct InputTime { public uint size, tick; }
        [StructLayout(LayoutKind.Sequential)]
        internal struct Mouse {
            public int x,y;
            public uint data, flags, time;
            public UIntPtr extra;
        }
        [StructLayout(LayoutKind.Sequential)]
        internal struct Input { public uint type; public Mouse mouse; }
        [DllImport("user32.dll")] static extern short GetAsyncKeyState(int code);
        [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref InputTime info);
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
        [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd,uint flags);
        [DllImport("user32.dll")] static extern bool GetCursorPos(out Point p);
        [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
        [DllImport("user32.dll",SetLastError=true)] static extern uint SendInput(uint count,Input[] input,int size);
        static readonly int[] keys={1,2,4,5,6,16,17,18,91,92};
        // Do not poll Esc outside the opted-in session. Include quick taps between two timer ticks.
        internal static void ResetEscape() { GetAsyncKeyState(27); }
        internal static bool Escape { get {return (GetAsyncKeyState(27)&0x8001)!=0;} }
        internal static bool Pressed {
            get {
                foreach(int key in keys) if(GetAsyncKeyState(key)<0) return true;
                return false;
            }
        }
        internal static bool Idle(int milliseconds) {
            var state=new InputTime{size=(uint)Marshal.SizeOf(typeof(InputTime))};
            if(!GetLastInputInfo(ref state)) return false;
            uint age=unchecked((uint)Environment.TickCount-state.tick);
            return age>=milliseconds && age<0x80000000U;
        }
        internal static Point[] Squares(PlayRequest q,bool flip,Rectangle board) {
            var f=new HudFrame{move=q.move,flip=flip};
            var end=Point.Round(f.Center(2,board));
            if(q.op=="promote") {
                int row=q.Choice();
                if(row<0 || (flip?q.move[3]!='1':q.move[3]!='8')) return new Point[0];
                end.Y=board.Top+(int)Math.Round((row+.5)*board.Height/8);
                return new[]{end};
            }
            return new[]{Point.Round(f.Center(0,board)),end};
        }
        internal static bool OnScreen(Rectangle board) {
            return board.Width>=180 && board.Width<=4096 && board.Width==board.Height &&
                Screen.FromRectangle(board).Bounds.Contains(board);
        }
        static bool Belongs(IntPtr target,Point p) {
            return GetAncestor(WindowFromPoint(p),2)==target;
        }
        internal static bool OwnsBoard(IntPtr target,Rectangle board,Point[] points) {
            if(target==IntPtr.Zero || target!=GetForegroundWindow() || points.Length<1 || points.Length>2)
                return false;
            foreach(var p in points) if(!board.Contains(p) || !Belongs(target,p)) return false;
            for(int r=0;r<8;r++) for(int c=0;c<8;c++)
                if(!Belongs(target,new Point(board.Left+(2*c+1)*board.Width/16,
                                              board.Top+(2*r+1)*board.Height/16))) return false;
            return true;
        }
        internal static bool ScreenMatches(Rectangle board,string proof) {
            using(var copy=new Bitmap(board.Width,board.Height,PixelFormat.Format32bppRgb)) {
                using(var g=Graphics.FromImage(copy))
                    g.CopyFromScreen(board.Location,Point.Empty,board.Size,CopyPixelOperation.SourceCopy);
                return Matches(copy,proof);
            }
        }
        // Compare 3x3 patches per square against the live video. Average
        // small regions to tolerate capture scaling and video compression.
        // A single stale piece can change only one of 64 squares.
        internal static bool Matches(Bitmap copy,string proof) {
            if(proof==null || proof.Length!=2304 || copy.Width!=copy.Height || copy.Width<180) return false;
            byte[] bytes;
            try {bytes=Convert.FromBase64String(proof);} catch(FormatException) {return false;}
            if(bytes.Length!=1728) return false;
            var errors=new int[64];
            int misses=0,offset=0;
            var contrast=new int[3];
            double scale=copy.Width/384.0;
            for(int row=0;row<24;row++) for(int col=0;col<24;col++) {
                int y=8+16*row,x=8+16*col;
                int r=0,g=0,b=0;
                for(int j=-2;j<=2;j+=2) for(int i=-2;i<=2;i+=2) {
                    var c=copy.GetPixel((int)((x+i+.5)*scale),(int)((y+j+.5)*scale));
                    r+=c.R;g+=c.G;b+=c.B;
                }
                r=(r+4)/9; g=(g+4)/9; b=(b+4)/9;
                var delta=Math.Abs(r-bytes[offset++])+Math.Abs(g-bytes[offset++])+Math.Abs(b-bytes[offset++]);
                if(col%3!=1 && row%3!=1) {
                    int sign=((row/3+col/3)%2==0)?1:-1;
                    contrast[0]+=sign*r; contrast[1]+=sign*g; contrast[2]+=sign*b;
                }
                if(delta>110) {
                    int square=(row/3)*8+col/3;
                    if(++misses>44 || ++errors[square]>=4 ||
                       (col%3==1 && row%3==1 && delta>236)) return false;
                }
            }
            return Math.Abs(contrast[0])+Math.Abs(contrast[1])+Math.Abs(contrast[2])>=128*32;
        }
        internal static int Absolute(int pos,int origin,int span) {
            return (int)Math.Max(0,Math.Min(65535,Math.Floor((pos-origin+.5)*65536.0/span)));
        }
        static Input Motion(Point point,Rectangle screen) {
            return new Input {mouse=new Mouse {
                x=Absolute(point.X,screen.Left,screen.Width),y=Absolute(point.Y,screen.Top,screen.Height),
                flags=0xc001 // MOVE | VIRTUALDESK | ABSOLUTE
            }};
        }
        internal static Input[] Batch(Rectangle screen,Point old,Point[] points,bool swap) {
            if(!screen.Contains(old) || points.Length<1 || points.Length>2) return null;
            foreach(var p in points) if(!screen.Contains(p)) return null;
            var down=new Input{mouse=new Mouse{flags=swap?8U:2U}};
            var up=new Input{mouse=new Mouse{flags=swap?16U:4U}};
            // A promotion menu has one target. A move always holds through the drop.
            var start=Motion(points[0],screen);
            var restore=Motion(old,screen);
            return points.Length==1 ? new[]{start,down,up,restore}
                                    : new[]{start,down,Motion(points[1],screen),up,restore};
        }
        static bool Emit(Input input) {
            return SendInput(1,new[]{input},Marshal.SizeOf(typeof(Input)))==1;
        }
        static bool At(Point p) {
            Point cursor;
            return GetCursorPos(out cursor) && Near(cursor,p);
        }
        internal static bool Near(Point cursor,Point p) {
            // Absolute coordinates can round differently across scaled displays.
            return Math.Abs(cursor.X-p.X)<=1 && Math.Abs(cursor.Y-p.Y)<=1;
        }
        // Keep the cursor over each target while the browser handles input.
        // Never leave a button down across an asynchronous continuation.
        internal static async Task<bool> Submit(IntPtr target,Point[] points,Func<bool> current,Action<string> error=null) {
            Point old;
            if(!GetCursorPos(out old)) return false;
            var screen=SystemInformation.VirtualScreen;
            bool swapped=GetSystemMetrics(23)!=0;
            var batch=Batch(screen,old,points,swapped);
            if(batch==null || !Idle(330)) return false;
            Func<Point,bool> safe=p=>{
                if(target!=GetForegroundWindow()) {error?.Invoke("focus");return false;}
                if(Escape || Pressed) {error?.Invoke("held");return false;}
                if(!Belongs(target,p)) {error?.Invoke("coverage");return false;}
                if(!current()) {error?.Invoke("stale");return false;}
                return true;
            };
            return await Deliver(screen,batch,points,old,Emit,At,safe,
                p=>!Escape && target==GetForegroundWindow() && Belongs(target,p) && current(),
                ()=>target==GetForegroundWindow() && !Pressed,
                ()=>GetAsyncKeyState(swapped?2:1)<0,error);
        }
        internal static async Task<bool> Deliver(Rectangle screen,Input[] batch,Point[] points,Point old,
            Func<Input,bool> emit,Func<Point,bool> at,Func<Point,bool> safe,Func<Point,bool> drop,Func<bool> restore,
            Func<bool> buttonDown=null,Action<string> error=null) {
            Point last=old;
            try {
                Point start=points[0];
                if(!at(last)) {error?.Invoke("pointer");return false;}
                if(!safe(start) || !emit(batch[0])) return false;
                last=start;
                await Task.Delay(70);
                if(!at(start)) {error?.Invoke("pointer");return false;}
                if(!safe(start)) return false;
                if(!emit(batch[1])) return false;
                bool released=false;
                try {
                    // SendInput returning success means queued. Verify the
                    // primary button is actually down before attempting a drop.
                    System.Threading.Thread.Sleep(65);
                    if(buttonDown!=null && !buttonDown()) {error?.Invoke("noPress");return false;}
                    if(points.Length==2) {
                        // Let the board enter drag mode before crossing into
                        // the target. Intermediate events stay inside the two
                        // intended squares, even on the smallest supported board.
                        var end=points[1];
                        int dx=Math.Sign(end.X-start.X),dy=Math.Sign(end.Y-start.Y);
                        var path=new[]{new Point(start.X+dx*8,start.Y+dy*8),
                            new Point(end.X-dx*5,end.Y-dy*5),end};
                        foreach(var step in path) {
                            if(!at(last) || !drop(step) || !emit(step==end?batch[2]:Motion(step,screen))) return false;
                            last=step;
                            System.Threading.Thread.Sleep(step==end?55:32);
                        }
                    }
                } finally {released=emit(batch[batch.Length-2]);}
                if(!released) {error?.Invoke("noRelease");return false;}
                if(buttonDown!=null) {
                    await Task.Delay(24);
                    if(buttonDown()) {error?.Invoke("noRelease");return false;}
                }
                await Task.Delay(90);
                return true;
            } finally {
                if(last!=old && restore() && at(last))
                    emit(batch[batch.Length-1]);
            }
        }
    }
}
