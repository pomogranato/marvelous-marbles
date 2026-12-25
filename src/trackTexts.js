/* ============================================================
   Große, fertige Bahnen in der Bahn-Notation

   Jede Bahn ist hier als Text beschrieben (Format und Prüfungen:
   src/trackParser.js). models.js liest die Texte beim Start ein und
   baut daraus Baupläne; ein Fehler in der Notation oder ein
   Entwurfsfehler (Kollision, falsche Ebene, fehlendes Teil) führt
   auf der Modellkarte zu einer Meldung statt zu einem kaputten Plan.

   Die Teilefolgen wurden mit der Engine gesucht (gewichteter Random
   Walk auf dem Stud-Raster) und anschließend vom Prüfer nachgerechnet;
   nachprüfbar mit `npm test` (scripts/check-tracks.mjs).
   ============================================================ */

export const TRACK_TEXTS = [
  /* ------------------------------------------------------------------
     9 Ebenen, 35 Teile, 15 Über-/Unterführungen, zwei Kreuzungen.
     ------------------------------------------------------------------ */
  `
# Giganten-Achterbahn: die wilde Fahrt über den ganzen Tisch
id: giganten-achterbahn
name: Giganten-Achterbahn
beschreibung: Neun Ebenen, 35 Teile und 15 Über- und Unterführungen – die Kugel kreuzt ihre eigene Bahn immer wieder. Die Königsdisziplin aus dem mega-Set.
set: mega585
start: 16 12 ost 9
tunnel: 4 11 19 25 27 29 32
teile: start c4l s2 r4 c2l s2 cr4l c2l c4r s2 s4 cr4r
  c2r c4l cr4r c2r c4l cr4l s4 cr4l c2l c4r r2 c2l s4
  c4l r4 c2l s4 c2l x2 r4 s2 c4l end
`,

  /* ------------------------------------------------------------------
     Die längste Bahn der Bibliothek: 35 Teile, über 140 Noppen Strecke.
     ------------------------------------------------------------------ */
  `
# Riesen-Schlange: lang, verschlungen, mit Kehren und Wenden
id: riesen-schlange
name: Riesen-Schlange
beschreibung: Über 130 Noppen Strecke und 32 Teile: Die Bahn schlängelt sich in weiten Bögen, mit Kehre und Wenderutsche einmal quer über den Tisch. Am Ende fährt die Kugel unter der eigenen Start-Geraden hindurch.
set: mega585
start: 23 20 west 9
tunnel: 3 4 6 10 12 14 16 28
teile: start c2l s8 r4 c4r s8 wr6 c4l cr4r s4 c4r r4 c4r s8
  cr4r s8 c4r cr4l x2 c4l cr4l s2 c2l c2r c2l r2 c2l s4 r2
  c4r s4 end
`,

  /* ------------------------------------------------------------------
     Viele Tunnel, viele Rutschen: die Kugel taucht ständig ab.
     ------------------------------------------------------------------ */
  `
# Tunnel-Labyrinth: elf Tunneldächer, 37 Teile
id: tunnel-labyrinth
name: Tunnel-Labyrinth
beschreibung: 37 Teile und elf Tunneldächer: Die Kugel verschwindet im Dunkeln und taucht ganz woanders wieder auf. Wer die Tunnel zählt, kommt beim Nachbauen ins Schwitzen.
set: mega585
start: 6 17 sued 9
tunnel: 3 4 7 13 14 16 17 19 23 28 31
teile: start c2l s4 r4 c2l c4l r4 x2 c2l c2r s2 c2r r4
  s4 c4r r4 s8 cr4r s4 w6 r2 c2l r4 c4l c2r c4l c2l r4
  s2 c2l s4 c2r r2 c4r c2r c2l end
`,

  /* ------------------------------------------------------------------
     Die große Bahn fürs maxi-Set (213 Teile): 7 Ebenen, 28 Teile.
     ------------------------------------------------------------------ */
  `
# Turbo-Karussell: die große Bahn fürs maxi-Set
id: turbo-karussell
name: Turbo-Karussell
beschreibung: Auch ohne mega-Set riesig: sieben Ebenen, 28 Teile und neun Kreuzungen – lauter kurze Rutschen, damit die Kugel im Karussell nie zu langsam wird.
set: maxi213
start: 13 19 ost 7
tunnel: 10 17 18 21
teile: start cr4r x2 c2l s2 c4l cr4l c2r c4l r4 c2l s2 cr4l
  c2r s2 c2r s4 r4 c4r c4r r4 c4l c2r r2 c2r s2 c4r end
`,
];
