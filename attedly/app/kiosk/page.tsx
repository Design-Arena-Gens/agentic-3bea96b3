'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/stores/auth-store'
import { createClient } from '@/lib/supabase/client'
import { detectFace, checkLiveness, captureFrame, generateFaceEmbedding, cosineSimilarity } from '@/lib/face-detection'
import { Camera, Settings, UserPlus, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import type { Employee, AttendanceLog } from '@/lib/types'

type KioskMode = 'check-in' | 'enrollment'
type CheckInStatus = 'idle' | 'detecting' | 'verifying-liveness' | 'matching' | 'success' | 'failed'

export default function KioskPage() {
  const router = useRouter()
  const { orgId, orgName, isManager, setManagerMode } = useAuthStore()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [mode, setMode] = useState<KioskMode>('check-in')
  const [status, setStatus] = useState<CheckInStatus>('idle')
  const [message, setMessage] = useState('')
  const [employees, setEmployees] = useState<Employee[]>([])
  const [cameraActive, setCameraActive] = useState(false)
  const [showManagerPanel, setShowManagerPanel] = useState(false)
  const [managerPassword, setManagerPassword] = useState('')
  const [gestureCount, setGestureCount] = useState(0)

  useEffect(() => {
    if (!orgId) {
      router.push('/setup')
    }
  }, [orgId, router])

  useEffect(() => {
    if (orgId) {
      loadEmployees()
    }
  }, [orgId])

  useEffect(() => {
    if (cameraActive) {
      startCamera()
    }
    return () => {
      stopCamera()
    }
  }, [cameraActive])

  const loadEmployees = async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('employees')
      .select('*')
      .eq('org_id', orgId)

    if (data) {
      setEmployees(data)
    }
  }

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 1280, height: 720 }
      })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
    } catch (err) {
      setMessage('Failed to access camera')
    }
  }

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream
      stream.getTracks().forEach(track => track.stop())
    }
  }

  const handleCheckIn = async () => {
    if (!videoRef.current || !orgId) return

    setStatus('detecting')
    setMessage('Detecting face...')

    try {
      // Detect face
      const face = await detectFace(videoRef.current)
      if (!face) {
        setStatus('failed')
        setMessage('No face detected. Please position yourself in front of camera.')
        setTimeout(() => setStatus('idle'), 3000)
        return
      }

      // Verify liveness
      setStatus('verifying-liveness')
      setMessage('Please blink and smile...')
      const liveness = await checkLiveness(videoRef.current)

      if (!liveness.passed) {
        setStatus('failed')
        setMessage('Liveness check failed. Please try again.')
        setTimeout(() => setStatus('idle'), 3000)
        return
      }

      // Capture and generate embedding
      setStatus('matching')
      setMessage('Matching face...')
      const frame = captureFrame(videoRef.current)
      const embedding = generateFaceEmbedding(frame)

      // Find matching employee
      let bestMatch: Employee | null = null
      let bestSimilarity = 0

      for (const employee of employees) {
        const similarity = cosineSimilarity(embedding, employee.face_vector)
        if (similarity > bestSimilarity) {
          bestSimilarity = similarity
          bestMatch = employee
        }
      }

      if (bestMatch && bestSimilarity > 0.7) {
        // Record attendance
        const supabase = createClient()
        await supabase.from('attendance_logs').insert({
          org_id: orgId,
          employee_id: bestMatch.id,
          status: 'check_in',
          confidence_score: bestSimilarity,
        })

        setStatus('success')
        setMessage(`Welcome, ${bestMatch.name}! ✓`)
        setTimeout(() => setStatus('idle'), 3000)
      } else {
        setStatus('failed')
        setMessage('Face not recognized. Please contact administrator.')
        setTimeout(() => setStatus('idle'), 3000)
      }
    } catch (err) {
      setStatus('failed')
      setMessage('Error during check-in. Please try again.')
      setTimeout(() => setStatus('idle'), 3000)
    }
  }

  const handleGesture = () => {
    setGestureCount(prev => prev + 1)
    setTimeout(() => setGestureCount(0), 2000)

    if (gestureCount >= 4) {
      setShowManagerPanel(true)
      setGestureCount(0)
    }
  }

  const handleManagerLogin = () => {
    if (managerPassword === 'admin123') {
      setManagerMode(true)
      setShowManagerPanel(false)
      router.push('/admin')
    } else {
      alert('Invalid password')
    }
  }

  if (!orgId) return null

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-blue-900 to-purple-900 text-white">
      {/* Header */}
      <div className="bg-black/30 backdrop-blur-sm border-b border-white/10 p-4">
        <div className="container mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">{orgName}</h1>
            <p className="text-sm text-gray-300">Attedly Kiosk</p>
          </div>
          <button
            onClick={handleGesture}
            className="p-2 hover:bg-white/10 rounded-lg transition-colors"
          >
            <Settings className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          {/* Camera View */}
          <div className="bg-black rounded-2xl overflow-hidden shadow-2xl mb-8">
            <div className="relative aspect-video bg-gray-800">
              {cameraActive ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center">
                    <Camera className="w-16 h-16 mx-auto mb-4 text-gray-500" />
                    <p className="text-gray-400">Camera inactive</p>
                  </div>
                </div>
              )}

              {/* Status Overlay */}
              {status !== 'idle' && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <div className="text-center">
                    {status === 'success' ? (
                      <CheckCircle className="w-20 h-20 mx-auto mb-4 text-green-500" />
                    ) : status === 'failed' ? (
                      <XCircle className="w-20 h-20 mx-auto mb-4 text-red-500" />
                    ) : (
                      <Loader2 className="w-20 h-20 mx-auto mb-4 animate-spin text-blue-500" />
                    )}
                    <p className="text-2xl font-semibold">{message}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => {
                setCameraActive(true)
                handleCheckIn()
              }}
              disabled={status !== 'idle'}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed p-6 rounded-xl font-semibold text-xl transition-colors flex items-center justify-center gap-3"
            >
              <CheckCircle className="w-6 h-6" />
              Check In
            </button>
            <button
              onClick={() => router.push('/enroll')}
              className="bg-purple-600 hover:bg-purple-700 p-6 rounded-xl font-semibold text-xl transition-colors flex items-center justify-center gap-3"
            >
              <UserPlus className="w-6 h-6" />
              Enroll
            </button>
          </div>

          {/* Stats */}
          <div className="mt-8 grid grid-cols-3 gap-4">
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4">
              <p className="text-sm text-gray-300 mb-1">Enrolled</p>
              <p className="text-3xl font-bold">{employees.length}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4">
              <p className="text-sm text-gray-300 mb-1">Status</p>
              <p className="text-lg font-semibold text-green-400">Online</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4">
              <p className="text-sm text-gray-300 mb-1">Today</p>
              <p className="text-3xl font-bold">
                {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Manager Panel */}
      {showManagerPanel && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
          <div className="bg-white text-black rounded-xl p-8 max-w-md w-full mx-4">
            <h2 className="text-2xl font-bold mb-4">Manager Access</h2>
            <input
              type="password"
              value={managerPassword}
              onChange={(e) => setManagerPassword(e.target.value)}
              placeholder="Enter manager password"
              className="w-full px-4 py-3 border rounded-lg mb-4"
              onKeyPress={(e) => e.key === 'Enter' && handleManagerLogin()}
            />
            <div className="flex gap-3">
              <button
                onClick={handleManagerLogin}
                className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold"
              >
                Login
              </button>
              <button
                onClick={() => setShowManagerPanel(false)}
                className="flex-1 bg-gray-200 py-3 rounded-lg font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
