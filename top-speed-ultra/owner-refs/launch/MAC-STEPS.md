# Mac steps: from the repository to TestFlight

## THE SHORT LIST (Dec 29, launch version). The game is already on your phone, so Parts 1 to 5 are done.

1. **Check the money form.** appstoreconnect.apple.com > **Business** > **Paid Apps** must say **Active**.
2. **Get the App Store copy** (not your own copy). Quit Xcode, open Terminal, paste:
   ```sh
   cd ~/OCUltra && git pull && cd top-speed-ultra && npm install && cd ios-app && npm install && npm run sync && npm run check
   ```
   The last line must say `20/20 passed`. Then `npx cap open ios`.
3. **Run it on your phone** (the triangle). Buy the three items (free, it is Xcode's pretend store) and screenshot each one's page: Part 6.
4. **Make the app**: Part 7, name `OC Ultra: Top Speed`. **Make the three products**: Part 8.
5. **Upload it**: Part 11. Apple takes 10 to 60 minutes to process it.
6. **While it processes**: paste the words from `store-listing-final.txt`, add the six pictures from
   `owner-refs/images/chatgpt-launch-2026-12-28/19-store-final/en`, then the privacy label and age rating (Part 9).
7. **Real test**: Part 10 or TestFlight (Part 12). Buy each item, delete the app, install again, tap **Restore Purchases**.
8. **Send to Apple**: needs the privacy page and support page online (the `oc-ultra-site` repository). Select all three products, then **Add for Review**.
9. **Friend's Mac**: Xcode > Settings > Accounts, remove your account; Keychain Access, delete your "Apple Development" and "Apple Distribution" certificates; sign out of App Store Connect in Safari.

---

Written 2026-12-28 for the owner. Checked the same day against the project files. Follow it top to bottom.
Paste each command into Terminal and press Return. Wait for each command to finish before the next one.

**Honest notes first.**

- The app's purchase code was written without a Mac. Nobody has compiled it in Xcode yet. Your Mac is the first
  real test. If Xcode shows an error, that is expected work, not your mistake. See "If Xcode shows an error".
- On 2026-12-28 at 2:30 PM PT the purchase code was **not yet on the branch you download**
  (`claude/pursuit-one`). It sat on a second branch that only the build machine has. Step 9 checks for it.
  Without it you can still do Parts 1 to 5 (the game running on your iPhone). Parts 6, 8 and 10 need it.
- The menu names for Xcode and App Store Connect come from the project's notes and general knowledge. Nobody has
  walked these steps on a Mac. Apple moves buttons. If a name is a little different, pick the closest one.

**What you need before you start:**

- A Mac with about 30 GB free, and an iPhone with a cable. The iPhone needs iOS 15 or newer.
- A paid Apple Developer Program membership ($99 a year) that is already active.
- A good connection. The code download is about 1.7 GB. Xcode is much larger.

**What waits on Apple (marked WAIT in the steps):**

| What | How long |
| --- | --- |
| Paid Apps agreement, tax and bank forms going from "Processing" to "Active" | a day or more |
| New In-App Purchase products showing up for a sandbox tester | up to about an hour |
| A build "Processing" after upload | 10 to 60 minutes, sometimes longer |
| TestFlight for **outside** testers (Beta App Review) | about a day for the first build |
| App Review for the real App Store release | one to three days, sometimes more |

TestFlight for yourself (an internal tester) needs no review. That is today's goal.

---

## Part 1. Install the tools (once)

CocoaPods is **not** needed. This project uses Swift Package Manager, which is inside Xcode.

1. Open the **App Store** app on the Mac. Search **Xcode**. Click **Get**, then **Install**. It is large. Let it finish.
   If the App Store says Xcode needs a newer macOS, update the Mac first: Apple menu > **System Settings > General >
   Software Update**.
2. Open **Xcode** once. Click **Agree**. When it asks which platforms to install, tick **iOS** and click
   **Download & Install**. Let that finish too.
3. Open **Terminal** (press Command + Space, type `Terminal`, press Return).
4. Install the command-line tools. Paste:
   ```sh
   xcode-select --install
   ```
   Click **Install** in the window that appears. If it says "already installed", good.
5. Install Node. Go to `https://nodejs.org` in Safari. Download the **LTS** installer for macOS (version 22 or newer).
   Open the downloaded `.pkg` file and click **Continue** until it is done.
6. Close Terminal and open it again. Check the three tools. Paste:
   ```sh
   node -v
   git --version
   xcodebuild -version
   ```
   The first line must show `v22` or a higher number. The second must show a git version. The third must show
   `Xcode` and a number.
   If the third says **requires Xcode, but active developer directory ... is a command line tools instance**, paste
   this. It asks for your Mac password. Nothing shows while you type it. Press Return.
   ```sh
   sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
   ```

## Part 2. Get the code

7. Paste this. The download is about 1.7 GB. It can take 10 to 30 minutes. It needs no GitHub login.
   ```sh
   cd ~
   git clone --branch claude/pursuit-one --single-branch --depth 1 https://github.com/arzateruben22/Claude.git
   ```
   This makes a folder named `Claude` in your home folder. To see it in Finder: menu **Go > Home**.
   - Keep it in the home folder, not on the Desktop. iCloud can sync the Desktop, and that can break Xcode's signing.
   - Do **not** use GitHub Desktop for this. It downloads every branch of the repository, which is about 48 GB.
   - If it asks for a user name and password, stop and tell the chat. It should not ask.
8. If it says **destination path 'Claude' already exists**, an old copy is there. Rename the old one and try step 7
   again:
   ```sh
   mv ~/Claude ~/Claude-old
   ```
9. Check that the purchase code is in your copy. Paste:
   ```sh
   ls ~/Claude/top-speed-ultra/ios-app/ios/App/App/OCStore.swift ~/Claude/top-speed-ultra/ios-app/ios/App/App/OCUltra.storekit
   ```
   It must print two file paths.
   If it says **No such file**: the purchase work has not been joined to `claude/pursuit-one` yet. Tell the chat.
   You can still do Parts 3, 4 and 5 now to save time. Do **not** start Part 6. When the chat says the purchase code
   is in, do "After any change to the game" near the end, then come back to this step.

## Part 3. Build the game into the app

10. Install the game's parts. This can take several minutes. Paste:
    ```sh
    cd ~/Claude/top-speed-ultra
    npm install
    ```
    Lines that start with `npm warn` are fine. A line that starts with `npm error` is not. Copy it into the chat.
11. Install the app shell's parts. Paste:
    ```sh
    cd ~/Claude/top-speed-ultra/ios-app
    npm install
    ```
12. Build the game and copy it into the Xcode project. This takes a few minutes. Paste:
    ```sh
    cd ~/Claude/top-speed-ultra/ios-app
    npm run sync
    ```
    Near the end it should print a line that starts with `copy-web: www/index.html`.
13. Check the result. Paste:
    ```sh
    cd ~/Claude/top-speed-ultra/ios-app
    npm run check
    ```
    Every line should start with **PASS**. The last line should read like `20/20 passed`. One PASS line has the
    words "a placeholder, TODO for the owner" in it. Ignore those words. If any line starts with FAIL, copy the whole
    output into the chat.

## Part 4. Open it in Xcode and sign it

14. Paste:
    ```sh
    cd ~/Claude/top-speed-ultra/ios-app
    npx cap open ios
    ```
    Xcode opens. If it does not, open this file by hand in Finder (Go > Home first):
    `Claude/top-speed-ultra/ios-app/ios/App/App.xcodeproj`
15. Wait. The top bar says **Resolving packages** the first time. Let it finish.
16. Sign in to Xcode. Menu **Xcode > Settings > Accounts**. Click **+**, choose **Apple Account**, sign in with the
    Apple ID of your Developer account. Close the window.
17. In the left column click the blue **App** icon at the very top. In the middle, under **TARGETS**, click **App**.
18. Click the **Signing & Capabilities** tab.
19. Tick **Automatically manage signing**.
20. In **Team**, choose your developer team (not "Personal Team").
21. Check **Bundle Identifier**. It must read exactly `com.topspeedoc.ultra`. Do not change it.
22. Look at the capability list on that tab. **Sign in with Apple** should not be there (version 1 has no accounts).
23. If **In-App Purchase** is not in the list: click **+ Capability** (top left of the tab), type `In-App`, and
    double-click **In-App Purchase**. If it is already there, skip this.
24. Click the **General** tab. **Version** should be `1.0` and **Build** should be `1`.
25. If a red signing error stays on the Signing tab, plug the iPhone in (Part 5) and click **Try Again**. Xcode often
    needs one real device before it can make the signing profile.

## Part 5. Run it on your iPhone

26. Plug the iPhone into the Mac with a cable. Unlock it. Tap **Trust** on the phone and enter the passcode.
27. On the iPhone: **Settings > Privacy & Security > Developer Mode**. Turn it on. The phone restarts. Tap **Turn On**
    after the restart. (If you do not see Developer Mode, press Run once in Xcode first, then look again.)
28. In Xcode, at the top middle, click the device name next to **App** and choose your iPhone.
29. Press the **Run** button (the triangle, top left). The first build takes a few minutes. The first time, Xcode may
    also say it is preparing the iPhone or copying files from it. That can take 10 minutes or more. Let it finish.
30. If the phone says the developer is not trusted: **Settings > General > VPN & Device Management**, tap your developer
    name, tap **Trust**. Press Run again.
31. Look at the game. The launch screen should go straight to the game's loading screen with no white flash. Try the
    menu, one Free Drive run, one Pursuit run, the garage and the Store, upright and sideways. Sound starts after
    your first tap.

## Part 6. Test a purchase with the local StoreKit file (no Apple account, no money)

Only start this part if step 9 printed two file paths.

The project includes a test file with the three products: `OCUltra.storekit`. Xcode plays the part of the App Store.

32. In Xcode: menu **Product > Scheme > Edit Scheme**. Click **Run** on the left, then the **Options** tab.
    **StoreKit Configuration** should say `OCUltra.storekit`. If it says None, choose `OCUltra.storekit`. Click **Close**.
33. Press **Run**. The app must be started from Xcode for this test.
34. In the game: **More > Store**. You should see the Chad Pack at $12.99 and the Founders Package at $4.99.
    The Ultra graphics card may show no price yet. That is normal on a phone the game has not measured (step 36).
35. The first time you buy, the game asks **What month and year were you born?** Answer it. Then tick the box
    **I'm 18 or over, or a parent or guardian has said yes.** This is the game's own check. It is part of the test. (The Chad Pack's box says only **I'm 18 or over.**)
36. Buy the **Chad Pack** and the **Founders Package**. Apple's sheet appears. Confirm. Nothing is charged.
    Then **Ultra graphics**: tap **See the difference**. If there is no Buy button, the sheet says to try it first.
    Tap **Try it free for 3 minutes** and drive in Free Drive for three minutes. Open the sheet again. If Ultra ran
    well, **Buy** is there. If Ultra ran slow on your phone, the game does not sell it on that phone. That is by
    design. Tell the chat which one you saw.
37. Check that each one landed: Chad is in the character list and the Rovente in the garage, Ultra is open in **Settings > Graphics**, the
    Founders finishes are in the Garage's paint list.
38. **Take three screenshots now. You need them in Part 8.** On the iPhone, press the side button and volume up
    together. Take one of the Chad Pack card in the Store, one of the Founders Package card in the Store, and one
    of the Ultra graphics sheet. Send them to the Mac with AirDrop.
39. Press **Stop** in Xcode, then **Run** again. All three must still be owned.
40. In Xcode: menu **Debug > StoreKit > Manage Transactions**. Select one purchase and click **Refund**. The item
    should leave the game while it is open.
41. Delete the app from the phone, press **Run** again, open the Store and tap **Restore Purchases**. The items that
    were not refunded should come back, by themselves or after the tap. If nothing comes back in this local test,
    write it down and go on. Part 10 is the real test of Restore.

## Part 7. App Store Connect: create the app

Go to `https://appstoreconnect.apple.com` in Safari and sign in.

42. First click **Business** (it was called Agreements, Tax, and Banking). The **Paid Apps** agreement must say
    **Active**. **WAIT:** if it still says Processing, Apple needs a day or more. You can still do everything up to
    TestFlight, but the Store in the app will say "The App Store can't be reached right now. Nothing was charged."
    until it is Active.
43. Click **Apps**, then the **+**, then **New App**.
44. Fill it in:
    - Platforms: **iOS**
    - Name: **your choice, not made yet.** The app's label under its icon and the older paperwork say
      `Top Speed OC: Ultra`. The game's own title screen and the new listing say `OC Ultra: Top Speed`. Type the one
      you want. It can still be changed until the real release. If Apple says the name is taken, tell the chat.
    - Primary Language: **English (U.S.)**
    - Bundle ID: choose `com.topspeedoc.ultra` from the list
    - SKU: `topspeedocultra`
    - User Access: **Full Access**
45. Click **Create**. If the bundle id is not in the list, Xcode has not registered it yet. Finish Part 4 and Part 5
    first, then reload the page.

## Part 8. App Store Connect: the three products

Create these three and nothing else. A Product ID can never be changed or reused, so copy and paste it.

46. In your app, left column, under **Monetization**, click **In-App Purchases**. Click **+**.
47. Make each product with these values. Apple asks for Type, Reference Name and Product ID first. Click **Create**.
    Then fill in the rest on the product's own page.

    | | 1 | 2 | 3 |
    | --- | --- | --- | --- |
    | Type | Non-Consumable | Non-Consumable | Non-Consumable |
    | Reference Name | `Chad Pack` | `Ultra graphics` | `Founders Package` |
    | Product ID | `com.topspeedoc.ultra.chad_pack` | `com.topspeedoc.ultra.ultra_graphics` | `com.topspeedoc.ultra.founders_package` |
    | Price (United States as base) | $12.99 | $9.99 | $4.99 |
    | Availability | All countries or regions | All countries or regions | All countries or regions |
    | Family Sharing | Off | Off | Off |
    | Display Name (English U.S.) | `Chad Pack` | `Ultra graphics` | `Founders Package` |
    | Description (English U.S.) | `Chad to play as and the Rovente to drive.` | `The full-detail picture mode. Looks only.` | `Five finishes for every car, badge, frame` |

48. For each one, under **Review Information**, upload its screenshot from step 38. Paste its review notes from
    `ios-app/store/products.md` (the grey quoted paragraph under each product). Click **Save**.
    If you could not do Part 6 yet, the product stays at **Missing Metadata** until the screenshot is added. That is
    fine for now. Come back to it.
49. Each product is finished when its status says **Ready to Submit**. Products that still say Missing Metadata may
    not show up in the sandbox test (Part 10).

## Part 9. App Store Connect: privacy policy, privacy label, age rating

None of this blocks TestFlight for yourself. All of it is needed before outside testers or the real release.

50. **Privacy policy URL. TODO (owner).** The corrected policy text is `owner-refs/launch/privacy-policy-final.md`.
    It is **not on a public web address yet**. The name (Ruben Arzate) and the support address (ocultrasupport@gmail.com)
    are in; one blank is left, the effective date, which is the day the game goes on the App Store. The steps to host a page are in `PROJECT_OC_WEBSITE.md`. Once it is hosted,
    paste its address at **App Privacy > Privacy Policy URL**. Do not paste an address that does not open in Safari.
    Do not type an example address from the notes. Three older privacy pages are in the project
    (`ios-app/pages/privacy.html`, `site/privacy.html`, `owner-refs/launch/01-privacy-policy`). They disagree with
    the corrected one. Host the corrected one only.
51. **Privacy label.** Left column **App Privacy > Get Started**.
    - "Do you or your third-party partners collect data from this app?" Answer **No, we do not collect data from this app**.
    - Result: **Data Not Collected**. Tracking: **No**.
    - Why: version 1 keeps progress on the phone, needs no account, has no ad network, and Apple handles payment.
52. **Age rating.** Left column **App Information > Age Rating > Edit** (newer layouts: on the version page). Answer:

    | Question | Answer |
    | --- | --- |
    | Cartoon or fantasy violence | None |
    | Realistic violence | Infrequent / mild (car crashes and a police chase, nobody hurt) |
    | Prolonged graphic or sadistic violence | None |
    | Guns or other weapons | None |
    | Profanity or crude humor | None |
    | Mature or suggestive themes | None |
    | Horror or fear themes | None |
    | Alcohol, tobacco or drug use or references | Infrequent / mild (one bar, other guests hold drinks) |
    | Sexual content or nudity | None |
    | Medical or treatment information | None |
    | Simulated gambling | None |
    | Contests | None |
    | Loot boxes (paid random items) | No, because version 1 sells no gems and no paid cases. **Your call (TODO):** the game still gives free cases with random items, earned by playing. If Apple's question is not only about paid ones, ask the chat first. Change it to Yes if cases are ever sold. |
    | Unrestricted web access | No |
    | User-generated content | No |
    | Messaging and chat | No |
    | Advertising | Yes. Some freeway billboards in Free Drive show ads: our own, and a few sponsors we picked. Each is marked "Ad". |
    | In-app purchases | Yes |
    | Parental controls / age assurance | No controls of our own. The store is for players 13 and over. |

    Apple works out the rating itself. Expect **13+**. Apple may word the questions a little differently on the day.
    Answer from the facts in the right-hand column.

## Part 10. Test a purchase with a sandbox tester (Apple's real test store, still no money)

53. In App Store Connect: **Users and Access > Sandbox > Test Accounts > +**. Make a tester. Use an email address that
    is **not** already an Apple ID. Pick **United States** as the country. Write the password down.
54. In Xcode: **Product > Scheme > Edit Scheme > Run > Options**. Set **StoreKit Configuration** to **None**. Click
    **Close**. If you skip this, the phone keeps using the local file and never asks Apple.
55. On the iPhone: **Settings > Developer > Sandbox Apple Account** and sign in with the tester. On older iOS it is
    **Settings > App Store > Sandbox Account**. If you cannot find either, go on. The phone asks for the sign-in at
    the first purchase. Use the tester there.
56. Delete the app from the phone. Press **Run** in Xcode.
57. Open **More > Store**. The prices should appear. **WAIT:** new products can take up to about an hour to
    show. If they never show, check: Part 7 step 42 (Paid Apps must be Active), the three Product IDs, each product's
    status (Part 8 step 49), and the In-App Purchase capability (step 23).
58. Buy each one, as in steps 35 and 36. The sheet may say **[Environment: Sandbox]**. Nothing is charged.
59. Delete the app, run again, tap **Restore Purchases**. All three should come back.
60. When you are done, set **StoreKit Configuration** back to `OCUltra.storekit` if you want local testing again. It
    does not affect the upload either way.

## Part 11. Archive and upload

Do Part 7 first. The upload needs the app to exist in App Store Connect.

61. In Xcode, at the top middle, click the device name and choose **Any iOS Device (arm64)**.
62. Menu **Product > Archive**. Wait a few minutes. The **Organizer** window opens with the new archive.
63. Click **Distribute App**.
64. Choose **App Store Connect** (newer Xcode calls it **TestFlight & App Store**). Click **Distribute** (or **Next**
    until **Upload**, keeping the default ticks).
65. Wait for **Upload successful**. Click **Done**.
66. **WAIT:** Apple now processes the build, usually 10 to 60 minutes. An email arrives when it is ready.
    The export compliance question is already answered inside the app, so it should not ask.
    If Apple emails a warning about the build instead, forward it to the chat.

## Part 12. TestFlight

67. On the iPhone, install the **TestFlight** app from the App Store.
68. In App Store Connect: your app, then the **TestFlight** tab. Wait until the build shows without "Processing".
69. Left column, **Internal Testing**, click **+**. Name the group `Owner`. Click **Create**.
70. In the group, click **+** next to **Testers**, tick yourself, click **Add**. Internal testers must be people in
    **Users and Access**. Up to 100. No review.
71. In the group, click **+** next to **Builds** and add build 1 if it is not there already.
72. Open the invite email on the iPhone, or open TestFlight. Tap **Install**.
73. Play. Buy the three items in the TestFlight build. Purchases in TestFlight are free. They need the three
    products from Part 8 and the Paid Apps agreement to be Active.
74. **Outside testers (friends not on your team):** left column **External Testing**, **+**, add the build and their
    emails, fill in what to test. **WAIT:** Apple reviews the first build for outside testers, about a day.

## After any change to the game

Use this when the chat says new code is ready. It keeps the signing choices you made in Xcode.
Quit Xcode first.

```sh
cd ~/Claude
git -c user.name=me -c user.email=me@example.com stash
git pull
git -c user.name=me -c user.email=me@example.com stash pop
cd ~/Claude/top-speed-ultra
npm install
cd ~/Claude/top-speed-ultra/ios-app
npm install
npm run sync
```

- `No local changes to save` and `No stash entries found` are fine.
- If you see the word **CONFLICT**, or `git pull` prints an error, stop. Copy the text into the chat.

Then open Xcode again (step 14). If you already uploaded a build, raise **Build** by one on the **General** tab
(2, 3, 4...) and do Part 11 again.

## Later: the real App Store release (not today)

On the version's page in App Store Connect: add the screenshots, the words from
`owner-refs/launch/store-listing-final.txt`, the privacy policy URL, and under **In-App Purchases and Subscriptions**
select **all three products**. The first purchases of an app are reviewed together with a version. The notes for
App Review are in `ios-app/store/listing.md`. Their "Purchases" line is still a TODO. Then **Add for Review**.
**WAIT:** App Review takes one to three days, sometimes more.

## If Xcode shows an error

1. Do not try to fix it. Do not click "Fix" buttons you do not understand.
2. Take a photo of the screen with your phone, or press **Shift + Command + 4** and drag over the error.
3. Get the red text into the picture. Click the red mark in Xcode's left column first so the full message shows.
4. Send the picture to the chat. Say which step number you were on.
5. For a Terminal error: select the text, copy it, and paste it into the chat.

The most likely place for a first error is `OCStore.swift`, the purchase code, because it has never been compiled.

## Open points for the owner (TODO)

- **The purchase code.** On `claude/pursuit-one` since 2026-12-28, 3:30 PM PT. Step 9 confirms it on your copy.
- **Privacy policy address.** Not hosted yet. The policy also needs its effective date (the name and the support address are in).
- **Support URL.** Same: `ios-app/pages/support.html` needs a public address before the real release.
- **The name.** `Top Speed OC: Ultra` or `OC Ultra: Top Speed`. Pick one before the real release (step 44). The
  listing and the privacy policy use `OC Ultra: Top Speed` today.
- **Copyright line and review contact.** The legal name on the developer account, and a name, phone and email for
  App Review.
- **Paid Apps agreement.** It was "Processing" on 2026-12-15. Check it is Active (step 42).
- **Loot box answer.** Step 52.
- **Screenshots.** The 24 in `ios-app/store/screenshots/` are old. Retake them before the real release. Any picture
  taken in Ultra must say "Ultra graphics sold separately".
