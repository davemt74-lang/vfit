"""Load and run the shipped MediaPipe files using only the local site."""
from check_gates import fixture, site_dir
from qa_members import browser


def check(src):
    with fixture(src) as (_, port), browser() as (ctx, errors):
        page = ctx.new_page()
        base = f'http://127.0.0.1:{port}'
        responses = {}
        page.on('response', lambda r: responses.update({r.url: r.status}))
        page.goto(base + '/index.php')
        page.add_script_tag(url=base + '/vp3-vision-r14.js')
        people = page.evaluate("""async () => {
            const detector = await window.createCaptureDetector();
            try {
                const frame = document.createElement("canvas");
                frame.width = 320;
                frame.height = 240;
                frame.getContext("2d").fillRect(0, 0, 320, 240);
                return detector.detectForVideo(frame, 1).landmarks.length;
            } finally { detector.close() }
        }""")
        assert people == 0 and not errors, (people, errors)
        for name in ("vision_bundle.js", "vision_wasm_internal.js",
                     "vision_wasm_internal.wasm", "pose_landmarker_lite.task"):
            assert responses.get(base + '/vision/' + name) == 200, name
        print("PASS real MediaPipe inference on a blank frame with four local runtime files")


if __name__ == '__main__':
    check(site_dir())
