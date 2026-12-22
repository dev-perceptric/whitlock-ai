import { clean, orgKey } from "./fact-text";

// Compares the names medical records use: providers, specialties, tests, body parts and medicines.
// The same clinic is written many ways, so names are compared by the words that set them apart.
// No server code here, so the browser can use it too.

const MIN_WORD = 4;

/** Specialties, and the words in a name that show them. The first match wins. */
const SPECIALTY_WORDS: [string, string[]][] = [
  ["urgent care", ["urgent care", "walk in", "walkin", "immediate care", "minute clinic"]],
  ["ambulance", ["ambulance", "ems", "emergency medical service", "emergency medical services", "emergency medical response", "paramedic", "paramedics", "fire rescue", "fire department", "medical transport", "air medical"]],
  ["pharmacy", ["pharmacy", "pharmacies", "drugstore", "drug store", "walgreens", "cvs", "rite aid", "apothecary"]],
  ["equipment", ["medical supply", "medical supplies", "medical equipment", "dme", "orthotics", "prosthetics"]],
  ["surgery center", ["surgery center", "surgical center", "ambulatory surgery"]],
  ["hospital", ["hospital", "medical center"]],
  ["physical therapy", ["physical therapy", "physical therapist", "physiotherapy", "pt", "rehab", "rehabilitation"]],
  ["occupational therapy", ["occupational therapy", "occupational therapist"]],
  ["chiropractic", ["chiropractic", "chiropractor", "chiro", "spinal adjustment"]],
  ["neurosurgery", ["neurosurgery", "neurosurgeon", "neurosurgical", "neurological surgery"]],
  ["neurology", ["neurology", "neurologist", "neurological"]],
  ["pain management", ["pain management", "pain center", "pain clinic", "pain medicine", "pain specialist", "interventional pain", "pain"]],
  ["orthopedics", ["orthopedic", "orthopedics", "orthopedist", "ortho", "spine", "joint", "hand surgeon", "hand specialist"]],
  ["anesthesia", ["anesthesia", "anesthesiology", "anesthesiologist"]],
  ["lab", ["laboratory", "laboratories", "lab", "labs", "pathology", "quest diagnostics", "labcorp"]],
  ["radiology", ["radiology", "radiologist", "radiologists", "imaging", "diagnostic imaging", "mri", "x ray"]],
  ["emergency", ["emergency", "er", "ed"]],
  ["mental health", ["psychology", "psychologist", "psychiatry", "psychiatrist", "counseling", "counselor", "therapist", "behavioral health", "mental health", "psychotherapy"]],
  ["primary care", ["primary care", "family medicine", "family practice", "family doctor", "family physician", "internal medicine", "pcp", "general practitioner"]],
  ["dentistry", ["dental", "dentist", "dentistry", "oral surgery", "maxillofacial"]],
  ["eye care", ["ophthalmology", "ophthalmologist", "optometry", "optometrist", "eye"]],
  ["ear, nose and throat", ["ent", "otolaryngology", "otolaryngologist", "audiology", "vestibular"]],
  ["podiatry", ["podiatry", "podiatrist", "foot and ankle"]],
  ["dermatology", ["dermatology", "dermatologist", "plastic surgery", "plastic surgeon"]],
  ["cardiology", ["cardiology", "cardiologist"]],
];
export const SPECIALTIES = SPECIALTY_WORDS.map(([name]) => name);

/** Other spellings, and the short forms bills and claim lists print. Made the same before names are compared. */
const SPELLING: Record<string, string> = {
  ...{ orthopaedic: "orthopedic", orthopaedics: "orthopedics", orthopaedist: "orthopedist", orthopedists: "orthopedics", centre: "center", saint: "st", mount: "mt", fort: "ft" },
  ...{ reg: "regional", regl: "regional", med: "medical", ctr: "center", cntr: "center", hosp: "hospital", mem: "memorial", meml: "memorial", univ: "university", comm: "community", cmty: "community", gen: "general", natl: "national", cty: "county", cnty: "county" },
  ...{ assoc: "associates", assocs: "associates", assn: "association", grp: "group", hlth: "health", svc: "service", svcs: "services", emerg: "emergency", amb: "ambulance", fam: "family", phys: "physical", ther: "therapy", rad: "radiology", img: "imaging", diag: "diagnostic", surg: "surgery", neuro: "neurology", chiro: "chiropractic" },
};

