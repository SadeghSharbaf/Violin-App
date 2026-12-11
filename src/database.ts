export type Role = 'student' | 'instructor'

export type Profile = {
  id: string
  display_name: string
  role: Role
  is_active: boolean
  created_at: string
}

export type PracticeCategory = 'bowing' | 'touch' | 'without_bow' | 'general'
export type PracticeReason = 'time' | 'fatigue' | 'busy' | 'motivation' | 'planned_rest' | 'illness' | 'other'

export type StudentExercise = {
  id: string
  student_id: string
  title: string
  category: PracticeCategory
  description: string
  created_at: string
}

export type DailyPlan = { id: string; student_id: string; practice_date: string; created_at: string }

export type DailyPracticeItem = {
  id: string
  plan_id: string
  student_id: string
  exercise_id: string | null
  title: string
  category: PracticeCategory
  planned_seconds: number
  description: string
  position: number
  is_active: boolean
  created_at: string
}

export type PracticeSession = {
  id: string
  student_id: string
  plan_item_id: string | null
  mistake_id: string | null
  timer_id: string | null
  exercise_id: string | null
  title: string
  category: PracticeCategory
  duration_seconds: number
  practiced_at: string
  self_assessment: number | null
  notes: string
  created_at: string
}

export type PracticeTimer = {
  id: string
  mistake_id: string | null
  student_id: string
  plan_item_id: string | null
  exercise_id: string | null
  title: string
  category: PracticeCategory
  planned_seconds: number
  started_at: string | null
  accumulated_seconds: number
  is_running: boolean
  created_at: string
}

export type InstructorExercise = {
  id: string
  instructor_id: string
  title: string
  category: PracticeCategory
  instructions: string
  created_at: string
}

export type InstructorWeeklyPlan = {
  id: string
  instructor_id: string
  student_id: string
  week_start: string
  focus: string
  created_at: string
}

export type InstructorWeeklyPlanItem = {
  id: string
  plan_id: string
  student_id: string
  instructor_exercise_id: string | null
  title: string
  category: PracticeCategory
  recommended_seconds: number
  instructions: string
  position: number
}

export type MissedPracticeDay = {
  id: string
  student_id: string
  practice_date: string
  reason: PracticeReason
  note: string
  created_at: string
}


export type LessonStatus = 'scheduled' | 'draft' | 'completed' | 'canceled'
export type MistakeStatus = 'unresolved' | 'in_progress' | 'awaiting_review' | 'resolved'
export type MistakeAction = 'started' | 'requested' | 'returned' | 'resolved' | 'reopened' | 'instruction'
export type CriticismDraft = {
  title: string; explanation: string; category: PracticeCategory; instruction: string
  mistake_id: string; library_id: string; minutes: number
}
type TeachingPair = { student_id: string; instructor_id: string }
export type WeeklyLesson = TeachingPair & {
  id: string; session_week: string; lesson_date: string; status: LessonStatus; score: number | null
  focus: string; notes: string; draft_criticisms: CriticismDraft[]
  created_at: string; updated_at: string; finalized_at: string | null
}
export type Mistake = TeachingPair & {
  id: string; title: string; description: string; category: PracticeCategory; instruction: string
  status: MistakeStatus; first_observed: string; last_observed: string; resolved_at: string | null; created_at: string
}
export type LessonCriticism = TeachingPair & {
  id: string; lesson_id: string; mistake_id: string; title: string; explanation: string
  category: PracticeCategory; instruction: string; created_at: string
}
export type MistakeObservation = TeachingPair & {
  id: string; mistake_id: string; lesson_id: string; created_at: string
}
export type MistakeEvent = TeachingPair & {
  id: string; mistake_id: string; actor_id: string; event_type: MistakeAction | 'created' | 'observed'
  note: string; lesson_id: string | null; created_at: string
}
export type CorrectiveExercise = TeachingPair & {
  id: string; mistake_id: string; instructor_exercise_id: string | null; lesson_id: string | null; title: string
  category: PracticeCategory; recommended_seconds: number; instructions: string; created_at: string
}

