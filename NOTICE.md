# Third-party notices

Any2WebP source is available under the [MIT license](LICENSE). The included libraries and icons retain their own licenses.

| Component | Use | Terms and source |
| --- | --- | --- |
| libwebp and libsharpyuv | Statically linked image codec | BSD-3-Clause and [WebM patent grant](docs/licenses/libwebp-PATENTS.txt). [Upstream](https://github.com/webmproject/libwebp) |
| GIFLIB | Statically linked GIF reader and writer | MIT-style. [Upstream](https://giflib.sourceforge.net/) |
| Tauri and Rust dependencies | Desktop application and build-time code | The build records the resolved crate versions, licenses, and versioned source links. See [development](docs/DEVELOPMENT.md). [Tauri](https://github.com/tauri-apps/tauri) |
| Tabler Icons Outline 3.49.0 | Inline SVG symbols in `app/index.html` and the website footer | MIT. [Upstream tag](https://github.com/tabler/tabler-icons/tree/v3.49.0) |
| Online converter (Rust/WebAssembly) | Browser-side codec | Separate locked dependencies; the website publishes [exact versions, license texts and source links](https://ixiehao.github.io/Any2WebP/ONLINE-CONVERTER-NOTICES.txt). |
| FFmpeg and ffprobe | External video tools detected locally | Installed separately through Homebrew or by the user. [FFmpeg licensing](https://ffmpeg.org/legal.html) |
| dmgbuild, ds-store, and mac-alias | Build-time DMG tools | Used only to build the DMG. See the versions in [dmg-requirements.txt](Scripts/dmg-requirements.txt). |

The [bundled component notices](docs/THIRD-PARTY-NOTICES.txt) contain the native library and icon acknowledgments. The app icon, the synthetic animation at `engine/samples/planet.gif`, the Teal Hummingbird demo, and the project's screenshots and share images are Any2WebP project assets. They are distributed with the repository under its MIT license.

The desktop installer includes `LICENSE`, `THIRD-PARTY-NOTICES.txt`, `libwebp-PATENTS.txt`, the target-specific `RUST-NOTICES.txt`, and `RUST-STANDARD-LIBRARY-COPYRIGHT.html` under `Any2WebP.app/Contents/Resources/`. `RUST-NOTICES.txt` includes source archive URLs for the unmodified MPL-2.0 crates. FFmpeg and ffprobe are invoked as separately installed programs; the application does not link to or distribute them.
