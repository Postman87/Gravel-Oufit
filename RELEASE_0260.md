# Gravel Outfit 0.26.0 – Bekleidungsmatrix v3

Quelle: Gravelbike_Bekleidungsmatrix-v3.xlsx, ausschließlich Blatt Bekleidungsmatrix, Zeilen 4–39. Packliste Trikot & Seat-Pack sowie Kleiderschrank & Regeln werden nicht für die Berechnung verwendet.

## Umsetzung
- 36 Fälle: <0, 0–4, >4–7, >7–10, >10–13, >13–16, >16–20, >20–25 und >25 °C; jeweils wenig Wind, windig, starker Wind oder Regen.
- Erste genannte Kombination ist der Richtwert. Klammeralternativen und bedingte Komfortergänzungen werden nicht ungefragt zusätzlich angezogen. Fehlende Teile werden wie bisher aus dem aktiven verfügbaren Bestand ersetzt und als nicht bestätigte Ersatzwirkung gekennzeichnet. Keine erfundenen Kleidungsstücke.
- Thermo-Bib bis einschließlich 10 °C, Bib Short darüber als primäre Matrixvorgabe. Hinweis auf mögliche Short ab 9 °C bleibt im Quelltext; kein automatischer Wechsel ohne konkrete Bedingung.
- Neue Windstopper-/Thermo-Baselayer-Zuordnung, Phantom-Varianten und leichter Handschutz entsprechend der Matrix.
- Über 20 bis 25 °C bei Regen ohne Baselayer; Lupra nur bei der höheren verfügbaren Niederschlagsstufe (manuell Dauerregen, automatisch bisherige Klassifizierung mäßig/stark). Über 25 °C bleibt die Matrix bei Trikot pur. Temperatursturz wird über spätere Wetterphasen bewertet.
- Maximale drei Schichten und gemeinsamer Baselayer für die Tour bleiben bestehen. Ist eine Regenphase mit einer WS-Baselayer-Vorgabe in einer anderen Phase kombiniert, wird für den gemeinsamen Baselayer die atmungsaktive Thermovariante bevorzugt.
- Wetter- und Praxistipps sind nach anwendbarem Temperatur-/Wetterfall aufklappbar. Tipps sind keine Packliste. Dicke/dünne Socken, Alusohlen und besondere Buff-Trageweisen werden nicht als neue Kleidungsstücke angelegt.
- Mitnehmen, spätere Tragevarianten und Wechsel bleiben aus den tatsächlichen späteren Wetterphasen abgeleitet. Bereits getragene Teile werden nicht doppelt gepackt. Aufenthalt bleibt aus Fahrwetter ausgeschlossen.
- Persönliche Temperaturbereiche und bisherige Lernerfahrungen bleiben erhalten und beeinflussen weiterhin die Auswahl passender vorhandener Teile. Eine Fehlerkorrektur stellt den Abstand oberhalb des gelernten Maximums wieder korrekt fest; vorher war dafür ein nicht vorhandener Wetterwert verwendet worden.
- Neue Fahrten speichern die Matrixversion zusätzlich zur bisherigen Regelkennung. Bestehende Fahrten bleiben unverändert.

## Bewusst offen gelassen
„Bei tiefem Frost“ hat keine Temperaturgrenze in der Quelle. Bei trockenem, windarmem Frost wird das Thermotrikot deshalb als zu prüfende Ergänzung genannt und keine erfundene Schwelle gesetzt. Die feste Startkombination ist WS-Thermo-Baselayer + Thermojacke. Optionales Buff, alternative Mütze und weitere Klammeralternativen werden nicht standardmäßig zusätzlich eingepackt.

## Daten und Prüfung
Kein neues Datenbankschema, keine gelöschten Kleidungsstücke und kein Zurücksetzen von Temperaturbereichen, Fahrten, Learning, Pflegehistorie oder eigener Auswahl. Vorhandene laufende Fahrten bleiben gespeichert.
381 Tests erfolgreich, einschließlich aller 36 Matrixfälle, 459 ganzzahliger Temperatur-/Wind-/Regenkombinationen und 324 Start-/Endtemperaturverläufen. Zusätzliche Tests für Sommerregen, Baselayer/Windstopper, Schutzgrenze, Hals/Fußschutz, Verfügbarkeit, Datenexport und Tippanzeige.
Mobile Browseransicht: Aktualisierung 0.25.1 → 0.26.0, neue 6-Grad-Kombination sowie Öffnen des Infokastens geprüft. Kein physisches iPhone getestet.

ZIP-Inhalt direkt ins bestehende Repository übernehmen. Vor dem Update eine JSON-Sicherung exportieren. Keine Veröffentlichung vorgenommen.
