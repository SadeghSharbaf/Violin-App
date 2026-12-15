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
  task_id: string | null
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
  task_id: string | null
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
  task_id: string | null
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


type CommunicationPair = { student_id: string; instructor_id: string }
export type RelatedContent = { lesson_id: string | null; exercise_id: string | null; mistake_id: string | null }
export type DirectMessage = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; read_at: string | null }
export type QuestionStatus = 'open' | 'answered' | 'closed'
export type QuestionThread = CommunicationPair & RelatedContent & { id: string; author_id: string; subject: string; body: string; status: QuestionStatus; created_at: string; read_at: string | null }
export type QuestionReply = { id: string; thread_id: string; author_id: string; body: string; created_at: string; read_at: string | null }
export type InstructorNote = CommunicationPair & RelatedContent & { id: string; title: string; body: string; status: 'draft' | 'published' | 'archived'; created_at: string; updated_at: string; published_at: string | null; read_at: string | null }
export type TaskStatus = 'assigned' | 'in_progress' | 'submitted' | 'needs_revision' | 'completed' | 'cancelled'
export type InstructorTask = CommunicationPair & {
  id: string; title: string; description: string; instructions: string; due_on: string | null; estimated_minutes: number | null
  category: PracticeCategory | null; exercise_id: string | null; corrective_id: string | null; mistake_id: string | null
  exercise_title: string | null; exercise_category: PracticeCategory | null; exercise_instructions: string | null; exercise_seconds: number | null
  status: TaskStatus; submission: string; feedback: string; created_at: string; updated_at: string; archived_at: string | null
}
export type TaskEvent = { id: string; task_id: string; actor_id: string; action: TaskStatus | 'edited' | 'archived'; note: string; created_at: string; read_at: string | null }
export type CommunicationCounts = { chat: number; questions: number; notes: number; tasks: number }

export type Database = {
  public: {
    Tables: {
      direct_messages: Table<DirectMessage, never, never>
      question_threads: Table<QuestionThread, never, never>
      question_replies: Table<QuestionReply, never, never>
      instructor_notes: Table<InstructorNote, never, never>
      instructor_tasks: Table<InstructorTask, never, never>
      instructor_task_events: Table<TaskEvent, never, never>
      monthly_goals: Table<MonthlyGoal, never, never>
      weekly_lessons: Table<WeeklyLesson, never, never>
      mistakes: Table<Mistake, never, never>
      lesson_criticisms: Table<LessonCriticism, never, never>
      mistake_observations: Table<MistakeObservation, never, never>
      mistake_events: Table<MistakeEvent, never, never>
      corrective_exercises: Table<CorrectiveExercise, never, never>
      corrective_plan_items: Table<{ plan_item_id: string; student_id: string; corrective_id: string }, never, never>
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
      send_direct_message: { Args: { record_id: string; message_body: string }; Returns: undefined }
      write_question: { Args: { record_id: string; thread_ref: string | null; subject_text: string; message_body: string; lesson_ref: string | null; exercise_ref: string | null; mistake_ref: string | null }; Returns: undefined }
      set_question_status: { Args: { target: string; next_status: QuestionStatus }; Returns: undefined }
      save_instructor_note: { Args: { target: string; version_at: string | null; operation: 'draft' | 'publish' | 'archive'; title_text: string; message_body: string; lesson_ref: string | null; exercise_ref: string | null; mistake_ref: string | null }; Returns: undefined }
      save_instructor_task: { Args: { target: string; version_at: string | null; title_text: string; description_text: string; instructions_text: string; due_date: string | null; minutes: number | null; category_value: PracticeCategory | null; exercise_ref: string | null; corrective_ref: string | null; mistake_ref: string | null }; Returns: undefined }
      act_on_instructor_task: { Args: { target: string; version_at: string; next_status: TaskStatus | 'archived'; message_body: string }; Returns: undefined }
      add_task_practice: { Args: { target: string }; Returns: string }
      ensure_today_practice_plan: { Args: { expected_date: string }; Returns: string }
      read_communication: { Args: { section: keyof CommunicationCounts; ids: string[] }; Returns: undefined }
      conversation_name: { Args: Record<never,never>; Returns: string | null }
      communication_unread: { Args: Record<never,never>; Returns: CommunicationCounts[] }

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
