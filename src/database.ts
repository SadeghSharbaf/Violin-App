export type Role = 'student' | 'instructor'

export type Profile = {
  id: string
  display_name: string
  role: Role
  is_active: boolean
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
    }
    Views: Record<never, never>
    Functions: {
      current_app_role: { Args: Record<never, never>; Returns: Role | null }
    }
    Enums: { app_role: Role }
    CompositeTypes: Record<never, never>
  }
}
