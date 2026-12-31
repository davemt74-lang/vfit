#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
php_bin="${PHP_BINARY:-php}"
export PHP_BINARY="$php_bin"
export PYTHONDONTWRITEBYTECODE=1
python3 scripts/build.py --verify-r27
for file in dist/site/*.php; do "$php_bin" -l "$file" >/dev/null; done
for file in dist/site/*.js dist/site/home/*.js; do node --check "$file"; done
node tests/statsTest.cjs
node tests/adaptiveTest.cjs
node tests/adaptivePlanTest.cjs
"$php_bin" tests/reporting.php
python3 tests/check_gates.py
python3 tests/check_access26.py
python3 tests/check_shop.py
python3 tests/check_schedule.py
python3 tests/check_clients.py
python3 tests/qa_homepage.py
python3 tests/qa_members.py
python3 tests/qa_roles.py
python3 tests/qa_business.py
python3 tests/qa_schedule.py
python3 tests/qa_studios.py
python3 tests/check_invites.py
