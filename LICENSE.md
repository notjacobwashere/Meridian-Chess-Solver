# Meridian Chess Solver licensing

The Python interface test and packaging script are available under GNU GPL version 3 or later. See [GPLv3](licenses/GPL-3.0.txt) for the full terms. These files are provided as editable source. There is no warranty of fitness, merchantability or playing strength.

The Windows shell, updater, installer, original artwork, web interface, C# tests, documentation and PowerShell scripts are provided under the following MIT terms.

Copyright (c) 2026 Meridian Chess Solver contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions.

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Components with separate terms

- The desktop package redistributes Microsoft.Web.WebView2 1.0.3537.50 under its [license](licenses/WebView2.txt) and [notices](licenses/WebView2-NOTICE.txt). The system provides the WebView2 Runtime. The Microsoft Roslyn compiler is used only during builds.
- Meridian Logic is an embedded local process. Its Python service, C++ check filter and Python tools are GPLv3 or later. The Windows release includes its source in `files/logic/src` and its component terms in `files/logic/LICENSE.md`. The active folder is identified by `%LOCALAPPDATA%\MeridianChess\Install\standalone.json`. The [rebuild instructions](README.md#build-and-verify) also export the complete signed Logic ZIP without repository access.
- [Stockfish 19](https://github.com/official-stockfish/Stockfish/tree/sf_19) is an unmodified external GPLv3 engine. The Logic package includes the corresponding source, supporting scripts, [license](https://github.com/official-stockfish/Stockfish/blob/sf_19/Copying.txt), authors and the binary with its embedded NNUE network. Stockfish credits training data from the Lc0 project under ODbL.
- [python-chess](https://pypi.org/project/chess/1.11.2/) is GPLv3 or later. The embedded CPython, Lichess CC0 opening library and Syzygy data retain their respective upstream terms. See the included Logic license and notices.
- The Meridian piece artwork is original. No Chess.com piece set is redistributed. Import only artwork you have permission to use.

Retain the related sources, license files and notices with redistributions. Meridian is independent of Chess.com, the Stockfish project and Microsoft.


### Prepared openings and local studies

The embedded Logic bundle includes the Stockfish-generated opening lines, their preparation source, component license texts and corresponding source. The opening names and legal continuations retain the terms described in the Logic notices. Review exercises saved from your own studies remain on your PC.
