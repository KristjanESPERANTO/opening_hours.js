#!/usr/bin/env node
/* Info, license and author {{{
 * SPDX-FileCopyrightText: © 2015 Robin Schneider <ypid@riseup.net>
 * SPDX-License-Identifier: AGPL-3.0-only
 * @license AGPLv3 <https://www.gnu.org/licenses/agpl-3.0.html>
 * @author Copyright (C) 2015 Robin Schneider <ypid@riseup.net>
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as
 * published by the Free Software Foundation, version 3 of the
 * License.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 *
 *
 * Additional features:
 *   * Can log all values and if they could be evaluated or not to a log file
 *   to compare versions.  Just `touch real_test.opening_hours.log` to generate
 *   this for the tag opening_hours.
 *
 *   * Can write out statistics to compare the number of values and how many
 *   could be parsed.  Just `touch real_test.opening_hours.stats.csv` to
 *   generate this for the tag opening_hours.
 *
 *   * You can restrict the tags which should be parsed. Just specify them as
 *   parameter.
 * }}}
 */

/* Required modules {{{ */
import OpeningHours from 'opening_hours';
import packageJson from '../package.json' with { type: 'json' };
import { resolveOsmTagDefault } from '../src/osm-tag-defaults.mjs';
import fs from 'node:fs';
import { styleText } from 'node:util';
/* }}} */

/** @typedef {{ manuallyIgnored?: string[] }} TagOptions */
/** @typedef {{ key: string, exportFormat: 'overpass' | 'taginfo', value?: string, timestamp?: string | Date }} ExportInfo */
/** @typedef {{ value: string, count: number }} TagValueCount */
/** @typedef {{ data: TagValueCount[] }} TagData */
/** @typedef {{ elements: Array<{ tags?: Record<string, string> }> }} OverpassResponse */
/** @typedef {{ openingHours: import('opening_hours').opening_hours, warnings: number, prettifiedValue: string }} ParsedValue */
/** @typedef {{ total: number, totalDifferent: number, success: number, successDifferent: number, warnings: number, warningsDifferent: number, notPretty: number, notPrettyDifferent: number, logfileOutput: string, punchcardData: number[][] }} ParseResult */

const relatedTagsFile = new URL('./related_tags.txt', import.meta.url);
const nominatimTestJson = {'place_id':'44651229','licence':'Data \u00a9 OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright','osm_type':'way','osm_id':'36248375','lat':'49.5400039','lon':'9.7937133','display_name':'K 2847, Lauda-K\u00f6nigshofen, Main-Tauber-Kreis, Regierungsbezirk Stuttgart, Baden-W\u00fcrttemberg, Germany, European Union','address':{'road':'K 2847','city':'Lauda-K\u00f6nigshofen','county':'Main-Tauber-Kreis','state_district':'Regierungsbezirk Stuttgart','state':'Baden-W\u00fcrttemberg','country':'Germany','country_code':'de','continent':'European Union'}};

/**
 * @param {unknown} value - Value to check.
 * @returns {value is Record<string, unknown>} Whether the value is a non-array object.
 */
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value - Value to check.
 * @returns {value is TagData} Whether the value contains valid tag counts.
 */
function isTagData(value) {
    return isRecord(value)
        && Array.isArray(value.data)
        && value.data.every(item => isRecord(item)
            && typeof item.value === 'string'
            && typeof item.count === 'number');
}

/**
 * @param {unknown} value - Value to check.
 * @returns {value is OverpassResponse} Whether the value is a valid Overpass response.
 */
function isOverpassResponse(value) {
    return isRecord(value)
        && Array.isArray(value.elements)
        && value.elements.every(element => {
            if (!isRecord(element)) {
                return false;
            }
            const tags = element.tags;
            return tags === undefined
                || (isRecord(tags) && Object.values(tags).every(tag => typeof tag === 'string'));
        });
}

/* Add as much tests (for different tags) as you like. Just make sure that the
 * export is present by adding it as dependence to the related_tags.txt file.
 * Tests will not be executed in order listed there due to non-blocking aspect
 * of JS and node.js.
 */

/* Configuration {{{ */

// Text style helpers using built-in util.styleText (Node >= 20.12)
const consoleStyles = {
    /** @type {(text: string) => string} */
    warning: text => styleText(['yellow', 'bold'], text),
    /** @type {(text: string) => string} */
    tag: text => styleText(['blue', 'bold'], text),
};

