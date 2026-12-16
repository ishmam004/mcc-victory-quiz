# MCC Victory Day Quiz 2026

A prize quiz on the 1971 Liberation War. Each person enters their name and student ID, gets one
timed attempt, sees their score and can save or share a score card. Entries are stored in a Google Sheet,
which also scores them and ranks the leaderboard by score, then by completion time.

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
Then change the `?v=` number in `index.html` (two places) and `script.js` (two places) to anything new,
so visitors' browsers load the new questions instead of an old saved copy.

## Preview on your computer
Run `python3 -m http.server 8000` in the folder and open `http://localhost:8000`.
Double-clicking `index.html` will not work.

## Connect the Google Sheet (needed for the quiz to open)
1. Create a new Google Sheet. Open **Extensions → Apps Script**.
2. Delete what is there and paste in all of `apps-script/Code.gs`. Press **Save**.
3. In the function menu at the top, choose **setup** and press **Run**. Allow the permissions it asks for.
   This creates the **Entries** and **Leaderboard** tabs.
4. Press **Deploy → New deployment**. Choose the type **Web app**. Set **Execute as: Me** and
   **Who has access: Anyone**. Press **Deploy** and copy the **Web app URL** (it ends in `/exec`).
5. Put that URL in `config.js` and commit.

**Entries** has one row per student ID: name, start and finish time, score, time taken and status
(`In progress`, `Submitted` or `Late`). **Leaderboard** ranks `Submitted` entries by score, then by time.
Time is measured on Google's clock from Start until the answers arrive, so it cannot be faked.

- **Correct answers** live only in `ANSWERS` in `Code.gs`, not on the website. If you change
  `questions.js`, update `ANSWERS` and redeploy: **Deploy → Manage deployments → Edit → Version: New version → Deploy**.
- **Close the quiz:** set `OPEN = false` in `Code.gs` and redeploy as above.
- **Let someone retry** (for example after a genuine technical problem): delete their row in **Entries**.
- **Before giving a prize,** check the winner's student ID card against the ID in the Sheet.
- **Testing:** your own test entries use up those IDs. Delete the test rows before the quiz opens.

## Good to know
- **Post on Facebook:** on phones that support it, the share menu opens with the picture; choose Facebook.
  Elsewhere the picture is saved and Facebook opens with the quiz link, and the person attaches the picture.
- Inside the Facebook or Messenger browser, saving may be blocked. Press and hold the picture, take a screenshot,
  or open the page in Chrome or Safari.

## Photographs (optional)
Add images you have permission to use to `assets/photos/` and list them in `assets/photos/photos.json`:
```json
[{ "file": "photo1.jpg", "alt": "What it shows", "caption": "Place and date.", "credit": "Source, licence" }]
```