/** Words that many providers share, and letters after a doctor's name. They do not tell two apart. */
const SHARED = new Set([
  ...["the", "an", "in", "of", "at", "and", "for", "on", "by", "from", "with", "near", "her", "his", "their", "client", "patient", "local", "outside", "another", "unnamed", "unknown"],
  ...["hospital", "hospitals", "medical", "center", "clinic", "clinics", "group", "associates", "association", "health", "healthcare", "system", "systems", "department", "dept", "division", "room", "service", "services", "care", "physician", "physicians", "doctor", "doctors", "dr", "specialist", "specialists", "institute", "outpatient", "inpatient", "general", "practice", "office", "offices", "medicine", "partners", "professional", "professionals", "corp", "co", "inc", "llc", "pllc", "pc", "llp", "ltd", "company", "surgery", "surgical", "surgeon", "surgeons", "diagnostic", "diagnostics", "therapy", "management", "wellness"],
  ...["md", "do", "dc", "np", "rn", "pa", "dpt", "mpt", "phd", "psyd", "faaos", "facs", "fnp", "aprn", "dds", "dmd", "lcsw", "ot", "otr", "atc", "mr", "ms", "mrs", "jr", "sr"],
  ...SPECIALTY_WORDS.flatMap(([, words]) => words.flatMap((w) => w.split(" "))),
]);