/* Also used by opening_hours_map/opening_hours_map.html */
/** @type {Partial<Record<string, TagOptions>>} */
const testConfig = {
    'smoking_hours': {
        manuallyIgnored: [ 'yes' ],
    },
    'service_times': {
        manuallyIgnored: [ 'automatic' ],
    },
    'fee': {
        manuallyIgnored: [ 'yes', 'no', 'interval', 'unknown' ],
    },
    'lit': {
        manuallyIgnored: [ 'interval', 'limited' ],
    },
}

/*
 * Difference when ignoring values and when not ignoring values based on:
 * exportISO3166-2DE-HB2015-02-21T00:00:00.json
 *
 * fee:
 * not ignoring 2018-02-21T00:00:00.000Z, 568, 12, 9, 3, 0, 0, 2, 5
 * ignoring     2018-02-21T00:00:00.000Z, 115, 9, 9, 3, 0, 0, 2, 5
 *
 * lit:
 * not ignoring 2018-02-21T00:00:00.000Z, 6852, 2, 0, 0, 0, 0, 0, 0
 * ignoring     2018-02-21T00:00:00.000Z, 0, 0, 0, 0, 0, 0, 0, 0
 *
 * opening_hours:
 * not ignoring 2018-02-21T00:00:00.000Z, 1994, 1388, 1987, 1381, 5, 5, 965, 1539
 * ignoring     2018-02-21T00:00:00.000Z, 1994, 1388, 1987, 1381, 5, 5, 965, 1539
 */

/* }}} */

/* Parameter handling {{{ */
import yargs from 'yargs/yargs';
import { hideBin } from 'yargs/helpers';

const cli = yargs(hideBin(process.argv))
    .usage('Usage: $0 export*.json [export*.json]')
    .version(packageJson.version)
    .option('verbose', { alias: 'v', type: 'boolean' })
    .option('debug', { alias: 'd', type: 'boolean' })
    .option('punchcard', { alias: 'p', type: 'boolean' })
    .option('ignore-manual-values', { alias: 'I', type: 'boolean' })
    .option('ignore-bad-oh-values', { alias: 'i', type: 'boolean' })
    .option('map-bad-oh-values', { alias: 'm', type: 'boolean' })
    .option('zero-fill', { type: 'boolean', default: true })
    .describe('v', 'Verbose output, including all failed values')
    .describe('d', 'Debug output')
    .describe('p', 'Generate a CSV file containing a overview of the following week showing how many facilities will be open for each hour of the week.')
    .describe('I', 'Ignore all bad values which are defined manually like the value "fixme". Does not include --ignore-bad-oh-values.')
    .describe('i', 'Ignore values which are not covered by the specification for opening_hours but might be used like "on" for the "lit" tag.'
        + ' The default is to not ignore any which will result in those values not being parsed as correct values.')
    .describe('m', 'Map values which would get ignored by the --ignore-bad-oh-values option to there meaning in the opening_hours syntax.'
        + ' For example, map "yes" to "sunset-sunrise open "specified as yes"".')
    .describe('zero-fill', 'Overpass exports only: write statistics with zero values for related tags without any data,'
        + ' so that every region has the same set of statistics files. Use --no-zero-fill if the query only covered some tags.')
    .help('help', 'Display the usage')
    .alias('help', 'h');

const argv = cli.parseSync();

if (argv._.length === 0) {
    cli.showHelp();
    process.exit(0);
}
/* }}} */

/**
 * Test framework {{{
 */
