# Gravel Outfit 0.24.1

Planung mit Aufenthalt repariert: Beim Ändern von Startdatum oder Startzeit wird die Rückfahrt um denselben Zeitraum verschoben. Die zuletzt gültige Aufenthaltsdauer bleibt erhalten. Wird die Hinfahrt so verlängert, dass die Rückfahrt vor der Ankunft läge, wird eine passende Rückfahrt vorgeschlagen. Die Rückfahrtzeit kann weiterhin ausdrücklich geändert werden.

Die Eingabefelder für Datum und Rückfahrt bleiben auch nach einer ungültigen Zeitkombination erreichbar. Ein fehlerhafter Entwurf muss nicht durch Neuladen zurückgesetzt werden.

Geprüft im mobilen Browser ohne GPX und mit manuellen Wetterwerten: Jetzt mit Aufenthalt; geplanter Start; Verschieben des Startdatums; Hinfahrt 12–13 Uhr, Aufenthalt 13–19 Uhr, Rückfahrt 19–20 Uhr; Speichern und Neuladen. 354 automatisierte Tests erfolgreich, einschließlich Zeitberechnung über Mitternacht und Abweisen einer Rückfahrt vor Ankunft. Der Abruf echter Standort-/Routenwetterdaten wurde in diesem Durchlauf nicht erneut getestet.

Kein Datenbankschemawechsel. Bestehende Kleidung, Fahrten und Learning bleiben erhalten. Die Outfit-Optionen aus 0.24.0 sind enthalten.
