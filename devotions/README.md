# Family Devotion data

The Devotion tab reads these files.

- `index.json` lists each quarter's booklet, with its file and its first and last dates. The app opens whichever quarter contains today, or the next one coming up.
- `common.json` holds everything the booklets share: the four prayer orders (Morning, Noon, Early Evening, Close of the Day), the Apostles' Creed, the Lord's Prayer, and the prayer topic for each day of the week.
- `winter-2026-27.json` is one quarter: each week's theme, introduction, catechism (tagged pre, 1st, 2nd, 3rd or all), six readings (Mon to Sat, with the Sunday School story marked), discussion questions, verse of the week and hymn.

To add a new booklet: add its file and one line in `index.json`. Week start dates must be Sundays.

## ESV API rules (api.esv.org)

The readings are fetched live from Crossway's ESV API. The app keeps to its terms:

- Noncommercial use only.
- Requests go through the private helper (a Cloudflare Worker), which holds the key. The key is never in this repo.
- One request per devotion passage or chapter someone opens, each far below 500 verses or half a book.
- Throttled to 30 requests a minute per device, under the limit of 60 a minute, 1,000 an hour and 5,000 a day.
- A device keeps at most 8 devotion passages, plus up to 220 verses in the reader and never more than half of one book.
- ESV text is always named and linked to esv.org. The full copyright notice is in the translation list and at the foot of every devotion page.
- ESV text is never sent to an AI system.

If the ESV can't load (offline, Crossway down, or the key refused), the same passage shows from the app's own WEB text, or KJV where WEB is missing, with a note saying why. Each reading carries `ranges` ([book, startChapter, startVerse, endChapter, endVerse], with 999 meaning to the end of the chapter) for this fallback.

The booklet files are saved on the phone after the first load, so the tab opens offline.
