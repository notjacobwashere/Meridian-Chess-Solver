// MIT. One executable carries both the desktop files and the signed engine distribution.
using System;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Security.Cryptography;

namespace Meridian {
    internal static class Bundle {
        static Stream Resource(string name) {
            var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Meridian." + name);
            if (stream == null) throw new InvalidDataException("Incomplete Meridian application. Download the file again.");
            return stream;
        }
        static string Text(string name) {
            using (var reader = new StreamReader(Resource(name), Release.Utf8)) return reader.ReadToEnd().Trim();
        }
        internal static string Version { get { return "v" + Text("Version"); } }
        internal static string LogicVersion { get { return Engine(Text("LogicManifest")).tag; } }
        internal static Release Engine(string json) {
            return Release.Parse(json, Release.Logic, Release.PublicKey());
        }
        internal static void ExtractEngine(Stream zip, string descriptor, string path, CancellationToken token) {
            var logic = Engine(descriptor);
            logic.Verify(zip);
            if (Directory.Exists(path)) throw new IOException("A clean engine directory is required.");
            Directory.CreateDirectory(path);
            Feed.Unpack(zip,path,token);
            if (File.ReadAllText(Path.Combine(path,"PRODUCT")).Trim() != Release.Logic ||
                "v" + File.ReadAllText(Path.Combine(path,"VERSION")).Trim() != logic.tag)
                throw new InvalidDataException("Embedded Logic version mismatch.");
        }
        internal static void Extract(string target,CancellationToken token) {
            if (Directory.Exists(target)) throw new IOException("A fresh application directory is required.");
            Directory.CreateDirectory(target);
            using (var gui = Resource("Board")) {
                if (Release.Hash(gui) != Text("BoardHash")) throw new InvalidDataException("The desktop payload is damaged.");
                gui.Position = 0;
                Feed.Unpack(gui,target,token);
            }
            if (File.ReadAllText(Path.Combine(target,"PRODUCT")).Trim() != Release.Solver ||
                "v" + File.ReadAllText(Path.Combine(target,"VERSION")).Trim() != Version)
                throw new InvalidDataException("Application version mismatch.");
            string descriptor = Text("LogicManifest");
            using (var engine = Resource("Logic"))
                ExtractEngine(engine,descriptor,Path.Combine(target,"logic"),token);
            File.WriteAllText(Path.Combine(target,"Meridian-Logic.json"),descriptor + "\n",Release.Utf8);
        }
        // A recipient can rebuild from the exact same signed dependency without repository access.
        internal static void ExportInputs(string target) {
            if (Directory.Exists(target)) throw new IOException("Choose a directory without a Meridian-Build-Inputs folder.");
            var input = Engine(Text("LogicManifest"));
            using (var zip=Resource("Logic")) {
                input.Verify(zip);
                Directory.CreateDirectory(target);
                using (var file=File.Open(Path.Combine(target,input.asset),FileMode.CreateNew,FileAccess.Write)) zip.CopyTo(file);
            }
            using (var manifest = Resource("LogicManifest"))
            using (var file = File.Open(Path.Combine(target,"Meridian-Logic.json"),FileMode.CreateNew,FileAccess.Write)) manifest.CopyTo(file);
        }
    }
}
