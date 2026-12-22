# The demo film (`.github/assets/agentdoc-demo.mp4`)

Working copies of the scripts that built the film and its poster (`video-poster.jpg`), like AgentPhoto's and Agent3D's films. They run in `/tmp/ad-film` (hard-coded paths; `REPO` = this repository):

- `tts.py` + `lines.json`: the narration, Kokoro TTS (`kokoro-onnx`, voice `af_heart`, speed 0.95, model files `kokoro-v1.0.onnx` / `voices-v1.0.bin` from the kokoro-onnx releases) with an IPA dictionary for names and acronyms. Run with `uv run --python 3.12 --with kokoro-onnx --with soundfile python tts.py <model> <voices> lines.json /tmp/ad-film/tts/wav`.
- `cards.html`, `poster.html`: title, publish and end cards, subtitles, chips and the poster, rendered with headless Chrome by `rec.mjs` + `shots.mjs` / `poster.mjs` (copy them, `logo.svg` and the poster images to `/tmp/ad-film/cards/`).
- `admin.mjs`: the admin footage — `agentdoc serve` (http://localhost:4173), the project copied into the browser's private file system (OPFS) with a stubbed directory picker, the setup wizard off camera, then a tour with a drawn cursor recorded by CDP screencast: `PROJECT=<dir> node rec.mjs http://localhost:4173/ admin.mjs /tmp/ad-film/rec/out --size 1600x900`.
- `clips.sh`: slow push-ins on the published-site and preset screenshots.
- `build.py`: the segment plan (`plan` prints it with each narration line), then `assets`, `segments`, `final` (1920×1080, H.264 + AAC, faststart). The three agent sessions are the cleaned recordings of `../sessions/` (`/tmp/ad-rec/<name>-clean.mp4`).
