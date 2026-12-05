<!-- SPDX-FileCopyrightText: © opening_hours.js contributors -->
<!-- SPDX-License-Identifier: LGPL-3.0-only -->
# Migration zu externen Feiertagsdaten - Überblick

Stand: 15. November 2026

## Ziel

Der Wartungsaufwand für Public Holidays (PH) und School Holidays (SH) soll sinken, indem die Daten aus
externen Projekten übernommen werden, statt sie von Hand zu pflegen. Fehler in den Quelldaten werden
bevorzugt dort behoben (Upstream) und danach per Synchronisation übernommen.

Zwei Migrationen mit eigenen Detaildokumenten:

1. **[Public Holidays → date-holidays](MIGRATION_PUBLIC_HOLIDAYS.md)**: Regeln (`easter -2`, `1st monday in May`)
   werden in unser Format umgewandelt.
2. **[School Holidays → OpenHolidays-Daten](MIGRATION_SCHOOL_HOLIDAYS.md)**: konkrete Ferienperioden werden
   aus CSV-Dateien erzeugt.

## Datenfluss

```text
submodules/date-holidays
        │  node scripts/sync_holidays_from_date_holidays.js
        ▼
src/holidays/<cc>.yaml  (PH, Nominatim-Metadaten)
        │
        │            submodules/openholidaysapi.data (SH, CSV)
        │                          │
        ▼                          ▼
   node scripts/generate-holiday-definitions.mjs
        │
        ▼
src/holidays/generated-openholidays.mjs  ──►  Rollup-Build (src/index.js)
```

- **Die Reihenfolge ist verbindlich:** Das zweite Skript liest die YAML-Dateien, die das erste schreibt.
- Beide Skripte arbeiten offline auf den versionierten Submodulen. Die erzeugten Dateien werden committed;
  der normale Build braucht weder Netzwerk noch die Submodule.
- PH- und SH-Generierung sind an ihre Submodule gebunden: Der PH-Sync verwendet das Commit-Datum des
  gepinnten `date-holidays`-Submoduls, der SH-Generator das Commit-Jahr von `openholidaysapi.data`.
  Dadurch bleibt die Ausgabe bei unveränderten Submodulen reproduzierbar.
- Der Ablauf vor einem Release steht in [CONTRIBUTING.md](../CONTRIBUTING.md) und
  [src/holidays/README.md](../src/holidays/README.md).

## Quellen

| | Public Holidays | School Holidays |
|---|---|---|
| Quelle | [date-holidays](https://github.com/commenthol/date-holidays) (Regeln) | [OpenHolidays-Daten](https://github.com/openpotato/openholidaysapi.data) (konkrete Perioden) |
| Submodul | `submodules/date-holidays` | `submodules/openholidaysapi.data` |
| Skript | `scripts/sync_holidays_from_date_holidays.js` | `scripts/generate-holiday-definitions.mjs` |
| Zwischenstand | `src/holidays/<cc>.yaml` | - |
| Datenmodell | wiederkehrende Regeln, einmalige Termine mit Jahr | konkrete Ferienperioden |

Aktuelle Länderabdeckung, Ausnahmen, offene Regeln, Risikoklassen und Fortschritt werden jeweils nur in
[MIGRATION_PUBLIC_HOLIDAYS.md](MIGRATION_PUBLIC_HOLIDAYS.md) und
[MIGRATION_SCHOOL_HOLIDAYS.md](MIGRATION_SCHOOL_HOLIDAYS.md) gepflegt. Dieser Überblick enthält absichtlich
keine schwankenden Zahlen oder Länderliste.

## Betriebsmodell

- `npm run generate-holidays` synchronisiert PH, erzeugt das kombinierte PH/SH-Modul und verwendet die
gepinnten Submodulstände. Der isolierte Parser ist beim Generatorlauf eine externe Build-Abhängigkeit.
- Der normale Runtime-Build benötigt die Submodule oder ein Netzwerk nur dann nicht, wenn die erzeugten
Feiertagsdateien bereits vorliegen.
- `npm run check-holidays-generated` prüft, dass erzeugte Dateien reproduzierbar sind.
- Der Workflow `Update holiday data` aktualisiert Submodule und erzeugt den Daten-PR.
- `date-holidays-parser` wird isoliert als Build-Werkzeug verwendet. Er ist keine Root- oder
Laufzeitabhängigkeit.
- Bestehende Nominatim-Metadaten, YAML-Kommentare und Schulferien aus den Unterprojekten bleiben erhalten.

## Architekturentscheidungen

- Die erzeugten `year`-Einträge für alternative Kalender bleiben im bestehenden Laufzeitmodell; der Parser
wird nicht in das Browser-Bundle aufgenommen.
- Teil-Tage werden nicht zu ganztägigen `PH` umgedeutet. Unterstützung dafür braucht eine bewusste
Zeitsemantik und API-Erweiterung.
- PH-Regel- und Länderentscheidungen gehören in die PH-Dokumentation, nicht in diesen Überblick.

Mögliche spätere Architekturänderungen, etwa eine integrierte Generatorpipeline, reduzierbare YAML-Zwischen-
dateien oder eine Laufzeitnutzung von `date-holidays`, werden erst nach Differentialtests, Bündelgrößen-
messung und Klärung der Lizenzfolgen umgesetzt. Bis dahin bleibt die bestehende Pipeline die Referenz.

## Detailpläne

- [Public Holidays](MIGRATION_PUBLIC_HOLIDAYS.md): Abdeckung, Konfiguration, Parser, offene Regeln und Risiken
- [School Holidays](MIGRATION_SCHOOL_HOLIDAYS.md): Abdeckung, CSV-Verarbeitung und offene Punkte
- [CONTRIBUTING.md](../CONTRIBUTING.md): Aktualisierungsablauf vor einem Release
- [src/holidays/README.md](../src/holidays/README.md): Format und Nutzung der erzeugten Daten
