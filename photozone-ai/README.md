# PhotoZone AI for Windows

English voice commands and phrase-by-phrase dictation for a Windows desktop. This is an unsigned 0.1 preview. Windows 10 or 11 x64, a working microphone, .NET Framework 4.8 and the [Microsoft Visual C++ x64 runtime](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist) are required. Use a supported Windows version. No administrator privileges or dedicated GPU required.

[Setup and model guide](https://opensource.photozonegraphy.com/photozone-ai/) · [Windows installer](./downloads/PhotoZoneAI-Setup.exe) · [Checksum](./downloads/PhotoZoneAI-Setup.exe.sha256) · [Website](https://photozonegraphy.com/tools/photozone-ai)

## First use

1. Download the installer. If Windows blocks the unsigned preview, leave protections enabled. A checksum detects changed bytes but cannot prove publisher identity.
2. Choose **Install for me**. Setup installs app files in `%LOCALAPPDATA%\PhotoZone AI\App`, adds a Start menu shortcut and offers a desktop shortcut. There is no background service or startup entry. Open PhotoZone AI.
3. Optionally select **Check this PC**. This reads total and available physical memory, the logical CPU count and available space on the local app data drive. Only the current app window sees the report. Prefer accuracy unlocks larger recommendations. You may freely choose a model instead.
4. Use **Download model** or download a matching .bin from the table and use **Import .bin**. Keep the model in `%LOCALAPPDATA%\PhotoZone AI\Models`. Each download/import is checked against the byte count and SHA-256 in [Models.cs](./src/Models.cs) before replacement. The app checks the selected model again on first use each session or after a file timestamp change.
5. Under Microphone, choose an input if necessary. Allow desktop microphone access in Windows and check the microphone permission box. Leave **Allow desktop actions** off and use **Start listening**. Test “open Notepad” and “show grid” in preview. The Commands tab also has a practice box.
6. Choose Settings on the floating bar and enable desktop actions for this session when ready. The microphone only listens after Start or the enabled shortcut. Check the level meter. Use the quiet speech setting if your voice is cut off. Increase the silence interval for longer phrases. Careful decoding uses a wider beam and can be slower.
7. Stop with **Pause**, “pause listening” or Ctrl + Alt + F9. Ctrl + Alt + Space toggles listening. Shortcut conflicts appear in the app. Close the app using Quit. To uninstall, run the same setup and choose **Remove app**. Removal preserves models and modified files. Use the Model folder button before removing the app to locate downloads.

## Speech choices

| English Whisper model | Download | Estimated working RAM | Recommended logical threads | Use |
| --- | ---: | ---: | ---: | --- |
| [Tiny · compact](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny.en-q5_1.bin) | 32.2 MB | 350–650 MiB | 2 | Quick commands on low-power PCs |
| [Base · compact](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en-q5_1.bin) | 59.7 MB | 450–800 MiB | 2 | Lightweight everyday controls |
| [Base](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en.bin) | 148.0 MB | 550–950 MiB | 4 | Everyday commands and short notes |
| [Small · compact](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small.en-q5_1.bin) | 190.1 MB | 800–1400 MiB | 4 | More speech detail with less storage |
| [Small](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small.en.bin) | 487.6 MB | 1100–1750 MiB | 6 | Dictation on a modern laptop |
| [Medium · compact](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-medium.en-q5_0.bin) | 539.2 MB | 1500–2400 MiB | 8 | Longer phrases, slower responses |
| [Medium](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-medium.en.bin) | 1533.8 MB | 2500–3600 MiB | 12 | Accuracy-focused dictation on fast CPUs |

These are starting estimates based on the [upstream memory table](https://github.com/ggml-org/whisper.cpp#memory-usage) with headroom for the app, decoding and quantization. They are not measured machine-specific peaks. The picker checks currently available memory against the upper estimate plus the larger of 900 MiB and 10% of total RAM. It reserves another 250 MiB of disk beyond a new model. Speed mode limits recommendations to Small compact or lighter. The engine uses CPU inference with at most eight worker threads. The larger model choices are different sizes and quantizations of four English model families. A bigger model can be slower and can still mishear speech.

## Voice reference

| Task | Example phrases |
| --- | --- |
| App launch | open Notepad, open Calculator, launch Paint, open File Explorer, open Downloads, open Documents, open Pictures, open Magnifier, open Snipping Tool, open Character Map, open browser |
| Windows | switch to Notepad, current window, maximize, minimize, restore, snap left, snap right, close window |
| Control labels | show numbers, click three, click Save, move to number ten, hide numbers |
| Grid | show grid, zoom cell five, move to twelve, hide grid, show grid on monitor two |
| Cursor | move to screen two, move to top right, move to 300 200, move left five pixels, move down twenty |
| Mouse | click, double click, right click, drag to seven, scroll down four |
| Writing | type hello comma world, type literally comma, start dictation, stop dictation, command mode |
| Editing | select all, copy, paste, cut, save, undo, redo, backspace, delete, press enter |
| Navigation | tab, shift tab, escape, page up, page down, home, end, up, down, left, right, find, go back, go forward |
| Browser | new tab, next tab, previous tab, close tab, zoom in, zoom out, reset zoom, refresh, search for mountain photography |
| Media | volume down, volume up, mute, play pause, next track, previous track |
| Assistant | show commands, cancel, pause listening |

Numbering follows Windows display enumeration. Coordinates start at the top left of the pointer’s monitor. Labels use [UI Automation](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-overview) in the foreground window. Up to 80 accessible controls are labeled. Dynamic apps, canvas content and elevated windows can limit access. Try the 6 × 4 grid and then small relative moves. Clicks and drags must be inside a supported active window.

The Apps tab lets you add trusted local programs to a session by picking an executable and a short alias. Choose programs you already trust. Aliases are forgotten when the app closes. The recognizer uses an English speech model and a constrained [command parser](./src/Language.cs). Unsupported requests are ignored or rejected. There is no general-purpose agent, speaker authentication, arbitrary shell or script runner.

## Control, privacy and limits

* The floating bar shows the listening state, microphone level, recognized phrase and action. Turn captions off to hide ordinary recognized text. Action summaries and confirmation details may still be visible. Audio is processed in memory in a short-lived local whisper.cpp process with standard input/output pipes. The app saves no recordings, commands or transcripts. Dictated text enters the receiving app, which may store or sync it. Clipboard actions use the system clipboard.
* Dictation inserts each phrase after a silence interval, with optional common spelling fixes and spoken punctuation. Use a supported text field such as Notepad. Stop dictation before issuing commands. Avoid passwords, sensitive text or unattended use. Field and app checks are best effort. Nearby audio can issue commands. The optional PhotoZone prefix is a recognition filter, not authentication.
* Clicks, drag, closing windows, many editing shortcuts, custom app launches and web searches stop listening. Check the proposed target, then manually choose **Allow once** or **Cancel** within 20 seconds. Voice cannot approve. Changing focus or target can cancel an action. Resume manually. Ordinary navigation, built-in local app launches and typing can run immediately in desktop mode. Effects depend on the target application.
* The app filters known terminals, common sensitive windows, password fields and risky controls. Windows [input privilege restrictions](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput) also apply. It does not request UIAccess or elevation. Review targets carefully. No heuristic can identify every sensitive app or field.
* Recognition works offline after setup. The standalone page serves local assets. Optional model downloads contact Hugging Face and its HTTPS delivery hosts. Microsoft runtime links contact Microsoft. Browser launch and approved searches open Bing in the default browser. Opened apps may access the network. The main PhotoZone website retains its normal site scripts and analytics. No recognition server or local web server runs.
* Short utterances are processed serially. A bounded queue discards overload and stale phrases. The CPU engine loads the model per phrase. Larger files may cause delays. Use a smaller model if processing falls behind.

## Development and verification

Build from this directory in Windows PowerShell with the .NET Framework x64 C# compiler, WPF, UI Automation, System.Speech for tests and internet access for the first runtime fetch. End users only need the graphical installer.

```powershell
.\build.ps1 -Test
.\build.ps1 -Test -TestModel 'C:\Models\ggml-tiny.en-q5_1.bin'
```

The optional test synthesizes six English phrases in memory and uses the real Tiny compact engine. Use an English default system voice. Tests cover the parser, permission defaults, confirmation expiry and cancellation, device recommendations, grid geometry, simulated audio, off-screen WPF views, extraction, upgrades and removal in a test folder. No real microphone or automated desktop input is used. Test on clean machines and real microphones before a broad release. Sign both binaries with a trusted publisher certificate and refresh the installer checksum before distribution. No signing key is bundled.

[build.ps1](./build.ps1) fetches the [whisper.cpp v1.9.2 Windows x64 archive](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.9.2), checks SHA-256 and packages only the CLI, CPU libraries and license files. The project uses the repository [MIT license](../LICENSE), the [whisper.cpp notice](./licenses/whisper.cpp.txt) and the [Whisper notice](./licenses/Whisper.txt). English models are sourced from [this pinned revision](https://huggingface.co/ggerganov/whisper.cpp/tree/5359861c739e955e79d9a303bcbc70fb988958b1). Microsoft system components remain under their respective licenses.
