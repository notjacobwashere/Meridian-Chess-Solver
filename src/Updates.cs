// MIT. This interface accepts only named operations. Network and archive work runs off the UI thread.
using System;
using System.Globalization;
using System.Threading;
using System.Threading.Tasks;
using System.Text.RegularExpressions;
using System.IO;

namespace Meridian {
    internal sealed class Updates {
        readonly Installation site;
        readonly Slot running;
        readonly Action<string> send;
        readonly Action restart;
        readonly bool connected;
        readonly Func<Feed> source;
        readonly Action<Slot> probe;
        readonly Action<string,string,CancellationToken> extract;
        Preferences prefs;
        CancellationTokenSource operation;
        string phase = "idle", note = "";
        int percent = -1;
        bool initial;
        internal bool Busy { get { return operation != null; } }
        internal void Cancel() { if (operation != null) operation.Cancel(); }
        internal Updates(Installation installation, Slot current, Action<string> post, Action relaunch, bool managed,
                         Func<Feed> source = null, Action<Slot> probe = null, Action<string,string,CancellationToken> extract = null) {
            site = installation;
            running = current;
            send = post;
            restart = relaunch;
            connected = managed;
            this.source = source ?? (() => new Feed());
            this.probe = probe ?? site.Probe;
            this.extract = extract;
            prefs = connected ? site.LoadPreferences() : new Preferences { checkOnStart = false };
        }
        bool Newer(string latest, Slot slot) {
            if (String.IsNullOrEmpty(latest)) return false;
            try { return Release.Number(latest) > Release.Number(slot.tag); } catch (InvalidDataException) { return false; }
        }
        void Report() {
            var active = connected ? site.Active() : running;
            bool pending = active != null && !running.Same(active);
            send(Installation.Json(new {
                type = "updates", managed = connected, phase, note, percent, busy = Busy,
                solver = running.tag, logic = running.logic, prefs,
                pending, nextSolver = active?.tag, nextLogic = active?.logic,
                available = !pending && Newer(prefs.latest,running),
                restore = connected && site.Ready(site.Active(true))
            }));
        }
        bool Due() {
            DateTime last;
            return !DateTime.TryParse(prefs.checkedAt, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out last)
                || last > DateTime.UtcNow || (DateTime.UtcNow - last).TotalHours >= 24;
        }
        internal async Task Handle(string action) {
            try {
                if (action == "state") {
                    Report();
                    if (initial || !connected) return;
                    initial = true;
                    if (!prefs.checkOnStart || !Due()) return;
                    action = "startup";
                } else if (action == "startup") return;
                if (!connected) { Report(); return; }
                if (action == "cancel") { Cancel(); return; }
                if (Busy) { Report(); return; }
                if (Regex.IsMatch(action, @"\Aprefs:[01]{3}\z")) {
                    prefs.automaticSetup = action[6] == '1';
                    prefs.checkOnStart = action[7] == '1';
                    prefs.automaticInstall = prefs.checkOnStart && action[8] == '1';
                    site.SavePreferences(prefs);
                    Report();
                    return;
                }
                if (action == "restart") {
                    if (site.Ready(site.Active()) && !running.Same(site.Active())) restart();
                    return;
                }
                if (action != "check" && action != "install" && action != "repair" && action != "restore" && action != "startup") return;
                if (!running.Same(site.Active()) && action != "restore") { Report(); return; }
                await Run(action);
            } catch (Exception ex) {
                phase = "error";
                note = Installation.Friendly(ex);
                Report();
            }
        }
        async Task Run(string action) {
            operation = new CancellationTokenSource();
            var token = operation.Token;
            phase = (action == "restore" || action == "repair") ? "installing" : "checking";
            note = action == "restore" ? "Testing the previous installation" : action == "repair" ? "Preparing local repair" : "Checking GitHub releases";
            percent = -1;
            Report();
            try {
                if (action == "restore") {
                    await Task.Run(() => site.Restore(p => { probe(p); token.ThrowIfCancellationRequested(); }));
                    prefs.automaticInstall = false;
                    site.SavePreferences(prefs);
                    phase = "restored";
                    note = "Previous version selected. Automatic installation is off.";
                    return;
                }
                bool repair = action == "repair";
                Feed feed = null;
                Release latest = null;
                string offered;
                if (repair) {
                    // Repair works offline even if the release has been retired.
                    var file = System.Diagnostics.FileVersionInfo.GetVersionInfo(site.Launcher);
                    offered = "v" + file.FileMajorPart + "." + file.FileMinorPart + (file.FileBuildPart > 0 ? "." + file.FileBuildPart : "");
                } else {
                    feed = source();
                    latest = await Task.Run(() => feed.Latest(Release.Solver,token));
                    token.ThrowIfCancellationRequested();
                    prefs.checkedAt = DateTime.UtcNow.ToString("o");
                    prefs.latest = offered = latest.tag;
                    site.SavePreferences(prefs);
                    if (!Installation.Newer(offered,site.Active())) { phase = "current"; note = ""; return; }
                    if (action != "install" && !(action == "startup" && prefs.automaticInstall)) {
                        phase = "available";
                        note = "";
                        return;
                    }
                }
                phase = "installing";
                note = repair ? "Repairing local files" : "Downloading Meridian";
                Report();
                IProgress<Tuple<string,int>> feedback = new Progress<Tuple<string,int>>(p => {
                    if (operation == null || token != operation.Token || token.IsCancellationRequested) return;
                    note = p.Item1;
                    percent = p.Item2;
                    Report();
                });
                Action<string,int> progress = (s,n) => feedback.Report(Tuple.Create(s,n));
                var selected = await Task.Run(() => site.Install(offered, dir => {
                    if (repair) return site.Launcher;
                    return feed.Download(latest,dir,n=>progress("Downloading Meridian",n),token);
                }, progress,token,repair,probe,extract));
                phase = "installed";
                note = running.Same(selected) ? "Everything is up to date." : "Verified and installed. Restart when you’re ready.";
            } catch (Exception ex) {
                phase = token.IsCancellationRequested ? "idle" : "error";
                note = token.IsCancellationRequested ? "Cancelled. No changes were applied." : Installation.Friendly(ex);
            } finally {
                operation.Dispose();
                operation = null;
                percent = -1;
                Report();
            }
        }
    }
}
