Moodly — Your Daily Mood Tracker
Moodly is a lightweight personal mood journal with three sections. Use Home to record today’s mood and an optional note, Calendar to review or manage saved days, and Statistics to see the mood distribution and trends for all recorded dates
or a selected month.
- Streaks on Home show your current and longest runs of consecutive local
  dates. A run ending yesterday stays current until today ends.
- Theme follows your device by default. The sun or moon button switches
  themes and stores your choice in a separate browser setting.
- Statistics starts at All Time. Choose Monthly and use Previous or Next
  to browse months up to the current one. Totals, mood counts, and the trend
  use the same date range.
- Mood trends plots recorded moods at their calendar positions and leaves
  gaps for unlogged days. Open View chart data for a date-by-date table.
Run Moodly as an Electron desktop app
Install Node.js 22.12 or newer, then run these commands
in the Moodly folder:
npm ci
npm start
The first launch may download the Electron runtime. After setup, the app uses
the bundled website files and can run offline. The desktop window uses the
same interface, mood history format, and theme controls as the website.

Desktop entries and the theme are stored in Electron’s local app profile.
The existing GitHub Pages journal stays in its browser profile. The two
profiles do not share entries or theme settings. This source project runs via
npm and does not include a platform installer.
Run the website locally
From the directory containing index.html, run:
python3 -m http.server 8000 --bind 127.0.0.1
Open http://127.0.0.1:8000/ in your browser. On Windows, use py -3 in place of python3 if needed. Stop the server with Ctrl+C.

The website consists of index.html, styles.css, and script.js. It runs on static hosting with no build step, runtime packages, accounts, or backend.
Use and preserve your entries
- Moodly saves one entry per local calendar date with one of five moods and an optional note of up to 200 characters.
- Entries use the existing moodly.entries localStorage key and date-keyed JSON structure. For existing entries to remain available after a site update, use the same browser profile and keep the site on the same origin. A local preview and the hosted site have separate storage.
- Other tabs on the same origin update when you save or delete. If a tab has an open draft for a changed entry, Moodly keeps the draft and warns you. Discard draft displays the latest saved entry.
- If the browser cannot read stored data, Moodly displays an error and leaves the stored value intact. Clearing browser data can permanently remove entries.
Update the existing GitHub Pages site
1. Open the existing Moodly repository. Under Settings → Pages, confirm which branch and folder GitHub Pages publishes from. The inspected repository had the three site files at the root of main.
2. Replace the three site files together in that publishing folder using this checkout. You can also add this README and the test report to the repository for your submission. Keep the mid-project archive separate.
3. Review the diff and commit the update. If using a review branch, merge it into the configured publishing branch after approving the changes.
4. Wait for the Pages deployment to finish in Actions. Open the existing public site and verify that Home, Calendar, and Statistics load. If you already have a journal on that origin, confirm it still appears without clearing site data.
See TEST_REPORT.md for the mid-project comparison, browser verification results, and remaining limitations.