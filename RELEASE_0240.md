# Gravel Outfit 0.24.0 – Outfit-Optionen

Unter „Dein Outfit“ erscheint „Outfit-Optionen“, sobald zusätzlich zur Empfehlung eine geeignete Alternative aus dem aktiven, verfügbaren Kleiderschrank gefunden wird. Jede Option zeigt Anziehen und Mitnehmen. Es werden höchstens sieben Kombinationen einschließlich der Empfehlung angeboten.

Die Alternativen werden mit der bisherigen Empfehlung für Start, spätere Hinwegbedingungen und Ende verglichen. Modellierter Wärme-, Wind- und Regenschutz sowie Schichten, Armabdeckung und Sichtbarkeit dürfen dabei nicht wesentlich schlechter ausfallen. Das ist eine Modellprüfung, keine Zusicherung identischer Schutzwirkung. Nicht jede denkbare Kombination wird aufgelistet.

Wenig erprobte Alternativen werden als Lernversuch markiert. Es wird keine andere Kleidung automatisch gewählt: Die Auswahl erfolgt ausdrücklich. Nach der Tour zählt weiterhin die bestätigte tatsächliche Trageauswahl für das Learning. Ursprüngliche Empfehlung und gewählte Option werden getrennt gespeichert und mit dem JSON-Export erhalten. Wird eine Auswahl durch Wetteränderung oder fehlende Verfügbarkeit ungeeignet, zeigt die App wieder die aktuelle Empfehlung mit Hinweis.

Für beispielsweise eine Phantom-Jacke gibt es die Art „Wind-/Zip-off-Jacke“. Die Ärmelvarianten werden über „Zip-off“ erfasst. Bestehende Teile werden nicht automatisch umbenannt oder hinzugefügt. Die Modellwerte dieser Art sind allgemeine Startwerte; persönliche Temperaturbereiche bleiben bearbeitbar.

Bestehende IndexedDB-Daten und manuelle Auswahlen bleiben erhalten. Es ist kein Zurücksetzen und keine neue Datenbank erforderlich.

Prüfung: 351 automatisierte Tests erfolgreich. Im Browser bei 393 Pixel breiter mobiler Ansicht geprüft: Alternativen öffnen, auswählen, Neuladen, Fahrt starten, tatsächliche Auswahl gegenüber ursprünglicher Empfehlung und Bewertung speichern. Ein Test auf einem echten iPhone steht noch aus.

Installation: Dateien aus diesem ZIP in den bisherigen Anwendungsordner übernehmen. Vor dem Austausch zusätzlich persönliche Daten über Einstellungen als JSON exportieren. Die separate Sicherung 0.23.9 enthält den alten Programmstand, keine persönlichen Browserdaten.
