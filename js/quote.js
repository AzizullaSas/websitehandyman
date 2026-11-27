// Happy Max — the price the quiz shows while the visitor answers.
//
// Pure functions, no DOM: TV size + wall + hidden cables + the drive to
// the job's ZIP code. Prices come from config.js (`pricing`, `travel`);
// this file only knows the facts that don't change — which ZIP codes are
// on Oahu and what each place is called.
//
// The submit-lead function has the same rules in TypeScript
// (AI AGENT FOR TG/supabase/functions/submit-lead/quote.ts) and decides
// the price that goes into the SMS. Keep the two in step.

(function () {
  "use strict";

  // Oahu ZIP codes people actually type for a home, with the name the
  // card and the CRM show. PO-box-only Honolulu codes (96801–96850 not
  // listed here) are still accepted as "Honolulu".
  const NAMES = {
    "96701": "Aiea", "96706": "Ewa Beach", "96707": "Kapolei", "96709": "Kapolei",
    "96712": "Haleiwa", "96717": "Hauula", "96730": "Kaaawa", "96731": "Kahuku",
    "96734": "Kailua", "96744": "Kaneohe", "96759": "Kunia", "96762": "Laie",
    "96782": "Pearl City", "96786": "Wahiawa", "96789": "Mililani", "96791": "Waialua",
    "96792": "Waianae", "96795": "Waimanalo", "96797": "Waipahu",
    "96813": "Downtown Honolulu", "96814": "Ala Moana / Kakaako", "96815": "Waikiki",
    "96816": "Kaimuki / Diamond Head", "96817": "Kalihi / Nuuanu", "96818": "Salt Lake",
    "96819": "Kalihi / Airport", "96821": "Aina Haina / Niu Valley",
    "96822": "Manoa / Makiki", "96825": "Hawaii Kai", "96826": "Moiliili / McCully",
    "96853": "Hickam", "96854": "Wheeler", "96857": "Schofield Barracks",
    "96858": "Fort Shafter", "96859": "Tripler", "96860": "Pearl Harbor",
    "96861": "Camp Smith", "96862": "Kalaeloa", "96863": "Kaneohe Bay (MCBH)"
  };

  // The quiz's "Where on Oahu is the job?" list (owner, 28.11.2026: pick
  // from a list instead of typing a ZIP). Each place sends its ZIP, so the
  // drive fee and the server's price work exactly as with a typed ZIP. The
  // quiz groups these by the fee in config.travel.fees. One entry per ZIP:
  // two options with the same value couldn't both stay selected.
  const AREAS = [
    ["96701", "Aiea"], ["96814", "Ala Moana / Kakaako"], ["96821", "Aina Haina / Niu Valley"],
    ["96861", "Camp Smith"], ["96813", "Downtown Honolulu"], ["96858", "Fort Shafter"],
    ["96825", "Hawaii Kai"], ["96853", "Hickam"], ["96816", "Kaimuki / Diamond Head / Kahala"],
    ["96819", "Kalihi / Airport"], ["96817", "Kalihi / Nuuanu"], ["96822", "Manoa / Makiki"],
    ["96826", "Moiliili / McCully"], ["96782", "Pearl City"], ["96860", "Pearl Harbor"],
    ["96818", "Salt Lake / Moanalua"], ["96859", "Tripler"], ["96815", "Waikiki"],
    ["96706", "Ewa Beach"], ["96862", "Kalaeloa"], ["96707", "Kapolei / Makakilo"],
    ["96734", "Kailua"], ["96744", "Kaneohe"], ["96863", "Kaneohe Bay (MCBH)"],
    ["96759", "Kunia"], ["96789", "Mililani"], ["96795", "Waimanalo"], ["96797", "Waipahu"],
    ["96712", "Haleiwa"], ["96717", "Hauula"], ["96730", "Kaaawa"], ["96731", "Kahuku"],
    ["96762", "Laie"], ["96857", "Schofield Barracks"], ["96786", "Wahiawa"],
    ["96791", "Waialua"], ["96792", "Waianae / Makaha / Nanakuli"], ["96854", "Wheeler"]
  ].map(([zip, label]) => ({ zip, label }));

  function isOahuZip(zip) {
    if (NAMES[zip]) return true;
    const n = Number(zip);
    return n >= 96801 && n <= 96850;   // Honolulu, incl. PO boxes
  }

  // → { status: "empty" | "incomplete" | "not_oahu" | "ok", zip, name, fee }
  function zipInfo(raw, config) {
    const zip = String(raw || "").replace(/\D/g, "").slice(0, 5);
    if (!zip) return { status: "empty", zip };
    if (zip.length < 5) return { status: "incomplete", zip };
    if (!isOahuZip(zip)) return { status: "not_oahu", zip };
    const fees = ((config || {}).travel || {}).fees || {};
    const fee = typeof fees[zip] === "number" ? fees[zip] : 0;
    return { status: "ok", zip, name: NAMES[zip] || "Honolulu", fee };
  }

  const SIZE_KEYS = {
    'Up to 55"': "tv-upto-55",
    '56" – 65"': "tv-56-65",
    '66" – 85"': "tv-66-85",
    '86" or larger': "tv-86plus"
  };

  const num = (v) =>
    typeof v === "number" ? v : (Array.isArray(v) && typeof v[0] === "number" ? v[0] : null);

  const WIRES_YES = "Yes, hide them";

  /* The price for the answers so far.
       a = { tvSize, wall, wires, mount, zip }
     Returns
       total   — dollars, or null while the TV size gives no number
                 (86"+ is quoted personally; "Not sure" has only a floor)
       head    — what the big number says: "$270", "from $120", "Quoted personally"
       lines   — [{ label, amount }] what makes up the total
       notes   — what could still change it ("+$50 if the wall is concrete")
       final   — true when nothing in `notes` can move the number */
  function compute(a, config) {
    const P = (config || {}).pricing || {};
    const CUR = P.currency || "$";
    const money = (n) => CUR + n;
    const lines = [];
    const notes = [];

    const key = SIZE_KEYS[a.tvSize];
    let base = key ? num(P[key]) : null;
    let head = "";
    if (a.tvSize === "Not sure") {
      const from = num(P["tv-upto-55"]);
      head = from != null ? "from " + money(from) : "";
      notes.push("The price depends on the TV size — Max confirms it with you.");
    } else if (key && base == null) {
      head = "Quoted personally";
      lines.push({ label: "TV mounting, " + a.tvSize.replace(/"/g, "″"), amount: "Max quotes it" });
    } else if (base != null) {
      lines.push({ label: "TV mounting, " + a.tvSize.replace(/"/g, "″"), amount: money(base) });
    }

    let total = base;
    const add = (label, n) => {
      lines.push({ label, amount: "+" + money(n) });
      if (total != null) total += n;
    };

    const concrete = num(P["addon-concrete"]);
    if (concrete != null) {
      if (a.wall === "Concrete" || a.wall === "Brick") add(a.wall + " wall", concrete);
      else if (a.wall === "Not sure") notes.push("+" + money(concrete) + " if the wall turns out to be concrete or brick.");
    }

    const wires = num(P["addon-wire-hiding"]);
    if (wires != null) {
      if (a.wires === WIRES_YES) add("Cables hidden, materials included", wires);
      else if (a.wires === "Not sure") notes.push("+" + money(wires) + " if you'd like the cables hidden.");
    }

    const z = zipInfo(a.zip, config);
    if (z.status === "ok") {
      if (z.fee > 0) add("Drive to " + z.name, z.fee);
      else lines.push({ label: "Drive to " + z.name, amount: "included" });
    } else {
      const fees = Object.values(((config || {}).travel || {}).fees || {}).filter((n) => typeof n === "number");
      if (fees.length) {
        notes.push("Outside Honolulu the drive adds " + money(Math.min.apply(null, fees)) +
          "–" + money(Math.max.apply(null, fees)) + " — you'll pick your area next.");
      }
    }

    if (a.mount === "No — bring one" || a.mount === "Recommend one") {
      notes.push("Plus the mount itself — choosing it and bringing it is free.");
    }

    if (total != null) head = money(total);
    const certain = notes.filter((n) => n.indexOf("Plus the mount") !== 0).length === 0;
    return { total, head, lines, notes, final: total != null && certain, zip: z };
  }

  window.HappyMaxQuote = { zipInfo, compute, isOahuZip, WIRES_YES, AREAS };
})();
