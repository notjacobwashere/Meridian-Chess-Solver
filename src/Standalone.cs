// MIT. Standalone entry point. All required chess files are embedded. Startup never fetches a release.
using System;
using System.Threading;
using System.Threading.Tasks;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.Runtime.InteropServices;

[assembly:System.Reflection.AssemblyTitle("Meridian Chess Solver")]
[assembly:System.Reflection.AssemblyProduct("Meridian Chess Solver")]
[assembly:System.Reflection.AssemblyVersion("1.4.0.0")]

namespace Meridian {
    internal sealed class Standalone : Form {
        static readonly Installation site = new Installation(Installation.StandardRoot);
        static readonly string exe = System.Reflection.Assembly.GetExecutingAssembly().Location;
        static readonly bool launcher = String.Equals(site.Launcher, exe, StringComparison.OrdinalIgnoreCase);
        readonly Label stage = new Label { AutoSize = true, ForeColor = Color.Gainsboro };
        readonly Label note = new Label { AutoSize = true, ForeColor = Color.Silver, MaximumSize = new Size(390,0) };
        readonly Panel meter = new Panel { Height = 5, Width = 390, BackColor = Color.FromArgb(50,54,55) };
        readonly Panel fill = new Panel { Height = 5, BackColor = Color.FromArgb(134,213,176), Width = 0 };
        readonly Button retry = new Button { Text = "Try again", FlatStyle = FlatStyle.Flat, Visible = false };
        readonly CancellationTokenSource cancellation = new CancellationTokenSource();
        bool active;
        int exitCode = 1;
        Standalone() {
            Text = "Meridian Chess Solver";
            Icon = Icon.ExtractAssociatedIcon(exe);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(24,25,26);
            ForeColor = Color.White;
            Font = new Font("Segoe UI", 10);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            ClientSize = new Size(450,260);
            var title = new Label { Text = "Meridian Chess Solver", Font = new Font("Segoe UI Semibold",17), AutoSize = true, Left = 26, Top = 25 };
            stage.Location = new Point(28,86);
            meter.Location = new Point(30,120);
            meter.Controls.Add(fill);
            note.Location = new Point(28,146);
            retry.SetBounds(295,208,125,34);
            Controls.AddRange(new Control[] { title,stage,meter,note,retry });
            Shown += async (s,e) => await Run();
            retry.Click += async (s,e) => await Run();
            FormClosing += (s,e) => {
                if (active) { e.Cancel = true; cancellation.Cancel(); stage.Text = "Finishing safely…"; }
            };
        }
        static Slot Prepare(Action<string,int> progress, CancellationToken token) {
            progress("Preparing your chessboard", -1);
            return site.Install(Bundle.Version, dir=>exe, progress, token, false, null,
                (binary,slot,ct) => Bundle.Extract(Path.Combine(slot,"files"),ct),Bundle.LogicVersion);
        }
        static void Shortcut() {
            // Only setup writes a desktop link. Never replace a differently targeted shortcut.
            string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            if (!Directory.Exists(desktop)) return;
            string file = Path.Combine(desktop, "Meridian Chess Solver.lnk");
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            try {
                dynamic link = shell.CreateShortcut(file);
                try {
                    if (File.Exists(file) && (!String.Equals(Path.GetFileName((string)link.TargetPath), "Meridian Chess Solver.exe",
                        StringComparison.OrdinalIgnoreCase) || !String.IsNullOrEmpty((string)link.Arguments))) return;
                    link.TargetPath = site.Launcher;
                    link.WorkingDirectory = site.root;
                    link.IconLocation = site.Launcher + ",0";
                    link.Description = "Meridian Chess Solver";
                    link.Save();
                } finally { Marshal.FinalReleaseComObject(link); }
            } finally { Marshal.FinalReleaseComObject(shell); }
        }
        static void Launch(Slot current) {
            if (!site.Ready(current)) throw new InvalidOperationException("Meridian needs setup.");
            Process.Start(new ProcessStartInfo(site.App(current)) {
                WorkingDirectory = site.Files(current), UseShellExecute = false
            });
        }
        async Task Run() {
            if (active) return;
            active = true;
            retry.Visible = false;
            note.Text = "Setting up the board, Stockfish and Meridian Logic from this file. No connection is needed.";
            var progress = new Progress<Tuple<string,int>>(p => {
                stage.Text = p.Item1 + (p.Item2 < 0 ? "" : "  ·  " + p.Item2 + "%");
                int percent = p.Item2 >= 0 ? p.Item2 : p.Item1.StartsWith("Testing") ? 80 : p.Item1.StartsWith("Unpacking") ? 35 : 10;
                fill.Width = percent * meter.Width / 100;
            });
            try {
                var installed = await Task.Run(() => Prepare((s,n) => ((IProgress<Tuple<string,int>>)progress).Report(Tuple.Create(s,n)),cancellation.Token));
                if (!launcher) Shortcut();
                if (!cancellation.IsCancellationRequested) Launch(installed);
                exitCode = 0;
                active = false;
                Close();
            } catch (Exception ex) {
                active = false;
                if (cancellation.IsCancellationRequested) { Close(); return; }
                stage.Text = "Setup couldn’t finish";
                note.Text = Installation.Friendly(ex);
                retry.Visible = true;
            }
        }
        [STAThread] static int Main(string[] args) {
            // A verified new executable can unpack only to a fresh installation slot.
            if (args.Length==1 && args[0]=="--unpack") {
                try {
                    string cwd=Path.GetFullPath(Environment.CurrentDirectory);
                    if (!Slot.Allowed(Path.GetFileName(cwd)) ||
                        (File.GetAttributes(cwd) & FileAttributes.ReparsePoint)!=0) return 2;
                    Bundle.Extract(Path.Combine(cwd,"files"),CancellationToken.None);
                    return 0;
                } catch { return 1; }
            }
            if (args.Length==1 && args[0]=="--export-build-inputs") {
                try {
                    Bundle.ExportInputs(Path.Combine(Environment.CurrentDirectory,"Meridian-Build-Inputs"));
                    return 0;
                } catch { return 1; }
            }
            bool silent = args.Length == 1 && args[0] == "--install-only";
            if (args.Length > 0 && !silent) return 2;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try {
                var active = site.Active();
                if (site.Ready(active) && (launcher || !Installation.Newer(Bundle.Version,active,Bundle.LogicVersion))) {
                    if (!launcher && !File.Exists(site.Launcher)) File.Copy(exe,site.Launcher);
                    if (!launcher) Shortcut();
                    if (!silent) Launch(active);
                    return 0;
                }
                if (launcher && !silent && !site.LoadPreferences().automaticSetup && MessageBox.Show(
                    "Some program files are missing. Restore them from this standalone app now?",
                    "Meridian Chess Solver", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 2;
                if (silent) {
                    Prepare((s,n) => {}, CancellationToken.None);
                    if (!launcher) Shortcut();
                    return 0;
                }
                using (var form = new Standalone()) { Application.Run(form); return form.exitCode; }
            } catch (Exception ex) {
                if (!silent) MessageBox.Show(Installation.Friendly(ex), "Meridian Chess Solver", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return 1;
            }
        }
    }
}
