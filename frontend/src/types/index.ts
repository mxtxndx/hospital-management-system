// Example API types
export interface User {
  id: string
  name: string
  email: string
  role: string
}

export interface Patient {
  id: string
  name: string
  age: number
  gender: string
  contact: string
  medicalHistory?: string
}

export interface Appointment {
  id: string
  patientId: string
  doctorId: string
  date: Date
  status: string
  notes?: string
}
