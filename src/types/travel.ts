export type PlaceCategory =
  | "attraction"
  | "food"
  | "hotel"
  | "temple"
  | "transport"
  | "shopping";

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface OsmPlaceMeta {
  cuisine?: string;
  openingHours?: string;
  religion?: string;
  dietVegetarian?: string;
  amenity?: string;
}

export interface Place {
  id: string;
  name: string;
  destination: string;
  category: PlaceCategory;
  description: string;
  estimatedCostInr: number;
  bestSeason: string;
  address: string;
  durationLabel: string;
  coordinates?: Coordinates;
  source?: "sample" | "osm";
  priceNote?: string;
  osmMeta?: OsmPlaceMeta;
}

export interface ItineraryActivity {
  id: string;
  /** Stable place slug for catalog items, or null/omitted for custom stops */
  placeId?: string | null;
  title: string;
  category: PlaceCategory;
  timeSlot: string;
  notes: string;
  estimatedCostInr: number;
  address?: string;
  coordinates?: Coordinates;
}

export interface ItineraryDay {
  dayNumber: number;
  title: string;
  notes: string;
  activities: ItineraryActivity[];
}

export interface Trip {
  id: string;
  destination: string;
  /** Stored strictly as YYYY-MM-DD to prevent timezone date shifting */
  startDate: string;
  days: number;
  travelers: number;
  budget: number;
  itinerary: ItineraryDay[];
  /** Optimistic concurrency version (starts at 1, incremented on DB update) */
  version: number;
  /** Once true (saved), destination cannot be edited */
  isSaved: boolean;
  updatedAt: string;
}

export interface DemoSafetyContact {
  id: string;
  label: string;
  sampleNumber: string;
  note: string;
  isDemo: true;
}

export interface UserProfile {
  displayName: string;
  defaultTravelers: number;
  updatedAt: string;
}

export interface CustomExpense {
  id: string;
  tripId: string;
  title: string;
  category: PlaceCategory;
  amountInr: number;
  note: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DemoSeasonalWeather {
  destination: string;
  bestSeason: string;
  summary: string;
  avgTempRangeC: string;
  rainOutlook: string;
  packingTips: string[];
  isDemo: true;
}

export interface DemoTempleGuide {
  id: string;
  placeId: string;
  name: string;
  destination: string;
  sampleDarshanHours: string;
  sampleAartiTimes: string;
  dressCode: string;
  etiquetteAndFacilities: string[];
  isDemo: true;
}

export interface DemoFoodGuide {
  id: string;
  placeId: string;
  name: string;
  destination: string;
  dietaryTags: Array<"Vegetarian" | "Local Specialty" | "Street Food" | "Sit-Down">;
  signatureDishes: string[];
  typicalPriceNote: string;
  hygieneAndTimingTip: string;
  isDemo: true;
}

export interface DemoGuideProfile {
  id: string;
  name: string;
  destination: string;
  languages: string[];
  specialties: string[];
  sampleHalfDayRateInr: number;
  bio: string;
  isDemo: true;
  verified: false;
}

export interface DemoGuideRequest {
  id: string;
  guideId: string;
  guideName: string;
  destination: string;
  tripId?: string;
  preferredDate: string;
  travelers: number;
  notes: string;
  createdAt: string;
  isDemo: true;
}

export type TransportMode = "bus" | "train" | "flight";

export interface DemoTransportOption {
  id: string;
  mode: TransportMode;
  operator: string;
  routeCode: string;
  fromCity: string;
  toCity: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  sampleFareInr: number;
  sampleAvailabilityLabel: string;
  isDemo: true;
}

export interface DemoTicketReservation {
  id: string;
  transportId: string;
  mode: TransportMode;
  operator: string;
  routeCode: string;
  fromCity: string;
  toCity: string;
  travelDate: string;
  passengers: number;
  passengerLabel: string;
  tripId?: string;
  sampleTotalInr: number;
  createdAt: string;
  isDemo: true;
}

export type TravelStyle = "Relaxed" | "Balanced" | "Packed";
export type BudgetTier = "Budget" | "Mid-Range" | "Comfort";
export type FoodPreference =
  | "Vegetarian"
  | "Vegan-Friendly"
  | "Local Mix"
  | "No Preference";

export interface LocalTravelPreferences {
  travelStyle: TravelStyle;
  budgetPreference: BudgetTier;
  interests: string[];
  foodPreference: FoodPreference;
  updatedAt: string;
}

export interface PersonalSafetyContact {
  id: string;
  label: string;
  contactDetail: string;
  note: string;
  createdAt: string;
  updatedAt?: string;
}

export type BookingRecordType =
  | "bus"
  | "train"
  | "flight"
  | "stay"
  | "other";

export interface UserBookingRecord {
  id: string;
  recordType: BookingRecordType;
  title: string;
  providerName: string;
  referenceCode: string;
  fromCity: string;
  toCity: string;
  eventDate: string;
  travelers: number;
  amountInr: number;
  tripId?: string;
  notes: string;
  createdAt: string;
  updatedAt?: string;
}

export interface UserGuideContact {
  id: string;
  name: string;
  destination: string;
  contactInfo: string;
  languages: string;
  tripId?: string;
  notes: string;
  createdAt: string;
  updatedAt?: string;
}
