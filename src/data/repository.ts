import type { Repository } from './contracts'
import { apiRepository } from './api'

export const repository: Repository = apiRepository
export type { RepositoryCommand } from './contracts'
