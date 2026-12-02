import type { Repository } from './contracts'
import { demoRepository } from './demo/repository'

export const repository: Repository = demoRepository
export type { RepositoryCommand } from './contracts'
