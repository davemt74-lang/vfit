"""Assemble the member-gated studio, local pose runtime and R33.1 installer."""
import base64
import hashlib
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
SITE = DIST / "site"
ARCHIVE = DIST / "VP3-Fitness-R33.1-Full-Install.zip"
# Keep release file order and time stable. Compression can differ between zlib versions.
STAMP = (2027, 1, 2, 7, 0, 0)
FILES = """index.php index.html studio.html dashboard.css dashboard.js fitness-account.js fitness-learning32.php calibration32.js rooms32.js ai-panel.css ai-panel.js
fitness-api.php fitness-auth.php fitness-vp3.php fitness-cloud.php fitness-journal.php fitness-partners30.php partners30.js partners30.css vp3-scene30.js interactions30.js motion-lab31.js pair-input31.js pair-studio30.js pair-studio30.css fitness-admin.php
fitness-ai.php fitness-reports.php vp3-bridge.php .htaccess coach.html vp3-splash-r12.png vp3-motion.php
vp3-vision-r14.js fitness-body.php body15.css body15.js progress15.js capture15.js capture15.css fitness-phone.php
phone.html peer17.js phone17.js phone-motion.js fitness-storage.php fitness-installer.php fitness-schema.php
install.php install.css install.js studio.php fitness-shop.php store.css store.js business.css business.js
fitness-schedule.php fitness-clients.php booking.js booking.css calendar.js calendar.css
food-staples.js food.js food.css fitness-food.php fitness-food-ai.php fitness-diary29.php fitness-nutrition29.php meal-storage29.js food-editor29.js meal-plan29.js meal-plan29.css nutrition29.js nutrition29.css nutrition-share29.js meal-worker29.js meal-offline29.html meal-offline29.js home/media/food.webp
manifest.php app-icon.php fitness-pwa.php fitness-push.php fitness-reminders.php pwa.js pwa.css quick-add.js quick-add.css home/pwa/icon-180.png home/pwa/icon-192.png home/pwa/icon-512.png
home/landing.js home/landing.css home/media/motion.webp home/media/workouts.webp""".split()
for clip in ("bicycle", "chair", "free"):
    FILES.extend(f"home/media/{clip}{suffix}" for suffix in (".jpg", ".mp4", "-mobile.mp4", ".webm"))
FILES.extend("home/type/" + name for name in (
    "DMMono_400Regular.ttf", "DMSans_400Regular.ttf", "DMSans_700Bold.ttf",
    "Archivo.ttf", "Impact.ttf", "dm-mono-OFL.txt", "dm-sans-OFL.txt",
    "archivo-OFL.txt", "barlow-condensed-OFL.txt"))



# Use ordinary files for the unmodified pose model and runtime. The JS module
# uses .js so the same MIME type works on shared hosting and the PHP test server.
VISION = {
    "vision/vision_bundle.js": "vision_bundle.mjs",
    "vision/vision_wasm_internal.js": "vision_wasm_internal.js",
    "vision/vision_wasm_internal.wasm": "vision_wasm_internal.wasm",
    "vision/hand_landmarker.task": "hand_landmarker.task",
    "vision/model-notice.txt": "model-notice.txt",
    "vision/model-license.txt": "model-license.txt",
    "vision/pose_landmarker_lite.task": "pose_landmarker_lite.task",
}
FILES.extend(["studio-view.php", *VISION])


def read(name):
    return (ROOT / name).read_bytes()


def inject(data, key, value):
    tag = b"@@" + key.encode() + b"@@"
    if data.count(tag) != 1:
        raise ValueError(f"Expected exactly one {key} marker")
    return data.replace(tag, value)


def studio():
    pose = read("assets/guide/pose.json").removesuffix(b"\n")
    pose = inject(pose, "GUIDE_VIDEO", base64.b64encode(read("assets/guide/demo.webm")))
    html = read("studio/studio.html")
    html = inject(html, "THREE", read("vendor/three.min.js").removesuffix(b"\n"))
    html = inject(html, "BODY", read("assets/body.json").removesuffix(b"\n"))
    html = inject(html, "GUIDE_DATA", pose)
    # Never let injected template data introduce PHP into the view.
    if b"<?" in html or not html.startswith(b"<!doctype html>"):
        raise ValueError("Invalid studio template")
    guard = read("studio/view.php")
    if not guard.endswith(b"?>\n"):
        raise ValueError("Invalid studio view boundary")
    return guard + html


def build():
    SITE.mkdir(parents=True, exist_ok=True)
    if {p.relative_to(SITE).as_posix() for p in SITE.rglob("*") if p.is_file()} - set(FILES):
        raise ValueError("Unrecognized files in dist/site. Build into an empty directory.")
    generated = {
        "studio.php": read("studio/gate.php"),
        "studio-view.php": studio(),
        "vp3-vision-r14.js": read("studio/vision.js"),
        **{target: read("vendor/vision/" + src) for target, src in VISION.items()},
    }
    expected = {}
    for line in read("tests/r33.1.sha256").decode().splitlines():
        digest, name = line.split()
        expected[name] = digest
    if set(expected) != set(FILES) or len(set(FILES)) != len(FILES):
        raise ValueError("Invalid R33.1 deployment manifest")
    for name in FILES:
        data = generated[name] if name in generated else read("app/" + name)
        (SITE / name).parent.mkdir(parents=True, exist_ok=True)
        (SITE / name).write_bytes(data)
    installer = (SITE / "fitness-installer.php").read_text()
    if "'" + " ".join(FILES) + "'" not in installer:
        raise ValueError("Installer and build file lists disagree")
    # Retain a tombstone so an in-place upgrade clears the old R23 downloads.
    retired = (SITE / "vp3-bridge.php").read_bytes()
    if len(retired) > 512 or b"http_response_code(410)" not in retired:
        raise ValueError("The retired Cloud download must stay empty")
    with ZipFile(ARCHIVE, "w") as z:
        for name in FILES:
            info = ZipInfo(name, STAMP)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, (SITE / name).read_bytes(), ZIP_DEFLATED, compresslevel=6)
    with ZipFile(ARCHIVE) as z:
        if z.testzip() or z.namelist() != FILES:
            raise ValueError("Invalid deployment archive")
        different = [name for name in FILES if hashlib.sha256(z.read(name)).hexdigest() != expected[name]]
        if different and "--verify-r33-1" in sys.argv:
            raise ValueError("Changes from the tested R33.1 release: " + ", ".join(different))
    print(f"Built {ARCHIVE.name} with {len(FILES)} files. Differences from R33.1: {len(different)}")
    print(hashlib.sha256(ARCHIVE.read_bytes()).hexdigest(), ARCHIVE.name)


if __name__ == "__main__":
    build()
