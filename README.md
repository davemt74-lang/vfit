# VP3 Fitness · R24

VP3 Fitness uses a camera or an invited phone to animate a 3D character, follow workouts and review movement. Training, Workout and Coach require a signed-in Fitness member. The dashboard shows recent workouts over 7 or 30 days. Muscle activity, effort and calorie values are estimates.

## Build the installer

Use Python 3.10 or newer in the repository root.

```sh
python3 scripts/build.py --verify-r24
```

The script writes the 39 deployment files to `dist/site/` and a flat installer to `dist/VP3-Fitness-R24-Full-Install.zip`. Verification compares every file against the tested release in `tests/r24.sha256`. ZIP compression may differ between systems. Run the build without the verification flag to inspect a modified version. Keep the R24 manifest as a reference and give later releases their own manifest.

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
2. Extract the installer ZIP directly into the HTTPS document root for `fitness.vp3.me`. Include `.htaccess`, replace the old `studio.html` and install `studio.php` together. Keep the source checkout and tests outside the web root.
3. On first install, open `install.php` and follow its PHP, MySQL or MariaDB and private directory checks. On an existing R23 installation retain the database and private directory.
4. Confirm signed-out direct links lead to sign-in. Test a member workout, logout and browser Back.

The optional VP3 Cloud add-on is a separate installation for `vp3.me`. Fitness Admin → Connections provides the existing R23 companion and a smaller reporting update. Check shared Cloud files against the active VP3 version before replacing them. Enable the hosting connection, link the member identity and choose reporting permissions separately. This repository does not deploy or merge VP3 Cloud.

## Source layout

| Path | Purpose |
| --- | --- |
| `app/` | Dashboard, account APIs, installer, invitations and existing VP3 companion download |
| `studio/` | Editable studio template, PHP member gate and local pose runtime loader |
| `assets/` | 3D mesh and the approved public R24 demonstration video and pose data |
| `vendor/` | Local Three.js, MediaPipe runtime and pose model |
| `scripts/` | Assemble and verify the deployment package |
| `tests/` | R24 release manifest, PHP integration checks, browser flows and movement tests |

The public demo is the only tracked workout clip. Keep member recordings, private journals, database files, credentials and hosting settings out of Git. Third-party notices are retained in `studio/studio.html` and `studio/vision.js`.

## Review workflow

Use `development` for the R24 import and review it against `main` as a draft. GitHub Actions builds and checks pull requests and archives the installer after the checks pass. The workflow cannot deploy to a live site.
