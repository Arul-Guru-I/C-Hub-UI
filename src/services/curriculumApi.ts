import { apiClient } from './api';

// ── Shared ───────────────────────────────────────────────────────────────────

export interface Resource { label: string; url: string; }

export type ItemKind = 'learning' | 'assessment' | 'project' | 'interview' | 'other';

export interface CurriculumSubtopic {
  id: string;
  title: string;
  resources: Resource[];
  // student view only
  completed?: boolean;
  completed_at?: string | null;
}

interface ItemBase {
  id: string;
  kind: ItemKind;
  duration_mins?: number | null;
  notes?: string;
  completed?: boolean; // student view
}

export interface LearningItem extends ItemBase {
  kind: 'learning';
  instance_id?: string | null;
  topic_id?: string | null;
  title: string;
  subtopics: CurriculumSubtopic[];
}

export type AssessmentStatus = 'not_linked' | 'not_assigned' | 'upcoming' | 'open' | 'closed' | 'completed';

export interface AssessmentItem extends ItemBase {
  kind: 'assessment';
  title: string;
  description?: string;
  quiz_id?: string | null;
  opens_at?: string | null;
  closes_at?: string | null;
  // student view
  status?: AssessmentStatus;
  score?: number | null;
  submitted_at?: string | null;
}

export interface ProjectSubmissionInfo {
  repo_url: string;
  notes: string;
  submitted_at: string;
  late: boolean;
}

export interface ProjectItem extends ItemBase {
  kind: 'project';
  title: string;
  description?: string;
  due_at?: string | null;
  resources?: Resource[];
  // student view
  status?: 'pending' | 'submitted' | 'overdue';
  submission?: ProjectSubmissionInfo | null;
}

export interface InterviewItem extends ItemBase { kind: 'interview'; title: string; description?: string; }
export interface OtherItem extends ItemBase { kind: 'other'; title: string; description?: string; resources?: Resource[]; }

export type ScheduleItem = LearningItem | AssessmentItem | ProjectItem | InterviewItem | OtherItem;

/** Stored form of a day / week (what the draft PUT takes). */
export interface RawDay { weekday: number; items: ScheduleItem[]; }
export interface RawWeek { week_no: number; title: string; goal: string; days: RawDay[]; }

export interface ModuleInstance {
  instance_id: string;
  title: string;
  color: string;
  library_module_id?: string | null;
  library_version?: number | null;
}

export interface ModuleBand extends ModuleInstance {
  first_date: string | null;
  last_date: string | null;
  first_week: number | null;
  last_week: number | null;
  progress?: { done: number; total: number };
}

/** Laid-out day as returned by the server (and rebuilt client-side in the builder). */
export interface FrameDay {
  weekday: number;
  date: string;
  is_today: boolean;
  is_holiday: boolean;
  before_start: boolean;
  items: ScheduleItem[];
}

export interface FrameWeek {
  week_no: number;
  title: string;
  goal: string;
  start_date: string;
  end_date: string;
  days: FrameDay[];
  progress?: { done: number; total: number };
}

export interface ScheduleView {
  title: string;
  start_date: string;
  working_days: number[];
  holidays: string[];
  module_instances: ModuleBand[];
  weeks: FrameWeek[];
  current_week: number;
}

// ── Trainer ──────────────────────────────────────────────────────────────────

export interface CohortCurriculumSummary {
  slug: string;
  name: string;
  icon: string;
  duration_weeks?: number;
  can_edit: boolean;
  trainer_count: number;
  curriculum: null | {
    status: 'draft' | 'published';
    has_unpublished_changes: boolean;
    start_date: string;
    num_weeks: number;
    published_at: string | null;
  };
}

export interface TrainerCurriculum {
  cohort_slug: string;
  cohort_name: string;
  can_edit: boolean;
  version: number;
  status: 'draft' | 'published';
  has_unpublished_changes: boolean;
  draft_updated_at: string | null;
  draft_updated_by_name?: string | null;
  published_at: string | null;
  published_by_name?: string | null;
  draft: ScheduleView;
  warnings: string[];
  instance?: ModuleInstance;
}