class OpeningHoursTest {
    /**
     * @param {string} tagKeyName - Tag key being parsed.
     * @param {ExportInfo} info - Export metadata for the tag.
     * @param {TagData} data - Value counts for the tag.
     */
    parseTag(tagKeyName, info, data) { /* {{{ */
        const howOftenPrintStats = 15000;
        const importanceThreshold = 30;
        const ignoredValues = this.getIgnoredValues(tagKeyName);

        console.log('Parsing ' + consoleStyles.tag(tagKeyName)
            + (ignoredValues.length === 0 ? '' : ' (ignoring: ' + ignoredValues.join(', ') + ')') + ' …');

        const valuesToTest = data.data.filter(dataItem => !ignoredValues.includes(dataItem.value));
        const totalDifferent = valuesToTest.length;
        const total = valuesToTest.reduce((sum, dataItem) => sum + dataItem.count, 0);
        const timeAtTestBegin = new Date();
        const punchcardData = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
        const currentDate = new Date();
        /** @type {[string, number][]} */
        const importantAndFailed = [];

        let successDifferent = 0;
        let success = 0;
        let warnings = 0;
        let warningsDifferent = 0;
        let notPretty = 0;
        let notPrettyDifferent = 0;
        let logfileOutput = '';
        let parsedValues = 0;

        for (let index = 0; index < totalDifferent; index++) {
            const dataItem = valuesToTest[index];
            const parsedValue = this.parseValue(tagKeyName, dataItem.value);
            logfileOutput += Number(parsedValue !== undefined) + ' ' + dataItem.value + '\n';

            if (parsedValue !== undefined) {
                successDifferent++;
                success += dataItem.count;
                warningsDifferent += Number(parsedValue.warnings > 0);
                warnings += dataItem.count * Number(parsedValue.warnings > 0);
                notPrettyDifferent += Number(parsedValue.prettifiedValue !== dataItem.value);
                notPretty += dataItem.count * Number(parsedValue.prettifiedValue !== dataItem.value);
                this.updatePunchcard(
                    parsedValue.openingHours,
                    dataItem.count,
                    currentDate,
                    punchcardData,
                    tagKeyName
                );
            } else if (argv.verbose || dataItem.count > importanceThreshold) {
                importantAndFailed.push([ dataItem.value, dataItem.count ]);
            }

            parsedValues += dataItem.count;
            if (index !== 0 && index % howOftenPrintStats === 0) {
                this.logToUser(false, total, index, index, parsedValues,
                    success, successDifferent, warnings, warningsDifferent, notPretty, notPrettyDifferent,
                    timeAtTestBegin);
            }
        }

        if (totalDifferent >= howOftenPrintStats) {
            console.log();
        }
        this.logToUser(true, total, totalDifferent, undefined, parsedValues,
            success, successDifferent, warnings, warningsDifferent, notPretty, notPrettyDifferent,
            timeAtTestBegin);

        importantAndFailed.sort(this.comparator);
        for (const [ value, count ] of importantAndFailed) {
            console.log('Failed with value which appears ' + String(count).padStart(6) + ' times: ' + value);
        }
        console.log();

        this.writeOutputs(tagKeyName, info, {
            total,
            totalDifferent,
            success,
            successDifferent,
            warnings,
            warningsDifferent,
            notPretty,
            notPrettyDifferent,
            logfileOutput,
            punchcardData,
        });
    } /* }}} */

    /**
     * @param {string} tagKeyName - Tag key being parsed.
     * @param {string} value - opening_hours value to parse.
     * @returns {ParsedValue|undefined} Parsed value data, or undefined on failure.
     */
    parseValue(tagKeyName, value) {
        if (argv.debug) {
            console.info(value);
        }

        try {
            const openingHours = new OpeningHours(
                value,
                nominatimTestJson,
                {
                    'mode': undefined,
                    'tag_key': tagKeyName,
                    'map_value': argv['map-bad-oh-values'],
                    'warnings_severity': undefined,
                    'locale': undefined,
                }
            );
            return {
                openingHours,
                warnings: openingHours.getWarnings().length,
                prettifiedValue: openingHours.prettifyValue(),
            };
        } catch {
            return;
        }
    }

    /**
     * @param {import('opening_hours').opening_hours} openingHours - Parsed opening-hours value.
     * @param {number} count - Number of occurrences represented by the value.
     * @param {Date} currentDate - Start date for the punchcard week.
     * @param {number[][]} punchcardData - Weekly punchcard counters.
     * @param {string} tagKeyName - Tag key being parsed.
     */
    updatePunchcard(openingHours, count, currentDate, punchcardData, tagKeyName) {
        if (!argv.punchcard || tagKeyName !== 'opening_hours') {
            return;
        }

        const checkDate = new Date(currentDate);
        checkDate.setHours(0, 1, 0, 0);
        const iterator = openingHours.getIterator(checkDate);
        for (let timeOffset = 0; timeOffset < 7 * 24; timeOffset++) {
            if (iterator.getState()) {
                punchcardData[checkDate.getDay()][checkDate.getHours()] += count;
            }
            checkDate.setHours(checkDate.getHours() + 1);
            iterator.setDate(checkDate);
        }
    }

