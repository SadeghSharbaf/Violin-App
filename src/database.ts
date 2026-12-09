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

export type Database = {
  public: {
    Tables: {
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
