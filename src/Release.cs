// MIT. The updater reads one public feed. The embedded Logic payload is verified offline.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Threading;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

namespace Meridian {
    internal sealed class Release {
        public string product { get; set; }
        public string tag { get; set; }
        public string asset { get; set; }
        public string sha256 { get; set; }
        public string signature { get; set; }
        public int protocol { get; set; }
        public long size { get; set; }
        internal const string Solver = "Meridian-Chess-Solver", Logic = "Meridian-Logic";
        internal const string Owner = "notjacobwashere";
        internal const int Protocol = 1;
        internal const long MaximumPackage = 320L * 1024 * 1024;
        internal static readonly Encoding Utf8 = new UTF8Encoding(false, true);
        internal static string Title(string id) {
            if (id == Solver) return "Meridian Chess Solver";
            if (id == Logic) return "Meridian Logic";
            throw new InvalidDataException("Unknown Meridian component.");
        }
        internal static Version Number(string tag) {
            if (tag == null || !Regex.IsMatch(tag, @"\Av(?:0|[1-9][0-9]{0,3})(?:\.(?:0|[1-9][0-9]{0,3})){1,2}\z"))
                throw new InvalidDataException("Invalid release version.");
            var parts = tag.Substring(1).Split('.');
            return new Version(Int32.Parse(parts[0]), Int32.Parse(parts[1]), parts.Length == 3 ? Int32.Parse(parts[2]) : 0);
        }
        internal static string PublicKey() {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("Meridian.Publisher"))
            using (var r = new StreamReader(s, Utf8)) return r.ReadToEnd().Trim();
        }
        internal byte[] SignedFields() {
            return Utf8.GetBytes(String.Join("\n", new[] { "Meridian release 1", product, tag,
                protocol.ToString(CultureInfo.InvariantCulture), asset,
                size.ToString(CultureInfo.InvariantCulture), sha256, "" }));
        }
        internal static Release Parse(string json, string expected, string publicKey) {
            Title(expected);
            var item = new JavaScriptSerializer { MaxJsonLength = 16384, RecursionLimit = 8 }.Deserialize<Release>(json);
            if (item == null || item.product != expected || item.asset != expected + (expected == Logic ? "-windows-x64.zip" : ".exe")
                || item.size < 1 || item.size > MaximumPackage || item.signature == null
                || !Regex.IsMatch(item.sha256 ?? "", @"\A[a-f0-9]{64}\z"))
                throw new InvalidDataException("The release information is incomplete or incorrect.");
            Number(item.tag);
            using (var rsa = new RSACryptoServiceProvider(new CspParameters(24) { Flags = CspProviderFlags.CreateEphemeralKey })) {
                rsa.PersistKeyInCsp = false;
                rsa.FromXmlString(publicKey);
                if (!rsa.PublicOnly || rsa.KeySize < 2048 || !rsa.VerifyData(item.SignedFields(), "SHA256",
                    Convert.FromBase64String(item.signature)))
                    throw new InvalidDataException("The publisher signature is invalid. Nothing was installed.");
            }
            if (item.protocol != Protocol)
                throw new InvalidDataException("This release uses a different protocol. Download the latest standalone app from GitHub.");
            return item;
        }
        internal static string Hash(Stream input) {
            using (var hash = SHA256.Create()) return BitConverter.ToString(hash.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
        }
        internal void Verify(Stream input) {
            if (input.Length != size || Hash(input) != sha256)
                throw new InvalidDataException("The downloaded package failed its SHA-256 check. Try again.");
            input.Position = 0;
        }
        internal static Uri Descriptor(string product) {
            if (product != Solver) throw new InvalidOperationException("Only Solver has an update feed.");
            return new Uri("https://github.com/" + Owner + "/" + product + "/releases/latest/download/" + product + ".json");
        }
        internal Uri Package() {
            if (product != Solver) throw new InvalidOperationException("Unexpected download.");
            return new Uri("https://github.com/" + Owner + "/" + product + "/releases/download/" + tag + "/" + asset);
        }
    }

