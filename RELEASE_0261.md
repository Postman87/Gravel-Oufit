# Gravel Outfit 0.26.1 – Matrix v4 mit Lupra-Hose

Quelle: Gravelbike_Bekleidungsmatrix-v4.xlsx, ausschließlich Blatt Bekleidungsmatrix. Andere Blätter bleiben unberücksichtigt.

Änderungen gegenüber 0.26.0:
- Regen bis einschließlich 7 °C: Thermo-Bib + Lupra-Hose.
- Regen über 7 bis einschließlich 10 °C: Bib Short + Lupra-Hose.
- Über 10 bis einschließlich 13 °C: Lupra-Hose bei höherer Regenstufe. Kurze Schauer lösen sie nicht standardmäßig aus, entsprechend dem Praxistipp.
- Über 13 bis einschließlich 16 °C: optionale Lupra-Hose bei höherer Regenstufe (in der Matrix Starkregen). Über 16 °C keine Regenhose aus der Matrix.
- Die vorhandene Klassifizierung wird weiter genutzt: manuell Schauer=1/Dauerregen=2, automatisch mäßige/starke Regenarten=2. Dauer und Stärke sind bei manuellen Angaben nicht unabhängig einstellbar. Es wurde keine neue Messschwelle erfunden.
- Optionaler Wind-Schild bei extremem Frost/Sturm bleibt Praxistipp, da keine exakte zusätzliche Schwelle vorliegt. Keine automatische trockene Regenhose.
- Nässeschutzlücken werden gegen denselben wetterabhängigen Zielbedarf geprüft. Eine nicht verfügbare Lupra-Hose wird nicht erfunden.
- Wetter- und Praxistipps aktualisiert; Mitnehmen weiterhin nur aus späteren Fahrbedingungen. Bereits angezogene Regenhose wird nicht doppelt gepackt.

Daten bleiben erhalten, kein neues Datenbankschema. Learning und persönliche Bereiche werden wie bisher berücksichtigt. Keine automatische Änderung persönlicher Temperaturbereiche durch das App-Update.

Separate JSON: basiert auf der Sicherung vom 06.12.2026 mit23 Kleidungsstücken und4 Fahrten. Nur min/max verändert; alle anderen Werte einschließlich Fahrten, Pflege, IDs, Learning und bisheriger Planung unverändert. Gegenüber der bereitgestellten v3-Importdatei ändern sich nur die Lupra-Hose auf -25 bis16 °C und die Bib Short auf8 bis50 °C. Offene Temperaturenden sind durch die Speichergrenzen der App dargestellt und keine Aussage über körperliche Eignung bei Extremtemperaturen. Wetterbedingungen bleiben zusätzlich maßgeblich.

Prüfung:385 Tests erfolgreich, darunter36 Matrixfälle,459 Temperatur-/Wind-/Regenfälle und324 Start-/Endverläufe. Zusätzliche Tests zu Regenhose, fehlender Verfügbarkeit, warmer Regenphase und späterer Mitnahme. Mobile Browserprüfung:0.26.1 geladen, bei9 °C und Regen Bib Short und Lupra-Hose angezeigt. Kein physisches iPhone geprüft. Keine Veröffentlichung vorgenommen.
