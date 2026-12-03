import {
  BarChart3, CircleCheck, House, Hospital, Play, Settings,
  TrafficCone, TriangleAlert, Users, UsersRound,
} from 'lucide-react'
export { version as VERSION } from '../../package.json'

export const routes = [
  { path: '/', label: 'Overview', icon: House },
  { path: '/simulation', label: 'Live Simulation', icon: Play },
  { path: '/disaster-control', label: 'Disaster Control', icon: TriangleAlert },
  { path: '/rescue-teams', label: 'Rescue Teams', icon: UsersRound },
  { path: '/ai-analytics', label: 'AI Analytics', icon: BarChart3 },
  { path: '/settings', label: 'Settings', icon: Settings },
]

export const MODULE = '01'

export const statistics = [
  { label: 'Total victims', value: '0', icon: Users, tone: 'blue' },
  { label: 'Critical victims', value: '0', icon: TriangleAlert, tone: 'critical' },
  { label: 'Rescued victims', value: '0', icon: CircleCheck, tone: 'positive' },
  { label: 'Active teams', value: '0', icon: UsersRound, tone: 'cyan' },
  { label: 'Blocked roads', value: '0', icon: TrafficCone, tone: 'amber' },
  { label: 'Hospital capacity', value: '0 / 0', icon: Hospital, tone: 'violet' },
]

export const backendLabels = {
  checking: 'Checking',
  online: 'Online',
  offline: 'Offline',
}
