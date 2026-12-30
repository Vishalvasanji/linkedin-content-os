export const STATUSES = [
  "Not Started",
  "Generating",
  "Needs Recording",
  "Ready for Review",
  "Approved",
  "Rejected",
  "Published"
] as const;

export type ContentStatus = (typeof STATUSES)[number];
export type Weekday = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";

export interface ContentItem {
  id: string;
  fileId: string;
  title: string;
  week: string;
  day: Weekday;
  plannedDate: string;
  status: ContentStatus;
  category: string;
  finalPost: string;
  reviewPackageUrl: string;
  updatedAt: string;
  lastUpdated?: string;
}

export interface ConnectorStatus {
  healthy: boolean;
  lastSync: string | null;
  counts: {
    contentBrain: number;
    workingAssets: number;
    video: number;
    published: number;
  };
  message?: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  requestId?: string;
}
