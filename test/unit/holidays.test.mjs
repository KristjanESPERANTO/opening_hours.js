// SPDX-FileCopyrightText: © opening_hours.js contributors
// SPDX-License-Identifier: LGPL-3.0-only

import test from 'node:test';
import assert from 'node:assert/strict';

import opening_hours from '../../build/opening_hours.esm.mjs';

function isPublicHoliday(countryCode, date, state) {
    const location = { address: { country_code: countryCode, ...(state ? { state } : {}) } };
    return new opening_hours('PH', location).getPublicHolidayContext(new Date(`${date}T12:00:00`)).isHoliday;
}

test('public holiday restrictions respect country subdivisions', () => {
    assert.equal(isPublicHoliday('ch', '2027-03-26', 'Tessin'), false);
    assert.equal(isPublicHoliday('ch', '2027-03-26', 'Zürich'), true);
    assert.equal(isPublicHoliday('ch', '2024-04-04', 'Glarus'), true);
    assert.equal(isPublicHoliday('ch', '2026-04-02', 'Glarus'), false);
    assert.equal(isPublicHoliday('ch', '2026-04-09', 'Glarus'), true);
    assert.equal(isPublicHoliday('ch', '2026-09-10', 'Genf'), true);
    assert.equal(isPublicHoliday('ch', '2026-09-10', 'Zürich'), false);
    assert.equal(isPublicHoliday('ch', '2026-09-21', 'Waadt'), true);
    assert.equal(isPublicHoliday('ch', '2026-09-21', 'Zürich'), false);
    assert.equal(isPublicHoliday('us', '2027-02-15', 'Guam'), false);
});

test('Norfolk Island King’s Birthday avoids the Bounty Day holiday', () => {
    assert.equal(isPublicHoliday('nf', '2024-06-17'), true);
    assert.equal(isPublicHoliday('nf', '2024-06-11'), false);
    assert.equal(isPublicHoliday('nf', '2026-06-15'), true);
});

test('regional holidays remain limited to their upstream scope', () => {
    assert.equal(isPublicHoliday('au', '2026-05-25', 'Australian Capital Territory'), false);
    assert.equal(isPublicHoliday('au', '2026-06-01', 'Australian Capital Territory'), true);
    assert.equal(isPublicHoliday('de', '2026-08-08', 'Bayern'), false);
    assert.equal(isPublicHoliday('br', '2026-05-24', 'Goiás'), false);
});

test('Nth weekday holidays apply only on their calculated date', () => {
    assert.equal(isPublicHoliday('br', '2026-03-06', 'Pernambuco'), true);
    assert.equal(isPublicHoliday('br', '2026-03-01', 'Pernambuco'), false);
    assert.equal(isPublicHoliday('us', '2026-11-27', 'Nevada'), true);
    assert.equal(isPublicHoliday('us', '2026-11-28', 'Nevada'), false);
    assert.equal(isPublicHoliday('us', '2026-11-27', 'West Virginia'), true);
});

test('Swiss fixed holidays can depend on weekdays', () => {
    assert.equal(isPublicHoliday('ch', '2023-01-02', 'Neuenburg'), true);
    assert.equal(isPublicHoliday('ch', '2024-01-02', 'Neuenburg'), false);
    assert.equal(isPublicHoliday('ch', '2022-12-26', 'Appenzell Ausserrhoden'), false);
    assert.equal(isPublicHoliday('ch', '2023-12-26', 'Appenzell Ausserrhoden'), true);
});

test('state-specific substitute rules are retained', () => {
    assert.equal(isPublicHoliday('es', '2022-05-02', 'Andalucía'), true);
    assert.equal(isPublicHoliday('es', '2022-05-02', 'Galicia'), false);
});

test('Spanish national holidays remain available without a known state', () => {
    for (const date of ['2026-05-01', '2026-08-15', '2026-11-01', '2026-12-06']) {
        assert.equal(isPublicHoliday('es', date), true, date);
        assert.equal(isPublicHoliday('es', date, 'Catalunya'), true, date);
    }

    assert.equal(isPublicHoliday('es', '2026-11-02', 'Andalucía'), true);
    assert.equal(isPublicHoliday('es', '2026-11-02', 'Cataluña'), false);
    assert.equal(isPublicHoliday('es', '2026-12-07', 'Andalucía'), true);
    assert.equal(isPublicHoliday('es', '2026-12-07', 'Cataluña'), false);
});

test('UK national holidays remain available while substitutes stay regional', () => {
    assert.equal(isPublicHoliday('gb', '2027-01-01'), true);
    assert.equal(isPublicHoliday('gb', '2027-01-01', 'Unknown'), true);
    assert.equal(isPublicHoliday('gb', '2027-01-04', 'Scotland'), true);
    assert.equal(isPublicHoliday('gb', '2027-01-04', 'England'), false);
});

