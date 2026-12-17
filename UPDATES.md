# Standalone installation and updates

Meridian Chess Solver ships as [one Windows executable](https://github.com/notjacobwashere/Meridian-Chess-Solver/releases/latest/download/Meridian-Chess-Solver.exe). The board, Stockfish engine, Meridian Logic, endgame data and runtime travel together. No GitHub credentials or separate engine download are required to install, use or update the application.

## Settings

**General** and **Engine** show the actual Meridian Logic version returned by the running service. **Updates** also shows the desktop version. The numbers can differ. A new version of Logic reaches users with the next Solver release.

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

## Publishing a release

For a normal publisher build, start from a clean checkout with the GitHub CLI signed in to an account able to read Meridian Logic. Only the publisher needs access. The [public rebuild path](README.md#build-and-verify) accepts the exact signed dependency exported from an existing Solver executable.

1. Publish the intended stable Logic build first. Attach its `Meridian-Logic-windows-x64.zip` and signed `Meridian-Logic.json` to the private release. The Logic payload must contain `PRODUCT`, `VERSION`, protocol 1 and the corresponding source and licenses.
2. Set Solver’s `VERSION`, both C# assembly versions in `src/Host.cs` and `src/Standalone.cs` and the version in `src/app.manifest`. Use a new increasing tag for every subsequent release.
3. Run the regular build. It resolves the latest stable Logic tag, fetches both assets at that exact tag and checks the signature, product, protocol, version and hashes before using its runtime. A failed fetch stops a release build. `-CompileOnly` reuses an existing development cache. Never use it to select the latest release.
4. Run tests, sign and check the whole executable. Replace the example tag with the new version.

```powershell
.\build.ps1
.\tests\run.ps1
.\tools\PublishManifest.ps1 -Product Meridian-Chess-Solver -Directory .\dist -Tag v1.0
.\tests\run.ps1 -Packages .\dist
```

Use `-GitHubCli C:\path\to\gh.exe` if the CLI is outside PATH. The build never embeds a CLI configuration or credential. The signing script also accepts `-Product Meridian-Logic` for a separate engine release. The Windows publisher key is protected by [DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata?view=netframework-4.8) at `%LOCALAPPDATA%\MeridianPublisher\release-key.dpapi` and belongs to the current Windows user. Protect that account and its recovery material. Never commit or distribute private key data. A copy of the encrypted file alone may not work under another profile. Replacing the key requires an explicit trust transition.

5. Compare a clean rebuild using the exported inputs. Attach `Meridian-Chess-Solver.exe`, `Meridian-Chess-Solver.json` and `SHA256SUMS.txt` with hashes for both assets to the public Solver release. Mark it latest. Run `.\tests\run.ps1 -Online` to validate a clean download and offline repair in a temporary test installation.

