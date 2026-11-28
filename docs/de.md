# Toyota North America

Steuern und überwachen Sie Ihren Toyota mit Gladys Assistant über das Konto
der **Toyota-App** (früher Toyota Entune / Remote Connect).

> **Verfügbare Länder:** nur USA 🇺🇸 und Kanada 🇨🇦. In Europa, Asien oder
> anderswo verkaufte Toyota-Fahrzeuge nutzen andere Toyota-Dienste und werden
> von dieser Integration nicht unterstützt. **Lexus**-Fahrzeuge werden nicht
> unterstützt.

Dies ist eine **Cloud**-Integration: Gladys kommuniziert mit den
Toyota-Servern im Internet, nie direkt mit dem Fahrzeug.

## Voraussetzungen

- Ein Toyota-Konto, in dessen Toyota-App Ihr Fahrzeug hinzugefügt ist.
- Ein Fahrzeug mit vernetzten Diensten (meist Baujahr 2018 oder neuer;
  Entune-Fahrzeuge 2017–2019 werden ebenfalls unterstützt).
- Das **Remote-Connect**-Abonnement für Schlösser, Fernstart, Warnblinker und
  den Status von Türen, Fenstern, Kofferraum und Motorhaube. Ohne Abonnement
  erhalten Sie nur Kilometerstand, Tankfüllstand, Reichweite und Reifendruck.
- Gladys Assistant 5.3.0 oder neuer.

## Konfiguration

1. Öffnen Sie den Reiter **Konfiguration** der Integration.
2. Geben Sie **E-Mail** und **Passwort** Ihres Toyota-Kontos ein, wählen Sie
   die **Einheiten** (Meilen/psi oder km/kPa) und klicken Sie auf
   **Speichern**.
3. Klicken Sie auf **Anmeldung — Schritt 1: Code senden**. Toyota sendet
   Ihnen per E-Mail oder SMS einen Bestätigungscode, wie bei der Anmeldung in
   der Toyota-App.
4. Geben Sie den Code bei **Anmeldung — Schritt 2: Code bestätigen** ein und
   klicken Sie auf die Schaltfläche. Die Meldung nennt die Anzahl der
   gefundenen Fahrzeuge.
5. Öffnen Sie den Reiter **Erkennung** und fügen Sie Ihre Fahrzeuge hinzu.

Die Sitzung bleibt im Speicher der Integration erhalten: Nach einem Neustart
ist keine erneute Anmeldung nötig. Beendet Toyota die Sitzung (Passwort
geändert, sehr lange Inaktivität), zeigt der Konfigurationsbildschirm dies an:
Wiederholen Sie die Schritte 3 und 4.

Das **Aktualisierungsintervall** (standardmäßig 10 Minuten, mindestens
5 Minuten) bestimmt, wie oft jedes Fahrzeug gelesen wird. Häufigeres Lesen
lässt das Fahrzeug nicht häufiger melden, und Toyota drosselt Konten, die zu
schnell abfragen.

## Funktionen des Fahrzeuggeräts

| Funktion                                          | Erfordert           |
| ------------------------------------------------- | ------------------- |
| Kilometerstand, Tank, Reichweite, Geschwindigkeit | —                   |
| Reifendruck (4 Reifen)                            | —                   |
| Türverriegelung (steuerbar)                       | Remote Connect      |
| Fernstart (steuerbar)                             | Remote Connect      |
| Warnblinker (steuerbar)                           | Remote Connect      |
| Türen offen, Fenster offen, Kofferraum, Haube     | Remote Connect      |
| Akkustand, elektrische Reichweite, Laden          | Plug-in-Hybrid / EV |

Toyota meldet den Zustand der Warnblinker nicht: Ihr Wert ist der letzte von
Gladys gesendete Befehl. Nach einem Befehl wird das Fahrzeug etwa 45 Sekunden
später erneut gelesen, um seinen tatsächlichen Zustand zu bestätigen.

## Aktionen des Konfigurationsbildschirms

- **Anmeldung — Schritt 1 / Schritt 2** — siehe oben.
- **Fahrzeuge jetzt aktualisieren** — fordert von jedem Fahrzeug einen
  frischen Status an, liest ihn und aktualisiert die Fahrzeugliste.
- **Abmelden** — löscht die Toyota-Sitzung aus Gladys.

## Szenen

Auslöser (Kategorie **Integrationen** des Szeneneditors):

- **Fahrzeug ver- oder entriegelt** — Filter auf Fahrzeug und neuen Zustand.
  Variablen: `{{triggerEvent.data.state}}` (`locked` / `unlocked`),
  `{{triggerEvent.data.vehicle}}`.
- **Motor per Fernstart gestartet oder gestoppt**.
- **Laden gestartet oder beendet** (Plug-in-Hybride und Elektrofahrzeuge),
  mit `{{triggerEvent.data.battery_level}}`.
- **Wenig Kraftstoff** / **Akku schwach** — der Füllstand ist unter die
  Schwelle der Konfiguration gefallen (standardmäßig 15 %), einmal pro
  Unterschreitung.

Eine von Gladys selbst ausgelöste Änderung (Verriegeln per Szene, über das
Dashboard…) löst diese Auslöser nicht aus: Eine Szene kann keine Schleife
bilden.

Aktionen:

- **Befehl an einen Toyota senden** — ver- oder entriegeln, Motor starten oder
  stoppen, Warnblinker ein oder aus, oder Status aktualisieren. Die Ausgabe
  `success` ist `false` für ein Fahrzeug ohne Remote Connect.
- **Status eines Toyota abrufen** — stellt Verriegelung, Türen, Fenster,
  Motor, Tank, Akku, Laden, Reichweite, Kilometerstand und Position den
  nächsten Aktionen bereit (zum Beispiel: „jeden Abend um 22 Uhr, wenn das
  Auto entriegelt ist, verriegeln und mir eine Nachricht senden“).

## Dashboard

Fügen Sie das Widget **Toyota-Fahrzeug** hinzu und wählen Sie in seinen
Einstellungen ein Fahrzeug. Es zeigt Tank- oder Akkustand, Reichweite und
Kilometerstand (live), den Status von Verriegelung, Türen, Fenstern, Motor und
Laden, die Uhrzeit der letzten Meldung sowie Schaltflächen zum Ver- oder
Entriegeln, zum Starten oder Stoppen des Motors (mit Bestätigung) und zum
Öffnen der Fahrzeugposition auf einer Karte.

## Fehlerbehebung

- **„Toyota hat E-Mail, Passwort oder Code abgelehnt“** — prüfen Sie Ihre
  Zugangsdaten in der Toyota-App, speichern Sie sie erneut und wiederholen Sie
  beide Anmeldeschritte. Ein Code ist nur wenige Minuten gültig.
- **Kein Fahrzeug gefunden** — das Fahrzeug muss in der Toyota-App zum Konto
  hinzugefügt sein. Fahrzeuge vor 2017 haben keine vernetzten Dienste.
- **Schlösser und Türen werden nie aktualisiert** — das
  Remote-Connect-Abonnement ist erforderlich; die mitgelieferte Testphase ist
  möglicherweise abgelaufen.
- **Die Werte sind alt** — ein geparktes Fahrzeug meldet sich nur beim
  Aufwachen. Verwenden Sie **Fahrzeuge jetzt aktualisieren**, um einen
  frischen Status anzufordern.
- Prüfen Sie die Protokolle der Integration (Integrationen → Toyota North
  America → Protokolle). Passwörter, Codes und Tokens werden nie protokolliert.
