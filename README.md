# VP3 Fitness · R33

VP3 Fitness uses a camera or an invited phone to animate a 3D character, follow workouts and review movement. Training, Workout and Coach require a signed-in Fitness member. The dashboard shows recent workouts over 7 or 30 days. Muscle activity, effort and calorie values are estimates.

## R33 installable Fitness app

Extract the full installer over the existing HTTPS Fitness site, including `.htaccess`. Keep the database, private folder and encryption keys. Upgrading from R32 needs no setup wizard or manual SQL.

* **Admin → PWA** controls app names, description, colors, icon and install prompts. Use a square 512 × 512 PNG, JPEG or WebP. Preview the icon before saving.
* **Account → App settings** offers installation or browser-specific instructions. On iPhone, open the site in Safari and select **Share → Add to Home Screen**. Launch the installed app to manage notifications.
* Signed-in members use **+ → Meal** to edit a new entry with optional meal photos and **+ → Photo** to open a private progress check-in. The camera starts only on request.
* To save meals offline, opt in on a personal device in **Food & Diet** before losing connectivity. Let pending meals sync before clearing browser storage or signing out. The public offline page caches no private member data. Workouts and progress photos require a connection.

### Optional reminders

Notifications start disabled. Under **Admin → PWA → Set up reminder delivery**, check the scheduled command for this host. Have the hosting account run it every five minutes with PHP CLI, OpenSSL, cURL and the site's database driver. Use the same private data folder as the website, including any custom `FITNESS_DATA_DIR` setting.

```cron
*/5 * * * * /path/to/php /absolute/path/to/fitness-reminders.php
```

Check the last run in Admin, enable **Allow daily reminders**, then save. The first device registration creates `fit_push_devices` and needs CREATE and REFERENCES. Back up the private folder with the database.

Members opt in and set a local time on each device under **Account → App settings**. Use **Send test** there. The reminder contains no meal, photo or workout details. Turning off reminders or signing out removes that device's subscription. The admin switch pauses delivery for all accounts.

## R32 camera checks and member data

Start in Workout with one physical camera or a connected phone. Select the framing check for the exercise. Dark, cropped or slow input can leave counting paused while a preview is available. Motion-only connections have no pixels to inspect. A second camera remains optional. An estimated or rescued limb may be shown in the preview while credit is paused. After an uncertain crossing, verify both roles again.

Use Guided fit & movement to check both sides, review the body fit and repeat an individual movement. A body fit needs an entered height. A second person interrupts personal measurement. A height change or new viewpoint can require measurement again. Only approved profile summaries follow the member.

Use Room and cameras to mark the main floor, then save a named layout. Enter optional boundary vertices as right,toward in metres. Restore a room by name and recheck the actual camera before using the fixed anchors. A solo floor plan can import a drawing of this survey. Edits to the drawing leave the survey unchanged. The live holder, device connection and camera calibration are temporary. Confirm each physical item and load separately.

Member learning is optional by category. Review a category before its first upload. Store approved examples, layouts or manual weight labels only. Report permissions, training examples and temporary trial replay remain separate. Review stale versions before overwriting another device. A partner must review their own suggestions.

### One or two cameras in R32

Start with one fixed camera. Put both people fully in view, feet included. Choose **Workout → Add coach → Live · Shared camera**. Confirm A and B in the unmirrored preview after both people agree. Ambiguous identity, prolonged loss or an extra person pauses scoring. Check the labels before reassigning. Confirmation identifies roles for this session only.

