import type { WorkspacePageProps } from '@/app/workspace/types'
import { PlateSearch } from './plate-search'
import { RepeatOffenders } from './repeat-offenders'

export function VehicleHistoryPage(props: WorkspacePageProps) {
  if (props.module === 'cari-plat') return <PlateSearch data={props.data} user={props.user} />
  if (props.module === 'berulang') return <RepeatOffenders {...props} />
  return null
}
