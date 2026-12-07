// Service-owned record types. Keep aligned with the local schema and validators.
import type { JsonValue, Long, Decimal128 } from '@roommate/persistence';

export type Listing = {
  _id: string;
  property_id_ref: string;
  unit_id_ref?: string | null;
  room_id_ref?: string | null;
  created_by_account_id_ref: string;
  household_id_ref?: string | null;
  listing_type: "apartment" | "room" | "sublet" | "household";
  status: "draft" | "active" | "paused" | "archived";
  title: string;
  description: string;
  location: {
    point?: {
      type: "Point";
      coordinates: (number | Long | Decimal128)[];
    };
  };
  amenities: (Record<string, JsonValue> | (JsonValue)[] | string | boolean | number | Long | Decimal128 | null)[];
  accessibility_features: (Record<string, JsonValue> | (JsonValue)[] | string | boolean | number | Long | Decimal128 | null)[];
  pet_policy: Record<string, JsonValue>;
  furnishing?: string | null;
  lease_terms: Record<string, JsonValue>;
  available_on?: string | null;
  availability_confirmed: boolean;
  published_at?: Date | null;
  updated_at: Date;
  schema_version: number | Long;
  version: number | Long;
  costs: ({
    cost_id: string;
    category: "rent" | "recurring_fee" | "utility" | "deposit" | "move_in";
    label: string;
    amount_minor?: number | Long | null;
    currency: string;
    frequency: "monthly" | "one_time";
    required: boolean;
    estimated: boolean;
  })[];
  media: ({
    media_id: string;
    file_version_id_ref: string;
    media_type: "photo" | "video" | "floor_plan";
    mime_type: string;
    alt_text: string;
    display_order: number | Long;
    upload_status: string;
  })[];
};
