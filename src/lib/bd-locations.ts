/**
 * Bangladesh divisions and districts. Values are the English names the delivery tables match on;
 * labels are Bangla for the shopper.
 */
export type District = { value: string; label: string };
export type Division = { value: string; label: string; districts: District[] };

const d = (value: string, label: string): District => ({ value, label });

export const divisions: Division[] = [
  {
    value: "Dhaka",
    label: "ঢাকা",
    districts: [
      d("Dhaka", "ঢাকা"),
      d("Gazipur", "গাজীপুর"),
      d("Narayanganj", "নারায়ণগঞ্জ"),
      d("Narsingdi", "নরসিংদী"),
      d("Manikganj", "মানিকগঞ্জ"),
      d("Munshiganj", "মুন্সিগঞ্জ"),
      d("Tangail", "টাঙ্গাইল"),
      d("Kishoreganj", "কিশোরগঞ্জ"),
      d("Faridpur", "ফরিদপুর"),
      d("Gopalganj", "গোপালগঞ্জ"),
      d("Madaripur", "মাদারীপুর"),
      d("Rajbari", "রাজবাড়ী"),
      d("Shariatpur", "শরীয়তপুর"),
    ],
  },
  {
    value: "Chattogram",
    label: "চট্টগ্রাম",
    districts: [
      d("Chattogram", "চট্টগ্রাম"),
      d("Cox's Bazar", "কক্সবাজার"),
      d("Cumilla", "কুমিল্লা"),
      d("Feni", "ফেনী"),
      d("Brahmanbaria", "ব্রাহ্মণবাড়িয়া"),
      d("Chandpur", "চাঁদপুর"),
      d("Lakshmipur", "লক্ষ্মীপুর"),
      d("Noakhali", "নোয়াখালী"),
      d("Khagrachhari", "খাগড়াছড়ি"),
      d("Rangamati", "রাঙ্গামাটি"),
      d("Bandarban", "বান্দরবান"),
    ],
  },
  {
    value: "Rajshahi",
    label: "রাজশাহী",
    districts: [
      d("Rajshahi", "রাজশাহী"),
      d("Bogura", "বগুড়া"),
      d("Pabna", "পাবনা"),
      d("Sirajganj", "সিরাজগঞ্জ"),
      d("Natore", "নাটোর"),
      d("Naogaon", "নওগাঁ"),
      d("Chapainawabganj", "চাঁপাইনবাবগঞ্জ"),
      d("Joypurhat", "জয়পুরহাট"),
    ],
  },
  {
    value: "Khulna",
    label: "খুলনা",
    districts: [
      d("Khulna", "খুলনা"),
      d("Jashore", "যশোর"),
      d("Satkhira", "সাতক্ষীরা"),
      d("Bagerhat", "বাগেরহাট"),
      d("Kushtia", "কুষ্টিয়া"),
      d("Jhenaidah", "ঝিনাইদহ"),
      d("Magura", "মাগুরা"),
      d("Narail", "নড়াইল"),
      d("Chuadanga", "চুয়াডাঙ্গা"),
      d("Meherpur", "মেহেরপুর"),
    ],
  },
  {
    value: "Barishal",
    label: "বরিশাল",
    districts: [
      d("Barishal", "বরিশাল"),
      d("Bhola", "ভোলা"),
      d("Patuakhali", "পটুয়াখালী"),
      d("Pirojpur", "পিরোজপুর"),
      d("Barguna", "বরগুনা"),
      d("Jhalokathi", "ঝালকাঠি"),
    ],
  },
  {
    value: "Sylhet",
    label: "সিলেট",
    districts: [
      d("Sylhet", "সিলেট"),
      d("Moulvibazar", "মৌলভীবাজার"),
      d("Habiganj", "হবিগঞ্জ"),
      d("Sunamganj", "সুনামগঞ্জ"),
    ],
  },
  {
    value: "Rangpur",
    label: "রংপুর",
    districts: [
      d("Rangpur", "রংপুর"),
      d("Dinajpur", "দিনাজপুর"),
      d("Kurigram", "কুড়িগ্রাম"),
      d("Gaibandha", "গাইবান্ধা"),
      d("Nilphamari", "নীলফামারী"),
      d("Lalmonirhat", "লালমনিরহাট"),
      d("Thakurgaon", "ঠাকুরগাঁও"),
      d("Panchagarh", "পঞ্চগড়"),
    ],
  },
  {
    value: "Mymensingh",
    label: "ময়মনসিংহ",
    districts: [
      d("Mymensingh", "ময়মনসিংহ"),
      d("Jamalpur", "জামালপুর"),
      d("Netrokona", "নেত্রকোণা"),
      d("Sherpur", "শেরপুর"),
    ],
  },
];

/**
 * Areas of Dhaka district. Suburbs (Savar and the rest) cost more to deliver to, which the delivery
 * tables know; city areas use the district-wide Dhaka city rate.
 */
export const dhakaAreas: { value: string; label: string }[] = [
  ["adabor", "আদাবর"],
  ["badda", "বাড্ডা"],
  ["banani", "বনানী"],
  ["bashundhara", "বসুন্ধরা"],
  ["cantonment", "ক্যান্টনমেন্ট"],
  ["dhanmondi", "ধানমন্ডি"],
  ["demra", "ডেমরা"],
  ["gulshan", "গুলশান"],
  ["hazaribagh", "হাজারীবাগ"],
  ["jatrabari", "যাত্রাবাড়ী"],
  ["kadamtali", "কদমতলী"],
  ["kafrul", "কাফরুল"],
  ["kalabagan", "কলাবাগান"],
  ["khilgaon", "খিলগাঁও"],
  ["khilkhet", "খিলক্ষেত"],
  ["lalbagh", "লালবাগ"],
  ["mirpur", "মিরপুর"],
  ["mohammadpur", "মোহাম্মদপুর"],
  ["motijheel", "মতিঝিল"],
  ["new market", "নিউ মার্কেট"],
  ["pallabi", "পল্লবী"],
  ["ramna", "রমনা"],
  ["rampura", "রামপুরা"],
  ["sabujbagh", "সবুজবাগ"],
  ["shahbagh", "শাহবাগ"],
  ["shyampur", "শ্যামপুর"],
  ["sutrapur", "সূত্রাপুর"],
  ["tejgaon", "তেজগাঁও"],
  ["turag", "তুরাগ"],
  ["uttara", "উত্তরা"],
  ["uttarkhan", "উত্তরখান"],
  ["dakshinkhan", "দক্ষিণখান"],
  ["wari", "ওয়ারী"],
  ["kotwali", "কোতোয়ালি"],
  ["chawkbazar", "চকবাজার"],
  ["savar", "সাভার"],
  ["keraniganj", "কেরানীগঞ্জ"],
  ["dhamrai", "ধামরাই"],
  ["nawabganj", "নবাবগঞ্জ"],
  ["dohar", "দোহার"],
].map(([value, label]) => ({ value, label }));

export const allDistricts = divisions.flatMap((v) => v.districts.map((x) => ({ ...x, division: v.value })));
export const divisionOf = (district: string) => allDistricts.find((x) => x.value === district)?.division;
export const districtLabel = (district: string) => allDistricts.find((x) => x.value === district)?.label ?? district;
export const isKnownDistrict = (district: string) => allDistricts.some((x) => x.value === district);
export const areaLabel = (district: string, area: string) =>
  district === "Dhaka" ? (dhakaAreas.find((a) => a.value === area)?.label ?? area) : area;
