# Standalone installation and updates

Meridian Chess Solver ships as one Windows executable. This v1.4 build with Logic v2.2 is local. The earlier local Solver v1.4 with Logic v2.1 can be upgraded directly by running the new executable. For the same Solver version, a higher embedded Logic version distinguishes the newer bundle. Update checks still read the public Solver feed and skip older versions. The board, Stockfish engine, Meridian Logic, endgame data and runtime travel together. No GitHub credentials or separate engine download are required to install, use or update the application.

## Settings

**General** and **Engine** show the actual Meridian Logic version returned by the running service. **Maximum** stores per-mode reasoning preferences locally. **Updates** also shows the desktop version. The numbers can differ. A new version of Logic reaches users with the next Solver release.

| Control | Default | What happens |
| --- | --- | --- |
| Automatic setup | On | Unpack local files on first use. Restore missing program files from the installed executable on later launches. |
| Check at startup | Off | If enabled, check the public Solver release on launch at most once a day after a successful check. |
| Install updates automatically | Off | When a startup check finds a newer release, install it for the next launch. |
| Check for updates | Manual | Check the public Solver release. Choose **Install update** when a newer version is available. |
| Repair app | Manual | Unpack a fresh copy from the local executable, including the built-in engine. No download is needed. |
| Restore previous | Manual | Test the prior installation, select it for the next launch and turn off automatic installation. |

**Restart now** asks for confirmation. Restarting ends window sharing, search and practice. You can keep the current window open and use the update on your next launch. Personal studies, settings and optional endgame tables stay outside the versioned directories.

## Verification

The initial EXE is the trust anchor. Windows Authenticode signing is not included. Obtain the executable from this project and compare its SHA-256 with the published checksum. Your first launch and normal analysis do not contact GitHub unless you opt into an update check.

The desktop host owns a single [public update descriptor](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/latest/download/Meridian-Chess-Solver.json). It uses GitHub’s [latest release link](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases) for discovery and a version-specific URL for the verified EXE. Update requests include normal network metadata such as your IP address. They contain no study, moves, screen captures, passwords or tokens.

The updater verifies a signed descriptor with the embedded [publisher public key](src/Publisher.xml). The RSA/SHA-256 signature covers a format marker, product, tag, wire protocol, filename, byte count and lowercase SHA-256 digest, UTF-8 with LF separators and a final LF. The marker is `Meridian release 1`. The download is checked against the signed size and SHA-256 before execution. Automatic installs reject older releases.

Each version unpacks into a fresh folder under `%LOCALAPPDATA%\MeridianChess\Install`. The local launcher verifies its embedded board digest and the publisher signature and hash of its embedded Logic archive. Archive paths, duplicate entries, sizes, product names, versions and required files are checked. Before activation a hidden test checks WebView2, the Logic version and a real Stockfish search using an isolated profile. A failed installation leaves the previous selection intact. The active version is selected by `standalone.json` using [atomic file replacement](https://learn.microsoft.com/en-us/dotnet/api/system.io.file.replace?view=netframework-4.8). `standalone.previous.json` records the preceding working selection.

The launcher keeps the latest embedded package available for offline repair. After a rollback, **Repair app** can therefore restore the newer bundled release. Keep personal files out of versioned installation folders. The launcher can reclaim older application files after a successful update.

## Build a local standalone version

The publisher keeps the Solver and Logic source folders together. The app uses only the complete Solver update feed. The build does not access a Logic repository or publish anything.

1. For a new build from source, install Visual Studio 2022 C++ build tools with MSVC 14.44 x64 and the Windows SDK. The publisher build recompiles the native check filter. A rebuild from an exported signed dependency uses the existing DLL. Prepare the pinned dependencies in `..\Meridian-Logic` with its `build.ps1`. Run the Logic tests there. Keep the matching engine source, licenses and notices with the binaries.
2. Match `LOGIC_VERSION` to the reviewed Logic `VERSION`. Update Solver’s `VERSION`, assembly versions in `src\Host.cs` and `src\Standalone.cs` and the version in `src\app.manifest` for a new build.
3. With the existing publisher key available, run these commands from Solver.

```powershell
.\tools\Build-Local.ps1
.\tests\run.ps1 -Packages .\dist
```

This repacks the current local Logic source, signs its descriptor, verifies the exact pinned version and archive before using its runtime, builds one Windows EXE and generates a signed descriptor. The signing script uses the current Windows user's protected key in `%LOCALAPPDATA%\MeridianPublisher\release-key.dpapi`. Never commit or distribute the private key. These signatures protect update metadata. Windows Authenticode signing is separate.

To reproduce a build without a private key, use the [matching EXE and exported signed inputs](README.md#build-and-verify). Plain `build.ps1` accepts `-LogicDirectory` or defaults to the sibling `Meridian-Logic\dist`. `-CompileOnly` is for development with a prepared cache. It rejects a different Logic version. Compare the resulting EXE digest with the original before installing.
