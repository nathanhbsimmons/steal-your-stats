// API payloads shared by the e2e tests (*.e2e.ts) and the Playwright specs (*.spec.ts).

export const mockWeather = { temp: 72, code: 1, label: 'Mainly clear and here comes the sunshine' }

export const mockVenues = {
  total: 3,
  venues: [
    { name: 'Winterland Arena', city: 'San Francisco', state: 'CA', country: 'US', showCount: 51, firstYear: 1967, lastYear: 1978 },
    { name: 'Fillmore West',    city: 'San Francisco', state: 'CA', country: 'US', showCount: 44, firstYear: 1968, lastYear: 1971 },
    { name: 'Fillmore East',    city: 'New York',      state: 'NY', country: 'US', showCount: 26, firstYear: 1968, lastYear: 1971 },
  ],
}

export const mockVenueSongs = {
  songs: [
    { name: 'Dark Star',        count: 38 },
    { name: 'Casey Jones',      count: 32 },
    { name: 'Truckin\'',        count: 29 },
    { name: 'Ripple',           count: 21 },
    { name: 'Friend of the Devil', count: 18 },
  ],
}

export const mockSongFacts = {
  songTitle: 'Dark Star',
  aliases: ['darkstar'],
  totalPerformances: 135,
  first: { date: '1968-04-02', venue: 'Carousel Ballroom', city: 'San Francisco', country: 'US', url: '' },
  last:  { date: '1995-03-29', venue: 'The Omni',          city: 'Atlanta',       country: 'US', url: '' },
}

export const mockPositionFacts = {
  opener: { count: 2, shows: [
    { date: '1970-02-11', venue: 'Winterland Arena', city: 'San Francisco', country: 'US', url: '' },
    { date: '1969-11-02', venue: 'Fillmore West', city: 'San Francisco', country: 'US', url: '' },
  ]},
  closer: { count: 1, shows: [
    { date: '1972-08-27', venue: 'Old Renaissance Faire Grounds', city: 'Veneta', country: 'US', url: '' },
  ]},
  encore: { count: 0, shows: [] },
}

export const mockVersions = {
  tracks: [
    { id: 'ds-1', showDate: '1977-05-08', venue: 'Barton Hall', city: 'Ithaca', country: 'US', durationSec: 817 },
    { id: 'ds-2', showDate: '1972-08-27', venue: 'Old Renaissance Faire Grounds', city: 'Veneta', country: 'US', durationSec: 2341 },
    { id: 'ds-3', showDate: '1970-02-11', venue: 'Winterland Arena', city: 'San Francisco', country: 'US', durationSec: 1240 },
  ],
  extremes: {
    longest:  { id: 'ds-2', showDate: '1972-08-27', venue: 'Old Renaissance Faire Grounds', city: 'Veneta', country: 'US', durationSec: 2341 },
    shortest: { id: 'ds-1', showDate: '1977-05-08', venue: 'Barton Hall', city: 'Ithaca', country: 'US', durationSec: 817 },
  },
  songTitle: 'Dark Star',
}

export const mockSongSearchResults = {
  songs: [{ title: 'dark star', displayTitle: 'Dark Star', aliases: ['Darkstar'] }],
  total: 1,
}

export const mockNoSongResults = { songs: [], total: 0 }

export const mockVenueShows = {
  shows: [
    { date: '1971-10-21', venue: 'Fillmore East', city: 'New York', state: 'NY', country: 'US', songs: [] },
    { date: '1970-09-19', venue: 'Fillmore East', city: 'New York', state: 'NY', country: 'US', songs: [] },
  ],
}

export const mockShowDetail = {
  date: '1977-05-08',
  venue: 'Barton Hall, Cornell University',
  city: 'Ithaca',
  state: 'NY',
  country: 'US',
  sets: [
    { name: 'Set 1', encore: false, songs: ['Scarlet Begonias', 'Fire on the Mountain'] },
    { name: 'Set 2', encore: false, songs: ['Estimated Prophet', 'Morning Dew'] },
  ],
  totalSongs: 4,
}

