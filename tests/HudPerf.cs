// Compile once against the original 1.4 source and once with /define:LAYERS
// against this source. Measures rasterization and native bitmap conversion,
// excluding the Windows compositor, window discovery and message overhead.
using System;
using System.Drawing;
using System.Diagnostics;
using System.IO;
using System.Globalization;
using System.Runtime.InteropServices;
using Meridian;

static class HudPerf {
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr bitmap);
    static long pixels;
    static void Transfer(Bitmap image) {
        pixels+=(long)image.Width*image.Height;
        IntPtr h=image.GetHbitmap(Color.FromArgb(0));
        if(!DeleteObject(h)) throw new InvalidOperationException("bitmap release");
    }
    static void Pass(int repeat, int switches, int px) {
        var f=new HudFrame{w=px+512,h=px+160,move="b1c3",label="Nc3",value="+0.15",detail="b1 → c3  ·  d18"};
        var source=new Rectangle(0,0,f.w,f.h);
        var board=new Rectangle(100,80,px,px);
        var card=Hud.Card(source,board,1.25f,f);
        if(card.IntersectsWith(board)) throw new Exception("Expected free margin");
        for(int i=0;i<repeat;i++) {
            var other=((i/switches)%2)==1;
            f.move=other?"e2e4":"b1c3";
            f.label=other?"e4":"Nc3";
            f.detail=(other?"e2 → e4":"b1 → c3")+"  ·  d"+(18+i%20);
            f.value="+"+(0.05+(i%24)/100.0).ToString("0.00",CultureInfo.InvariantCulture);
#if LAYERS
            if(i%switches==0) {
                var crop=Hud.ArrowBounds(f,board);
                using(var surface=Hud.PaintFrame(f,board,card,crop,1.25f,true,false)) Transfer(surface);
            }
            using(var surface=Hud.PaintFrame(f,board,card,card,1.25f,false,true)) Transfer(surface);
#else
            using(var surface=Hud.PaintFrame(f,board,card,Rectangle.Union(board,card),1.25f)) Transfer(surface);
#endif
        }
    }
    [STAThread] static void Main(string[] args) {
        var proc=Process.GetCurrentProcess();
        Pass(8,4,704);
        int round=int.Parse(args[0]);
        const int count=128;
        foreach(int every in new[]{1,8,128}) {
            GC.Collect();GC.WaitForPendingFinalizers();
            pixels=0;
            var start=proc.TotalProcessorTime;
            var timer=Stopwatch.StartNew();
            Pass(count,every,704);
            timer.Stop();
            var cpu=proc.TotalProcessorTime-start;
#if LAYERS
            string version="2.2";
#else
            string version="2.1";
#endif
            Console.WriteLine(String.Format(CultureInfo.InvariantCulture,"{0},{1},{2},{3},{4},{5:F4},{6:F4}",
                round,version,count,every,pixels,timer.Elapsed.TotalMilliseconds,cpu.TotalMilliseconds));
        }
    }
}