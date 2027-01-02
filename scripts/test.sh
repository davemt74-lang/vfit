#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
php_bin="${PHP_BINARY:-php}"
export PHP_BINARY="$php_bin"
export PYTHONDONTWRITEBYTECODE=1
python3 scripts/build.py --verify-r33
for file in dist/site/*.php; do "$php_bin" -l "$file" >/dev/null; done
for file in dist/site/*.js dist/site/home/*.js; do node --check "$file"; done
node tests/statsTest.cjs
node tests/records28.cjs
node tests/food_editor29.cjs
node tests/nutrition29.cjs
node tests/capture28.cjs dist/site
node tests/adaptiveTest.cjs
node tests/adaptivePlanTest.cjs
# Test the exact packaged Fitness application with the real VP3 Cloud handlers.
cloud="${VP3_CLOUD_ROOT:-$PWD/../cloud}"
if [[ ! -f "$cloud/tests/fitness-connect-http.py" ]]; then
    echo 'Set VP3_CLOUD_ROOT to a checkout of VP3 Cloud with Fitness support' >&2
    exit 1
fi
node tests/scene30.cjs dist/site "$cloud"
node tests/scene31.cjs dist/site "$cloud"
node tests/interaction31.cjs dist/site
python3 tests/score31.py
node tests/rooms32.cjs dist/site
node tests/calibration32.cjs dist/site
"$php_bin" tests/calibration32.php dist/site
node tests/scene32.cjs dist/site "$cloud"
node tests/interaction32.cjs dist/site
node tests/learning32.cjs dist/site
python3 tests/check_learning32.py dist/site
"$php_bin" tests/reporting.php dist/site "$cloud"
fixture=$(mktemp -d)
trap 'rm -rf -- "$fixture"' EXIT
python3 -m zipfile -e dist/VP3-Fitness-R33-Full-Install.zip "$fixture/app"
cp -R tests "$fixture/tests"
"$php_bin" tests/nutrition29.php dist/site "$cloud"
python3 "$cloud/tests/fitness-connect-http.py" "$fixture" --meals --nutrition
python3 tests/check_pwa_config.py "$fixture/app"
node tests/pwa_worker33.cjs "$fixture/app"
python3 tests/qa_pwa.py "$fixture/app"
python3 tests/qa_food_editor29.py "$fixture/app"
python3 tests/qa_nutrition29.py "$fixture/app"
python3 tests/qa_meals29.py "$fixture/app"
python3 tests/check_gates.py
python3 tests/check_access26.py
python3 tests/check_shop.py
python3 tests/check_schedule.py
python3 tests/check_clients.py
python3 tests/qa_homepage.py
python3 tests/qa_members.py
python3 tests/qa_progress28.py
python3 tests/qa_restart28.py
python3 tests/qa_calibration32.py "$fixture/app"
python3 tests/qa_capture28.py dist/site
python3 tests/qa_phones31.py dist/site
python3 tests/qa_scene30.py dist/site
python3 tests/check_partners30.py
python3 tests/qa_partners30.py
python3 tests/qa_roles.py
python3 tests/qa_business.py
python3 tests/qa_schedule.py
python3 tests/qa_studios.py
python3 tests/qa_vision.py
python3 tests/check_invites.py