    /**
     * @param {string} tagKeyName - Tag key being parsed.
     * @returns {string[]} Values excluded by the selected CLI options.
     */
    getIgnoredValues(tagKeyName) {
        const manuallyIgnored = testConfig[tagKeyName]?.manuallyIgnored;
        const mappedValues = resolveOsmTagDefault(tagKeyName)?.map;
        const ignoredValues = [];

        if (argv['ignore-bad-oh-values'] && !argv['map-bad-oh-values'] && mappedValues !== undefined) {
            ignoredValues.push(...Object.keys(mappedValues));
        }
        if (argv['ignore-manual-values']) {
            ignoredValues.push('fixme', 'FIXME');
            if (Array.isArray(manuallyIgnored)) {
                ignoredValues.push(...manuallyIgnored);
            }
        }

        return ignoredValues;
    }

    /**
     * @param {string} tagKeyName - Tag key being parsed.
     * @param {ExportInfo} info - Export metadata for the tag.
     * @param {ParseResult} result - Parsed counters and generated data.
     */
    writeOutputs(tagKeyName, info, result) {
        this.writeLog(tagKeyName, result.logfileOutput);

        const csvFilename = info.exportFormat === 'overpass'
            ? [ 'export', tagKeyName, info.key, info.value, 'stats.csv' ].join('♡')
            : 'real_test.' + tagKeyName + '.stats.csv';
        const csvPunchcardFilename = info.exportFormat === 'overpass'
            ? [ 'punchcard', info.key, info.value, 'csv' ].join('♡')
            : 'punchcard.csv';

        this.writePunchcard(csvPunchcardFilename, tagKeyName, result);
        this.writeStats(csvFilename, tagKeyName, info, result);
    }

    /**
     * @param {string} tagKeyName - Tag key being parsed.
     * @param {string} logfileOutput - Log contents.
     */
    writeLog(tagKeyName, logfileOutput) {
        const logFilename = 'real_test.' + tagKeyName + '.log';
        if (!fs.existsSync(logFilename)) {
            return;
        }

        try {
            fs.renameSync(logFilename, 'real_test.last.' + tagKeyName + '.log');
        } catch {
            // Preserve the existing file when renaming is unavailable.
        }
        fs.writeFileSync(logFilename, logfileOutput);
    }

