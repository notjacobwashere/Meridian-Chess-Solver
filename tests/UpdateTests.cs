// MIT. Isolated upgrade, repair and rollback tests with an ephemeral in-memory fixture key.
using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;

namespace Meridian {
    internal static class UpdateTests {
        static int checks;
        static string work, packages;
        static RSACryptoServiceProvider signer;
        static Feed feed;
        static void Check(bool result, string name) {
            if (!result) throw new Exception("FAIL " + name);
            checks++;
            Console.WriteLine("PASS " + name);
        }
        static void Reject(Action handler,string title) {
            try { handler(); }
            catch (InvalidDataException) { Check(true,title); return; }
            catch (CryptographicException) { Check(true,title); return; }
            throw new Exception("Expected rejection: " + title);
        }
        static void FileIn(ZipArchive zip,string name,string contents) {
            var entry = zip.CreateEntry(name);
            using (var writer = new StreamWriter(entry.Open(), Release.Utf8)) writer.Write(contents);
        }
        static Release Make(string product, string tag, string logic="v1.0") {
            string name = product + ".exe";
            string file = Path.Combine(packages, name);
            using (var z = new ZipArchive(File.Create(file), ZipArchiveMode.Create)) {
                FileIn(z,"PRODUCT",product);
                FileIn(z,"VERSION",tag.Substring(1));
                FileIn(z,"logic/PRODUCT",Release.Logic);
                FileIn(z,"logic/VERSION",logic.Substring(1));
                string[] files = {"Meridian Chess Solver.exe","WebView2Loader.dll","Microsoft.Web.WebView2.Core.dll",
                    "Microsoft.Web.WebView2.WinForms.dll","ui/index.html","ui/app.js","ui/art.js","ui/share.js","ui/vision.js","ui/capture-position.js","ui/capture.css","ui/settings.js","ui/style.css","ui/settings.css",
                    "logic/runtime/python.exe","logic/runtime/python313.dll","logic/runtime/python313.zip","logic/runtime/openings.json",
                    "logic/runtime/chess/__init__.py","logic/src/main.py","logic/src/study.py","logic/src/search.py","logic/src/sync.py","logic/src/certify.py","logic/src/reporting.py","logic/src/forced.py","logic/src/memory.py","logic/runtime/_sqlite3.pyd","logic/runtime/sqlite3.dll",
                    "logic/src/insights.py","logic/src/mate_filter.py","logic/src/expansion.py","logic/runtime/meridian_checks.dll","logic/runtime/continuations.json","logic/tools/tables.py","logic/tools/tables.sha256","logic/tools/six.sha256",
                    "logic/engine/stockfish-windows-x86-64-universal.exe","logic/tables/KRvK.rtbw","logic/tables/KRvK.rtbz"};
                if(Release.Number(tag)>=Release.Number("v1.5"))
                    foreach (string f in new[]{"ui/workspace.css","ui/board-tools.js","ui/autoplay.js"}) FileIn(z,f,"Test data only");
                if(Release.Number(logic)>=Release.Number("v2.3"))
                    foreach (string f in new[]{"logic/src/adaptive.py","logic/src/strategy.py","logic/src/placement.py"}) FileIn(z,f,"Test data only");
                if(Release.Number(logic)>=Release.Number("v2.2"))
                    foreach (string f in new[]{"ui/companion.js","ui/companion.css","logic/src/openbook.py","logic/src/coach.py","logic/src/usage.py","logic/src/openings-verified.json","logic/src/openings.sha256"}) FileIn(z,f,"Test data only");
                foreach (string f in files) {
                    if(Release.Number(tag)<Release.Number("v1.1") &&
                       (f=="ui/vision.js" || f=="ui/capture-position.js" || f=="ui/capture.css")) continue;
                    if(Release.Number(logic)<Release.Number("v1.1") &&
                       (f=="logic/src/certify.py" || f=="logic/src/reporting.py")) continue;
                    if(Release.Number(logic)<Release.Number("v2.0") &&
                       (f=="logic/src/forced.py" || f=="logic/src/memory.py" || f.Contains("sqlite3"))) continue;
                    if(Release.Number(logic)<Release.Number("v2.1") &&
                       Array.IndexOf(new[]{"logic/src/insights.py","logic/src/mate_filter.py","logic/src/expansion.py","logic/runtime/meridian_checks.dll","logic/runtime/continuations.json","logic/tools/tables.py","logic/tools/tables.sha256","logic/tools/six.sha256"}, f)>=0) continue;
                    FileIn(z,f,"Test data only " + product + " " + tag);
                }
            }
            Release item = new Release { product = product, tag = tag, protocol = 1, asset = name, size = new FileInfo(file).Length };
            using (var f = File.OpenRead(file)) item.sha256 = Release.Hash(f);
            item.signature = Convert.ToBase64String(signer.SignData(item.SignedFields(),"SHA256"));
            File.WriteAllText(Path.Combine(packages,product+".json"),Installation.Json(item),Release.Utf8);
            return item;
        }
        static void Formats() {
            Check(Release.Number("v1.10") > Release.Number("v1.9.8") && Release.Number("v1.0") == Release.Number("v1.0.0"), "numeric version order");
            Reject(() => Release.Number("v1.2-beta"),"stable versions only");
            Check(Feed.Allowed(Release.Descriptor(Release.Solver)) && Feed.Allowed(new Uri("https://release-assets.githubusercontent.com/example")), "official HTTPS hosts");
            Check(!Feed.Allowed(new Uri("http://github.com/example")) && !Feed.Allowed(new Uri("https://example.org/")),"reject other destinations");
            var good = Make(Release.Solver, "v1.0");
            bool rejected = false;
            try { Release.Descriptor(Release.Logic); } catch (InvalidOperationException) { rejected=true; }
            Check(rejected,"no private Logic feed in the app");
            var valid = Installation.Json(good);
            Check(feed.Latest(Release.Solver,CancellationToken.None).size == good.size, "signed catalog read");
            Reject(()=>Release.Parse(valid,Release.Logic,signer.ToXmlString(false)),"wrong product");
            Reject(()=>Release.Parse(valid,Release.Solver,Release.PublicKey()),"incorrect publisher");
            good.tag="v1.1";
            Reject(()=>Release.Parse(Installation.Json(good),Release.Solver,signer.ToXmlString(false)), "modified signed metadata");
            good.protocol=2;
            good.signature=Convert.ToBase64String(signer.SignData(good.SignedFields(),"SHA256"));
            Reject(()=>Release.Parse(Installation.Json(good),Release.Solver,signer.ToXmlString(false)), "incompatible protocol");
            foreach (string n in new[] { "../file", "C:/file", "a\\b", "/rooted", "a//b", "sample.", "NUL.txt" })
                Reject(()=>Feed.SafePath(work,n),"invalid package path " + n);
            using (var mem = new MemoryStream()) {
                using (var a = new ZipArchive(mem,ZipArchiveMode.Create,true)) {
                    FileIn(a,"mixed.txt","one"); FileIn(a,"Mixed.txt","two");
                }
                mem.Position=0;
                Reject(()=>Feed.Unpack(mem, Path.Combine(work,"duplicate"),CancellationToken.None), "case-insensitive duplicate");
            }
        }
        // Only the test harness uses a ZIP fixture. Production receives one signed application.
        static void Fixture(string binary,string folder,CancellationToken token) {
            using(var zip=File.OpenRead(binary)) Feed.Unpack(zip,Path.Combine(folder,"files"),token);
        }
        static Slot Apply(Installation site, bool repair=false, Action<Slot> probe=null, CancellationToken token=default(CancellationToken)) {
            var release=feed.Latest(Release.Solver,CancellationToken.None);
            return site.Install(release.tag,d=>feed.Download(release,d,n=>{},token),(s,n)=>{},token,
                repair,probe??(p=>{}),Fixture);
        }
        static Slot Local(Installation site,string logic) {
            var package=feed.Latest(Release.Solver,CancellationToken.None);
            return site.Install(package.tag,d=>feed.Download(package,d,n=>{},default(CancellationToken)),
                (s,n)=>{},default(CancellationToken),false,p=>{},Fixture,logic);
        }
        static void Transactions() {
            var site = new Installation(Path.Combine(work,"test install"));
            var local=new Installation(Path.Combine(work,"same version"));
            var initial=feed.Latest(Release.Solver,CancellationToken.None);
            Make(Release.Solver,"v1.4","v2.1");
            var old=Local(local,"v2.1");
            Reject(()=>Local(local,"v2.2"),"reject mismatch between signed and extracted Logic");
            Check(local.Active().Same(old),"preserve working app when engine differs");
            Make(Release.Solver,"v1.4","v2.2");
            var newerEngine=Local(local,"v2.2");
            Check(newerEngine.logic=="v2.2" && newerEngine.tag=="v1.4" && !old.Same(newerEngine),
                "same application new embedded engine");
            Check(Local(local,"v2.2").Same(newerEngine) && Local(local,"v2.1").Same(newerEngine),
                "same app skips duplicate or older engine");
            foreach(string file in new[]{"ui/companion.js","ui/companion.css","logic/src/openbook.py","logic/src/coach.py","logic/src/usage.py","logic/src/openings-verified.json","logic/src/openings.sha256"}) {
                var path=Path.Combine(local.Files(newerEngine),file);
                File.Move(path,path+".hold");
                try{Check(!local.Ready(newerEngine) && local.Ready(old),"repair checks "+file);}
                finally{File.Move(path+".hold",path);}
            }
            Check(local.Restore(p=>{}).Same(old),"rollback with matching application tag");
            var bundle=new Installation(Path.Combine(work,"standalone progression"));
            var prior=Local(bundle,"v2.2");
            Make(Release.Solver,"v1.5","v2.3");
            var adaptive=Local(bundle,"v2.3");
            Check(bundle.Ready(adaptive) && adaptive.tag=="v1.5" && adaptive.logic=="v2.3","v1.5 embeds v2.3");
            foreach (string file in new[]{"logic/src/adaptive.py","logic/src/strategy.py","logic/src/placement.py"}) {
                var path=Path.Combine(bundle.Files(adaptive),file);
                File.Move(path,path+".hold");
                try { Check(!bundle.Ready(adaptive) && bundle.Ready(prior),"detect missing v2.3 file "+file); }
                finally { File.Move(path+".hold",path); }
            }
            Check(bundle.Restore(p=>{}).Same(prior),"rollback v1.5 to v1.4 with v2.2");
            Make(Release.Solver,"v1.5","v2.3");
            var workspace=Local(bundle,"v2.3");
            Check(bundle.Ready(workspace) && workspace.tag=="v1.5","v1.5 embeds v2.3");
            foreach (string file in new[]{"ui/workspace.css","ui/board-tools.js","ui/autoplay.js"}) {
                var path=Path.Combine(bundle.Files(workspace),file);
                File.Move(path,path+".hold");
                try { Check(!bundle.Ready(workspace) && bundle.Ready(prior),"detect missing UI file "+file); }
                finally { File.Move(path+".hold",path); }
            }
            Check(bundle.Restore(p=>{}).Same(prior),"rollback v1.5 with bundled Logic");
            Make(Release.Solver,initial.tag);

            var fresh = Apply(site);
            Check(site.Ready(fresh) && site.Active().Same(fresh) && File.Exists(site.Launcher),"automatic first install");
            Check(Apply(site).Same(fresh),"current version avoids reinstallation");
            var newer = Make(Release.Solver,"v1.4","v2.1");
            var broken=File.ReadAllBytes(Path.Combine(packages,newer.asset));
            broken[7] ^= 1;
            File.WriteAllBytes(Path.Combine(packages,newer.asset), broken);
            Reject(()=>Apply(site), "modified download rejected");
            Check(site.Active().Same(fresh) && site.Ready(fresh),"bad download preserves active version");
            Make(Release.Solver,"v1.4","v2.1");
            Reject(()=>Apply(site,false,p=>{throw new InvalidDataException("startup failure");}),"failed startup probe");
            Check(site.Active().Same(fresh),"startup failure leaves current release intact");
            using(var cancel = new CancellationTokenSource()) {
                bool caught = false;
                try { Apply(site,false,p=>cancel.Cancel(),cancel.Token); } catch(OperationCanceledException){caught=true;}
                Check(caught && site.Active().Same(fresh),"cancel before activation");
            }
            var next = Apply(site);
            Check(next.tag=="v1.4" && next.logic=="v2.1","app and embedded Logic advance together with independent versions");
            Check(site.Active(true).Same(fresh) && site.Ready(fresh), "previous release retained");
            foreach (var relative in new[]{"ui/vision.js","ui/capture-position.js","ui/capture.css","logic/src/certify.py","logic/src/reporting.py","logic/src/forced.py","logic/src/memory.py","logic/runtime/_sqlite3.pyd","logic/runtime/sqlite3.dll","logic/src/insights.py","logic/src/mate_filter.py","logic/src/expansion.py","logic/runtime/meridian_checks.dll","logic/runtime/continuations.json","logic/tools/tables.py","logic/tools/tables.sha256","logic/tools/six.sha256"}) {
                var path=Path.Combine(site.Files(next),relative);
                File.Move(path,path+".missing");
                try { Check(!site.Ready(next) && site.Ready(fresh),"repair detects missing "+relative+" and accepts the old layout"); }
                finally { File.Move(path+".missing",path); }
            }
            Make(Release.Solver,"v1.5","v2.1");
            var ui = Apply(site);
            Check(ui.tag=="v1.5" && ui.logic==next.logic, "app update may carry unchanged Logic");
            Check(site.Restore(p=>{}).Same(next) && site.Active().Same(next), "rollback includes the engine");
            Make(Release.Solver,"v1.0");
            Check(Apply(site).Same(next), "no automatic downgrade");
            Reject(()=>Apply(site,true),"no repair downgrade");
            Make(Release.Solver,"v1.4","v2.1");
            File.Delete(Path.Combine(site.Files(next),"logic","src","main.py"));
            Check(!site.Ready(next), "missing built-in engine detected");
            var fixedSlot=Apply(site);
            Check(site.Ready(fixedSlot) && fixedSlot.logic=="v2.1" && fixedSlot.id!=next.id, "repair missing files");
            var again=Apply(site,true);
            Check(!again.Same(fixedSlot) && site.Ready(again),"explicit repair");
            using (new FileStream(Path.Combine(site.root,"install.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)) {
                bool refused=false;
                try { Apply(site,true); } catch(InvalidOperationException){refused=true;}
                Check(refused,"concurrent installation excluded");
            }
            File.WriteAllText(Path.Combine(site.root,"standalone.json"),"{invalid");
            Check(site.Active()==null && site.Ready(site.Active(true)),"damaged state leaves recoverable backup");
        }
        static async Task Controls() {
            var site=new Installation(Path.Combine(work,"automatic"));
            Make(Release.Solver,"v1.0");
            var live=Apply(site);
            var saved=site.LoadPreferences();
            Check(saved.automaticSetup && !saved.checkOnStart && !saved.automaticInstall,"offline startup defaults");
            string last="";
            bool restart=false;
            int requests=0;
            Func<Updates> create=()=>new Updates(site,live,s=>last=s,()=>restart=true,true,()=>{requests++;return feed;},p=>{},Fixture);
            var ui=create();
            await ui.Handle("state");
            Check(requests==0 && last.Contains("\"logic\":\"v1.0\""),"settings display embedded Logic version without network");
            await ui.Handle("prefs:110");
            await create().Handle("state");
            Check(requests==1 && last.Contains("\"phase\":\"current\""),"optional startup check uses only Solver");
            await create().Handle("state");
            Check(requests==1,"daily check limit");
            await ui.Handle("prefs:001");
            Check(!site.LoadPreferences().automaticInstall && !site.LoadPreferences().automaticSetup,"turning off checks disables automatic installation");
            await create().Handle("state");
            Check(requests==1,"opt out of startup requests");
            Make(Release.Solver,"v1.1","v1.0.2");
            await ui.Handle("check");
            Check(site.Active().Same(live) && last.Contains("\"available\":true"),"manual check does not install");
            await ui.Handle("install");
            Check(!site.Active().Same(live) && last.Contains("\"pending\":true") && !restart,"in-app install preserves current session");
            await ui.Handle("restart");
            Check(restart,"explicit restart");
            live=site.Active();
            await create().Handle("restore");
            Check(site.Active().tag=="v1.0" && !site.LoadPreferences().automaticInstall,"restore and pin");
            live=site.Active();
            await create().Handle("prefs:111");
            saved=site.LoadPreferences(); saved.checkedAt=""; site.SavePreferences(saved);
            await create().Handle("state");
            Check(site.Active().tag=="v1.1" && site.Active().logic=="v1.0.2" && site.LoadPreferences().automaticInstall,"automatic update on startup");
        }
        static void Real(string path) {
            var remote=path=="--online"?new Feed():new Feed(Path.GetFullPath(path));
            var item=remote.Latest(Release.Solver,CancellationToken.None);
            var site=new Installation(Path.Combine(work,"real"));
            var slot=site.Install(item.tag,dir=>remote.Download(item,dir,n=>{},CancellationToken.None),
                (s,n)=>Console.WriteLine(s), CancellationToken.None);
            Check(site.Ready(slot),"verified real startup for Solver "+slot.tag+" powered by Meridian Logic "+slot.logic);
            int count=0;
            var updates=new Updates(site,slot,s=>{},()=>{},true,()=>{count++;return remote;});
            updates.Handle("repair").GetAwaiter().GetResult();
            Check(count==0 && site.Ready(site.Active()) && !slot.Same(site.Active()),"offline repair from single executable");
        }
        static int Main(string[] args) {
            work=Path.Combine(Path.GetTempPath(),"MeridianTests-"+Guid.NewGuid().ToString("N"));
            packages=Directory.CreateDirectory(Path.Combine(work,"feed")).FullName;
            try {
                using (signer=new RSACryptoServiceProvider(2048,new CspParameters(24){Flags=CspProviderFlags.CreateEphemeralKey})) {
                    signer.PersistKeyInCsp=false;
                    feed=new Feed(packages,signer.ToXmlString(false));
                    Formats(); Transactions(); Controls().GetAwaiter().GetResult();
                }
                if (args.Length==1) Real(args[0]);
                Console.WriteLine(checks+" checks passed");
                return 0;
            } catch(Exception e) {
                Console.Error.WriteLine(e);
                return 1;
            } finally {
                try {
                    if (Path.GetDirectoryName(work)==Path.GetTempPath().TrimEnd('\\') && Path.GetFileName(work).StartsWith("MeridianTests-"))
                        Directory.Delete(work,true);
                } catch(IOException){} catch(UnauthorizedAccessException){}
            }
        }
    }
}