test('Albanian Islamic holidays are expanded within the forecast window', () => {
    for (const date of ['2026-03-20', '2027-03-09', '2028-02-26', '2029-02-14',
        '2026-05-27', '2027-05-16', '2028-05-05', '2029-04-24']) {
        assert.equal(isPublicHoliday('al', date), true, date);
    }
    assert.equal(isPublicHoliday('al', '2026-03-19'), false);
    assert.equal(isPublicHoliday('al', '2026-05-26'), false);
    assert.equal(isPublicHoliday('al', '2030-03-10'), false);
});

test('Moroccan Islamic holidays retain source exceptions', () => {
    for (const date of [
        '2026-03-20', '2027-03-09', '2028-02-26', '2029-02-14',
        '2026-05-27', '2027-05-16', '2028-05-05', '2029-04-24',
        '2026-06-17', '2027-06-06', '2028-05-25', '2029-05-14',
        '2026-08-25', '2027-08-14', '2028-08-03', '2029-07-24',
    ]) {
        assert.equal(isPublicHoliday('ma', date), true, date);
    }
    assert.equal(isPublicHoliday('ma', '2026-06-16'), false);
});

test('Turkish Islamic holidays expand only fully covered days', () => {
    for (const date of [
        '2026-03-20', '2026-03-21', '2026-03-22',
        '2026-05-27', '2026-05-28', '2026-05-29', '2026-05-30',
        '2027-03-09', '2027-03-10', '2027-03-11',
        '2027-05-16', '2027-05-17', '2027-05-18', '2027-05-19',
    ]) {
        assert.equal(isPublicHoliday('tr', date), true, date);
    }
    assert.equal(isPublicHoliday('tr', '2026-03-19'), false);
    assert.equal(isPublicHoliday('tr', '2026-03-23'), false);
    assert.equal(isPublicHoliday('tr', '2026-05-26'), false);
    assert.equal(isPublicHoliday('tr', '2026-05-31'), false);
    assert.equal(isPublicHoliday('tr', '2026-10-28'), false);
    assert.equal(isPublicHoliday('tr', '2026-10-29'), true);
});

test('Côte d’Ivoire Islamic and following-day holidays are retained', () => {
    for (const date of ['2026-03-16', '2026-03-20', '2026-05-27', '2026-08-25']) {
        assert.equal(isPublicHoliday('ci', date), true, date);
    }
    for (const date of ['2022-05-02', '2022-08-08', '2022-12-26']) {
        assert.equal(isPublicHoliday('ci', date), true, date);
    }
    assert.equal(isPublicHoliday('ci', '2026-05-04'), false);
    assert.equal(isPublicHoliday('ci', '2026-08-08'), false);
    assert.equal(isPublicHoliday('ci', '2026-12-26'), false);
});

test('South Korean lunisolar holidays include substitute days', () => {
    for (const date of [
        '2026-02-16', '2026-02-17', '2026-02-18', '2026-05-24', '2026-05-25',
        '2026-09-24', '2026-09-25', '2026-09-26',
        '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
        '2028-10-02', '2028-10-03', '2028-10-04', '2028-10-05',
        '2029-09-21', '2029-09-22', '2029-09-23', '2029-09-24',
    ]) {
        assert.equal(isPublicHoliday('kr', date), true, date);
    }
    assert.equal(isPublicHoliday('kr', '2026-02-15'), false);
    assert.equal(isPublicHoliday('kr', '2026-09-23'), false);
    assert.equal(isPublicHoliday('kr', '2026-09-27'), false);
});

test('Montenegro combines orthodox, Islamic, and Hebrew holidays', () => {
    for (const date of [
        '2026-01-06', '2026-01-07', '2026-01-08',
        '2026-03-20', '2026-03-21', '2026-03-22',
        '2026-04-02', '2026-04-03',
        '2026-05-27', '2026-05-28', '2026-05-29',
        '2026-09-21', '2026-09-22',
        '2027-03-09', '2028-02-26', '2029-02-14',
        '2027-04-22', '2028-04-11', '2029-03-31',
        '2027-10-11', '2028-09-30', '2029-09-19',
    ]) {
        assert.equal(isPublicHoliday('me', date), true, date);
    }
    assert.equal(isPublicHoliday('me', '2026-03-19'), false);
    assert.equal(isPublicHoliday('me', '2026-05-30'), false);
    assert.equal(isPublicHoliday('me', '2026-09-23'), false);
});

test('China expands lunar and solar-term holidays', () => {
    for (const date of [
        '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
        '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08',
        '2028-01-25', '2028-01-26', '2028-01-27', '2028-01-28',
        '2029-02-12', '2029-02-13', '2029-02-14', '2029-02-15',
        '2026-04-05', '2027-04-05', '2028-04-04', '2029-04-04',
        '2026-06-19', '2027-06-09', '2028-05-28', '2029-06-16',
        '2026-09-25', '2027-09-15', '2028-10-03', '2029-09-22',
    ]) {
        assert.equal(isPublicHoliday('cn', date), true, date);
    }
    assert.equal(isPublicHoliday('cn', '2026-02-15'), false);
    assert.equal(isPublicHoliday('cn', '2026-02-20'), false);
    assert.equal(isPublicHoliday('cn', '2026-03-28'), false);
    assert.equal(isPublicHoliday('cn', '2026-03-28', '西藏自治区'), true);
});

