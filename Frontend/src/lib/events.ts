import type { ApiEvent } from "@/lib/api";
import type { Concert } from "@/types/events";

export type TicketTier = {
  name: string;
  description: string;
  price: number;
  availability: string;
};

export type StagePassEvent = Concert & {
  slug: string;
  kind: "Festival" | "Konser";
  dateLong: string;
  time: string;
  address: string;
  description: string;
  lineup: string[];
  schedule: { time: string; title: string; detail: string }[];
  ticketTiers: TicketTier[];
};

export const events: StagePassEvent[] = [
  {
    slug: "aurora-sound-festival-2026",
    title: "Aurora Sound Festival 2026",
    date: "18–20 Des 2026",
    dateLong: "Jumat–Minggu, 18–20 Desember 2026",
    time: "15.00 WIB",
    venue: "Stadion Madya GBK",
    city: "Jakarta",
    address: "Kompleks Gelora Bung Karno, Senayan, Jakarta Pusat",
    artists: "Nadin Amizah, Hindia, Tulus",
    startingPrice: 425000,
    category: "Festival Musik",
    kind: "Festival",
    label: "Early bird tersedia",
    artwork: "midnight",
    description:
      "Tiga hari merayakan musik Indonesia di tengah kota. Aurora Sound mempertemukan penampil lintas genre, instalasi seni, dan ruang komunitas dalam satu pengalaman festival yang nyaman.",
    lineup: ["Nadin Amizah", "Hindia", "Tulus", "The Adams", "Reality Club", "White Shoes & The Couples Company"],
    schedule: [
      { time: "15.00", title: "Gerbang dibuka", detail: "Area festival dan tenant mulai beroperasi" },
      { time: "17.30", title: "The Adams", detail: "Panggung Aurora" },
      { time: "19.15", title: "Hindia", detail: "Panggung utama" },
      { time: "21.00", title: "Tulus", detail: "Panggung utama" },
    ],
    ticketTiers: [
      { name: "Festival Pass", description: "Akses festival 1 hari, area reguler", price: 425000, availability: "Tersedia" },
      { name: "Weekend Pass", description: "Akses reguler selama 3 hari", price: 1050000, availability: "Terbatas" },
      { name: "Golden Circle", description: "Akses 1 hari, area depan panggung", price: 875000, availability: "Tersedia" },
    ],
  },
  {
    slug: "jakarta-jazz-nights-2026",
    title: "Jakarta Jazz Nights",
    date: "28 Nov 2026",
    dateLong: "Sabtu, 28 November 2026",
    time: "18.30 WIB",
    venue: "JIExpo Kemayoran",
    city: "Jakarta",
    address: "Gedung Pusat Niaga, Arena JIExpo, Jakarta Pusat",
    artists: "Maliq & D'Essentials, Tompi",
    startingPrice: 325000,
    category: "Jazz",
    kind: "Konser",
    label: "Penjualan publik",
    artwork: "sunset",
    description:
      "Malam hangat untuk menikmati jazz, soul, dan pop dalam aransemen spesial. Jakarta Jazz Nights menghadirkan kolaborasi musisi Indonesia dengan tata suara intim di panggung indoor.",
    lineup: ["Maliq & D'Essentials", "Tompi", "Sierra Soetedjo", "Barry Likumahuwa"],
    schedule: [
      { time: "18.30", title: "Pintu dibuka", detail: "Pemeriksaan tiket dan akses area" },
      { time: "19.30", title: "Sierra Soetedjo", detail: "Opening act" },
      { time: "20.30", title: "Tompi", detail: "Panggung utama" },
      { time: "21.45", title: "Maliq & D'Essentials", detail: "Panggung utama" },
    ],
    ticketTiers: [
      { name: "Silver", description: "Tempat duduk kategori Silver", price: 325000, availability: "Tersedia" },
      { name: "Gold", description: "Tempat duduk kategori Gold", price: 575000, availability: "Tersedia" },
      { name: "Platinum", description: "Tempat duduk premium dan merchandise", price: 950000, availability: "Terbatas" },
    ],
  },
  {
    slug: "ruang-sore-bandung-2026",
    title: "Ruang Sore: Bandung",
    date: "12 Des 2026",
    dateLong: "Sabtu, 12 Desember 2026",
    time: "19.00 WIB",
    venue: "Eldorado Dome",
    city: "Bandung",
    address: "Jalan Dr. Setiabudi No. 438, Bandung",
    artists: "Kunto Aji, Sal Priadi",
    startingPrice: 280000,
    category: "Indie / Folk",
    kind: "Konser",
    label: "Tiket terbatas",
    artwork: "summer",
    description:
      "Satu malam, dua musisi, dan lagu-lagu yang terasa dekat. Ruang Sore hadir dengan format pertunjukan yang lebih intim di kawasan utara Bandung.",
    lineup: ["Kunto Aji", "Sal Priadi", "Sisir Tanah"],
    schedule: [
      { time: "19.00", title: "Pintu dibuka", detail: "Area venue mulai menerima penonton" },
      { time: "20.00", title: "Sisir Tanah", detail: "Opening act" },
      { time: "21.00", title: "Sal Priadi", detail: "Panggung utama" },
      { time: "22.15", title: "Kunto Aji", detail: "Panggung utama" },
    ],
    ticketTiers: [
      { name: "Regular", description: "Akses berdiri area reguler", price: 280000, availability: "Tersedia" },
      { name: "Priority", description: "Akses masuk lebih awal", price: 450000, availability: "Terbatas" },
    ],
  },
  {
    slug: "laras-bumi-folk-2027",
    title: "Laras Bumi Folk Festival",
    date: "17 Jan 2027",
    dateLong: "Minggu, 17 Januari 2027",
    time: "14.00 WIB",
    venue: "Lapangan Pussenif",
    city: "Bandung",
    address: "Jalan Supratman No. 60, Bandung",
    artists: "Fourtwnty, Danilla, Banda Neira",
    startingPrice: 350000,
    category: "Folk",
    kind: "Festival",
    label: "Early bird tersedia",
    artwork: "summer",
    description:
      "Festival sehari dengan musik folk, karya komunitas lokal, dan suasana ruang terbuka di jantung Bandung.",
    lineup: ["Fourtwnty", "Danilla", "Banda Neira", "Float", "Dialog Dini Hari"],
    schedule: [
      { time: "14.00", title: "Area festival dibuka", detail: "Musik, kuliner, dan pasar kreatif" },
      { time: "16.00", title: "Float", detail: "Panggung Bumi" },
      { time: "18.30", title: "Danilla", detail: "Panggung utama" },
      { time: "20.30", title: "Fourtwnty", detail: "Panggung utama" },
    ],
    ticketTiers: [
      { name: "Presale", description: "Akses festival satu hari", price: 350000, availability: "Tersedia" },
      { name: "Festival Plus", description: "Akses festival dan area lounge", price: 650000, availability: "Tersedia" },
    ],
  },
  {
    slug: "gema-senayan-2027",
    title: "Gema Senayan",
    date: "24 Jan 2027",
    dateLong: "Minggu, 24 Januari 2027",
    time: "18.00 WIB",
    venue: "Tennis Indoor Senayan",
    city: "Jakarta",
    address: "Kompleks Gelora Bung Karno, Senayan, Jakarta Pusat",
    artists: "Sheila on 7, Padi Reborn",
    startingPrice: 390000,
    category: "Pop Rock",
    kind: "Konser",
    label: "Penjualan publik",
    artwork: "sunset",
    description:
      "Dua band lintas generasi berbagi panggung dalam satu malam penuh lagu yang akrab dinyanyikan bersama.",
    lineup: ["Sheila on 7", "Padi Reborn"],
    schedule: [
      { time: "18.00", title: "Pintu dibuka", detail: "Silakan siapkan tiket digital" },
      { time: "19.30", title: "Padi Reborn", detail: "Panggung utama" },
      { time: "21.15", title: "Sheila on 7", detail: "Panggung utama" },
    ],
    ticketTiers: [
      { name: "Tribune", description: "Tempat duduk tribun", price: 390000, availability: "Tersedia" },
      { name: "Festival", description: "Area berdiri, akses lantai", price: 590000, availability: "Tersedia" },
    ],
  },
  {
    slug: "midnight-frequency-2027",
    title: "Midnight Frequency",
    date: "14 Feb 2027",
    dateLong: "Minggu, 14 Februari 2027",
    time: "19.00 WIB",
    venue: "Beach City International Stadium",
    city: "Jakarta",
    address: "Ancol, Pademangan, Jakarta Utara",
    artists: ".Feast, Barasuara, Perunggu",
    startingPrice: 310000,
    category: "Alternative",
    kind: "Konser",
    label: "Early bird tersedia",
    artwork: "midnight",
    description:
      "Rangkaian energi alternatif Indonesia dalam pertunjukan indoor dengan tata cahaya dan visual panggung imersif.",
    lineup: [".Feast", "Barasuara", "Perunggu"],
    schedule: [
      { time: "19.00", title: "Pintu dibuka", detail: "Area penonton mulai dibuka" },
      { time: "20.00", title: "Perunggu", detail: "Opening act" },
      { time: "21.00", title: "Barasuara", detail: "Panggung utama" },
      { time: "22.30", title: ".Feast", detail: "Panggung utama" },
    ],
    ticketTiers: [
      { name: "Regular", description: "Akses area reguler", price: 310000, availability: "Tersedia" },
      { name: "Front Stage", description: "Area berdiri dekat panggung", price: 675000, availability: "Terbatas" },
    ],
  },
];

