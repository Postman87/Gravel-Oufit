# Gravel Outfit 0.24.2 – Kleiderschrank-Update

Unter Einstellungen bei der Datensicherung befindet sich „Kleiderschrank aktualisieren (22 Teile)“. Nach Bestätigung wird die zuletzt erstellte Besitzliste abgeglichen. Fehlende Teile werden verfügbar ergänzt. Vorhandene Kleidung wird anhand Modell, Namen und bekannter Schreibvarianten erkannt; mehrdeutige Treffer bleiben unverändert und werden gemeldet. Wiederholtes Ausführen erzeugt keine Duplikate.

Enthalten sind die vier Baselayer, Wera- und CUBE-Trikot, SPINSHIFT Thermotrikot, Everyday-Weste, Phantom (lange und kurze Ärmel), SPINSHIFT Thermojacke, Lupra-Jacke, kurze SPINSHIFT-Trägerhose, SPINSHIFT Thermo-Trägerhose, Lupra-Hose, drei Handschuhpaare, Stirnband, Thermomütze, Überschuhe, Halstuch und Armlinge.

Vorhandene IDs, persönliche Temperaturbereiche, eigene Schutzeigenschaften, Verfügbarkeit, Archivstatus, Pflegehistorien, Fahrten und Learning bleiben erhalten. Hersteller, Modell und Größe werden bei vorhandenen Teilen nur ergänzt, wenn leer. Die Phantom erhält die passende Art und die beiden Ärmelvarianten. Weitere alte Teile werden nicht entfernt.

Neue Teile erhalten bearbeitbare allgemeine Temperatur-Startwerte aus der App, weil die aktuelle Besitzliste keine persönlichen Temperaturgrenzen enthält. Es werden keine vermeintlichen Hersteller-Temperaturgrenzen erfunden. Quellen und offene Modellzuordnungen stehen bei neu angelegten Teilen in den Notizen. Teilweiser Windschutz ist dort ausdrücklich beschrieben; das bestehende Ja/Nein-Feld der App bildet keine zonengenauen Materialflächen ab.

Vor der Übernahme legt die App im internen Sicherungsspeicher eine Kopie des vollständigen bisherigen Zustands an. Zusätzlich vor dem Update den normalen JSON-Export nutzen, um eine selbst wieder importierbare Sicherung zu haben.

356 automatisierte Tests erfolgreich, einschließlich wiederholter Übernahme ohne Duplikate, Phantom-Varianten und Erhalt persönlicher Bereiche und Pflege. Die veröffentlichten Dateien werden hierdurch nicht automatisch verändert. Anwendung und Update-Datei sind offline im Service Worker enthalten.
