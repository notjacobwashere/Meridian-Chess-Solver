// The publisher and offline paths both verify the pinned key before using the embedded Python runtime.
using System;
using System.IO;
using System.Threading;
namespace Meridian {
    static class CheckLogic {
        static int Main(string[] args) {
            try {
                if (args.Length != 3) return 2;
                string json=File.ReadAllText(Path.Combine(args[0],"Meridian-Logic.json"));
                var manifest=Bundle.Engine(json);
                if (args[2]!="offline" && manifest.tag!=args[2])
                    throw new InvalidDataException("The selected release and signed descriptor disagree.");
                using(var stream=File.OpenRead(Path.Combine(args[0],manifest.asset)))
                    Bundle.ExtractEngine(stream,json,args[1],CancellationToken.None);
                Console.WriteLine("Bundling verified Meridian Logic "+manifest.tag+" ("+manifest.sha256+")");
                return 0;
            } catch(Exception ex) {
                Console.Error.WriteLine(ex.Message);
                return 1;
            }
        }
    }
}
