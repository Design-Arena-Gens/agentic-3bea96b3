'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/stores/auth-store'
import { createClient } from '@/lib/supabase/client'
import { detectFace, captureFrame, generateFaceEmbedding } from '@/lib/face-detection'
import { Camera, UserPlus, ArrowLeft, Loader2, CheckCircle } from 'lucide-react'

type EnrollmentStep = 'camera' | 'capture' | 'details' | 'success'

export default function EnrollPage() {
  const router = useRouter()
  const { orgId } = useAuthStore()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [step, setStep] = useState<EnrollmentStep>('camera')
  const [cameraActive, setCameraActive] = useState(false)
  const [loading, setLoading] = useState(false)
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [faceEmbedding, setFaceEmbedding] = useState<number[] | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    department: '',
  })

  useEffect(() => {
    if (!orgId) {
      router.push('/setup')
    }
  }, [orgId, router])

  useEffect(() => {
    if (cameraActive) {
      startCamera()
    }
    return () => {
      stopCamera()
    }
  }, [cameraActive])

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 1280, height: 720 }
      })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
    } catch (err) {
      alert('Failed to access camera')
    }
  }

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream
      stream.getTracks().forEach(track => track.stop())
    }
  }

  const handleCapture = async () => {
    if (!videoRef.current) return

    setLoading(true)

    try {
      // Detect face
      const face = await detectFace(videoRef.current)
      if (!face) {
        alert('No face detected. Please position yourself properly.')
        setLoading(false)
        return
      }

      // Capture frame and generate embedding
      const frame = captureFrame(videoRef.current)
      const embedding = generateFaceEmbedding(frame)

      setCapturedImage(frame)
      setFaceEmbedding(embedding)
      setStep('details')
      stopCamera()
    } catch (err) {
      alert('Failed to capture face. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId || !faceEmbedding) return

    setLoading(true)

    try {
      const supabase = createClient()

      // Convert embedding to pgvector format
      const { error } = await supabase.from('employees').insert({
        org_id: orgId,
        name: formData.name,
        email: formData.email || null,
        department: formData.department || null,
        face_vector: faceEmbedding,
      })

      if (error) throw error

      setStep('success')
      setTimeout(() => {
        router.push('/kiosk')
      }, 2000)
    } catch (err) {
      alert('Failed to enroll employee. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (!orgId) return null

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-blue-50">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <button
              onClick={() => router.push('/kiosk')}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4"
            >
              <ArrowLeft className="w-5 h-5" />
              Back to Kiosk
            </button>
            <h1 className="text-4xl font-bold mb-2">Enroll Employee</h1>
            <p className="text-gray-600">Capture face and add employee details</p>
          </div>

          {/* Camera Step */}
          {step === 'camera' && (
            <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
              <div className="relative aspect-video bg-gray-900">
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
                    <button
                      onClick={() => setCameraActive(true)}
                      className="bg-purple-600 hover:bg-purple-700 text-white px-8 py-4 rounded-lg font-semibold flex items-center gap-3"
                    >
                      <Camera className="w-6 h-6" />
                      Start Camera
                    </button>
                  </div>
                )}
              </div>
              {cameraActive && (
                <div className="p-6">
                  <button
                    onClick={handleCapture}
                    disabled={loading}
                    className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white py-4 rounded-lg font-semibold flex items-center justify-center gap-3"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Capturing...
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5" />
                        Capture Face
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Details Step */}
          {step === 'details' && capturedImage && (
            <div className="bg-white rounded-2xl shadow-xl p-8">
              <div className="mb-6">
                <img
                  src={capturedImage}
                  alt="Captured face"
                  className="w-32 h-32 rounded-full object-cover mx-auto border-4 border-purple-200"
                />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Department (optional)
                  </label>
                  <input
                    type="text"
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., Engineering, Sales, HR"
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('camera')
                      setCapturedImage(null)
                      setFaceEmbedding(null)
                      setCameraActive(true)
                    }}
                    className="flex-1 bg-gray-200 hover:bg-gray-300 py-3 rounded-lg font-semibold"
                  >
                    Retake
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Enrolling...
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-5 h-5" />
                        Enroll Employee
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Success Step */}
          {step === 'success' && (
            <div className="bg-white rounded-2xl shadow-xl p-12 text-center">
              <CheckCircle className="w-20 h-20 text-green-500 mx-auto mb-4" />
              <h2 className="text-3xl font-bold mb-2">Enrollment Successful!</h2>
              <p className="text-gray-600 mb-4">
                {formData.name} has been enrolled successfully.
              </p>
              <p className="text-sm text-gray-500">Redirecting to kiosk...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