export type GoalStatus = 'draft' | 'active' | 'achieved' | 'not_achieved' | 'deferred'
export type GoalAction = 'publish' | 'request' | 'achieved' | 'not_achieved' | 'deferred'
export type MonthlyGoal = {
  id: string; student_id: string; instructor_id: string; creator_id: string
  title: string; description: string; category: PracticeCategory; starts_on: string; ends_on: string; month_start: string
  criteria: string; target_minutes: number | null; status: GoalStatus; review_requested_at: string | null
  reviewed_by: string | null; feedback: string; completed_at: string | null; created_at: string; updated_at: string; slot: number | null
}

export type Database = {
  public: {
    Tables: {
      monthly_goals: Table<MonthlyGoal, never, never>
      weekly_lessons: Table<WeeklyLesson, never, never>
      mistakes: Table<Mistake, never, never>
      lesson_criticisms: Table<LessonCriticism, never, never>
      mistake_observations: Table<MistakeObservation, never, never>
      mistake_events: Table<MistakeEvent, never, never>
      corrective_exercises: Table<CorrectiveExercise, never, never>
      authorized_profiles: {
        Row: Profile
        Insert: Pick<Profile, 'id' | 'display_name' | 'role'> &
          Partial<Pick<Profile, 'is_active' | 'created_at'>>
        Update: Partial<Profile>
        Relationships: []
      }
      student_exercises: Table<StudentExercise, 'student_id' | 'title', Partial<StudentExercise>>
      instructor_exercises: Table<InstructorExercise, 'instructor_id' | 'title', Partial<InstructorExercise>>
      daily_practice_plans: Table<DailyPlan, 'student_id' | 'practice_date', Partial<DailyPlan>>
      daily_practice_items: Table<DailyPracticeItem, 'plan_id' | 'student_id' | 'title' | 'planned_seconds' | 'position', Partial<DailyPracticeItem>>
      practice_sessions: Table<PracticeSession, 'student_id' | 'title' | 'duration_seconds', Partial<PracticeSession>>
      practice_timers: Table<PracticeTimer, 'student_id' | 'title' | 'planned_seconds', Partial<PracticeTimer>>
      instructor_weekly_plans: Table<InstructorWeeklyPlan, 'instructor_id' | 'student_id' | 'week_start', Partial<InstructorWeeklyPlan>>
      instructor_weekly_plan_items: Table<InstructorWeeklyPlanItem, 'plan_id' | 'student_id' | 'title' | 'recommended_seconds' | 'position', Partial<InstructorWeeklyPlanItem>>
      missed_practice_days: Table<MissedPracticeDay, 'student_id' | 'practice_date' | 'reason', Partial<MissedPracticeDay>>
    }
    Views: Record<never, never>
    Functions: {
      save_monthly_goal: { Args: {
        goal_id: string | null; expected_version: string | null; goal_title: string; detail: string; goal_category: PracticeCategory
        starts: string; ends: string; success_criteria: string; minutes: number | null
      }; Returns: string }
      act_on_monthly_goal: { Args: { goal_id: string; expected_version: string; action_name: GoalAction; instructor_note: string }; Returns: undefined }
      save_weekly_lesson: { Args: {
        target: string | null; expected_version: string | null; week_key: string; lesson_day: string
        next_state: LessonStatus; overall: number | null; priority: string; technical_notes: string; criticisms: CriticismDraft[]
      }; Returns: string }
      change_mistake: { Args: { target: string; action: MistakeAction; note_text: string; lesson_ref: string | null }; Returns: undefined }
      save_corrective_exercise: { Args: { target: string; library_id: string | null; seconds: number; technical_note: string; new_title: string; new_category: PracticeCategory }; Returns: string }
      add_corrective_practice: { Args: { target: string }; Returns: string }
      current_app_role: { Args: Record<never, never>; Returns: Role | null }
      active_student_id: { Args: Record<never, never>; Returns: string | null }
      restore_default_daily_plan: { Args: { target_plan_id: string }; Returns: undefined }
    }
    Enums: { app_role: Role; practice_category: PracticeCategory; missed_practice_reason: PracticeReason }
    CompositeTypes: Record<never, never>
  }
}

type Table<Row, Required extends keyof Row, Update> = {
  Row: Row
  Insert: Pick<Row, Required> & Partial<Row>
  Update: Update
  Relationships: []
}