export interface DraftSavePayload {
  version: number;
  title: string;
  start_date: string;
  working_days: number[];
  holidays: string[];
  module_instances: ModuleInstance[];
  weeks: RawWeek[];
}

export interface CohortTrainer { user_id: string; name: string; email: string; is_creator: boolean; }

export interface ProgressRow {
  user_id: string;
  name: string;
  email: string;
  subtopics_done: number;
  subtopics_total: number;
  percent: number;
  weeks: Record<string, { done: number; total: number }>;
  assessments: Record<string, number | null>;
  projects: Record<string, { repo_url: string; submitted_at: string } | null>;
}

export interface CohortProgress {
  assessments: { item_id: string; title: string; quiz_id: string; week_no: number }[];
  projects: { item_id: string; title: string; due_at: string | null; week_no: number }[];
  learners: ProgressRow[];
}

export interface ProjectSubmissionsResponse {
  project: { item_id: string; title: string; due_at: string | null };
  submissions: { user_id: string; name: string; email: string; repo_url: string | null; notes: string;
                 submitted_at: string | null; late: boolean }[];
}

// ── Library ──────────────────────────────────────────────────────────────────

export interface LibrarySubtopic { id: string; title: string; resources: Resource[]; }
export interface LibraryTopic { id: string; title: string; subtopics: LibrarySubtopic[]; }
export interface DayPlanEntry { topic_id: string; subtopic_ids: string[]; duration_mins?: number | null; notes?: string; }
export interface DayPlanDay { day: number; entries: DayPlanEntry[]; }

export interface ModuleContent {
  title: string;
  description: string;
  color: string;
  tags: string[];
  topics: LibraryTopic[];
  day_plan: DayPlanDay[];
}

export interface ModuleSummary {
  id: string;
  title: string;
  description: string;
  color: string;
  tags: string[];
  owner_id: string;
  owner_name: string;
  latest_version: number;
  cloned_from?: { module_id: string; version: number } | null;
  created_at: string | null;
  updated_at: string | null;
  topic_count?: number;
  subtopic_count?: number;
  span_days?: number;
}

export interface ModuleVersion extends ModuleContent {
  id: string;
  module_id: string;
  version: number;
  change_note: string;
  created_by_name: string;
  created_at: string;
  span_days: number;
}

export interface ModuleDetail {
  module: ModuleSummary;
  latest: ModuleVersion;
  versions: { version: number; change_note: string; created_at: string; created_by_name: string; title: string }[];
}

// ── Student ──────────────────────────────────────────────────────────────────

export interface StudentCurriculum extends ScheduleView {
  cohort_slug: string;
  published_at: string | null;
  today: string;
  progress: { done: number; total: number; percent: number };
  upcoming: (ScheduleItem & { week_no: number; date: string })[];
}

export interface TodayResponse {
  today: string;
  current_week: number;
  week: { week_no: number; title: string; goal: string; progress: { done: number; total: number } } | null;
  day: FrameDay | null;
  upcoming: (ScheduleItem & { week_no: number; date: string })[];
  progress: { done: number; total: number; percent: number };
}

/** The browser's local date as YYYY-MM-DD (the server uses it as "today"). */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const today = () => ({ today: localToday() });

