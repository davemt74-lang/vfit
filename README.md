# VP3 Fitness · R26

VP3 Fitness uses a camera or an invited phone to animate a 3D character, follow workouts and review movement. Training, Workout and Coach require a signed-in Fitness member. The dashboard shows recent workouts over 7 or 30 days. Muscle activity, effort and calorie values are estimates.

## Homepage and member access

After the opening animation, visitors see the public homepage at `index.php`. It combines an introduction to camera tracking, three recorded 3D demonstrations, mode previews, timed sample routines and membership links. Samples use no camera, create no workout records and need no account. Both authentication links use the existing Fitness account forms. Signed-in users opening the root go directly to the dashboard.

The studio stays behind the member gate. Phone and coach invitations still use their dedicated routes. An unclaimed installation opens the existing setup wizard.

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
- **Appointments** accepts requests for 30-minute meetings with an administrator. All administrators share one calendar. Confirming a request checks for overlap. No external calendar is connected.
- **Admin → Inquiries** collects quotes, orders, appointment requests and messages. Filter or search, update the status, save private notes, set a follow-up date or open a reply in an email app. Email and reminders are not sent automatically.
- **My requests** shows status for submissions made while signed in. Guest messages stay in the inbox. Matching email alone never exposes them to an account.

## Build the installer

Use Python 3.10 or newer in the repository root.

```sh
python3 scripts/build.py --verify-r26
```

The script writes the 70 deployment files to `dist/site/` and one installer to `dist/VP3-Fitness-R26-Full-Install.zip`. Verification compares every file against the tested release in `tests/r26.sha256`. ZIP compression may differ between systems. Run the build without the verification flag to inspect a modified version. Retain the older manifests as references when preparing a new release.

## Test locally

The tests use PHP 8.1 or newer with OpenSSL, sessions and PDO SQLite, Node.js 20 or newer, Python 3.10 or newer and Chromium. Run these commands in a Python virtual environment.

```sh
python3 -m pip install playwright==1.57.0
python3 -m playwright install --with-deps chromium
bash scripts/test.sh
```

Set `PHP_BINARY` or `CHROMIUM_PATH` to select an existing executable. Tests start temporary loopback servers and use disposable accounts, simulated camera inputs and an isolated reporting recipient. No production credentials are needed. A physical camera and the live VP3 connection need separate testing.

## Deploy Fitness

1. Back up the current site and its private data.
2. Extract the installer ZIP directly into the HTTPS document root for `fitness.vp3.me`. Overwrite the application files, including `.htaccess`, `index.html` and `studio.html`. Check that `index.php`, `studio.php` and the entire `home/` folder are at the document root. Apache uses `DirectoryIndex index.php`. The small `index.html` redirect keeps old bookmarks working. Keep the source checkout and tests outside the web root.
3. On first install, open `install.php` and follow its PHP, MySQL or MariaDB and private directory checks. On an existing R25 installation keep the database, private directory and keys. The app adds three tables on first use for roles, the catalog and requests. The database user needs permission to create them. No manual SQL or reinstallation is needed.
4. As an admin open Members, Shop and Inquiries to initialize and verify the new tables. Assign staff roles and set pricing as needed.
5. Confirm the root opens the guest page when signed out and direct studio links lead to sign-in. Test a member workout, logout and browser Back.

The optional VP3 Cloud add-on is a separate installation for `vp3.me`. Fitness Admin → Connections provides the existing R23 companion and a smaller reporting update. Check shared Cloud files against the active VP3 version before replacing them. Enable the hosting connection, link the member identity and choose reporting permissions separately. This repository does not deploy or merge VP3 Cloud.

## Source layout

| Path | Purpose |
| --- | --- |
| `app/` | Dashboard, account APIs, installer, invitations and existing VP3 companion download |
| `app/home/` | Guest page behavior, styles, local fonts and licenses, photography and rendered demonstration loops |
| `studio/` | Editable studio template, PHP member gate and local pose runtime loader |
| `assets/` | 3D mesh and the approved public R24 demonstration video and pose data |
| `vendor/` | Local Three.js, MediaPipe runtime and pose model |
| `scripts/` | Assemble and verify the deployment package |
| `tests/` | Release manifests, PHP integration checks, browser flows and movement tests |

The approved workout guide and three rendered avatar demos are the only tracked exercise clips. Keep member recordings, private journals, database files, credentials and hosting settings out of Git. Third-party notices are retained in `studio/studio.html` and `studio/vision.js`.

## Review workflow

Review feature branches against `main` before merging. GitHub Actions builds and checks pull requests and archives the installer after the checks pass. The workflow cannot deploy to a live site.
