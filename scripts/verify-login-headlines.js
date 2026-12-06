// Login "Right now" panel (v5.3): English, supply-chain-relevant headlines
// only, cleaned of source names, with place and time. Titles below are real
// ones from the production /login feed on Dec 6, 2026.
require("./verify-alias");
const { selectLoginHeadlines, relativeTime, cleanHeadline } = require("../.verify/loginHeadlines.js");

let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label} -> got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

let n = 0;
const ev = (title, o = {}) => ({
  id: `e${++n}`, title, url: "", date: "2026-12-06T16:00:00Z", sourceDomain: "example.com", sourceCountry: "",
  category: "General", severity: 1, region: "Unknown", ...o,
});
const noaa = (title, severity, date) => ev(title, { sourceDomain: "weather.gov", category: "Weather", severity, region: "North America", date });

const feed = [
  noaa("Tornado Warning issued December 6 at 4:53PM CST until December 6 at 5:45PM CST by NWS Birmingham AL", 3, "2026-12-06T16:53:00-06:00"),
  noaa("Tornado Warning issued December 6 at 4:51PM CST until December 6 at 5:00PM CST by NWS Birmingham AL", 3, "2026-12-06T16:51:00-06:00"),
  noaa("Tornado Warning issued December 6 at 4:47PM CST until December 6 at 5:30PM CST by NWS Birmingham AL", 3, "2026-12-06T16:47:00-06:00"),
  noaa("Blizzard Warning issued December 6 at 12:13PM AKST until December 7 at 9:00AM AKST by NWS Fairbanks AK", 3, "2026-12-06T12:13:00-09:00"),
  ev("Gulftainer acquires Bangkok terminal, expands China-Gulf links", { sourceDomain: "joc.com", category: "Port", severity: 3, region: "Asia Pacific", date: "2026-11-24T17:59:15.000Z" }),
  ev("Seaborne trade to flatline in 2026 on geopolitics, port congestion, UNCTAD warns", { sourceDomain: "freightwaves.com", category: "Port", severity: 2, date: "2026-12-04T12:00:00.000Z" }),
  ev("Five oil tankers catch fire in Strait of Hormuz , Iran says  | Peak Oil News and Message Boards", { sourceDomain: "peakoil.com", category: "Geopolitical", date: "2026-12-06T04:15:00Z" }),
  ev("Ukraine Zelenskiy urges US to change tactics on Russia", { sourceDomain: "aol.com" }),
  ev("Collateral damage", { sourceDomain: "sundaytimes.lk" }),
  ev("Israel electricity prices to rise by 2 . 17 % in January 2027", { sourceDomain: "jpost.com" }),
  ev("Hyderabad : శ్రీశైలం జాతీయ రహదారి , ఓఆర్‌ఆర్‌పై ప్రత్యేక ట్రాఫిక్‌ ఆంక్షలు", { sourceDomain: "eenadu.net" }),
  ev("伊朗拒绝  非战非和  特朗普考虑恢复打击 美民众不愿战事扩大", { sourceDomain: "baijiahao.baidu.com" }),
  ev("Ведущий из США Дор заявил о фашистской цензуре в Европе из - за санкций ЕС", { sourceDomain: "life.ru" }),
  ev("  Voilà zéro éclairage avec un athlète en équipe de France    : ce club dathlétisme en conflit", { sourceDomain: "midilibre.fr" }),
  ev("Rusko chystá nové útoky , chce úplný black - out na Ukrajině , varoval Zelenskyj", { sourceDomain: "ceskenoviny.cz" }),
];

