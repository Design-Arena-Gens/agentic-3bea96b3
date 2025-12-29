'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  Users,
  Clock,
  TrendingUp,
  AlertCircle,
  Building2,
  Key,
  RefreshCw,
  BarChart3,
} from 'lucide-react'
import type { Organization, Employee, AttendanceLog } from '@/lib/types'

export default function AdminPage() {
  const router = useRouter()
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [selectedOrg, setSelectedOrg] = useState<string | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [recentLogs, setRecentLogs] = useState<AttendanceLog[]>([])
  const [stats, setStats] = useState({
    totalEmployees: 0,
    presentToday: 0,
    attendanceRate: 0,
    lateArrivals: 0,
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadOrganizations()
  }, [])

  useEffect(() => {
    if (selectedOrg) {
      loadOrgData()
      setupRealtimeSubscription()
    }
  }, [selectedOrg])

  const loadOrganizations = async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('organizations')
      .select('*')
      .order('created_at', { ascending: false })

    if (data && data.length > 0) {
      setOrganizations(data)
      setSelectedOrg(data[0].id)
    }
    setLoading(false)
  }

  const loadOrgData = async () => {
    if (!selectedOrg) return

    const supabase = createClient()

    // Load employees
    const { data: employeesData } = await supabase
      .from('employees')
      .select('*')
      .eq('org_id', selectedOrg)
      .order('created_at', { ascending: false })

    if (employeesData) {
      setEmployees(employeesData)
    }

    // Load recent attendance logs
    const { data: logsData } = await supabase
      .from('attendance_logs')
      .select(`
        *,
        employee:employees(name, department)
      `)
      .eq('org_id', selectedOrg)
      .order('timestamp', { ascending: false })
      .limit(20)

    if (logsData) {
      setRecentLogs(logsData as any)
    }

    // Calculate stats
    const today = new Date().toISOString().split('T')[0]
    const { data: todayLogs } = await supabase
      .from('attendance_logs')
      .select('employee_id')
      .eq('org_id', selectedOrg)
      .gte('timestamp', `${today}T00:00:00`)
      .lte('timestamp', `${today}T23:59:59`)
      .eq('status', 'check_in')

    const presentToday = new Set(todayLogs?.map(log => log.employee_id)).size
    const totalEmployees = employeesData?.length || 0
    const attendanceRate = totalEmployees > 0 ? (presentToday / totalEmployees) * 100 : 0

    const { data: lateLogs } = await supabase
      .from('attendance_logs')
      .select('*')
      .eq('org_id', selectedOrg)
      .gte('timestamp', `${today}T09:00:00`)
      .lte('timestamp', `${today}T23:59:59`)
      .eq('status', 'check_in')

    setStats({
      totalEmployees,
      presentToday,
      attendanceRate: Math.round(attendanceRate),
      lateArrivals: lateLogs?.length || 0,
    })
  }

  const setupRealtimeSubscription = () => {
    if (!selectedOrg) return

    const supabase = createClient()

    const channel = supabase
      .channel('attendance_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'attendance_logs',
          filter: `org_id=eq.${selectedOrg}`,
        },
        (payload) => {
          loadOrgData()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }

  const createDemoOrg = async () => {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('organizations')
      .insert({
        name: 'Demo Corporation',
        subscription_tier: 'pro',
      })
      .select()
      .single()

    if (data) {
      setOrganizations([...organizations, data])
      setSelectedOrg(data.id)
    } else if (error) {
      alert('Failed to create demo organization')
    }
  }

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const formatDate = (timestamp: string) => {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  const selectedOrgData = organizations.find(org => org.id === selectedOrg)

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="container mx-auto px-4 py-6">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Attedly Admin</h1>
              <p className="text-gray-600 mt-1">Multi-Tenant Attendance Dashboard</p>
            </div>
            <button
              onClick={() => router.push('/')}
              className="px-4 py-2 text-gray-600 hover:text-gray-900"
            >
              ← Home
            </button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        {/* Organization Selector */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-8">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select Organization
              </label>
              <select
                value={selectedOrg || ''}
                onChange={(e) => setSelectedOrg(e.target.value)}
                className="w-full max-w-md px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {organizations.map(org => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({org.subscription_tier})
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={createDemoOrg}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              + New Demo Org
            </button>
          </div>

          {selectedOrgData && (
            <div className="mt-4 p-4 bg-blue-50 rounded-lg">
              <div className="flex items-start gap-3">
                <Key className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-700 mb-1">API Key</p>
                  <code className="text-sm bg-white px-3 py-1 rounded border border-blue-200 break-all">
                    {selectedOrgData.api_key}
                  </code>
                  <p className="text-xs text-gray-600 mt-2">
                    Use this API key to link kiosk devices to this organization
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-gray-900">{stats.totalEmployees}</p>
            <p className="text-sm text-gray-600">Total Employees</p>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <Clock className="w-5 h-5 text-green-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-gray-900">{stats.presentToday}</p>
            <p className="text-sm text-gray-600">Present Today</p>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-purple-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-gray-900">{stats.attendanceRate}%</p>
            <p className="text-sm text-gray-600">Attendance Rate</p>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-orange-600" />
              </div>
            </div>
            <p className="text-3xl font-bold text-gray-900">{stats.lateArrivals}</p>
            <p className="text-sm text-gray-600">Late Arrivals</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Recent Attendance */}
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Live Attendance Feed</h2>
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {recentLogs.length === 0 ? (
                <p className="text-center text-gray-500 py-8">No attendance logs yet</p>
              ) : (
                recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                        {(log.employee as any)?.name?.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {(log.employee as any)?.name}
                        </p>
                        <p className="text-sm text-gray-600">
                          {(log.employee as any)?.department || 'No department'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">
                        {formatTime(log.timestamp)}
                      </p>
                      <p className="text-xs text-gray-600">{formatDate(log.timestamp)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Employees List */}
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Enrolled Employees</h2>
              <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                {employees.length} total
              </span>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {employees.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-gray-500">No employees enrolled yet</p>
                  <button
                    onClick={() => router.push('/enroll')}
                    className="mt-4 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
                  >
                    Enroll First Employee
                  </button>
                </div>
              ) : (
                employees.map((employee) => (
                  <div
                    key={employee.id}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-purple-600 rounded-full flex items-center justify-center text-white font-semibold">
                        {employee.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{employee.name}</p>
                        <p className="text-sm text-gray-600">
                          {employee.department || 'No department'}
                        </p>
                      </div>
                    </div>
                    <div className="text-sm text-gray-500">
                      {new Date(employee.created_at).toLocaleDateString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
