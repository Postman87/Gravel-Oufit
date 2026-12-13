# Gravel Outfit 0.26.5 – Empfehlung in eigener Auswahl vorauswählen

Beim Wechsel von Empfohlen zu Eigene Auswahl werden alle aktuell empfohlenen Kleidungsstücke angehakt, einschließlich Mitnahme und gewählter Tragevarianten. Eine veraltete leere Initialisierung verhindert dies nicht mehr. Die Verwendungen Anziehen/Mitnehmen werden übernommen und bleiben im Fahrt-Snapshot getrennt. Für gewählte Teile ist die Verwendung manuell umstellbar.

Bewusste Änderungen einschließlich leerer Auswahl und geänderter Varianten bleiben beim Hin-und-Herschalten erhalten. Ohne bewusste Änderungen wird beim nächsten Wechsel die aktuelle Empfehlung erneut vorausgewählt. Bestehende aktiv manuelle Auswahl bleibt erhalten. Der Button Aktuelle Empfehlung vorauswählen stellt die aktuelle Empfehlung erneut her. Ursprüngliche Empfehlung wird beim Fahrtstart weiterhin separat gespeichert.

Keine Veränderung von Kleidung, Pflegehistorie, persönlichen Temperaturbereichen, Fahrten oder Learning. Optionale Planfelder werden ohne neues IndexedDB-Schema gespeichert. Keine neue JSON nötig.

400 Tests erfolgreich, zusätzlich JavaScript-Syntaxprüfung. Geprüft: alte leere Initialisierung, alle Empfehlungen einschließlich Mitnahme, mehrmaliger Wechsel, bewusste Abwahl/leere Auswahl, neu berechnete Empfehlung, alte aktive eigene Auswahl, Export/Import und Gruppenerhalt beim Fahrtstart. Keine zusätzliche Browser-/iPhoneprüfung in diesem Update. Keine Veröffentlichung vorgenommen.
