// Writes the mockup's demo dataset as JSON for the Laravel seeder, so the server starts with exactly the data
// the dashboard was designed around (`npm run seed:export`, then commit backend/database/demo-seed.json).
import { writeFileSync } from 'node:fs'
import { makeDemoData } from '@/data/demo/fixtures'

writeFileSync('backend/database/demo-seed.json', JSON.stringify(makeDemoData()))
