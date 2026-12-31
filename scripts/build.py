"""Assemble the member-gated studio, local pose runtime and R27 installer."""
import base64
import hashlib
import io
from pathlib import Path
import re
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
SITE = DIST / "site"
ARCHIVE = DIST / "VP3-Fitness-R27-Full-Install.zip"
# Keep release file order and time stable. Compression can differ between zlib versions.
STAMP = (2026, 12, 31, 16, 40, 0)
FILES = """index.php index.html studio.html dashboard.css dashboard.js fitness-account.js ai-panel.css ai-panel.js
fitness-api.php fitness-auth.php fitness-vp3.php fitness-cloud.php fitness-journal.php fitness-admin.php
fitness-ai.php fitness-reports.php vp3-bridge.php .htaccess coach.html vp3-splash-r12.png vp3-motion.php
vp3-vision-r14.js fitness-body.php body15.css body15.js progress15.js capture15.js capture15.css fitness-phone.php
phone.html peer17.js phone17.js phone-motion.js fitness-storage.php fitness-installer.php fitness-schema.php
install.php install.css install.js studio.php fitness-shop.php store.css store.js business.css business.js
fitness-schedule.php fitness-clients.php booking.js booking.css calendar.js calendar.css
home/landing.js home/landing.css home/media/motion.webp home/media/workouts.webp""".split()
for clip in ("bicycle", "chair", "free"):
    FILES.extend(f"home/media/{clip}{suffix}" for suffix in (".jpg", ".mp4", "-mobile.mp4", ".webm"))
FILES.extend("home/type/" + name for name in (
    "DMMono_400Regular.ttf", "DMSans_400Regular.ttf", "DMSans_700Bold.ttf",
    "Archivo.ttf", "Impact.ttf", "dm-mono-OFL.txt", "dm-sans-OFL.txt",
    "archivo-OFL.txt", "barlow-condensed-OFL.txt"))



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
    gate = read("studio/gate.php")
    if not gate.endswith(b"__halt_compiler();\n"):
        raise ValueError("Missing studio stream boundary")
    return gate + base64.b64encode(html)


def vision():
    source = read("studio/vision.js")
    for name in ("vision_bundle.mjs", "vision_wasm_internal.js", "vision_wasm_internal.wasm",
                 "pose_landmarker_lite.task"):
        source = inject(source, name, base64.b64encode(read("vendor/vision/" + name)))
    return source


def verify_companions(bridge):
    # The two R23 VP3 add-ons stay embedded in the admin download. Test them
    # outside the web root so the hosted member application stays separate.
    files = {}
    for func, count in (("fitness_registration_source", 35), ("fitness_report_update23", 3)):
        match = re.search(rb"function " + func.encode() + rb"\(\):string \{return '([A-Za-z0-9+/=]+)'", bridge)
        if not match:
            raise ValueError("Missing VP3 download " + func)
        with ZipFile(io.BytesIO(base64.b64decode(match[1], validate=True))) as z:
            if z.testzip() or len(z.namelist()) != count or len(set(z.namelist())) != count:
                raise ValueError("Invalid VP3 companion")
            for name in z.namelist():
                if not re.fullmatch(r"(?:(?:api|includes)/)?[A-Za-z0-9_-]+\.(?:js|php)", name):
                    raise ValueError("Unexpected VP3 companion path")
                if count == 3 and files.get(name) != z.read(name):
                    raise ValueError("Update and companion disagree on " + name)
                files[name] = z.read(name)
    for name, data in files.items():
        path = DIST / "companion" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def build():
    SITE.mkdir(parents=True, exist_ok=True)
    if {p.relative_to(SITE).as_posix() for p in SITE.rglob("*") if p.is_file()} - set(FILES):
        raise ValueError("Unrecognized files in dist/site. Build into an empty directory.")
    generated = {"studio.php": studio, "vp3-vision-r14.js": vision}
    expected = {}
    for line in read("tests/r27.sha256").decode().splitlines():
        digest, name = line.split()
        expected[name] = digest
    if set(expected) != set(FILES) or len(set(FILES)) != len(FILES):
        raise ValueError("Invalid R27 deployment manifest")
    for name in FILES:
        data = generated[name]() if name in generated else read("app/" + name)
        (SITE / name).parent.mkdir(parents=True, exist_ok=True)
        (SITE / name).write_bytes(data)
    verify_companions((SITE / "vp3-bridge.php").read_bytes())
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
        if different and "--verify-r27" in sys.argv:
            raise ValueError("Changes from the tested R27 release: " + ", ".join(different))
    print(f"Built {ARCHIVE.name} with {len(FILES)} files. Differences from R27: {len(different)}")
    print(hashlib.sha256(ARCHIVE.read_bytes()).hexdigest(), ARCHIVE.name)


if __name__ == "__main__":
    build()