const monthNumbers: Record<string, string> = {
  januari: "01",
  februari: "02",
  maret: "03",
  april: "04",
  mei: "05",
  juni: "06",
  juli: "07",
  agustus: "08",
  september: "09",
  oktober: "10",
  november: "11",
  desember: "12",
};

function localEventDateTime(
  year: string,
  month: string,
  day: string,
  time: string,
) {
  const monthNumber = monthNumbers[month.toLocaleLowerCase("id-ID")];
  const timeMatch = time.match(/(\d{1,2})[.:](\d{2})/);
  if (!monthNumber || !timeMatch) {
    return null;
  }

  return `${year}-${monthNumber}-${day.padStart(2, "0")}T${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}:00+07:00`;
}

export function getBundledEvents(): ApiEvent[] {
  return events.flatMap((event) => {
    const dateMatch = event.dateLong.match(
      /(\d{1,2})(?:\s*[–—-]\s*(\d{1,2}))?\s+([A-Za-z]+)\s+(\d{4})$/,
    );
    if (!dateMatch) {
      return [];
    }

    const [, firstDay, lastDay, month, year] = dateMatch;
    const startsAt = localEventDateTime(year, month, firstDay, event.time);
    const endsAt = localEventDateTime(year, month, lastDay ?? firstDay, "23.59");
    if (!startsAt || !endsAt) {
      return [];
    }

    return [{
      id: event.slug,
      slug: event.slug,
      title: event.title,
      description: event.description,
      category: event.category,
      starts_at: startsAt,
      ends_at: endsAt,
      venue: event.venue,
      city: event.city,
      address: event.address,
      starting_price: event.startingPrice,
    }];
  });
}