* For two phones on the same Wi-Fi, select **Phone camera** as the primary camera. Scan the first QR code and use direct video. Start the shared preview in Motion Lab or start the partner workout. Open **Room and cameras → Add phone camera**. On the second physical phone scan the new code and confirm that connection separately. A webcam or HDMI camera can be primary instead. Keep both phones open and fixed. Use different viewpoints with overlapping floor coverage. One phone running two browsers is still one camera.
* Clear the view, enter the measured floor width and depth, and mark the same rectangle and center in both images in the same physical order. Verify a separate floor point in each view. If capture timing is unavailable, **Check timing with light** can establish a short body-only match. Switch a shared lamp on and off twice slowly. Keep watching the view status. Preview alone contributes no joint measurements. If the angle disconnects, continue with the main view when identity is clear.
* For hand distance, check a marked vertical reference in both views under **Check height and save room**. Reliable capture times, suitable geometry and two independently matched views are required. The optional hand model runs locally. Check the floor again after a camera moves, changes lens or reconnects. The saved room layout holds dimensions and fixed equipment, never a reusable camera calibration.
* Before working out, select **Motion Lab** for a two-minute solo check or a five-minute partner test. Each participant approves camera use. The partner trial pauses for marker setup. Skip a missing item to continue with an incomplete trial. Temporary skeleton replay is optional. Stop and review, including missed events. Saving or downloading needs both approvals. Closing clears the trial. The test creates no workout. A saved summary remains on this device until removed.
* During a workout use **Review movement events** to correct reps. Optional suggestions use only the signed-in owner's individually accepted examples saved with **Learn this rep**. Inspect or remove them individually, undo the last example, or delete all. A guest or member B cannot train the owner's model. To save examples for the other member, start their own workout with them signed in as A. Neither paired learning nor Lab results are sent to the Specialist.
* Confirm equipment and weight separately. A distinctive color marker can suggest a transfer for review. Check for a unique marker on the object. A gesture, nearby helper or apparent handoff cannot establish contact, force, support or a safe lift. Review suggestions before stopping.

On existing installations the optional learning feature creates fit_learning32 at first use. Allow CREATE and REFERENCES for that step. A fresh installation includes this table. Existing body profiles remain readable. Deploy the matching Cloud first, then Fitness, retaining private data and configuration. Hardware evaluation is pending. Use consenting pairs, separate tuning and evaluation sessions, and report misses and unknowns for each device configuration. Never infer physical accuracy from the automated tests.

## Partner journals and permissions

1. Open Workout, Add coach and Live · Shared camera. In Coach, select Shared camera. With everyone’s permission start the camera. A is the workout owner. B starts as a guest. Pick a drill, check the unmirrored picture and confirm sides. An extra person, overlap or camera gap pauses attribution. Verify who returned before confirming again. This workflow relies on people confirming their roles.
2. For a second personal journal use Invite member B. B signs in on another device and opens Join workout. Compare the one-time challenge on both screens before confirming. B reviews and can correct or decline their own result after the workout. Only activity after joining counts toward that proposal. Group matches and visible time add no credit. Stop sharing before replacing a participant.
3. Optional room placement uses five floor marks in an empty room. Measure a rectangle and its center. Use the same physical order from each fixed camera. Moving a camera requires new marks. In Coach choose room placement or comparison lanes. A hidden foot, uncalibrated lens or uncertain view can remove the location. Never use room estimates to judge clearance.
4. For hand proximity use two distinct camera feeds with capture timestamps. Without fresh frames, usable camera geometry and an unambiguous match, distance is unknown. Only a second matched view may supply a missing joint angle. Phone motion, remote coaching and comparison lanes cannot establish proximity.
5. Review temporary events during the session. Squats and curls count a full bend and return. Dance measures knee cycles, boxing measures extensions and returns. Suggestions such as a high five require approach, sustained proximity and separation. They do not establish physical contact or intention. Individually label equipment, transfers and known loads manually. They never supply automatic weight credit.
6. Shared video recording stays off. In Coach both people can agree to keep up to five minutes of pose replay in the current tab. Clear or leave Coach to remove it. Exports require fresh confirmation. Files already downloaded stay outside Fitness. Pausing keeps partner totals in this tab and requires rechecking a joined member. Reload retains only the owner’s checkpoint. Review and finish before closing the tab.
7. Deploy matching Cloud first, then Fitness. Preserve private directories, configuration and database keys. R30 adds the partner table on demand. Specialist reports require the individual member’s grant. Corrections and withdrawal need R30 Cloud. Existing R29 meal and nutrition workflows remain separate.

Qualification uses scripted observations, virtual cameras and local inference. Test two consenting people on each real camera and measure position error at additional marks before relying on proximity suggestions. Verify the sides after interruptions and check both journals independently.

## Food & Diet in R29

