// Canali news, condivisi da proiettore e telecomando.
// yt = codice della diretta YouTube (serve anche per l'immagine fissa); src = lettore ufficiale, se YouTube non si può incorporare.
var CHANNELS = [
  { name: 'Sky TG24', yt: 'DBkiOifHkVE', src: 'https://player.sky.it/player/external.html?id=1&live=true&autostart=true&mute=false' },
  { name: 'Euronews', yt: 'pUcmpyynASM' },
  { name: 'Sky News', yt: '53SxFKpbKDE' },
  { name: 'Al Jazeera', yt: 'gCNeDWCI0vo' },
  { name: 'France 24', yt: 'HvZt-nh9sGg' },
  { name: 'Bloomberg', yt: 'QB5BNdBFujE' }
];
function channelThumb(c, big) {
  return 'https://i.ytimg.com/vi/' + c.yt + '/' + (big ? 'maxresdefault_live' : 'hqdefault_live') + '.jpg?t=' + Math.floor(Date.now() / 60000);
}