    internal sealed class Feed {
        // All in-app checks go to GitHub. The UI cannot send a URL, file name or shell command.
        readonly string offline;
        readonly string key;
        internal Feed(string folder = null) { offline = folder; key = Release.PublicKey(); }
#if MERIDIAN_TEST
        internal Feed(string folder, string publicKey) { offline = folder; key = publicKey; }
#endif
        internal static bool Allowed(Uri url) {
            return url != null && url.IsAbsoluteUri && url.Scheme == Uri.UriSchemeHttps && url.IsDefaultPort
                && url.UserInfo.Length == 0 && (url.Host == "github.com" || url.Host == "release-assets.githubusercontent.com"
                || url.Host == "objects.githubusercontent.com" || url.Host == "github-releases.githubusercontent.com");
        }
        static void Copy(Stream input, Stream output, long limit, Action<long> progress, CancellationToken token) {
            byte[] buffer = new byte[65536];
            long total = 0;
            int read;
            while ((read = input.Read(buffer, 0, buffer.Length)) != 0) {
                token.ThrowIfCancellationRequested();
                total += read;
                if (total > limit) throw new InvalidDataException("Unexpected download size.");
                output.Write(buffer, 0, read);
                if (progress != null) progress(total);
            }
        }
        void Fetch(Uri url, Stream output, long limit, Action<long> progress, CancellationToken token) {
            token.ThrowIfCancellationRequested();
            if (offline != null) {
                var file = Path.Combine(offline, Path.GetFileName(url.AbsolutePath));
                using (var s = File.OpenRead(file)) Copy(s, output, limit, progress, token);
                return;
            }
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            for (int i = 0; i < 7; i++) {
                token.ThrowIfCancellationRequested();
                if (!Allowed(url)) throw new InvalidDataException("Unexpected update server. Download cancelled.");
                var req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "GET";
                req.AllowAutoRedirect = false;
                req.UserAgent = "MeridianChessSolver/1 (Windows x64)";
                req.Timeout = 18000;
                req.ReadWriteTimeout = 30000;
                req.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
                using (token.Register(req.Abort)) {
                    HttpWebResponse response;
                    try { response = (HttpWebResponse)req.GetResponse(); }
                    catch (WebException e) {
                        if (e.Response != null) e.Response.Dispose();
                        throw;
                    }
                    using (response) {
                        int code = (int)response.StatusCode;
                        if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                            var location = response.Headers[HttpResponseHeader.Location];
                            if (String.IsNullOrWhiteSpace(location)) break;
                            url = new Uri(url, location);
                            continue;
                        }
                        if (code != 200 || response.ContentLength > limit)
                            throw new InvalidDataException("GitHub returned an unexpected response.");
                        using (var input = response.GetResponseStream()) Copy(input, output, limit, progress, token);
                        return;
                    }
                }
            }
            throw new InvalidDataException("Unable to follow the GitHub download link.");
        }
        internal Release Latest(string product, CancellationToken token) {
            using (var json = new MemoryStream()) {
                Fetch(Release.Descriptor(product), json, 16384, null, token);
                return Release.Parse(Release.Utf8.GetString(json.ToArray()), product, key);
            }
        }
        internal string Download(Release item, string directory, Action<int> progress, CancellationToken token) {
            if (item.product != Release.Solver) throw new InvalidDataException("Unexpected product.");
            string file = Path.Combine(directory, "Meridian-Chess-Solver.exe");
            using (var output = new FileStream(file, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None, 65536, FileOptions.SequentialScan)) {
                int last = -1;
                Fetch(item.Package(), output, item.size, bytes => {
                    int percent = (int)(bytes * 100 / item.size);
                    if (percent != last) { last = percent; progress(percent); }
                }, token);
                output.Position = 0;
                item.Verify(output);
            }
            return file;
        }
        internal static string SafePath(string root, string name) {
            if (String.IsNullOrEmpty(name) || name.Length > 220 || name.Contains("\\") || name.Contains(":"))
                throw new InvalidDataException("Invalid archive path.");
            foreach (var part in name.Split('/')) {
                if (!Regex.IsMatch(part, @"\A[a-zA-Z0-9_.+() -]+\z") || part.EndsWith(".") || part.EndsWith(" ")
                    || Regex.IsMatch(part, @"\A(CON|AUX|PRN|NUL|COM[0-9]|LPT[0-9])(\.|$)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
                    throw new InvalidDataException("Invalid archive filename.");
            }
            string basePath = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            var target = Path.GetFullPath(Path.Combine(basePath, name));
            if (!target.StartsWith(basePath, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Invalid archive location.");
            return target;
        }
        internal static void Unpack(Stream zip, string root, CancellationToken token) {
            using (var archive = new ZipArchive(zip, ZipArchiveMode.Read, true)) {
                if (archive.Entries.Count < 1 || archive.Entries.Count > 2000)
                    throw new InvalidDataException("Invalid archive file count.");
                var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                long remaining = 512L * 1024 * 1024;
                foreach (var entry in archive.Entries) {
                    token.ThrowIfCancellationRequested();
                    string target = SafePath(root, entry.FullName);
                    if (!seen.Add(target) || entry.Length < 0 || entry.Length > remaining ||
                        ((entry.ExternalAttributes >> 16) & 0xF000) == 0xA000 ||
                        (entry.ExternalAttributes & (int)FileAttributes.ReparsePoint) != 0)
                        throw new InvalidDataException("Unexpected, duplicate or oversized package file.");
                    remaining -= entry.Length;
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    using (var source = entry.Open())
                    using (var output = new FileStream(target, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                        Copy(source, output, entry.Length, null, token);
                        if (output.Length != entry.Length) throw new InvalidDataException("Incomplete package file.");
                    }
                }
            }
        }
    }
}
