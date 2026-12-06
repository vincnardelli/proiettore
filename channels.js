// Canali news, condivisi da proiettore e telecomando.
// hls = flusso diretto da cui estrarre fotogrammi veri per le immagini fisse.
// yt = codice della diretta YouTube (serve anche per l'immagine fissa); src = lettore ufficiale, se YouTube non si può incorporare.
var CHANNELS = [
  { name: 'Sky TG24', yt: 'DBkiOifHkVE', src: 'https://player.sky.it/player/external.html?id=1&live=true&autostart=true&mute=false' },
  { name: 'Euronews', yt: 'pUcmpyynASM' },
  { name: 'Sky News', yt: '53SxFKpbKDE' },
  { name: 'Al Jazeera', yt: 'gCNeDWCI0vo', hls: 'https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8' },
  { name: 'France 24', yt: 'HvZt-nh9sGg', hls: 'https://live.france24.com/hls/live/2037218-b/F24_EN_HI_HLS/master_500.m3u8' },
  { name: 'Bloomberg', yt: 'QB5BNdBFujE', hls: 'https://www.bloomberg.com/media-manifest/streams/eu.m3u8' }
];
function channelThumb(c, big) {
  return 'https://i.ytimg.com/vi/' + c.yt + '/' + (big ? 'maxresdefault_live' : 'hqdefault_live') + '.jpg?t=' + Math.floor(Date.now() / 60000);
}
