# Shot Breakdown

Open the page: https://raoswat.github.io/shot-breakdown/

Or install the app for Mac or Windows, which works without internet: [Downloads and install steps](https://github.com/raoswat/shot-breakdown/releases/latest)

It reads the shot number burned into a video and lists every shot with its frame count and a
thumbnail from the middle of the shot, ready to download as Excel. Use Chrome or Edge on Mac
or Windows. Everything runs in the browser: the video is never uploaded.

1. Drop the video on the page.
2. Drag a box over the shot number in a snapshot.
3. Press Start, check the rows marked in red, and download the Excel file.

## Privacy and security

- **Nothing leaves the computer.** The page reads the video in the browser. A security policy
  in the page blocks it from sending anything to any server, and from loading anything that
  is not part of this site.
- **Nothing is kept.** No cookies, no browser storage, no cache: the video, snapshots,
  thumbnails and shot list exist only while the tab is open. The Excel file is saved only
  when you press Download, and then the page removes the video and everything taken from it.
  (The original video file on your computer stays where it is: a web page cannot delete it.)
- **No third parties.** The libraries it uses (mp4box.js, tesseract.js, ExcelJS) are copies
  in `lib/`, identical to the official npm packages and checked by hash. No fonts, analytics
  or trackers.
- **Can't be embedded.** The page refuses to run inside another website's frame.