test('Vietnam expands Tết and Hung Kings holidays', () => {
    for (const date of [
        '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20',
        '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
        '2028-01-25', '2028-01-26', '2028-01-27', '2028-01-28', '2028-01-29',
        '2029-02-12', '2029-02-13', '2029-02-14', '2029-02-15', '2029-02-16',
        '2026-04-26', '2027-04-16', '2028-04-04', '2029-04-23',
    ]) {
        assert.equal(isPublicHoliday('vn', date), true, date);
    }
    assert.equal(isPublicHoliday('vn', '2026-02-15'), false);
    assert.equal(isPublicHoliday('vn', '2026-02-21'), false);
});

test('Iceland starts summer on the Thursday after April 18', () => {
    for (const date of ['2026-04-23', '2027-04-22', '2028-04-20', '2029-04-19']) {
        assert.equal(isPublicHoliday('is', date), true, date);
    }
    assert.equal(isPublicHoliday('is', '2026-04-18'), false);
    assert.equal(isPublicHoliday('is', '2026-04-22'), false);
    assert.equal(isPublicHoliday('is', '2026-12-24'), false);
    assert.equal(isPublicHoliday('is', '2026-12-31'), false);
});

test('Pakistan expands multi-day Islamic holidays', () => {
    for (const date of [
        '2026-03-21', '2026-03-22', '2026-03-23',
        '2026-05-27', '2026-05-28', '2026-05-29',
        '2026-06-24', '2026-06-25', '2026-08-25',
        '2027-03-09', '2027-05-16', '2027-06-14', '2027-08-14',
        '2028-02-26', '2028-05-05', '2028-06-02', '2028-08-03',
        '2029-02-14', '2029-04-24', '2029-05-22', '2029-07-24',
    ]) {
        assert.equal(isPublicHoliday('pk', date), true, date);
    }
    assert.equal(isPublicHoliday('pk', '2026-03-20'), false);
    assert.equal(isPublicHoliday('pk', '2026-05-30'), false);
});

test('Singapore includes Chinese, Islamic, Vesak, and Deepavali holidays', () => {
    for (const date of [
        '2026-02-17', '2026-02-18', '2027-02-06', '2027-02-07', '2027-02-08',
        '2026-03-21', '2027-03-10', '2028-02-27', '2028-02-28', '2029-02-14',
        '2026-05-27', '2027-05-17', '2028-05-05', '2029-04-24',
        '2026-05-31', '2026-06-01', '2027-05-20', '2028-05-09', '2029-05-27', '2029-05-28',
        '2026-11-08', '2026-11-09', '2027-10-28', '2028-10-17', '2029-11-05',
    ]) {
        assert.equal(isPublicHoliday('sg', date), true, date);
    }
});

test('United Kingdom regions retain distinct bank holidays', () => {
    assert.equal(isPublicHoliday('gb', '2026-04-03'), true);
    assert.equal(isPublicHoliday('gb', '2026-07-13'), false);
    assert.equal(isPublicHoliday('gb', '2022-01-03', 'Scotland'), true);
    assert.equal(isPublicHoliday('gb', '2022-01-04', 'Scotland'), true);
    assert.equal(isPublicHoliday('gb', '2022-01-04', 'England'), false);
    assert.equal(isPublicHoliday('gb', '2026-07-13', 'Northern Ireland'), true);
    assert.equal(isPublicHoliday('gb', '2026-07-13', 'England'), false);
    assert.equal(isPublicHoliday('gb', '2026-08-03', 'Scotland'), true);
    assert.equal(isPublicHoliday('gb', '2026-08-03', 'England'), false);
    assert.equal(isPublicHoliday('gb', '2026-08-31', 'England'), true);
    assert.equal(isPublicHoliday('gb', '2026-08-31', 'Scotland'), false);
    assert.equal(isPublicHoliday('gb', '2026-06-15', 'Scotland'), true);
    assert.equal(isPublicHoliday('gb', '2026-06-15', 'England'), false);
});

test('orthodox Easter retains its additive substitute day', () => {
    assert.equal(isPublicHoliday('ua', '2027-05-02'), true);
    assert.equal(isPublicHoliday('ua', '2027-05-03'), true);
});

test('US general election only applies in even years', () => {
    assert.equal(isPublicHoliday('us', '2025-11-04', 'Delaware'), false);
    assert.equal(isPublicHoliday('us', '2026-11-03', 'Delaware'), true);
});
