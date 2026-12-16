import type { PlaceCategory } from "@/types/travel";

export const CATEGORY_META: Record<
  PlaceCategory,
  { label: string; badgeClass: string }
> = {
  attraction: {
    label: "Attraction",
    badgeClass: "bg-sky-50 text-sky-700 ring-sky-200",
  },
  food: {
    label: "Food",
    badgeClass: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  hotel: {
    label: "Hotel",
    badgeClass: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  },
  temple: {
    label: "Temple",
    badgeClass: "bg-orange-50 text-orange-800 ring-orange-200",
  },
  transport: {
    label: "Transport",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  shopping: {
    label: "Shopping",
    badgeClass: "bg-rose-50 text-rose-700 ring-rose-200",
  },
};

export const DESTINATION_SUGGESTIONS = [
  "Jaipur, Rajasthan",
  "Varanasi, Uttar Pradesh",
  "Udaipur, Rajasthan",
  "Kochi, Kerala",
  "Rishikesh, Uttarakhand",
  "Hampi, Karnataka",
];
