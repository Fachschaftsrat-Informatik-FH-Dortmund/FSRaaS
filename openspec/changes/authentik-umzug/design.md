## Context

Das Backend prüft genau einen Issuer, die App kennt genau einen. Ein Parallelbetrieb
beider Instanzen ist deshalb nicht vorgesehen.

## Decisions

**Neuaufbau statt Datenübernahme.** An der bisherigen Instanz hängt nur diese App.
Das Backend verwendet Konto-Kennungen ausschließlich im Verwaltungsprotokoll, eine
Übernahme brächte nur alte Konten und Schlüssel mit.

**Gruppe über den Ablauf der ersten Anmeldung.** Ein eigener Ablauf vergibt
`FB4-Studierende` beim Anlegen des Kontos und ist nur nach Anmeldung bei einer
externen Quelle erreichbar. Ein nachträglicher Entzug von Hand bleibt dadurch
bestehen und wird nicht bei der nächsten Anmeldung überschrieben.

**Keine Verknüpfung über die E-Mail-Adresse.** Sie würde erlauben, ein bestehendes
Konto samt Rollen über eine gleichlautende Adresse zu übernehmen.

**Dienstkonto mit engen Rechten.** Das Backend braucht nur die Mitgliedschaft in zwei
Gruppen. Die Rechte hängen deshalb an diesen Gruppen statt an einer Admin-Rolle.

**Client Secret nur in Authentik.** Der Blueprint legt die Quelle einmalig mit
Platzhaltern an und überschreibt sie danach nicht.

## Risks / Trade-offs

- Zwischen der Umstellung von Backend und App lehnt das Backend Anmeldungen mit 401
  ab. Beide werden unmittelbar nacheinander umgestellt.
- Läuft das Client Secret ab, scheitert die Anmeldung über die Hochschule.
