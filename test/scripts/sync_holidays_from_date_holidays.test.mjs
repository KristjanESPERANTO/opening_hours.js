// SPDX-FileCopyrightText: © opening_hours.js contributors
// SPDX-License-Identifier: LGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { isRuleActiveInYear, parseRule } from '../../scripts/sync_holidays_from_date_holidays.mjs';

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

test('Iceland summer start accepts the upstream 04-19 rule', () => {
    assert.deepEqual(parseRule('thursday after 04-19'), {
        variable_date: 'thursdayAfter18April',
    });
});

test('active ranges are evaluated at the reference date', () => {
    assert.equal(isRuleActiveInYear({ active: [{ from: '2028-01-01' }] }, '2027-01-02'), false);
    assert.equal(isRuleActiveInYear({ active: [{ from: '2027-01-01' }] }, '2027-01-02'), true);
    assert.equal(isRuleActiveInYear({ active: [{ to: '2026-12-31' }] }, '2027-01-02'), false);
    assert.equal(isRuleActiveInYear({ active: [{ from: 2027, to: 2028 }] }, '2027-06-01'), true);
    assert.equal(isRuleActiveInYear({ active: [2028] }, '2027-06-01'), false);
});

test('exact date durations expand one-off multi-day holidays', () => {
    assert.deepEqual(parseRule('2026-12-31 P3D'), [
        { fixed_date: [12, 31], year: 2026 },
        { fixed_date: [1, 1], year: 2027 },
        { fixed_date: [1, 2], year: 2027 },
    ]);
});

test('periodic rules retain the previous forecast year', () => {
    const scriptPath = fileURLToPath(new URL('../../scripts/sync_holidays_from_date_holidays.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [
        '--input-type=module',
        '--eval',
        `import(${JSON.stringify(`file://${scriptPath}`)}).then(({ parseRule }) => console.log(JSON.stringify(parseRule('10-01 every 2 years since 2026'))))`,
    ], {
        encoding: 'utf8',
        env: { ...process.env, HOLIDAY_REFERENCE_DATE: '2027-01-01' },
    });

    assert.ifError(result.error);
    assert.equal(result.status, 0);
    assert.deepEqual(JSON.parse(result.stdout), [
        { fixed_date: [10, 1], year: 2026 },
        { fixed_date: [10, 1], year: 2028 },
    ]);
});

test('sync script rejects unsupported command-line arguments', () => {
    const scriptPath = fileURLToPath(new URL('../../scripts/sync_holidays_from_date_holidays.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [scriptPath, 'not-an-option'], { encoding: 'utf8' });

    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Usage:/);
});
