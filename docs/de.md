# DasWetter

Die Wettervorhersagen von [DasWetter.com](https://www.daswetter.com) in Gladys: das aktuelle Wetter, die nächsten Stunden und die nächsten 5 Tage. DasWetter wird zum Wetteranbieter von Gladys: Das Wetter-Widget des Dashboards, der Assistent und die Wetterszenen nutzen seine Vorhersagen.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie nach **DasWetter** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## API-Schlüssel erhalten

DasWetter.com gehört zu Meteored, dessen API die Vorhersagen liefert.

1. Legen Sie ein kostenloses Konto im [Meteored-Dashboard](https://dashboard.meteored.com/de/login) an.
2. Aktivieren Sie die API und kopieren Sie den angezeigten API-Schlüssel.

Der kostenlose Tarif erlaubt 50 Anfragen pro Tag (davon 20 Ortssuchen), 10 Orte pro Monat, 5 Tage Tagesvorhersage und 24 Stunden Stundenvorhersage. Die Integration speichert die Vorhersage zwischen und merkt sich den gefundenen Ort: Mit den Standardeinstellungen sendet sie etwa 32 Anfragen pro Tag.

## Konfiguration

Im Reiter **Konfiguration** der Integration:

- **API-Schlüssel**: der Schlüssel aus dem Meteored-Dashboard.
- **Ort**: der Ort der Vorhersage, zum Beispiel `Berlin`.
- **Postleitzahl** (optional): grenzt die Suche ein.
- **Bundesland oder Land** (optional): unterscheidet Orte mit gleichem Namen oder gleicher Postleitzahl, zum Beispiel `Bayern` oder `Deutschland`.
- **Aktualisierungsintervall**: Minuten zwischen zwei Downloads der Stundenvorhersage (standardmäßig 60, mindestens 30). Die Tagesvorhersage wird dreimal seltener heruntergeladen.
- **Vorwarnzeit** und **Schwelle der Regenwahrscheinlichkeit**: steuern den Auslöser „Wetter erwartet“ (siehe unten).

Speichern Sie und klicken Sie dann auf **Verbindung testen**: Die Meldung zeigt den gefundenen Ort, das aktuelle Wetter und die Anzahl der heutigen Anfragen. Ist es nicht der richtige Ort, ergänzen Sie die Postleitzahl oder das Bundesland.

DasWetter erstellt Vorhersagen für einen benannten Ort: Die Koordinaten Ihrer Häuser in Gladys werden nicht verwendet, alle erhalten die Vorhersage des konfigurierten Ortes.

## Szenen und Dashboards

- **Auslöser „Wetter erwartet (DasWetter)“**: löst aus, wenn Regen, Schnee, ein Gewitter oder Frost in den nächsten Stunden erwartet wird (die Vorwarnzeit, standardmäßig 3 Stunden). Filtern Sie nach dem gewünschten Wetter. Variablen: das Wetter (`rain`, `snow`, `thunderstorm`, `frost`), die erwartete Uhrzeit, die Verzögerung in Stunden, die Niederschlagswahrscheinlichkeit, die Temperatur, der Niederschlag und der Ort. Es wird ein Ereignis gesendet, wenn das Wetter in die Vorwarnzeit eintritt, nicht bei jeder Prüfung; nach einem Neustart löst die erste Prüfung nichts aus.
- **Aktion „DasWetter-Vorhersage abrufen“**: die Vorhersage eines Tages (heute bis in 4 Tagen) für die nächsten Aktionen der Szene: Wetterlage, Beschreibung, Tiefst- und Höchsttemperatur (°C), Niederschlag (mm), Niederschlagswahrscheinlichkeit (%), Wind und Böen (km/h), UV-Index, Ort. Zum Beispiel: nicht bewässern, wenn die Regenwahrscheinlichkeit heute über 60 % liegt.
- **Aktion „DasWetter-Vorhersage aktualisieren“**: lädt die Vorhersage sofort herunter (höchstens alle 5 Minuten).
- **Widget „DasWetter-Vorhersage“**: aktuelle Temperatur, heutige Regenwahrscheinlichkeit und Wind, die Kurve der nächsten Stunden, die nächsten 5 Tage, eine Schaltfläche **Aktualisieren** und ein Link zur DasWetter.com-Seite des Ortes.

Das Wetter-Widget von Gladys sowie die Wetteraktionen und -auslöser von Gladys nutzen DasWetter ebenfalls, sobald die Integration installiert ist.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-daswetter/issues).