console.log("-- selection --");
const picked = selectLoginHeadlines(feed);
check("headlines", picked.map(h => h.headline), [
  "Tornado Warning",
  "Blizzard Warning",
  "Seaborne trade to flatline in 2026 on geopolitics, port congestion, UNCTAD warns",
  "Five oil tankers catch fire in Strait of Hormuz, Iran says",
]);
check("places", picked.map(h => h.place), ["Birmingham, AL", "Fairbanks, AK", null, null]);
check("newest Birmingham warning kept", picked[0].date, "2026-12-06T16:53:00-06:00");
check("at most 4 by default", selectLoginHeadlines(feed.concat(feed.map(e => ({ ...e, id: e.id + "x", title: e.title + " again" })))).length <= 4, true);
check("max respected", selectLoginHeadlines(feed, 2).length, 2);
check("nothing qualifies -> []", selectLoginHeadlines(feed.slice(7)), []);
check("empty feed -> []", selectLoginHeadlines([]), []);
check("region used as place", selectLoginHeadlines([ev("Dockworkers strike at Antwerp port", { region: "Europe" })]).map(h => h.place), ["Europe"]);

console.log("-- variety: one of each headline first --");
const storms = ["Tallahassee FL", "Peachtree City GA", "Paducah KY", "Birmingham AL", "Jackson MS"].map((office, i) =>
  noaa(`Tornado Warning issued December 6 at 5:0${i}PM CST until December 6 at 6:00PM CST by NWS ${office}`, 3, `2026-12-06T17:0${i}:00-06:00`));
const trade = [
  ev("Dockworkers strike halts cargo at Antwerp", { severity: 2, region: "Europe", date: "2026-12-06T10:00:00Z" }),
  ev("New tariffs on steel imports take effect", { severity: 2, date: "2026-12-06T09:00:00Z" }),
];
check("tornado warnings don't fill the panel", selectLoginHeadlines(storms.concat(trade)).map(h => `${h.headline} · ${h.place}`), [
  "Tornado Warning · Jackson, MS",
  "Dockworkers strike halts cargo at Antwerp · Europe",
  "New tariffs on steel imports take effect · null",
  "Tornado Warning · Birmingham, AL",
]);

console.log("-- relevance --");
const keep = t => selectLoginHeadlines([ev(t)]).length === 1;
check("labour strike kept", keep("Dockworkers strike halts cargo at Antwerp"), true);
check("rail workers strike kept", keep("German rail workers to strike on Monday"), true);
check("military strikes dropped", keep("Israel strikes Hezbollah targets in Lebanon"), false);
check("tariffs kept", keep("New U.S. tariffs on China goods sets up another trans-Pacific shipping rush"), true);
check("factory fire kept", keep("Fire shuts Samsung factory in Pyeongtaek"), true);
check("'report' is not 'port'", keep("Analysts report strong quarter for retailers"), false);
check("one accented letter still English", keep("Zürich freight hub closes after flood"), true);
check("Spanish with a loanword dropped", keep("Huelga en el puerto: el cargo llegó tarde según la naviera española"), false);

console.log("-- cleaning --");
check("pipe suffix", cleanHeadline("Port of LA reopens | The Loadstar", "theloadstar.com"), "Port of LA reopens");
check("dash suffix matching the source", cleanHeadline("Red Sea attacks push freight rates up - Reuters", "reuters.com"), "Red Sea attacks push freight rates up");
check("dash inside a headline kept", cleanHeadline("Rubber - Rice Pact 74 years on", "sundaytimes.lk"), "Rubber - Rice Pact 74 years on");
check("GDELT spacing", cleanHeadline("Tariffs Are Failing the U . S . Economy , analysts say", "fool.com"), "Tariffs Are Failing the U.S. Economy, analysts say");
check("decimal spacing", cleanHeadline("Prices rise by 2 . 17 %", "x.com"), "Prices rise by 2.17%");

console.log("-- relativeTime --");
const now = Date.parse("2026-12-06T23:00:00Z");
check("just now", relativeTime("2026-12-06T22:59:30Z", now), "Just now");
check("minutes", relativeTime("2026-12-06T22:15:00Z", now), "45 min ago");
check("hours", relativeTime("2026-12-06T20:00:00Z", now), "3 h ago");
check("days", relativeTime("2026-12-04T20:00:00Z", now), "2 d ago");
check("offset dates", relativeTime("2026-12-06T16:53:00-06:00", now), "7 min ago");
check("unparseable -> null", relativeTime("not a date", now), null);
check("far future -> null", relativeTime("2026-12-07T23:00:00Z", now), null);

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all passed");