export function formatRupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export type EventArtworkTheme = "festival" | "jazz" | "folk" | "electronic" | "rock" | "rose";

export function getEventArtworkTheme(category: string): EventArtworkTheme {
  const normalized = category.toLocaleLowerCase("id-ID");
  if (normalized.includes("festival")) return "festival";
  if (normalized.includes("jazz")) return "jazz";
  if (normalized.includes("folk") || normalized.includes("indie")) return "folk";
  if (normalized.includes("electronic") || normalized.includes("elektronik")) return "electronic";
  if (normalized.includes("rock") || normalized.includes("alternative")) return "rock";
  return "rose";
}

export function getEventArtworkImage(category: string, title = "") {
  const normalized = `${category} ${title}`.toLocaleLowerCase("id-ID");

  if (normalized.includes("jazz")) return "/stagepass-jazz-sax.webp";
  if (normalized.includes("electronic") || normalized.includes("elektronik")) {
    return "/stagepass-dj-console.webp";
  }
  if (normalized.includes("r&b") || normalized.includes("soul")) {
    return "/stagepass-soul-crowd.webp";
  }
  if (normalized.includes("laras bumi") || normalized.includes("folk festival")) {
    return "/stagepass-folk-performance.webp";
  }
  if (normalized.includes("ruang sore") || normalized.includes("folk")) {
    return "/stagepass-acoustic-stage.webp";
  }
  if (normalized.includes("alternative") || normalized.includes("indie")) {
    return "/stagepass-indie-band.webp";
  }
  if (normalized.includes("rock")) return "/stagepass-night-crowd.webp";
  if (normalized.includes("festival")) return "/stagepass-festival-crowd.webp";
  return "/stagepass-festival-crowd.webp";
}
