# main-chat: faults found in the joined game, each confirmed by a second agent

Found at a71944c4f on `claude/v117-try` (line numbers are from that commit). Four readers and four sceptics, Dec 27, 2026, 3:48 to 4:07 PM PT.
`blocker` and `fix before live` must be repaired before v117 goes live. `later` is repaired now only where it is a small safe edit in files this job already owns.

## words W2 · later · The Heat 5 trailer's burnt-in words and its post give the old minimum speeds (50 and 150)

**Where:** top-speed-ultra/control/trailers-2026-12-21/t2-heat-5/post.md:12 and :28; .../t2-heat-5/captions.json:537 and :546 ('STAY OVER 150'), and its 'STAY OVER / 50' caption; the new numbers: top-speed-ultra/src/game/Game.ts:193

**The moment:** The owner posts the Heat 5 trailer with its caption: 'Heat 5 means staying over 150' and 'Stay over 50 mph at Heat 1 and over 150 at Heat 5, or you're busted'. A viewer who then plays holds 60 mph at Heat 1, or 160 at Heat 5, and is busted for being too slow.

**Why it is real:** FLOOR_MPH is [0,75,100,125,150,175] (Game.ts:193); the post and captions say 50 and 150. The reader's place is out of date, though. The finished video and its newest post are on origin/claude/trailers-three-2026-12-23: control/trailers-three-2026-12-23/T2-heat-5.mp4. Its post.md:7 says 'Stay over 50 or you're busted. By Heat 5 it's 150', and :23 and :27 say the same. Its captions.json:127/136 has 'STAY OVER 50' and :537/546 'STAY OVER 150', burnt into the picture. The owner's ChatGPT brief (owner-refs/briefs/chatgpt-trailers-2026-12-26.md:8-10) tells ChatGPT to start from that branch and read those files, and names no speeds, so the new version will probably repeat 50 and 150. No effect on the game itself.

**The repair:** 1) Add one line under '## T2' in owner-refs/briefs/chatgpt-trailers-2026-12-26.md and tell the owner to paste it to ChatGPT: 'Minimum speeds changed in v117: 75 mph at Heat 1, 100, 125, 150, and 175 at Heat 5. Heat 5 also has SWAT walls on the far left. Use only these numbers.' 2) On the trailers branch change post.md:7, :23 and :27 to 75 and 175, and captions.json:127, :147, :537 and :546 to 75 and 175. Don't post today's T2-heat-5.mp4 before a re-cut. Filmed speeds of 73 at Heat 1 and 98 at Heat 2 are under the new minimums, so those shots need a new take or no speed readout.

## words M3 · later · The website's support page says 'There are no loot boxes', which the game's own cases contradict (older than v117)

**Where:** top-speed-ultra/site/support.html:68; the same page at :66 still says the founder car can be earned only 'while its founder window is open'

**The moment:** The owner publishes the website, or gives this page to Apple as the Support URL. A reader sees 'There are no loot boxes', while the game sells After Hours Cases for gems. ios-app/store/age-rating.md:26 already says the honest answer is now Yes. The free route to the OC Hypercar has no deadline today (src/store/hypercar.ts:57). None of the five jobs caused it; it turned up in the search of the pasted texts.

**Why it is real:** (found by the second agent)

**The repair:** site/support.html:66-68: write 'a car that can also be earned by driving, with no deadline'. Replace 'There are no loot boxes.' with 'After Hours Cases hold a random item; the exact odds are shown before you buy or open one, and no number of cases is sure to bring an item.' Needed before the site or the app is published, not before v117.
