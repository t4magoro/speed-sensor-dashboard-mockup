import type { WorkspacePageProps } from "@/app/workspace/types"
import { LogDetail, LogPage } from "./vehicle-log-page"
import { OverviewPage } from "./overview-page"
import { PointDetail, PointsPage } from "./points-page"
import { StatisticsPage } from "./statistics-page"
import "./monitoring.css"

export function MonitoringPage(props: WorkspacePageProps) {
  switch (props.module) {
    case "ringkasan": return <OverviewPage {...props} />
    case "titik": return props.id ? <PointDetail {...props} /> : <PointsPage {...props} />
    case "log": return props.id ? <LogDetail {...props} /> : <LogPage {...props} />
    case "statistik": return <StatisticsPage {...props} />
    default: return null
  }
}
