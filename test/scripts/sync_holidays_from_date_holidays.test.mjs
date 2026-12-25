// SPDX-FileCopyrightText: © opening_hours.js contributors
// SPDX-License-Identifier: LGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { parseRule } from '../../scripts/sync_holidays_from_date_holidays.mjs';

test('duration rules normalize across month and year boundaries', () => {
    assert.deepEqual(parseRule('12-28 P6D'), [
        { fixed_date: [12, 28] },
        { fixed_date: [12, 29] },
        { fixed_date: [12, 30] },
        { fixed_date: [12, 31] },
        { fixed_date: [1, 1] },
        { fixed_date: [1, 2] },
    ]);
});

test('Monday after May 27 uses its dedicated movable event', () => {
    assert.deepEqual(parseRule('monday after 05-27'), {
        variable_date: 'mondayAfter27May',
    });
});

test('sync script rejects unsupported command-line arguments', () => {
    const scriptPath = fileURLToPath(new URL('../../scripts/sync_holidays_from_date_holidays.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [scriptPath, 'not-an-option'], { encoding: 'utf8' });

    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Usage:/);
});
