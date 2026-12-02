import type { Violation } from './model'

export interface ReviewCommand {
  type: 'review'
  id: string
  status: Violation['status']
  plate?: string
  note?: string
}