* Open Food & Diet from the member dashboard or use Upload Meal on a connected personal Owner phone. The shortcut opens a private editor in Fitness. The phone preview stays local. A camera, an existing image or manual ingredients can start a meal.
* Save up to six views. Review each estimate before applying changes. Label scans match products in your private library. If the product is missing, enter its label or approve analysis. Recheck cooking method, serving weight, sugar, sodium and leftovers. AI is optional. Each request can incur a charge. Owners can reserve part of the daily allowance for coaching.
* Set optional targets, log water, compare covered workout minutes and check-ins, and plan meals using saved recipes. Shopping lists use the existing Cloud phone permissions. Check the destination, audience and Main Feed disclosure before imports. Buying an item does not log it as eaten.
* Offline meals require opt-in on a personal device using HTTPS and IndexedDB. Complete setup online before losing the connection. The offline camera stores pending saves until the same member reconnects. Sign-out discards local pending meals. Browser storage eviction can remove pending drafts. Confirm sync before clearing site data.
* Install matching R29 Cloud for nutrition reporting. Open Fitness Specialist, allow nutrition, then preview and confirm a day in Fitness. The private digest needs a separate subscription. Corrections update a shared day. Clear shared reports in VP3 if a remote removal remains pending. Workout permissions remain independent.
* Deploy Cloud first, then Fitness. Back up both databases and private keys before upgrading. Keep the existing data folders. The apps create missing tables as needed. To roll back, preserve newer data and restore the previous site and its matching backup together. Do not edit R29 meals with an older server.

## Workout features retained from R28

