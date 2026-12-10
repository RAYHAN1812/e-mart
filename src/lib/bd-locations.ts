/**
 * Bangladesh divisions and districts. Values are the English names the delivery tables match on;
 * labels are what the shopper sees.
 */
export type District = { value: string; label: string };
export type Division = { value: string; label: string; districts: District[] };

const d = (value: string, label: string): District => ({ value, label });

export const divisions: Division[] = [
  {
    value: "Dhaka",
    label: "Dhaka",
    districts: [
      d("Dhaka", "Dhaka"),
      d("Gazipur", "Gazipur"),
      d("Narayanganj", "Narayanganj"),
      d("Narsingdi", "Narsingdi"),
      d("Manikganj", "Manikganj"),
      d("Munshiganj", "Munshiganj"),
      d("Tangail", "Tangail"),
      d("Kishoreganj", "Kishoreganj"),
      d("Faridpur", "Faridpur"),
      d("Gopalganj", "Gopalganj"),
      d("Madaripur", "Madaripur"),
      d("Rajbari", "Rajbari"),
      d("Shariatpur", "Shariatpur"),
    ],
  },
  {
    value: "Chattogram",
    label: "Chattogram",
    districts: [
      d("Chattogram", "Chattogram"),
      d("Cox's Bazar", "Cox's Bazar"),
      d("Cumilla", "Cumilla"),
      d("Feni", "Feni"),
      d("Brahmanbaria", "Brahmanbaria"),
      d("Chandpur", "Chandpur"),
      d("Lakshmipur", "Lakshmipur"),
      d("Noakhali", "Noakhali"),
      d("Khagrachhari", "Khagrachhari"),
      d("Rangamati", "Rangamati"),
      d("Bandarban", "Bandarban"),
    ],
  },
  {
    value: "Rajshahi",
    label: "Rajshahi",
    districts: [
      d("Rajshahi", "Rajshahi"),
      d("Bogura", "Bogura"),
      d("Pabna", "Pabna"),
      d("Sirajganj", "Sirajganj"),
      d("Natore", "Natore"),
      d("Naogaon", "Naogaon"),
      d("Chapainawabganj", "Chapainawabganj"),
      d("Joypurhat", "Joypurhat"),
    ],
  },
  {
    value: "Khulna",
    label: "Khulna",
    districts: [
      d("Khulna", "Khulna"),
      d("Jashore", "Jashore"),
      d("Satkhira", "Satkhira"),
      d("Bagerhat", "Bagerhat"),
      d("Kushtia", "Kushtia"),
      d("Jhenaidah", "Jhenaidah"),
      d("Magura", "Magura"),
      d("Narail", "Narail"),
      d("Chuadanga", "Chuadanga"),
      d("Meherpur", "Meherpur"),
    ],
  },
  {
    value: "Barishal",
    label: "Barishal",
    districts: [
      d("Barishal", "Barishal"),
      d("Bhola", "Bhola"),
      d("Patuakhali", "Patuakhali"),
      d("Pirojpur", "Pirojpur"),
      d("Barguna", "Barguna"),
      d("Jhalokathi", "Jhalokathi"),
    ],
  },
  {
    value: "Sylhet",
    label: "Sylhet",
    districts: [
      d("Sylhet", "Sylhet"),
      d("Moulvibazar", "Moulvibazar"),
      d("Habiganj", "Habiganj"),
      d("Sunamganj", "Sunamganj"),
    ],
  },
  {
    value: "Rangpur",
    label: "Rangpur",
    districts: [
      d("Rangpur", "Rangpur"),
      d("Dinajpur", "Dinajpur"),
      d("Kurigram", "Kurigram"),
      d("Gaibandha", "Gaibandha"),
      d("Nilphamari", "Nilphamari"),
      d("Lalmonirhat", "Lalmonirhat"),
      d("Thakurgaon", "Thakurgaon"),
      d("Panchagarh", "Panchagarh"),
    ],
  },
  {
    value: "Mymensingh",
    label: "Mymensingh",
    districts: [
      d("Mymensingh", "Mymensingh"),
      d("Jamalpur", "Jamalpur"),
      d("Netrokona", "Netrokona"),
      d("Sherpur", "Sherpur"),
    ],
  },
];

/**
 * Areas of Dhaka district. Suburbs (Savar and the rest) cost more to deliver to, which the delivery
 * tables know; city areas use the district-wide Dhaka city rate.
 */
export const dhakaAreas: { value: string; label: string }[] = [
  ["adabor", "Adabor"],
  ["badda", "Badda"],
  ["banani", "Banani"],
  ["bashundhara", "Bashundhara"],
  ["cantonment", "Cantonment"],
  ["dhanmondi", "Dhanmondi"],
  ["demra", "Demra"],
  ["gulshan", "Gulshan"],
  ["hazaribagh", "Hazaribagh"],
  ["jatrabari", "Jatrabari"],
  ["kadamtali", "Kadamtali"],
  ["kafrul", "Kafrul"],
  ["kalabagan", "Kalabagan"],
  ["khilgaon", "Khilgaon"],
  ["khilkhet", "Khilkhet"],
  ["lalbagh", "Lalbagh"],
  ["mirpur", "Mirpur"],
  ["mohammadpur", "Mohammadpur"],
  ["motijheel", "Motijheel"],
  ["new market", "New Market"],
  ["pallabi", "Pallabi"],
  ["ramna", "Ramna"],
  ["rampura", "Rampura"],
  ["sabujbagh", "Sabujbagh"],
  ["shahbagh", "Shahbagh"],
  ["shyampur", "Shyampur"],
  ["sutrapur", "Sutrapur"],
  ["tejgaon", "Tejgaon"],
  ["turag", "Turag"],
  ["uttara", "Uttara"],
  ["uttarkhan", "Uttarkhan"],
  ["dakshinkhan", "Dakshinkhan"],
  ["wari", "Wari"],
  ["kotwali", "Kotwali"],
  ["chawkbazar", "Chawkbazar"],
  ["savar", "Savar"],
  ["keraniganj", "Keraniganj"],
  ["dhamrai", "Dhamrai"],
  ["nawabganj", "Nawabganj"],
  ["dohar", "Dohar"],
].map(([value, label]) => ({ value, label }));

export const allDistricts = divisions.flatMap((v) => v.districts.map((x) => ({ ...x, division: v.value })));
export const divisionOf = (district: string) => allDistricts.find((x) => x.value === district)?.division;
export const districtLabel = (district: string) => allDistricts.find((x) => x.value === district)?.label ?? district;
export const isKnownDistrict = (district: string) => allDistricts.some((x) => x.value === district);
export const areaLabel = (district: string, area: string) =>
  district === "Dhaka" ? (dhakaAreas.find((a) => a.value === area)?.label ?? area) : area;
