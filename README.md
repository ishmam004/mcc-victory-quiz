# MCC Victory Day Quiz 2026

A self-test quiz on the 1971 Liberation War. People take it, see their score, enter their name,
and save or share a score card. No server, accounts or payment. Nothing is collected.

## Put it online (free)
1. Create a free account on [GitHub](https://github.com/signup).
2. Unzip the project.
3. Create a **public** repository named `mcc-victory-quiz`.
4. Choose **uploading an existing file**, drag in everything *inside* the project folder, and **Commit changes**.
5. **Settings → Pages → Deploy from a branch → main → / (root) → Save**.
6. After a few minutes the quiz is at `https://YOUR-USERNAME.github.io/mcc-victory-quiz/`.

## Change the questions
Edit `questions.js`. `answer` counts from 0: `[0]` is the first option, `[0, 2]` the first and third.
On GitHub, open the file, press the pencil icon, edit and commit.
Then change the `?v=` number in `index.html` (two places) and `script.js` (one place) to anything new,
so visitors' browsers load the new questions instead of an old saved copy.

## Preview on your computer
Run `python3 -m http.server 8000` in the folder and open `http://localhost:8000`.
Double-clicking `index.html` will not work.

## Good to know
- The answers are inside `questions.js`, so someone technical can look them up. This suits a self-test, not a contest with prizes.
- **Post on Facebook:** on phones that support it, the share menu opens with the picture; choose Facebook.
  Elsewhere the picture is saved and Facebook opens with the quiz link, and the person attaches the picture.
- Inside the Facebook or Messenger browser, saving may be blocked. Press and hold the picture, take a screenshot,
  or open the page in Chrome or Safari.

## Photographs (optional)
Add images you have permission to use to `assets/photos/` and list them in `assets/photos/photos.json`:
```json
[{ "file": "photo1.jpg", "alt": "What it shows", "caption": "Place and date.", "credit": "Source, licence" }]
```