    /**
     * @param {string} filename - Output file.
     * @param {string} tagKeyName - Tag key.
     * @param {ParseResult} result - Parse result.
     */
    writePunchcard(filename, tagKeyName, result) {
        if (!argv.punchcard || tagKeyName !== 'opening_hours') {
            return;
        }

        const dayNames = [ 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday' ];
        /** @type {Record<string, string[]>} */
        const output = {};
        const lines = [ ',' + Array.from({ length: 24 }, (_, hour) => hour).join(',') ];
        for (let day = 0; day < dayNames.length; day++) {
            output[dayNames[day]] = result.punchcardData[day].map(
                value => result.total === 0 ? '0.00' : (value / result.total * 100).toFixed(2)
            );
            lines.push(dayNames[day] + ',' + output[dayNames[day]].join(','));
        }
        if (argv.verbose) {
            console.log(output);
        }
        fs.writeFileSync(filename, lines.join('\n') + '\n');
    }

    /**
     * @param {string} filename - Output file.
     * @param {string} tagKeyName - Tag key.
     * @param {ExportInfo} info - Export metadata.
     * @param {ParseResult} result - Parse result.
     */
    writeStats(filename, tagKeyName, info, result) {
        const statsEnabled = info.exportFormat === 'overpass'
            || fs.existsSync('real_test.' + tagKeyName + '.stats.csv');
        if (!statsEnabled) {
            return;
        }

        if (!fs.existsSync(filename) || fs.statSync(filename).size === 0) {
            fs.writeFileSync(filename, [
                'Time',
                'Number of values', 'Number of different values',
                'Number of values which could be parsed', 'Number of different values which could be parsed',
                'Number of values which returned a warning', 'Number of different values which returned a warning',
                'Number of values which are not prettified', 'Number of different values which are not prettified',
            ].join(', ') + '\n');
        }

        if (info.exportFormat === 'taginfo') {
            info.timestamp = this.getDumpCreationTimeFromFile('taginfo_sources.json');
            console.log(info.timestamp);
        }
        if (!(info.timestamp instanceof Date) || Number.isNaN(info.timestamp.getTime())) {
            throw new Error('dump creation time is unknown.');
        }

        const timestamp = info.timestamp.toISOString();
        const csvLine = [
            timestamp,
            result.total, result.totalDifferent,
            result.success, result.successDifferent,
            result.warnings, result.warningsDifferent,
            result.notPretty, result.notPrettyDifferent,
        ].join(', ');
        if (fs.readFileSync(filename, 'utf8').split('\n').some(line => line.startsWith(timestamp))) {
            console.error('Skipping write to stats file. An entry does already exist for the timestamp: ' + timestamp);
            console.log('Line: ' + csvLine);
            return;
        }
        fs.appendFileSync(filename, csvLine + '\n');
    }

    /** @param {string} filename - File exported by the taginfo API or Overpass. */
    processFile(filename) { /* {{{ */
        if (!fs.existsSync(filename)) {
            console.error('File ' + filename + ' does not exist.');
            process.exitCode = 1;
            return;
        }

        const asciifiedFilename = filename.replace(/♡/g, '@');
        let match = asciifiedFilename.match(/^export@([^@]+)@([^@]+)(@[^@]+|).json$/);
        /** @type {ExportInfo} */
        let info;
        /** @type {Set<string>} */
        let relatedTags = new Set();
        if (match !== null) {
            const timestamp = match[3].replace(/^@/, '');
            info = {
                key: match[1],
                value: match[2],
                timestamp: timestamp.length > 0 ? new Date(timestamp) : new Date(),
                exportFormat: 'overpass',
            };
            relatedTags = new Set(
                fs.readFileSync(relatedTagsFile, 'utf8')
                    .split('\n')
                    .filter(line => line.length > 0 && !line.startsWith('#'))
            );
        } else if ((match = filename.match(/^export\.([^.]+).json$/))) {
            info = {
                key: match[1],
                exportFormat: 'taginfo',
            };
        } else {
            throw new Error('Filename of unknown type given.');
        }

        let data;
        try {
            data = fs.readFileSync(filename, 'utf8');
        } catch (err) {
            console.error('Error for tag "' + info.key + '": ' + err);
            process.exitCode = 1;
            return;
        }

        // Check if file is empty or contains invalid JSON
        if (!data || data.trim().length === 0) {
            console.error(consoleStyles.warning('Error:') + ' File "' + filename + '" is empty.');
            process.exitCode = 1;
            return;
        }

        /** @type {Record<string, TagData>} */
        const taginfoFormat = {};

        /** @type {unknown} */
        let parsedData;
        try {
            parsedData = JSON.parse(data);
        } catch (parseError) {
            const message = parseError instanceof Error ? parseError.message : String(parseError);
            console.error('Error parsing JSON in file "' + filename + '": ' + message);
            console.error('File content preview: ' + data.substring(0, 200));
            process.exitCode = 1;
            return;
        }

        if (info.exportFormat === 'overpass') {
            if (!isOverpassResponse(parsedData)) {
                console.error('Invalid Overpass response in file "' + filename + '".');
                process.exitCode = 1;
                return;
            }
            for (const element of parsedData.elements) {
                for (const [ key, value ] of Object.entries(element.tags ?? {})) {
                    if (!relatedTags.has(key)) {
                        continue;
                    }
                    const tagData = taginfoFormat[key] ??= { data: [] };
                    const knownValue = tagData.data.find(tag => tag.value === value);
                    if (knownValue !== undefined) {
                        knownValue.count++;
                    } else {
                        tagData.data.push({ value, count: 1 });
                    }
                }
            }
            if (argv['zero-fill']) {
                /*
                 * Statistics for tags without data are written as well. Otherwise merging the
                 * regions into a country would miss the regions without data for this tag.
                 */
                for (const tag of relatedTags) {
                    taginfoFormat[tag] ??= { data: [] };
                }
            } else if (Object.keys(taginfoFormat).length === 0) {
                /*
                 * The following line fixes the problem when no data is returned at all.
                 * This can happen when the overpass API returns no elements for a query (when no
                 * opening_hours, lit, … did exist at the given time). The problem then would
                 * be that the check if the statistics have already been processed would fail and
                 * the non existing data would be downloaded again on the next run. This did
                 * not yet happen: ^The holiday definitions.\+\(\_.\)\{1,8\}rm
                 */
                taginfoFormat['no_data_returned'] = { data: [] };
            }
        }

        if (info.exportFormat === 'overpass') {
            for (const [ tagKeyName, tagData ] of Object.entries(taginfoFormat)) {
                this.parseTag(tagKeyName, info, tagData);
            }
        } else {
            if (!isTagData(parsedData)) {
                console.error('Invalid Taginfo response in file "' + filename + '".');
                process.exitCode = 1;
                return;
            }
            this.parseTag(info.key, info, parsedData);
        }
    } /* }}} */

    /**
     * logToUser {{{
     * @param {boolean} testsDone - Whether all tests are done.
     * @param {number} total - Total number of tests.
     * @param {number} totalDifferent - Number of differing tests.
     * @param {number | undefined} currentlyParsedValue - Current value number.
     * @param {number} parsedValues - Number of parsed values.
     * @param {number} success - Number of successful tests.
     * @param {number} successDiffer - Number of differing successes.
     * @param {number} warnings - Number of warnings.
     * @param {number} warningsDiffer - Number of differing warnings.
     * @param {number} notPretty - Number of non-pretty values.
     * @param {number} notPrettyDiffer - Number of differing non-pretty values.
     * @param {Date} timeAtTestBegin - Test start time.
     */
    logToUser(testsDone, total, totalDifferent, currentlyParsedValue, parsedValues,
        success, successDiffer, warnings, warningsDiffer, notPretty, notPrettyDiffer, timeAtTestBegin) {

        const delta = (new Date()).getTime() - timeAtTestBegin.getTime();
        const processedValues = testsDone ? total : currentlyParsedValue ?? 0;
        const valuesPerSecond = delta === 0 ? 0 : processedValues / delta * 1000;

        console.log(
            String(success).padStart(7) + '/' + String(total).padStart(7) +
            ' (' + this.getPercent(success, parsedValues) +
                ( testsDone ?
                    ', not pretty: ' + this.getPercent(notPretty, parsedValues)
                  :
                    '' /* Need the space to fit one line on the screen … */
                ) +
            ', with warnings: ' + this.getPercent(warnings , parsedValues) + ')' +
            ', only different values: '+ String(successDiffer).padStart(6) +'/'+ String(totalDifferent).padStart(6) +
            ' (' + this.getPercent(successDiffer, totalDifferent) + ')' +
            ' tests passed. ' +
                ( testsDone ?
                    String(total).padStart(7) + ' values' +
                    ' in ' + String(delta).padStart(5) + ' ms (' + (delta > 0 ? valuesPerSecond.toFixed(1) : 'n/a') + ' n/sec).\n'
                :
                    String(currentlyParsedValue).padStart(7) + ' values' +
                    ' in ' + String(delta).padStart(5) + ' ms (' + valuesPerSecond.toFixed(1) + ' n/sec).'
                )
        );
    } /* }}} */

    /**
     * @param {number} passingValues - Number of passing values.
     * @param {number} parsedValues - Number of parsed values.
     * @returns {string} The percentage formatted for console output.
     */
    getPercent(passingValues, parsedValues) {
        if (parsedValues === 0) {
            return 'n/a'.padStart(6);
        }
        return String((passingValues / parsedValues * 100).toFixed(1) + ' %').padStart(6);
        /* "100.0 %" would be 7 characters long, but that does not happen to often. */
    }

    // Helper functions {{{

    /**
     * @param {[string, number]} a - First value.
     * @param {[string, number]} b - Second value.
     * @returns {number} Sort order by descending count.
     */
    comparator(a, b){
        if (a[1] > b[1]) return -1;
        if (a[1] < b[1]) return 1;
        return 0;
    }
    /**
     * @param {string} file - Path to the taginfo dump file.
     * @returns {Date | undefined} The dump timestamp, if available.
     */
    getDumpCreationTimeFromFile(file) {
        try {
            /** @type {{ name: string, data_until: string }[]} */
            const data = JSON.parse(fs.readFileSync(file, 'utf8'));
            const database = data.find(item => item.name === 'Database');
            return database === undefined ? undefined : new Date(database.data_until);
        } catch {
            return;
        }
    }
    /* }}} */
}
/* }}} */

/**
 * Process all export files supplied as command-line arguments in order.
 */
function main() {
    const test = new OpeningHoursTest();
    console.log('The holiday definitions for the country ' + nominatimTestJson.address.country_code + ' are used so the result will probably be a bit worse in reality but you can change that by providing the definition for missing holidays.\n');

    for (const filename of argv._) {
        test.processFile(String(filename));
    }
}

main();