* Select a webcam, HDMI capture device, preview window or paired phone before Start. Cancel a pending camera request, reselect a preview window or rescan after disconnect. Workout locks the input while active. Reconfirm a room map after the view changes.
* Pause workout, switch tabs or recover from a camera error. Resume the local checkpoint with the same identity, finish it once, or discard it. A checkpoint is specific to the signed-in member and browser. Each recorded segment stays in Recordings. Pause guide only pauses instructions.
* My progress shows comparable records by equipment and load, a workload history, optional private check-ins and reversible exclusions. An unrecognized load remains unknown. Choose No weight for an explicit unweighted set. Excluding a session affects new summaries. Use the Cloud report controls to clear previously shared reports.
* Review an editable routine before saving. Add optional per-side weight, rep and rest targets. Targets never assign a weight to the camera or contribute to credited time. Fixed random mode stays independent of the history preference in the planner.
* The existing Cloud integration supports signed reports. Deploy [Cloud PR #1363](https://github.com/davemt74-lang/software/pull/1363) for dated private Chat replies, reviewed reminders and optional private Main Feed reports. On the Cloud Fitness Specialist page, enable proactive review and Initiative on your own Main Feed before opting into a schedule. Delivery uses the existing worker. Nothing is sent merely by upgrading.

### Release checks

The browser checks run on disposable accounts and simulated media inputs. For hardware acceptance, try the laptop webcam, each HDMI adapter, a shared preview window, phone motion and direct phone video. Run ten restart cycles per input, including a recording and a canceled connection. Check chair, standing and frame transitions with both knees visible, then blocked. Verify no time during loss, correct mesh and scale on return, only one saved workout and only the approved report. Check timing, speech and Main Feed with the target browsers before relying on hardware behavior.

## Homepage and member access

After the opening animation, visitors see the public homepage at `index.php`. It combines an introduction to camera tracking, three recorded 3D demonstrations, mode previews, timed sample routines and membership links. Samples use no camera, create no workout records and need no account. Both authentication links use the existing Fitness account forms. Signed-in users opening the root go directly to the dashboard.

The studio controller verifies each member and mode before rendering a guarded PHP view. MediaPipe loads its model, JavaScript and WebAssembly from the local `vision/` folder on demand. Phone and coach invitations still use their dedicated routes. An unclaimed installation opens the existing setup wizard.

## Roles and business tools

Use **Admin → Members** to assign a role. Public and VP3 account registration create customers. Existing non-admin accounts start as customers, even if Training was their preferred workspace. A role change ends the affected login. Admins cannot change their own role or remove the installation owner.

| Role | Workout | Training | Coach hosting | Admin and CRM |
| --- | --- | --- | --- | --- |
| Customer | Yes | No | No | No |
| Coach | Yes | No | Yes | No |
| System trainer | Yes | Yes | No | No |
| Admin | Yes | Yes | Yes | Yes |

Invited phone and coach guests can join with their dedicated link. Automated guidance, personal calibration and account history remain available to customers. Assigning a coach or trainer role does not grant access to another member’s body data, recordings or journal.

- **Admin → Shop** sets the two products’ availability and USD prices. A blank price means quote only. Customers can select quantities and submit a cart for follow-up. Pricing is captured when the order is submitted. Payments, taxes, shipping and fulfillment are manual.
- **Appointments → Admin consultation** accepts requests for 30-minute meetings with an administrator. All administrators share one calendar. Confirming a request checks for overlap. No external calendar is connected.
- **Admin → Inquiries** collects quotes, orders, appointment requests and messages. Filter or search, update the status, save private notes, set a follow-up date or open a reply in an email app. Email and reminders are not sent automatically.
- **My requests** shows status for submissions made while signed in. Guest messages stay in the inbox. Matching email alone never exposes them to an account.

## Coach scheduling and clients

1. Assign the Coach role under **Admin → Members**. The coach signs in again, then opens **Availability**. Admins can publish their own schedules too. Calendars start private.
2. Set a public name, specialties, optional photo, time zone and session formats. Choose durations from 15 to 180 minutes in 15-minute increments. Set a price for each length or leave the amount blank for a quote. Use only a general public area in the location field.
3. Set weekly windows and breaks, then add exceptions for special hours or days off. Choose start intervals, rest buffers, minimum notice, booking horizon and automatic or manual confirmation. Publish and save. Existing reservations stay in place when availability changes.
4. In **Appointments**, choose a coach or any available coach, then select a format, duration, date and open time. Times appear in the viewer’s selected zone. Pending requests reserve time. Conflicting requests are checked again when saved. Download an ICS event with a 15-minute reminder. Re-import after changes or remove cancelled events from your own calendar.
5. Signed-in members can manage future appointments under **My appointments**. Guests should keep the reference and contact the team for changes. Replies are visible to the signed-in member. Use the email link to reach guests directly. The app does not send automatic emails, create video meeting links, charge for sessions or sync external calendars.
6. Use **Coach calendar** to confirm, decline, reschedule, cancel, reply, mark a no-show or complete a visit. **Admin → Coach calendar** covers all coaches. The separate 30-minute admin consultation queue stays in **Inquiries**. Those requests are independent of individual coach availability.
7. Open a confirmed or completed appointment and select **Add to clients / Open client**. Each member has one record per coach. A guest belongs to that single booking. The app never uses matching email alone to link records.
8. From **Clients**, log a workout manually or use **Start live session**. Return from the studio to review the start time, elapsed minutes and any measured comparison time. Saving is explicit. You can link a workout to one started appointment. Edit the workout and choose Standalone before cancelling or moving that visit. Mark it complete in the calendar when appropriate.
9. Record exercises, sets, reps per set, total load in pounds per rep, active seconds and effort from 1 to 10. Volume is sets × reps × load, summed over the workout history. Session edits update cumulative totals. Archive inactive clients to preserve history and restore to resume editing.

Members see their own coached workouts and session summaries in **My appointments**. Private coach notes and the client roster are restricted to the assigned coach. Admin calendar access alone does not include another coach’s private records. The coach log does not copy camera footage, a member’s independent workouts, or their body journal.

## Build the installer

Use Python 3.10 or newer in the repository root.

```sh
python3 scripts/build.py --verify-r33
```

The script writes the 126 deployment files to `dist/site/` and one installer to `dist/VP3-Fitness-R33-Full-Install.zip`. Verification compares every file against the tested release in `tests/r33.sha256`. ZIP compression may differ between systems. Run the build without the verification flag to inspect a modified version. Retain the older manifests as references when preparing a new release.

## Test locally

The full integration suite uses PHP 8.2 or newer with OpenSSL, sessions, mbstring, cURL and PDO SQLite, Node.js 20 or newer, Python 3.10 or newer and Chromium. Run these commands in a Python virtual environment.

```sh
python3 -m pip install playwright==1.57.0
python3 -m playwright install --with-deps chromium
# Set VP3_CLOUD_ROOT if the integrated Cloud checkout is elsewhere.
export VP3_CLOUD_ROOT="${VP3_CLOUD_ROOT:-$PWD/../cloud}"
bash scripts/test.sh
```

Set `PHP_BINARY` or `CHROMIUM_PATH` to select an existing executable. Tests start temporary loopback servers and use disposable accounts, simulated camera inputs and an isolated reporting recipient. No production credentials are needed. A physical camera and the live VP3 connection need separate testing.

## Deploy Fitness

1. Back up the current site and its private data.
2. Extract the installer ZIP directly into the HTTPS document root for `fitness.vp3.me`. Overwrite the application files, including `.htaccess`, `index.html` and `studio.html`. Check that `index.php`, `studio.php` and the entire `home/` and `vision/` folders are at the document root. Apache uses `DirectoryIndex index.php`. The small `index.html` redirect keeps old bookmarks working. Keep the source checkout and tests outside the web root.
3. On first install, open `install.php` and follow its PHP, MySQL or MariaDB and private directory checks. On an existing R25 through R32 installation keep the database, private directory and keys. The app creates missing tables on first use. R27 introduced five tables for schedules, bookings, appointment changes, clients and sessions. The database user needs permission to create any missing tables. R29 adds private meal documents, photo views, AI quota reserves and nutrition receipts. No manual SQL or reinstallation is needed.
4. As an admin open Members, Shop and Inquiries to initialize and verify the new tables. Assign staff roles and set pricing as needed.
5. Confirm the root opens the guest page when signed out and direct studio links lead to sign-in. Test a member workout, logout and browser Back.

For VP3 sign-in, install VP3 Cloud with [Fitness support](https://github.com/davemt74-lang/software/pull/1362) at `vp3.me` and run its Database Upgrade once. The old R23 companion downloads have been retired. In Fitness Admin → Connections choose **Use shared hosting** if both sites can access the same private directory. For separate servers, use a private matching client secret. Keep all secrets out of the web root. Connect an account, then activate the optional Fitness Specialist on an eligible plan and choose report permissions separately. Private coach notes stay in Fitness.

## Source layout

| Path | Purpose |
| --- | --- |
| `app/` | Dashboard, account APIs, installer, invitations and VP3 sign-in |
| `app/home/` | Guest page behavior, styles, local fonts and licenses, photography and rendered demonstration loops |
| `studio/` | Editable studio template, PHP member gate and local pose runtime loader |
| `assets/` | 3D mesh and the approved public R24 demonstration video and pose data |
| `vendor/` | Local Three.js, MediaPipe runtime and pose model |
| `scripts/` | Assemble and verify the deployment package |
| `tests/` | Release manifests, PHP integration checks, browser flows and movement tests |

The approved workout guide and three rendered avatar demos are the only tracked exercise clips. Keep member recordings, private journals, database files, credentials and hosting settings out of Git. Third-party notices are retained in `studio/studio.html` and `studio/vision.js`.

## Review workflow

Review feature branches against `main`. Continuous integration tests the extracted Fitness build against the Cloud release pinned in the workflow, then checks the ZIP and its extracted contents with Microsoft Defender on a disposable Windows runner. The release job verifies every file against the manifest. Hosting and member data are outside this workflow.

### Scoring a consented device trial

Run `python3 tests/score31.py Partner-test-R32.json observer.json` locally for each camera configuration. Keep files off GitHub. Have an independent observer annotate every event, including misses, using the end time in seconds, actor, drill, event kind and side if applicable. Add every interval from zero through the full trial duration with visible and correctly assigned roles. For a visible pause use an empty string for correct roles. Record recovery times including null for failures. This abbreviated observer example covers two seconds.

```json
{"partition":"evaluation","intervals":[[0,1,"AB","AB"],[1,2,"AB",""]],"events":[{"end":0.9,"person":"A","kind":"Rep","drill":"Squat","side":"legs"}],"recovery":[null],"crossings":1,"identityErrors":0,"ambiguous":0}
```

The scorer uses a half-second matching window and counts each detection once, including rejected detections. Count near misses as negatives. Keep ambiguous cases separate and report them. Compare coverage, failures, identity errors and class counts alongside scores. Never certify accuracy with an incomplete trial, dropped events, missing labels or one pair alone.


For solo trials use Solo-test-R32.json with the same scorer. Label visibility with A only. The trial clock starts when Start is pressed and excludes the pause for pass setup. Label a transfer as Equipment in the Pass drill with person Both, the numbered itemNumber, from and to (A or B), and handPair such as 0-1 for A left and B right. Use the displayed elapsed clock for all event times. Retain the underlying action when a projected cue appears. Score close calls as negatives.

The eligibility flag checks trial completeness, missing setup and label coverage before comparison. It does not certify a device or a population. Compare distinct people, rooms and sessions with a held-out R31 control. Report joint-angle error, floor drift, both-person visibility, failed recoveries and wrong-account credit separately. Synthetic tests cannot measure those rates in an actual room.