export const curriculumApi = {
  // library
  listModules: async (params: { q?: string; mine?: boolean } = {}) =>
    (await apiClient.get<{ modules: ModuleSummary[] }>('/curriculum/library', { params })).data.modules,
  getModule: async (id: string) => (await apiClient.get<ModuleDetail>(`/curriculum/library/${id}`)).data,
  getModuleVersion: async (id: string, version: number) =>
    (await apiClient.get<ModuleVersion>(`/curriculum/library/${id}/versions/${version}`)).data,
  createModule: async (content: ModuleContent & { change_note?: string }) =>
    (await apiClient.post<{ module: ModuleSummary; version: ModuleVersion }>('/curriculum/library', content)).data,
  createModuleVersion: async (id: string, content: ModuleContent & { change_note?: string }) =>
    (await apiClient.post<{ module: ModuleSummary; version: ModuleVersion }>(`/curriculum/library/${id}/versions`, content)).data,
  cloneModule: async (id: string, version?: number, title?: string) =>
    (await apiClient.post<{ module: ModuleSummary; version: ModuleVersion }>(`/curriculum/library/${id}/clone`, { version, title })).data,
  archiveModule: async (id: string) => (await apiClient.delete(`/curriculum/library/${id}`)).data,

  // trainer curriculum
  listCohorts: async () =>
    (await apiClient.get<{ cohorts: CohortCurriculumSummary[] }>('/curriculum/cohorts')).data.cohorts,
  getCurriculum: async (slug: string) =>
    (await apiClient.get<TrainerCurriculum>(`/curriculum/cohorts/${slug}`, { params: today() })).data,
  createCurriculum: async (slug: string, body: { start_date: string; working_days?: number[]; holidays?: string[]; num_weeks?: number; title?: string }) =>
    (await apiClient.post<TrainerCurriculum>(`/curriculum/cohorts/${slug}`, body, { params: today() })).data,
  cloneCurriculum: async (slug: string, source: string, start_date: string, overwrite = false) =>
    (await apiClient.post<TrainerCurriculum>(`/curriculum/cohorts/${slug}/clone-from/${source}`, { start_date, overwrite }, { params: today() })).data,
  saveDraft: async (slug: string, body: DraftSavePayload) =>
    (await apiClient.put<TrainerCurriculum>(`/curriculum/cohorts/${slug}`, body, { params: today() })).data,
  insertModule: async (slug: string, body: { version: number; module_id: string; module_version?: number; week_no: number; weekday: number }) =>
    (await apiClient.post<TrainerCurriculum>(`/curriculum/cohorts/${slug}/insert-module`, body, { params: today() })).data,
  saveInstanceToLibrary: async (slug: string, instanceId: string, body: { module_id?: string; title?: string; change_note?: string }) =>
    (await apiClient.post<{ module: ModuleSummary; version: ModuleVersion }>(`/curriculum/cohorts/${slug}/instances/${instanceId}/save-to-library`, body)).data,
  publish: async (slug: string, version: number) =>
    (await apiClient.post<TrainerCurriculum>(`/curriculum/cohorts/${slug}/publish`, { version }, { params: today() })).data,
  deleteCurriculum: async (slug: string) => (await apiClient.delete(`/curriculum/cohorts/${slug}`)).data,
  getProgress: async (slug: string) => (await apiClient.get<CohortProgress>(`/curriculum/cohorts/${slug}/progress`)).data,
  getProjectSubmissions: async (slug: string, itemId: string) =>
    (await apiClient.get<ProjectSubmissionsResponse>(`/curriculum/cohorts/${slug}/projects/${itemId}/submissions`)).data,

  // co-trainers
  listTrainers: async (slug: string) =>
    (await apiClient.get<{ trainers: CohortTrainer[] }>(`/learning-path/cohorts/${slug}/trainers`)).data.trainers,
  addTrainer: async (slug: string, email: string) =>
    (await apiClient.post<{ trainers: CohortTrainer[] }>(`/learning-path/cohorts/${slug}/trainers`, { email })).data.trainers,
  removeTrainer: async (slug: string, userId: string) =>
    (await apiClient.delete<{ trainers: CohortTrainer[] }>(`/learning-path/cohorts/${slug}/trainers/${userId}`)).data.trainers,

  // student
  getMine: async () => (await apiClient.get<StudentCurriculum>('/curriculum/me', { params: today() })).data,
  getToday: async () => (await apiClient.get<TodayResponse>('/curriculum/me/today', { params: today() })).data,
  tick: async (subtopicId: string) => (await apiClient.put(`/curriculum/me/progress/${subtopicId}`)).data,
  untick: async (subtopicId: string) => (await apiClient.delete(`/curriculum/me/progress/${subtopicId}`)).data,
  submitProject: async (itemId: string, repo_url: string, notes = '') =>
    (await apiClient.put<{ item_id: string; repo_url: string; submitted_at: string; late: boolean }>(`/curriculum/me/projects/${itemId}`, { repo_url, notes })).data,
};

export function apiError(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return fallback;
}
