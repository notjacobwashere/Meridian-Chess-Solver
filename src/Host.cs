// MIT. Native shell for the offline UI and the private JSON pipe.
using System;
using Meridian;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Text;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Reflection.AssemblyProduct("Meridian Chess Solver")]
[assembly:System.Reflection.AssemblyTitle("Meridian Chess Solver")]
[assembly:System.Reflection.AssemblyVersion("1.5.0.0")]

sealed class Host : Form {
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
    readonly UTF8Encoding utf8 = new UTF8Encoding(false);
    const string origin = "https://meridian.invalid/";
    Process worker;
    bool closing;
    IntPtr job;
    static bool verify, probe, managed, verifyUpdates, verifyBook, timing, serial;
    readonly Stopwatch startup = timing ? Stopwatch.StartNew() : null;
    long boardMs = -1, firstMs = -1, completeMs = -1;
    bool documentReady;
    string earlyWarning;
    static string logic;
    static Installation site;
    static Slot running;
    Updates updates;
    Hud hud;
    readonly PlayEvidence evidence=new PlayEvidence();
    PracticeLink autoPlay;
    bool closeRequested;
    bool relaunch;
    static string profile;
    static int status = 0;

    [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr attributes,string name);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job,int type,IntPtr data,uint length);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr handle,int attribute,ref int value,int size);
    void Appearance(bool dark) {
        int flag=dark?1:0;
        DwmSetWindowAttribute(Handle,20,ref flag,sizeof(int));
        BackColor=dark?Color.FromArgb(16,20,20):Color.FromArgb(241,244,242);
        view.DefaultBackgroundColor=BackColor;
    }

    Host() {
        Text="Meridian Chess Solver";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(16,20,20);
        view.DefaultBackgroundColor=BackColor;
        HandleCreated+=(s,e)=>Appearance(true);
        StartPosition=FormStartPosition.CenterScreen;
        var bounds=Screen.PrimaryScreen.WorkingArea;
        var scale=DeviceDpi/96.0;
        Size=new Size(Math.Min((int)(1340*scale),bounds.Width),Math.Min((int)(938*scale),bounds.Height));
        MinimumSize=new Size(680,580);
        if (bounds.Height<860*scale) WindowState=FormWindowState.Maximized;
        if (verify) {
            ShowInTaskbar=false;
            Opacity=0;
        }
        Controls.Add(view);
        Shown+=async (sender,e)=>await Init();
    }

    void StartWorker() {
        var info=new ProcessStartInfo(Path.Combine(logic,"runtime","python.exe"),"-B -u -X utf8 src/main.py --on-demand") {
            WorkingDirectory=logic,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=utf8,StandardErrorEncoding=utf8
        };
        info.EnvironmentVariables["MERIDIAN_TABLES"] = Path.Combine(Installation.AppData,"Tables");
        info.EnvironmentVariables["MERIDIAN_MEMORY"] = verify || timing
            ? Path.Combine(profile,"Analysis") : Path.Combine(Installation.AppData,"Analysis");
        worker=new Process {StartInfo=info};
        worker.OutputDataReceived+=(s,e)=>{
            if(e.Data==null || closing || !IsHandleCreated) return;
            try { BeginInvoke((Action)(()=>{
                if (closing) return;
                if (!documentReady || view.CoreWebView2 == null || view.Source == null || view.Source.AbsoluteUri != origin+"index.html") {
                    // A warmup can finish before the document exists.
                    // The board request conveys hardware info independently.
                    if (e.Data.StartsWith("{\"type\":\"unavailable\"", StringComparison.Ordinal)) earlyWarning=e.Data;
                    return;
                }
                if (timing) {
                    if (boardMs<0 && e.Data.StartsWith("{\"type\":\"board\"",StringComparison.Ordinal))
                        boardMs=startup.ElapsedMilliseconds;
                    if (e.Data.StartsWith("{\"type\":\"result\"",StringComparison.Ordinal)) {
                        if(firstMs<0) firstMs=startup.ElapsedMilliseconds;
                        if(e.Data.Contains("\"done\":true")) completeMs=startup.ElapsedMilliseconds;
                    }
                }
                evidence.Observe(e.Data);
                view.CoreWebView2.PostWebMessageAsJson(e.Data);
            })); } catch(InvalidOperationException) {}
        };
        worker.ErrorDataReceived+=(s,e)=>{if(verify && e.Data!=null) File.AppendAllText(Path.Combine(profile,"errors.txt"),e.Data+"\n");};
        worker.EnableRaisingEvents=true;
        worker.Exited+=(s,e)=>{
            if (!closing && IsHandleCreated) BeginInvoke((Action)(()=>{
                if (!closing) Fail("Chess service exited. Reopen Meridian Chess Solver to restart it.");
            }));
        };
        worker.Start();
        // x64 JOBOBJECT_EXTENDED_LIMIT_INFORMATION, KILL_ON_JOB_CLOSE.
        job=CreateJobObject(IntPtr.Zero,null);
        if(job!=IntPtr.Zero) {
            IntPtr data=Marshal.AllocHGlobal(144);
            try {
                Marshal.Copy(new byte[144],0,data,144);
                Marshal.WriteInt32(data,16,0x2000);
                if(SetInformationJobObject(job,9,data,144)) AssignProcessToJobObject(job,worker.Handle);
            } finally {Marshal.FreeHGlobal(data);}
        }
        worker.BeginOutputReadLine();
        worker.BeginErrorReadLine();
    }

    async Task Init() {
        try {
            // WebView2 and Logic are independent until the first study
            // request. Overlap initialization, keeping the UI thread free.
            var environment=CoreWebView2Environment.CreateAsync(null,profile);
            if (!serial) StartWorker();
            var env=await environment;
            if (closing) return;
            await view.EnsureCoreWebView2Async(env);
            if (closing) return;
            var web=view.CoreWebView2;
            web.Settings.AreDevToolsEnabled=false;
            web.Settings.AreDefaultContextMenusEnabled=false;
            web.Settings.IsStatusBarEnabled=false;
            web.Settings.AreHostObjectsAllowed=false;
            web.Settings.IsZoomControlEnabled=true;
            web.SetVirtualHostNameToFolderMapping("meridian.invalid",Path.Combine(root,"ui"),CoreWebView2HostResourceAccessKind.DenyCors);
            web.NavigationStarting+=(s,e)=>{
                if(e.Uri!=origin+"index.html") e.Cancel=true;
                else {documentReady=false;autoPlay?.Stop();hud?.Stop();}
            };
            web.NewWindowRequested+=(s,e)=>e.Handled=true;
            web.WebMessageReceived+=Receive;
            updates = new Updates(site, running, json => {
                if (!closing && !IsDisposed && web.Source == origin+"index.html") web.PostWebMessageAsJson(json);
            }, () => { relaunch=true; Close(); }, managed && (!verify || verifyUpdates));
            if (verify && !timing && !probe && !verifyBook) await web.AddScriptToExecuteOnDocumentCreatedAsync(
                "localStorage.setItem('prefs',JSON.stringify({bookMode:'always'}));");
            if (probe) await web.AddScriptToExecuteOnDocumentCreatedAsync(
                "localStorage.setItem('prefs',JSON.stringify({mode:'light',bookMode:'always',threads:1,memory:64}));");
            if (timing) await web.AddScriptToExecuteOnDocumentCreatedAsync(
                "localStorage.setItem('prefs',JSON.stringify({mode:'light',bookMode:'always',threads:16,memory:512,auto:true}));localStorage.removeItem('study');");
            if (serial) StartWorker();
            web.Navigate(origin+"index.html");
            if(verify) await Verify();
        } catch(Exception e) {if(!closing) Fail("Could not open Meridian Chess Solver. Check the WebView2 Runtime and app files.\n"+e.Message);}
    }

    async Task Verify() {
        for(int i=0;i<200;i++) {
            await Task.Delay(200);
            if(await view.ExecuteScriptAsync("document.querySelectorAll('.line').length===3 && !document.querySelector('#run').classList.contains('busy')")=="true") {
                var supported = await view.ExecuteScriptAsync("typeof navigator.mediaDevices?.getDisplayMedia==='function' && typeof window.sharingSession?.stop==='function' && typeof window.boardTools?.onSquare==='function' && window.trackedPlay?.active===false && document.getElementById('autoPlay').hidden && document.getElementById('reasoning').type==='range'");
                if(supported!="true") {
                    Fail("Board tools, window sharing or reasoning controls unavailable in this runtime.");
                    return;
                }
                // Exercise the same request and response used by the tracker.
                // Check only the response format. Never store the button state.
                await view.ExecuteScriptAsync(@"window.chrome.webview.addEventListener('message',({data})=>{
                    if(data.type==='primary' && data.sample===0 && typeof data.down==='boolean')
                        window.primaryBridgeOK=true;
                }); window.chrome.webview.postMessage('primary:0');");
                for(int n=0;n<15;n++){
                    await Task.Delay(100);
                    if(await view.ExecuteScriptAsync("window.primaryBridgeOK===true")=="true")break;
                    if(n==14){Fail("Mouse-button check did not respond.");return;}
                }
                await Task.Delay(200);
                var engineLabel = await view.ExecuteScriptAsync("window.logicVersion || ''");
                if(engineLabel!="\""+running.logic+"\"") { Fail("Meridian Logic version did not match the bundled engine."); return; }
                // Verify that a bridge request with no linked HUD is rejected.
                // No target, board frame, color data or move is supplied.
                if(!probe && !timing) {
                    await view.ExecuteScriptAsync(@"window.chrome.webview.addEventListener('message',({data})=>{
                        if(data.type==='autoPlay' && data.session===11 && data.state==='changed')
                            window.playGuardOK=true;
                    });
                    window.chrome.webview.postMessage('hud:arm');
                    window.chrome.webview.postMessage('hud:off');
                    window.chrome.webview.postMessage('autoplay:'+JSON.stringify({op:'arm',session:11,side:'w'}));");
                    for(int n=0;n<15;n++) {
                        await Task.Delay(100);
                        if(await view.ExecuteScriptAsync("window.playGuardOK===true && !trackedPlay.active")=="true") break;
                        if(n==14){Fail("AutoPlay requires a linked HUD.");return;}
                    }
                }
                if (verifyBook) {
                    var book = await view.ExecuteScriptAsync(
                        "board?.ply===0 && prefs.resources==='adaptive' && result?.book==='smart' && "+
                        "result.done && result.nodes===0 && result.threads===0 && "+
                        "result.rows.length===3 && result.rows.every(r=>board.legal.includes(r.uci))");
                    if (book!="true") { Fail("A new profile did not receive the prepared starting position.");return; }
                }
                if (verifyUpdates) {
                    await view.ExecuteScriptAsync("document.querySelector('#settings').click(); document.querySelector('#updatesTab').click();");
                    for(int attempt=0;attempt<300;attempt++){
                        await Task.Delay(150);
                        if(await view.ExecuteScriptAsync("!document.querySelector('#checkUpdates').disabled")=="true") break;
                    }
                    await view.ExecuteScriptAsync("document.querySelector('#checkUpdates').click();");
                    for(int attempt=0;attempt<400;attempt++){
                        await Task.Delay(150);
                        if(await view.ExecuteScriptAsync("document.querySelector('#updatePanel').dataset.phase==='current'")=="true") break;
                        if(attempt==399) { Fail("GitHub check failed. "+await view.ExecuteScriptAsync("document.querySelector('#updatePanel').innerText")); return; }
                    }
                    await Task.Delay(250);
                }
                if (!probe)
                using(var image=File.Create(Path.Combine(profile,"verify.png")))
                    await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,image);
                File.WriteAllText(Path.Combine(profile,"result.txt"),await view.ExecuteScriptAsync("document.body.innerText"));
                if (timing) {
                    if(boardMs<0 || firstMs<boardMs || completeMs<firstMs) {Fail("Missing startup timing events.");return;}
                    File.WriteAllText(Path.Combine(profile,"startup.json"),Installation.Json(new {serial, boardMs, firstMs, completeMs}),utf8);
                }
                Close();
                return;
            }
        }
        Fail("Timed out waiting for three live recommendations.");
    }

    // During a shared-board change the local UI asks whether a drag is in
    // progress. Read the physical primary mouse button only. No event hooks,
    // cursor coordinates, keyboard polling, recording or focus changes.
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int virtualKey);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int metric);
    static bool PrimaryDown() {
        const int SM_SWAPBUTTON=23, VK_LBUTTON=1, VK_RBUTTON=2;
        int primary=GetSystemMetrics(SM_SWAPBUTTON)!=0 ? VK_RBUTTON : VK_LBUTTON;
        return GetAsyncKeyState(primary)<0;
    }

    async void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
        if(closing || e.Source!=origin+"index.html") return;
        try {
            documentReady=true;
            if(earlyWarning!=null) {
                view.CoreWebView2.PostWebMessageAsJson(earlyWarning);
                earlyWarning=null;
            }
            string raw=e.TryGetWebMessageAsString();
            if (raw.StartsWith("autoplay:",StringComparison.Ordinal)) {
                if(hud!=null) {
                    if(autoPlay==null) autoPlay=new PracticeLink(hud,evidence,(session,state,key)=>{
                        if(!closing && documentReady && view.CoreWebView2!=null)
                            view.CoreWebView2.PostWebMessageAsJson(Installation.Json(new {type="autoPlay",session,state,key}));
                    });
                    autoPlay.Receive(raw.Substring(9));
                }
                return;
            }
            if (raw.StartsWith("hud:",StringComparison.Ordinal)) {
                if(raw=="hud:off" || raw=="hud:arm") autoPlay?.Stop();
                if(hud==null && raw=="hud:arm") {
                    hud=new Hud(state=>{
                        if(!closing && documentReady && view.CoreWebView2!=null)
                            view.CoreWebView2.PostWebMessageAsJson(Installation.Json(new {type="hud",state}));
                    });
                }
                hud?.Receive(raw.Substring(4));
                return;
            }
            if (raw.StartsWith("updates:",StringComparison.Ordinal)) {
                if (raw.Length<=48) await updates.Handle(raw.Substring(8));
                if (closeRequested && !closing && !updates.Busy) Close();
                return;
            }
            uint sample;
            if(raw.StartsWith("primary:",StringComparison.Ordinal) && uint.TryParse(raw.Substring(8),out sample)) {
                view.CoreWebView2.PostWebMessageAsJson(
                    "{\"type\":\"primary\",\"sample\":"+sample+",\"down\":"+(PrimaryDown()?"true":"false")+"}");
                return;
            }
            if(raw=="appearance:dark" || raw=="appearance:light") { Appearance(raw=="appearance:dark"); return; }
            if (raw.StartsWith("save-pgn:") || raw.StartsWith("save-fen:")) {
                var ext=raw.Substring(5,3);
                using(var d=new SaveFileDialog {FileName="Meridian Chess Solver."+ext,DefaultExt=ext,Filter=ext.ToUpper()+" files|*."+ext}) {
                    if(d.ShowDialog(this)==DialogResult.OK && Path.GetExtension(d.FileName).ToLowerInvariant()=="."+ext)
                        File.WriteAllText(d.FileName,raw.Substring(9),utf8);
                }
                return;
            }
            if(raw.Contains("\n") || raw.Contains("\r")) return;
            evidence.Request(raw);
            var bytes=utf8.GetBytes(raw+"\n");
            worker.StandardInput.BaseStream.Write(bytes,0,bytes.Length);
            worker.StandardInput.BaseStream.Flush();
        } catch(Exception ex) {
            if(!closing) MessageBox.Show(this,ex.Message,"Meridian Chess Solver");
        }
    }

    void Fail(string message) {
        status=1;
        if(verify) File.WriteAllText(Path.Combine(profile,"failed.txt"),message);
        else MessageBox.Show(this,message,"Meridian Chess Solver",MessageBoxButtons.OK,MessageBoxIcon.Error);
        Close();
    }
    protected override void OnFormClosing(FormClosingEventArgs e) {
        if (updates != null && updates.Busy && e.CloseReason == CloseReason.UserClosing) {
            closeRequested=true;
            updates.Cancel();
            e.Cancel=true;
            return;
        }
        closing=true;
        autoPlay?.Dispose();
        hud?.Dispose();
        if(worker!=null) {
            try { worker.StandardInput.Close(); if(!worker.WaitForExit(1200)) worker.Kill(); }
            catch(InvalidOperationException) {}
        }
        if(job!=IntPtr.Zero) CloseHandle(job);
        base.OnFormClosing(e);
    }
    [STAThread] static int Main(string[] args) {
        probe=args.Length==1 && args[0]=="--probe";
        verifyUpdates=args.Length==1 && args[0]=="--verify-updates";
        verifyBook=args.Length==1 && args[0]=="--verify-book";
        serial=args.Length==1 && args[0]=="--measure-sequential";
        timing=serial || (args.Length==1 && args[0]=="--measure-startup");
        verify=probe || verifyUpdates || verifyBook || timing || (args.Length==1 && args[0]=="--verify");
        if(args.Length>0 && !verify) return 2;
        string root=Path.GetFullPath(AppDomain.CurrentDomain.BaseDirectory).TrimEnd(Path.DirectorySeparatorChar);
        site=new Installation(Installation.StandardRoot);
        running=probe ? null : site.Active();
        managed=running!=null && String.Equals(site.Files(running),root,StringComparison.OrdinalIgnoreCase);
        if (verifyUpdates && !managed) return 2;
        logic=Path.Combine(root,"logic");
        if (!File.Exists(Path.Combine(logic,"runtime","python.exe")) || !File.Exists(Path.Combine(logic,"VERSION"))) {
            if (!verify) MessageBox.Show("Open the standalone Meridian Chess Solver executable to restore its bundled engine.","Meridian Chess Solver");
            return 2;
        }
        string actual="v"+File.ReadAllText(Path.Combine(logic,"VERSION")).Trim();
        if (!managed) {
            running=new Slot {id="development",tag="v"+File.ReadAllText(Path.Combine(root,"VERSION")).Trim(),logic=actual};
        } else if (running.logic != actual) return 2;
        profile=verify ? Path.Combine(Environment.CurrentDirectory,"verify-profile") :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"MeridianChess","Profile");
        if ((timing || verifyBook) && Directory.Exists(profile)) return 2;
        Directory.CreateDirectory(profile);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using(var host=new Host()) {
            Application.Run(host);
            if(host.relaunch && managed && !verify) {
                Process.Start(new ProcessStartInfo(site.Launcher){UseShellExecute=false,WorkingDirectory=site.root});
            }
        }
        return status;
    }
}
