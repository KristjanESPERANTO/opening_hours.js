#!/usr/bin/env bash
# SPDX-FileCopyrightText: opening_hours.js contributors
# SPDX-License-Identifier: LGPL-3.0-only

set -euo pipefail

repository_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
parser_spec="$(node -e "const spec = require('$repository_root/submodules/date-holidays/package.json').dependencies['date-holidays-parser']; process.stdout.write(spec.replace(/^[~^]/, ''))")"
validator_prefix="$(mktemp -d "${TMPDIR:-/tmp}/opening-hours-holiday-parser.XXXXXX")"
trap 'rm -rf "$validator_prefix"' EXIT

cd "$validator_prefix"
npm init -y >/dev/null
npm install \
  --ignore-scripts \
  --package-lock=false \
  --no-save \
  "date-holidays-parser@$parser_spec"

cd "$repository_root"
DATE_HOLIDAYS_PARSER_PREFIX="$validator_prefix" \
  node scripts/sync_holidays_from_date_holidays.mjs "$@"
