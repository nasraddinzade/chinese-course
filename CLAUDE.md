# Chinese course: guide for Claude

A local app for learning Mandarin from zero. Explanations come in Russian, Azerbaijani and English. Node server + React UI; Python does voice synthesis, speech recognition and pitch analysis on the CPU. No paid APIs, no keys. The server listens on 127.0.0.1 only.

Talk to the user in their own language. Code comments and commit messages in this repo are in Russian.

## "Set it up and make it work"

If the user just cloned this repo and asks to install, run or set it up, do all of this yourself:

1. **Check** `node --version` is 22 or newer. If Node is missing or old, tell the user to install the LTS from https://nodejs.org and wait. Python is NOT needed: the installer brings its own.
2. **Tell the user before you start:** about 1.2 GB of downloads (Python packages and speech models), about 3 GB on disk, about 15 minutes at 2 MB/s before voicing starts. The repo itself holds only code and lesson texts; all tools, models and audio go to a `chinese-course-data` folder next to it. To put it elsewhere, set the `CHINESE_COURSE_DATA` environment variable permanently (`setx` on Windows) and use a new terminal: the app must see it too, not only the installer.
3. **Run the installer in the background** (it takes longer than one foreground command allows):
   ```
   node scripts/setup.mjs --lang az
   ```
   `--lang` is the language of explanations: `ru`, `az` or `en`. Pick the language the user writes in; if it is none of these, use `en`.
   It installs packages, downloads the models with checksum verification, makes the voice say a phrase and checks that the recogniser hears it, builds the UI, puts a shortcut on the desktop (Windows) and then voices all lessons.
4. **Voicing is the slow part:** 30–60 minutes for ten lessons, on the CPU. Lessons go first, in order: the first dialogue has sound about 2 minutes in, the whole of lesson 1 in about 5. As soon as the step "Озвучка уроков" starts, launch the app (next step) and tell the user they can begin; new audio appears without a restart, just refresh the page.
5. **Launch:** desktop shortcut, or `scripts\start.cmd` (Windows), or `node scripts/launch.mjs`. It opens http://127.0.0.1:5185. Run it so that it outlives your turn, or ask the user to click the shortcut.
6. **Verify, don't assume:** `node scripts/setup.mjs --check` shows what is ready and how many sounds exist (about 1910 when complete). `curl http://127.0.0.1:5185/api/state` must answer. Then report to the user what works.

If something breaks, fix the cause and run the same command again: finished steps are skipped, downloads resume, existing audio is kept.

| Problem | What to do |
|---|---|
| Hugging Face is blocked or slow | set `HF_ENDPOINT` to a mirror and rerun; checksums still protect the files |
| Little RAM (8 GB) | voicing uses one process automatically; `npm run voice -- --procs 1` forces it |
| Port 5185 is busy | set `PORT` to another number for both launch and use |
| Only want to try it | `node scripts/setup.mjs --lesson 1` voices just the first lesson; `npm run voice` does the rest later |
| Interrupted voicing | `npm run voice` continues from the same place |
| No sound for a few isolated words | expected: listed in `content/zh/review.md` |

Tested on Windows 11. macOS and Linux paths are implemented but have not been run; expect to fix small things there. The desktop shortcut is Windows only.

Claude Code login is only needed to write NEW lessons or translations (`claude -p`), not to install or study.

## Commands

- `npm run setup` install or repair; add `-- --check` for a status report
- `npm start` launch; `npm run build` rebuild the UI
- `npm run voice` voice whatever is missing; `-- --again` re-reads what the check did not confirm
- `npm run lessons -- 11-12` write lessons (ask the user first: it uses their Claude subscription)
- `npm run translate -- az en` translate what is missing
- `npm test` all tests

## Rules of the code

- `engine/` and `web/` know nothing about Chinese; everything language-specific is in `packs/zh` and `content/zh`. The boundary is described in `docs/language-pack.md`.
- Any interface text goes through `tr()` and must exist in `engine/i18n/*.json` or `packs/zh/i18n/*.json` for `az` and `en`; a test enforces it.
- Lesson files are generated. Manual corrections go to `content/zh/lessons-fixes.json`, translation corrections directly to `content/zh/i18n/<lang>/*.json`.
- Explanations never show an unreadable character. At load time `markReadings` (`packs/zh/content.mjs`) turns Chinese inside explanations into `⟦word|reading⟧`, and the UI prints it with `mixed()` as pinyin, or as a character once the learner has learned it. New text fields must be printed through `mixed()`; `content/zh/signs.test.mjs` checks the data.
- Characters are taught separately, five per session (`content/zh/signs.json`, order and generation in `packs/zh/build/signs.mjs`, manual corrections in `content/zh/signs-fixes.json`). "Why it is said this way" notes live in `content/zh/line-notes.json` (`packs/zh/build/notes.mjs`), extra words in `content/zh/life-words.json`.
- Never ask the learner about something that has not been explained yet. `packs/zh/build/seen.mjs` walks the course in the learner's order and fails the tests if a task uses a word not yet shown on screen (the "В жизни" section comes after the exercises).
- Test with a separate database so real progress stays intact: `COURSE_DB=<temp file> PORT=5187 node engine/server.mjs`. Add `?mic=ref` to the page address to feed the reference recording instead of a microphone.
- Never commit models, audio, voice recordings, SQLite files or personal data.
