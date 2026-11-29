export type UserRole = "writer" | "admin";
export type BlogStatus = "draft" | "pending_review" | "published" | "rejected";

export interface Blog {
  id: number;
  title: string;
  content: string;
  status: BlogStatus;
  review_note: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  published_at: string | null;
  reviewed_at?: string | null;
  author_id?: number;
  reviewer_id?: number | null;
  author_name?: string;
  author_email?: string;
}

export interface BlogListItem {
  id: number;
  title: string;
  status: BlogStatus;
  review_note?: string | null;
  created_at?: string;
  updated_at?: string;
  submitted_at?: string | null;
  published_at?: string | null;
  author_name?: string;
  author_email?: string;
  reviewed_at?: string | null;
}

export interface PublishedBlog {
  id: number;
  title: string;
  author_name: string;
  published_at: string;
  created_at?: string;
  content?: string;
}