export const mockStats = {
  showsPerYear: Array.from({ length: 31 }, (_, i) => ({ year: 1965 + i, count: Math.floor(Math.random() * 80) + 10 })),
  leaderboard: [
    { name: 'Playing in the Band', count: 477, pct: 100 },
    { name: 'Dark Star',           count: 135, pct: 28 },
    { name: 'Casey Jones',         count: 120, pct: 25 },
  ],
}

export const mockStatsSummary = { totalShows: 2333, uniqueSongs: 442, hoursArchived: 6299, lastUpdated: null }

export const mockOnThisDay = {
  shows: [{
    date: '1977-05-08', year: 1977,
    venue: 'Barton Hall', city: 'Ithaca', state: 'NY', country: 'US',
    songs: ['Scarlet Begonias', 'Fire on the Mountain'],
  }],
}

export const mockShowOfTheDay = {
  dateKey: '1977-05-08',
  shows: mockOnThisDay.shows,
  featured: mockOnThisDay.shows[0],
  showDetail: mockShowDetail,
  archive: null,
  complete: true,
  computedAt: 0,
}

export const mockShowOfTheDayEmpty = {
  dateKey: '1977-05-08',
  shows: [],
  featured: null,
  showDetail: null,
  archive: null,
  complete: true,
  computedAt: 0,
}

export const mockSongsList = {
  songs: [
    { title: 'althea',           displayTitle: 'Althea',           aliases: [] },
    { title: 'bertha',           displayTitle: 'Bertha',           aliases: [] },
    { title: 'dark star',        displayTitle: 'Dark Star',        aliases: ['Darkstar'] },
    { title: 'estimated prophet', displayTitle: 'Estimated Prophet', aliases: [] },
    { title: 'fire on the mountain', displayTitle: 'Fire on the Mountain', aliases: [] },
  ],
  total: 5,
}

export const mockMemberShows = {
  shows: [
    { date: '1977-05-08', venue: 'Barton Hall', city: 'Ithaca', state: 'NY', country: 'US', songCount: 19 },
    { date: '1977-05-09', venue: 'Buffalo Coliseum', city: 'Buffalo', state: 'NY', country: 'US', songCount: 17 },
  ],
  total: 2,
  page: 1,
  itemsPerPage: 20,
}

export const mockEraShows = {
  shows: [
    { id: 'gd72-05-26', date: '1972-05-26', venue: 'Strand Lyceum', city: 'London', state: null, country: 'GB' },
    { id: 'gd73-02-09', date: '1973-02-09', venue: 'Maples Pavilion', city: 'Stanford', state: 'CA', country: 'US' },
  ],
  total: 2,
  page: 1,
}

export const mockEraTopSongs = {
  songs: [
    { name: 'Dark Star',       count: 64 },
    { name: 'Playing in the Band', count: 58 },
    { name: 'Truckin\'',       count: 42 },
  ],
}

// ── Archive.org ──────────────────────────────────────────────────────────────

export const mockArchiveShow = {
  identifier: 'gd77-05-08.test',
  title: 'Grateful Dead Live at Barton Hall on 1977-05-08',
  creator: 'Grateful Dead',
  date: '1977-05-08T00:00:00Z',
  licenseurl: '',
  rights: '',
}

const archiveTrack = (n: number, title: string) => ({
  id: `gd77-05-08-t${n}`,
  name: `gd77-05-08d1t0${n}.mp3`,
  title,
  url: `https://archive.org/download/gd77-05-08.test/t0${n}.mp3`,
  duration: 30,
  showDate: '1977-05-08',
  venue: 'Barton Hall',
  city: 'Ithaca',
  archiveItemId: mockArchiveShow.identifier,
})

/** The first two songs of the show. The app only queues tracks that match the setlist. */
export const mockArchiveTracks = { tracks: [archiveTrack(1, 'Minglewood Blues'), archiveTrack(2, 'Loser')] }

/** 30 seconds of silence as an 8 kHz mono WAV, so the player has something real to play. */
export const silentAudio = (() => {
  const samples = 8000 * 30
  const wav = Buffer.alloc(44 + samples, 128)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + samples, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34)
  wav.write('data', 36); wav.writeUInt32LE(samples, 40)
  return wav
})()
