# Il Tavolo del Narratore

Schede personaggio, dadi e stanze online per campagne di gioco di ruolo per 2-3 giocatori.

## Stanza online

Il collegamento è diretto tra i dispositivi (WebRTC, PeerJS per trovarsi). Se le due reti non lo permettono, dopo pochi secondi si passa da un broker MQTT pubblico (EMQX o HiveMQ): i messaggi sono cifrati con una chiave ricavata dal codice stanza, quindi il codice va dato solo a chi gioca.
