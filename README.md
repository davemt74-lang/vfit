# VP3 Fitness · R27

VP3 Fitness uses a camera or an invited phone to animate a 3D character, follow workouts and review movement. Training, Workout and Coach require a signed-in Fitness member. The dashboard shows recent workouts over 7 or 30 days. Muscle activity, effort and calorie values are estimates.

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
python3 scripts/build.py --verify-r27
```

The script writes the 81 deployment files to `dist/site/` and one installer to `dist/VP3-Fitness-R27-Full-Install.zip`. Verification compares every file against the tested release in `tests/r27.sha256`. ZIP compression may differ between systems. Run the build without the verification flag to inspect a modified version. Retain the older manifests as references when preparing a new release.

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
3. On first install, open `install.php` and follow its PHP, MySQL or MariaDB and private directory checks. On an existing R25 or R26 installation keep the database, private directory and keys. The app creates missing tables on first use. R27 adds five tables for schedules, bookings, appointment changes, clients and sessions. The database user needs permission to create them. No manual SQL or reinstallation is needed.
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