const COMPANY_ENDINGS = ["inc", "llc", "ltd", "pc", "llp", "pllc", "corp"];
/** "Alder Co. EMS" is a county. "Smith & Co." is a company. */
const isCounty = (words: string[], i: number) => words[i] === "co" && i > 0 && words[i - 1] !== "and" && i < words.length - 1 && !COMPANY_ENDINGS.includes(words[i + 1]);
/** The words of a name in one spelling. "Mary's" and "Marys" are the same word. */
const spelled = (text: string) => clean(text.replaceAll("&", " and ").replace(/['\u2019]/g, "")).map((w, i, all) => (isCounty(all, i) ? "county" : (SPELLING[w] ?? w)));
/** "marys" and "mary" are one name. */
const single = (w: string) => (w.length > MIN_WORD - 1 && w.endsWith("s") ? w.slice(0, -1) : w);
/** True when the words hold this phrase, as whole words. */
const holds = (words: string[], phrase: string) => ` ${words.join(" ")} `.includes(` ${phrase} `);
const firstOf = (table: [string, string[]][], words: string[]) => table.find(([, phrases]) => phrases.some((p) => holds(words, p)))?.[0] ?? "";

/** The specialty a name shows, or "" when it does not show one. */
export const specialtyOf = (name: string): string => firstOf(SPECIALTY_WORDS, spelled(name));

/** The words that set a provider apart: "Mercy General Hospital" gives "mercy". Initials are left out. */
export const nameWords = (name: string): string[] => [...new Set(spelled(name).filter((w) => w.length > 1 && !SHARED.has(w)).map(single))];

/** A provider's name and what they do. */
export type Named = { name: string; specialty: string };
export const named = (name: string, specialty = ""): Named => ({ name, specialty: SPECIALTIES.includes(specialty) ? specialty : specialtyOf(name) });

/** These bill and keep records on their own, even when they share a hospital's name. */
const STANDS_ALONE = ["urgent care", "pharmacy", "ambulance", "primary care", "equipment", "chiropractic", "dentistry"];

/** Whether two specialties can be one provider. A hospital has many departments. */
function fits(a: string, b: string): boolean {
  if (!a || !b || a === b) return true;
  const other = a === "hospital" ? b : b === "hospital" ? a : null;
  return other !== null && !STANDS_ALONE.includes(other);
}

/** Whether two specialties are the same kind of care. An emergency room is part of a hospital. */
export const sameSpecialty = (a: string, b: string) => !!a && (a === b || (["emergency", "hospital"].includes(a) && ["emergency", "hospital"].includes(b)));

export function sameNamed(a: Named, b: Named): boolean {
  const [x, y] = [orgKey(a.name), orgKey(b.name)];
  if (!x || !y) return false;
  if (x === y) return true;
  if (!fits(a.specialty, b.specialty)) return false;
  const [p, q] = [nameWords(a.name), nameWords(b.name)];
  if (!p.length || !q.length) return !p.length && !q.length && sameSpecialty(a.specialty, b.specialty);
  const [few, many] = p.length <= q.length ? [p, q] : [q, p];
  return few.every((w) => many.includes(w));
}
export const sameProvider = (a: string, b: string) => sameNamed(named(a), named(b));

/** A short form of a provider that stays the same when the name is written another way. */
export const providerKey = (p: Named) => nameWords(p.name).sort().join(" ") || p.specialty || orgKey(p.name);

// ---------------------------------------------------------------------------
// Tests and scans
// ---------------------------------------------------------------------------

const TESTS: [string, string[]][] = [
  ["mra", ["mra"]],
  ["mri", ["mri", "magnetic resonance"]],
  ["ct", ["ct", "cat scan", "computed tomography"]],
  ["emg", ["emg", "nerve conduction", "electrodiagnostic", "electromyography", "ncs", "ncv"]],
  ["ultrasound", ["ultrasound", "sonogram", "doppler", "duplex"]],
  ["bone scan", ["bone scan"]],
  ["x-ray", ["x ray", "x rays", "xray", "xrays", "radiograph", "radiographs", "plain film", "plain films"]],
  ["eeg", ["eeg", "electroencephalogram"]],
  ["ekg", ["ekg", "ecg", "electrocardiogram"]],
  ["blood test", ["blood", "lab", "labs", "cbc", "metabolic panel", "urinalysis", "laboratory"]],
];
const BODY: [string, string[]][] = [
  ["neck", ["cervical", "neck", "c spine"]],
  ["lower back", ["lumbar", "lumbosacral", "low back", "lower back", "l spine"]],
  ["mid back", ["thoracic", "t spine", "mid back", "upper back"]],
  ["shoulder", ["shoulder", "shoulders", "rotator cuff"]],
  ["elbow", ["elbow"]],
  ["wrist", ["wrist"]],
  ["hand", ["hand", "finger", "thumb"]],
  ["hip", ["hip"]],
  ["knee", ["knee"]],
  ["ankle", ["ankle"]],
  ["foot", ["foot", "toe"]],
  ["head", ["head", "brain", "skull", "cranial"]],
  ["chest", ["chest", "rib", "ribs"]],
  ["abdomen", ["abdomen", "abdominal"]],
  ["pelvis", ["pelvis", "pelvic"]],
];
const SIDES = ["left", "right"];

type TestParts = { test: string; parts: string[]; sides: string[]; words: string[] };
function testParts(what: string): TestParts {
  const words = spelled(what);
  return { test: firstOf(TESTS, words), parts: BODY.filter(([, p]) => p.some((x) => holds(words, x))).map(([name]) => name), sides: SIDES.filter((s) => words.includes(s)), words };
}

const overlap = (a: string[], b: string[]) => !a.length || !b.length || a.some((x) => b.includes(x));

/** Whether these results, together, cover a test that was ordered. */
export function resultCovers(ordered: string, results: string[]): boolean {
  const o = testParts(ordered);
  const same = results.map(testParts).filter((r) => (o.test ? r.test === o.test : o.words.filter((w) => w.length >= MIN_WORD).every((w) => r.words.includes(w))) && overlap(o.sides, r.sides));
  return same.length > 0 && o.parts.every((p) => same.some((r) => !r.parts.length || r.parts.includes(p)));
}

/** The same test ordered twice has one key: "MRI of the left knee" gives "mri|knee|left". */
export function testKey(what: string): string {
  const { test, parts, sides, words } = testParts(what);
  return test ? [test, parts.join("+"), sides.join("+")].join("|") : words.join(" ");
}

// ---------------------------------------------------------------------------
// Medicines
// ---------------------------------------------------------------------------

/** Brand names often prescribed after an injury, and what a pharmacy may print instead. */
const GENERIC: Record<string, string> = {
  flexeril: "cyclobenzaprine", amrix: "cyclobenzaprine", mobic: "meloxicam", vicodin: "hydrocodone", norco: "hydrocodone", lortab: "hydrocodone",
  percocet: "oxycodone", oxycontin: "oxycodone", neurontin: "gabapentin", robaxin: "methocarbamol", zanaflex: "tizanidine", ultram: "tramadol",
  motrin: "ibuprofen", advil: "ibuprofen", aleve: "naproxen", naprosyn: "naproxen", anaprox: "naproxen", toradol: "ketorolac", valium: "diazepam",
  lyrica: "pregabalin", medrol: "methylprednisolone", voltaren: "diclofenac", celebrex: "celecoxib", tylenol: "acetaminophen", skelaxin: "metaxalone",
  soma: "carisoprodol", topamax: "topiramate", imitrex: "sumatriptan", cymbalta: "duloxetine", lidoderm: "lidocaine", zofran: "ondansetron",
  elavil: "amitriptyline", ambien: "zolpidem", zoloft: "sertraline", lexapro: "escitalopram", xanax: "alprazolam", ativan: "lorazepam",
};
const NOT_DRUGS = new Set(["prescribed", "prescription", "tablet", "tablets", "capsule", "capsules", "oral", "patch", "patches", "cream", "generic", "dispensed", "filled", "refill", "refills", "take", "with", "dose", "pack"]);

const drugWords = (what: string) => clean(what).filter((w) => w.length >= MIN_WORD && !NOT_DRUGS.has(w)).map((w) => GENERIC[w] ?? w);
/** The medicine's plain name: "Flexeril 10 mg" gives "cyclobenzaprine". */
export const drugKey = (what: string): string => drugWords(what)[0] ?? "";
export const drugIn = (key: string, what: string): boolean => drugWords(what).includes(key);
