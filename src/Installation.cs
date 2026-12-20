// MIT. A single atomic selection covers the board, bundled engine and runtime.
using System;
using System.IO;
using System.Text.RegularExpressions;
using System.Linq;
using System.Diagnostics;
using System.Threading;
using System.Web.Script.Serialization;

namespace Meridian {
    internal sealed class Slot {
        public string id, tag, logic;
        internal static bool Allowed(string name) {
            return Regex.IsMatch(name ?? "", @"\AM-[0-9a-f]{32}\z");
        }
        internal bool Valid() {
            if (!Allowed(id)) return false;
            try { Release.Number(tag); Release.Number(logic); return true; }
            catch (InvalidDataException) { return false; }
        }
        internal bool Same(Slot other) { return other != null && id == other.id; }
    }
    internal sealed class Preferences {
        public bool automaticSetup = true, checkOnStart = false, automaticInstall = false;
        public string checkedAt = "", latest = "";
    }
    internal sealed class Installation {
        internal readonly string root;
        internal static readonly string AppData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MeridianChess");
        internal static string StandardRoot { get { return Path.Combine(AppData, "Install"); } }
        internal string Launcher { get { return Path.Combine(root, "Meridian Chess Solver.exe"); } }
        string State { get { return Path.Combine(root, "standalone.json"); } }
        string Previous { get { return Path.Combine(root, "standalone.previous.json"); } }
        string Options { get { return Path.Combine(root, "standalone.updates.json"); } }
        internal Installation(string folder) { root = Path.GetFullPath(folder); }
        internal string Folder(Slot slot) {
            if (slot == null || !Slot.Allowed(slot.id)) throw new InvalidDataException("Invalid component ID.");
            return Path.Combine(root, slot.id);
        }
        internal string Files(Slot slot) { return Path.Combine(Folder(slot),"files"); }
        internal string App(Slot slot) { return Path.Combine(Files(slot), "Meridian Chess Solver.exe"); }
        internal static string Json(object value) { return new JavaScriptSerializer().Serialize(value); }
        static T Read<T>(string path) where T:class {
            if (!File.Exists(path)) return null;
            try {
                using (var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var reader = new StreamReader(file, Release.Utf8)) {
                    if (file.Length > 16384) return null;
                    return new JavaScriptSerializer { MaxJsonLength = 16384, RecursionLimit = 8 }.Deserialize<T>(reader.ReadToEnd());
                }
            } catch (ArgumentException) { return null; } catch (InvalidOperationException) { return null; }
              catch (System.FormatException) { return null; } catch (OverflowException) { return null; }
        }
        static void Save(string path, object value, string backup = null) {
            string temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            byte[] data = Release.Utf8.GetBytes(Json(value));
            using (var s = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                s.Write(data, 0, data.Length);
                s.Flush(true);
            }
            if (File.Exists(path)) File.Replace(temporary, path, backup);
            else File.Move(temporary, path);
        }
        internal Preferences LoadPreferences() { return Read<Preferences>(Options) ?? new Preferences(); }
        internal void SavePreferences(Preferences prefs) { Directory.CreateDirectory(root); Save(Options, prefs); }
        internal Slot Active(bool previous = false) {
            var slot = Read<Slot>(previous ? Previous : State);
            return slot != null && slot.Valid() ? slot : null;
        }
        internal bool Ready(Slot slot) {
            if (slot == null || !slot.Valid()) return false;
            var dir = Files(slot);
            string[] names = { "Meridian Chess Solver.exe", "WebView2Loader.dll", "Microsoft.Web.WebView2.Core.dll",
                "Microsoft.Web.WebView2.WinForms.dll", "ui/index.html", "ui/app.js", "ui/art.js", "ui/share.js",
                "ui/settings.js", "ui/style.css", "ui/settings.css", "PRODUCT", "VERSION", "logic/PRODUCT", "logic/VERSION",
                "logic/runtime/python.exe", "logic/runtime/python313.dll", "logic/runtime/python313.zip",
                "logic/runtime/openings.json", "logic/runtime/chess/__init__.py", "logic/src/main.py", "logic/src/study.py",
                "logic/src/search.py", "logic/src/sync.py", "logic/engine/stockfish-windows-x86-64-universal.exe",
                "logic/tables/KRvK.rtbw", "logic/tables/KRvK.rtbz" };
            if (!names.All(n => File.Exists(Path.Combine(dir, n)))) return false;
            if (Release.Number(slot.tag) >= Release.Number("v1.1") &&
                !new[]{"ui/vision.js","ui/capture-position.js","ui/capture.css"}.All(n=>File.Exists(Path.Combine(dir,n)))) return false;
            if (Release.Number(slot.logic) >= Release.Number("v1.1") &&
                !new[]{"logic/src/certify.py","logic/src/reporting.py"}.All(n=>File.Exists(Path.Combine(dir,n)))) return false;
            if (Release.Number(slot.logic) >= Release.Number("v2.0") &&
                !new[]{"logic/src/forced.py","logic/src/memory.py","logic/runtime/_sqlite3.pyd","logic/runtime/sqlite3.dll"}.All(n=>File.Exists(Path.Combine(dir,n)))) return false;
            if (Release.Number(slot.logic) >= Release.Number("v2.1") &&
                !new[]{"logic/src/insights.py","logic/src/mate_filter.py","logic/runtime/meridian_checks.dll",
                    "logic/runtime/continuations.json","logic/src/expansion.py","logic/tools/tables.py",
                    "logic/tools/tables.sha256","logic/tools/six.sha256"}.All(n=>File.Exists(Path.Combine(dir,n)))) return false;
            if (Release.Number(slot.logic) >= Release.Number("v2.2") &&
                !new[]{"ui/companion.js","ui/companion.css","logic/src/openbook.py","logic/src/coach.py","logic/src/usage.py","logic/src/openings-verified.json","logic/src/openings.sha256"}.All(n=>File.Exists(Path.Combine(dir,n)))) return false;
            if (Release.Number(slot.tag) >= Release.Number("v1.5") &&
                !new[]{"ui/workspace.css","ui/board-tools.js","ui/autoplay.js"}.All(n=>File.Exists(Path.Combine(dir,n)))) return false;
            if (Release.Number(slot.logic) >= Release.Number("v2.3") &&
                !new[]{"logic/src/adaptive.py","logic/src/strategy.py","logic/src/placement.py"}.All(n=>File.Exists(Path.Combine(dir,n)))) return false;
            return File.ReadAllText(Path.Combine(dir, "PRODUCT")).Trim() == Release.Solver
                && File.ReadAllText(Path.Combine(dir, "logic/PRODUCT")).Trim() == Release.Logic
                && "v" + File.ReadAllText(Path.Combine(dir, "VERSION")).Trim() == slot.tag
                && "v" + File.ReadAllText(Path.Combine(dir, "logic/VERSION")).Trim() == slot.logic;
        }
        Stream Lock() {
            Directory.CreateDirectory(root);
            try { return new FileStream(Path.Combine(root, "install.lock"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
            catch (IOException) { throw new InvalidOperationException("Another Meridian installation is running. Try again when it finishes."); }
        }
        static void EraseGenerated(string folder) {
            if (!Directory.Exists(folder) || (File.GetAttributes(folder) & FileAttributes.ReparsePoint) != 0) return;
            foreach (var item in Directory.EnumerateFileSystemEntries(folder)) {
                var attrs = File.GetAttributes(item);
                if ((attrs & FileAttributes.ReparsePoint) != 0) continue;
                if ((attrs & FileAttributes.Directory) != 0) EraseGenerated(item);
                else File.Delete(item);
            }
            Directory.Delete(folder, false);
        }
        void Discard(Slot slot) {
            if (slot == null) return;
            try {
                foreach (var p in new[] { Active(), Active(true) })
                    if (slot.Same(p)) return;
                EraseGenerated(Folder(slot));
            } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        internal static bool Newer(string tag,Slot active,string bundledLogic=null) {
            if (active==null) return true;
            int comparison=Release.Number(tag).CompareTo(Release.Number(active.tag));
            return comparison>0 || (comparison==0 && bundledLogic!=null &&
                Release.Number(bundledLogic)>Release.Number(active.logic));
        }
        void ReplaceLauncher(string source) {
            if (String.Equals(Path.GetFullPath(source), Launcher, StringComparison.OrdinalIgnoreCase)) return;
            string tmp = Launcher + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try {
                File.Copy(source, tmp);
                if (File.Exists(Launcher)) File.Replace(tmp, Launcher, null);
                else File.Move(tmp, Launcher);
            } finally { if (File.Exists(tmp)) File.Delete(tmp); }
        }
        internal static void Expand(string application,string slot,CancellationToken token) {
            var info = new ProcessStartInfo(application, "--unpack") {
                WorkingDirectory = slot, UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden
            };
            using (var process = Process.Start(info)) {
                if (!process.WaitForExit(90000)) {
                    try { process.Kill(); process.WaitForExit(3000); } catch (InvalidOperationException) {}
                    throw new IOException("Unpacking timed out. The current version is unchanged.");
                }
                token.ThrowIfCancellationRequested();
                if (process.ExitCode != 0) throw new InvalidDataException("The embedded application could not be unpacked.");
            }
        }
        // The only input from the network is downloaded and verified by Feed.
        // Offline setup and local repair use the same extraction and probe path.
        internal Slot Install(string tag, Func<string,string> acquire, Action<string,int> progress,
                              CancellationToken token, bool repair=false, Action<Slot> probe=null,
                              Action<string,string,CancellationToken> extract=null,string bundledLogic=null) {
            using (Lock()) {
                var now = Active();
                var older = Active(true);
                Release.Number(tag);
                if (now != null) {
                    int comparison = Release.Number(tag).CompareTo(Release.Number(now.tag));
                    if (comparison < 0 && (repair || !Ready(now))) throw new InvalidDataException("This copy is older than the installed app.");
                    // Local standalone installers can include a newer signed
                    // engine under the same app tag. Network installs still
                    // require a higher application version.
                    if (!repair && !Newer(tag,now,bundledLogic) && Ready(now)) return now;
                    if (comparison==0 && bundledLogic!=null && Release.Number(bundledLogic)<Release.Number(now.logic))
                        throw new InvalidDataException("The bundled engine is older than this installation.");
                }
                var next = new Slot { id = "M-" + Guid.NewGuid().ToString("N"), tag = tag };
                string slot = Folder(next);
                if (Directory.Exists(slot)) throw new IOException("A fresh app folder is required.");
                Directory.CreateDirectory(slot);
                try {
                    token.ThrowIfCancellationRequested();
                    string binary = acquire(slot);
                    token.ThrowIfCancellationRequested();
                    progress("Unpacking Meridian", -1);
                    (extract ?? Expand)(binary, slot, token);
                    next.logic = "v" + File.ReadAllText(Path.Combine(Files(next),"logic/VERSION")).Trim();
                    if (bundledLogic!=null && bundledLogic!=next.logic)
                        throw new InvalidDataException("Unexpected bundled engine version.");
                    if (!Ready(next)) throw new InvalidDataException("The application or bundled engine is incomplete.");
                    progress("Testing the board and engine", -1);
                    (probe ?? Probe)(next);
                    token.ThrowIfCancellationRequested();
                    ReplaceLauncher(binary);
                    Save(State, next, Ready(now) ? Previous : null);
                    string cached = Path.Combine(slot, "Meridian-Chess-Solver.exe");
                    if (String.Equals(binary,cached,StringComparison.OrdinalIgnoreCase)) {
                        try { File.Delete(cached); } catch(IOException) {} catch(UnauthorizedAccessException) {}
                    }
                } catch { Discard(next); throw; }
                if (older != null) Discard(older);
                return next;
            }
        }
        internal Slot Restore(Action<Slot> probe=null) {
            using (Lock()) {
                var old = Active(true);
                if (!Ready(old)) throw new InvalidOperationException("There is no usable previous installation.");
                (probe ?? Probe)(old);
                Save(State, old, Ready(Active()) ? Previous : null);
                return old;
            }
        }
        internal void Probe(Slot candidate) {
            var folder = Path.Combine(Path.GetTempPath(), "MeridianProbe-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(folder);
            try {
                var info = new ProcessStartInfo(App(candidate), "--probe") {
                    WorkingDirectory = folder, UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden
                };
                using (var process = Process.Start(info)) {
                    if (!process.WaitForExit(65000)) {
                        try { process.Kill(); process.WaitForExit(3000); } catch (InvalidOperationException) {}
                        throw new IOException("The app startup test timed out. The update was not activated.");
                    }
                    if (process.ExitCode != 0 || !File.Exists(Path.Combine(folder, "verify-profile", "result.txt")))
                        throw new IOException("Startup test failed. Check the WebView2 Runtime and try again.");
                }
            } finally {
                try { EraseGenerated(folder); } catch (IOException) {} catch (UnauthorizedAccessException) {}
            }
        }
        internal static string Friendly(Exception ex) {
            if (ex is System.Net.WebException) return "Could not reach GitHub. Check your connection and try again.";
            if (ex is UnauthorizedAccessException) return "Windows blocked access to the installation folder.";
            if (ex is System.Security.Cryptography.CryptographicException || ex is FormatException)
                return "The release signature could not be verified.";
            if (ex is OperationCanceledException) return "Download cancelled.";
            if (ex is FileNotFoundException) return "A required file is missing. Download the complete package and try again.";
            if (ex is InvalidDataException || ex is InvalidOperationException || ex is IOException) return ex.Message;
            return "Meridian could not complete the update. Try opening the standalone app again.";
        }
    }
}
